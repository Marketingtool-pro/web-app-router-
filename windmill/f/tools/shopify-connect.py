"""
f/tools/shopify-connect — connect a customer's Shopify store (OAuth code grant).

  action "start"      {shop}    -> {authorizeUrl}   the browser goes there
  action "finish"     {params}  -> saves the store   params = Shopify's callback query
  action "status"               -> connected stores, never the tokens
  action "disconnect" {shop}    -> wipes the stored tokens
"""
from urllib.parse import urlencode

from f.tools.shopify_common import (
    REDIRECT_URI, SCOPES, ShopifyError, app_credentials, check_callback_hmac, check_state,
    disconnect, get_connections, graphql, make_state, normalize_shop, request_token,
    save_connection, validate_jwt,
)


def _start(uid, shop):
    client_id, secret = app_credentials()
    shop = normalize_shop(shop)
    query = urlencode({
        "client_id": client_id, "scope": SCOPES, "redirect_uri": REDIRECT_URI,
        "state": make_state(uid, shop, secret),
    })
    return {"success": True, "shop": shop, "authorizeUrl": f"https://{shop}/admin/oauth/authorize?{query}"}


def _finish(uid, params):
    _, secret = app_credentials()
    if not check_callback_hmac(params, secret):
        raise ShopifyError("This connection link is not valid. Please connect again.")
    shop = normalize_shop(params.get("shop"))
    if not check_state(params.get("state"), uid, shop, secret):
        raise ShopifyError("This connection link has expired. Please connect again.")
    if not params.get("code"):
        raise ShopifyError("Shopify did not approve the connection.")

    tokens = request_token(shop, {"code": params["code"], "expiring": "1"})
    granted = set((tokens.get("scope") or "").split(","))
    missing = [s for s in SCOPES.split(",") if s not in granted and s.replace("read_", "write_", 1) not in granted]
    if missing:
        raise ShopifyError("Shopify did not grant all permissions. Please connect again and approve them.")

    name = graphql(shop, tokens["access_token"], "{ shop { name } }")["shop"]["name"]
    save_connection(uid, shop, name, tokens)
    return {"success": True, "platform": "shopify", "shop": shop, "account_name": name}


def main(action: str = "status", shop: str = "", params: dict = None, userId: str = "", appwriteJwt: str = ""):
    user, err = validate_jwt(appwriteJwt, userId)
    if err:
        return {"success": False, "error": err}
    uid = user["$id"]
    try:
        if action == "start":
            return _start(uid, shop)
        if action == "finish":
            return _finish(uid, params or {})
        if action == "disconnect":
            disconnect(uid, normalize_shop(shop))
            return {"success": True}
        if action == "status":
            return {"success": True, "stores": [
                {"shop": c["account_id"], "name": c.get("account_name") or c["account_id"]}
                for c in get_connections(uid)]}
        return {"success": False, "error": "Unknown action"}
    except ShopifyError as e:
        return {"success": False, "error": str(e)}
