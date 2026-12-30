"""
f/tools/shopify_common — shared helpers for the Shopify scripts.

Used by f/tools/shopify-connect and f/tools/shopify-store-audit through
`from f.tools.shopify_common import ...`. It has no user-facing entry point.

Windmill variables:
  f/tools/shopify_client_id      app client ID
  f/tools/shopify_client_secret  app client secret (secret variable)
  f/tools/supabase_url, f/tools/supabase_service_key
"""
import base64
import hashlib
import hmac
import json
import re
import time
import uuid
from datetime import datetime, timedelta, timezone

import requests
import wmill

API_VERSION = "2026-10"
SCOPES = "read_products,read_content,read_legal_policies,read_themes"
REDIRECT_URI = "https://app.marketingtool.pro/oauth/shopify"
STATE_MAX_AGE = 15 * 60
RECONNECT = "Your Shopify connection has expired. Please reconnect your store in Settings."

_AW_ENDPOINT = "https://api.marketingtool.pro/v1"
_AW_PROJECT = "6952c8a0002d3365625d"
_SHOP_RE = re.compile(r"[a-z0-9][a-z0-9\-]*\.myshopify\.com")


class ShopifyError(Exception):
    """An error whose message is safe to show to the customer."""


def validate_jwt(jwt_token, expected_uid=""):
    """Return (user, None) for a valid Appwrite JWT, else (None, message)."""
    if not jwt_token:
        return None, "Authentication required"
    try:
        r = requests.get(
            f"{_AW_ENDPOINT}/account",
            headers={"X-Appwrite-Project": _AW_PROJECT, "X-Appwrite-JWT": jwt_token},
            timeout=8,
        )
    except requests.RequestException:
        return None, "Auth service unavailable"
    if r.status_code != 200:
        return None, "Invalid or expired token"
    user = r.json()
    if not user.get("$id"):
        return None, "Invalid or expired token"
    if expected_uid and user["$id"] != expected_uid:
        return None, "User ID mismatch"
    return user, None


def app_credentials():
    try:
        client_id = wmill.get_variable("f/tools/shopify_client_id")
        secret = wmill.get_variable("f/tools/shopify_client_secret")
    except Exception:
        client_id = secret = ""
    if not client_id or not secret:
        raise ShopifyError("Shopify connection is not set up yet.")
    return client_id, secret


def normalize_shop(value):
    """'https://My-Store.myshopify.com/admin' or 'my-store' -> 'my-store.myshopify.com'."""
    shop = (value or "").strip().lower()
    admin = re.match(r"(?:https?://)?admin\.shopify\.com/store/([a-z0-9\-]+)", shop)
    if admin:
        shop = admin.group(1)
    shop = re.sub(r"^https?://", "", shop).split("/")[0].split("?")[0]
    if shop and "." not in shop:
        shop += ".myshopify.com"
    if not _SHOP_RE.fullmatch(shop):
        raise ShopifyError("Enter your store address in the form your-store.myshopify.com.")
    return shop


# ── OAuth security checks ──

def _state_sig(body, secret):
    return hmac.new(secret.encode(), b"mt-shopify-state:" + body.encode(), hashlib.sha256).hexdigest()


def make_state(user_id, shop, secret, now=None):
    payload = {"u": user_id, "s": shop, "t": int(now or time.time()), "n": uuid.uuid4().hex}
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    return f"{body}.{_state_sig(body, secret)}"


def check_state(state, user_id, shop, secret, now=None):
    """The state must be ours, recent, and issued to this user for this shop."""
    body, _, sig = (state or "").partition(".")
    if not body or not hmac.compare_digest(sig.encode(), _state_sig(body, secret).encode()):
        return False
    try:
        data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    except ValueError:
        return False
    age = int(now or time.time()) - int(data.get("t", 0))
    return data.get("u") == user_id and data.get("s") == shop and 0 <= age <= STATE_MAX_AGE


def check_callback_hmac(params, secret):
    """Verify Shopify's signature over the callback query string."""
    given = str(params.get("hmac", ""))
    message = "&".join(f"{k}={params[k]}" for k in sorted(params) if k != "hmac")
    expected = hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()
    return bool(given) and hmac.compare_digest(given.encode(), expected.encode())


# ── Storage (Supabase ad_accounts, platform = shopify) ──

def _sb(method, table, **kw):
    url = wmill.get_variable("f/tools/supabase_url")
    key = wmill.get_variable("f/tools/supabase_service_key")
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Prefer": "return=representation"}
    r = requests.request(method, f"{url}/rest/v1/{table}", headers=headers, timeout=10, **kw)
    if r.status_code >= 300:
        print(f"[shopify] supabase {method} {table} -> {r.status_code}")
        raise ShopifyError("Could not reach the database. Please try again.")
    return r.json() if r.text.strip() else []


def sb_insert(table, row):
    return _sb("POST", table, json=row)


def get_connections(user_id):
    return _sb("GET", "ad_accounts", params={
        "user_id": f"eq.{user_id}", "platform": "eq.shopify", "is_active": "eq.true",
        "order": "updated_at.desc",
    })


def _token_fields(tokens):
    now = datetime.now(timezone.utc)
    return {
        "access_token": tokens["access_token"],
        "refresh_token": tokens.get("refresh_token", ""),
        "token_expires_at": (now + timedelta(seconds=int(tokens.get("expires_in", 3600)))).isoformat(),
        "updated_at": now.isoformat(),
    }


def save_connection(user_id, shop, shop_name, tokens):
    row = {**_token_fields(tokens), "account_name": shop_name or shop, "is_active": True}
    match = {"user_id": f"eq.{user_id}", "platform": "eq.shopify", "account_id": f"eq.{shop}"}
    if not _sb("PATCH", "ad_accounts", params=match, json=row):
        sb_insert("ad_accounts", {**row, "user_id": user_id, "platform": "shopify", "account_id": shop})


def disconnect(user_id, shop):
    """Stop using the store and wipe the stored tokens."""
    match = {"user_id": f"eq.{user_id}", "platform": "eq.shopify", "account_id": f"eq.{shop}"}
    return _sb("PATCH", "ad_accounts", params=match, json={
        "is_active": False, "access_token": "", "refresh_token": "",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })


# ── Tokens ──

def request_token(shop, fields):
    client_id, secret = app_credentials()
    try:
        r = requests.post(
            f"https://{shop}/admin/oauth/access_token",
            data={"client_id": client_id, "client_secret": secret, **fields},
            headers={"Accept": "application/json"}, timeout=15, allow_redirects=False,
        )
    except requests.RequestException:
        raise ShopifyError("Shopify did not answer. Please try again.")
    if r.status_code in (400, 401, 403):
        print(f"[shopify] token request refused: {r.status_code}")
        raise ShopifyError(RECONNECT if fields.get("grant_type") == "refresh_token"
                           else "Shopify refused the connection. Please try again.")
    try:
        body = r.json() if r.status_code == 200 else {}
    except ValueError:
        body = {}
    if not body.get("access_token"):
        raise ShopifyError("Shopify did not answer. Please try again.")
    return body


def usable_token(conn):
    """The stored access token, refreshed first when it has under 5 minutes left."""
    raw = conn.get("token_expires_at")
    if raw:
        expires = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if expires - datetime.now(timezone.utc) > timedelta(minutes=5):
            return conn["access_token"]
    if not conn.get("refresh_token"):
        raise ShopifyError(RECONNECT)
    tokens = request_token(conn["account_id"], {
        "grant_type": "refresh_token", "refresh_token": conn["refresh_token"],
    })
    _sb("PATCH", "ad_accounts", params={"id": f"eq.{conn['id']}"}, json=_token_fields(tokens))
    return tokens["access_token"]


def graphql(shop, token, query, variables=None):
    for attempt in range(4):
        try:
            r = requests.post(
                f"https://{shop}/admin/api/{API_VERSION}/graphql.json",
                json={"query": query, "variables": variables or {}},
                headers={"X-Shopify-Access-Token": token}, timeout=25, allow_redirects=False,
            )
        except requests.RequestException:
            raise ShopifyError("Shopify did not answer. Please try again.")
        if r.status_code in (401, 403):
            raise ShopifyError(RECONNECT)
        body = r.json() if r.status_code == 200 else {}
        errors = body.get("errors") or []
        throttled = r.status_code == 429 or any(
            isinstance(e, dict) and e.get("extensions", {}).get("code") == "THROTTLED" for e in errors)
        if throttled and attempt < 3:
            time.sleep(2 * (attempt + 1))
            continue
        if errors or not body.get("data"):
            print(f"[shopify] graphql {r.status_code}: {str(errors)[:300]}")
            raise ShopifyError("Shopify could not return the store data. Please try again.")
        return body["data"]


def main():
    return {"success": False, "error": "This script only holds shared helpers."}
