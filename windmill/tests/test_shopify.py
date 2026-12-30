"""Run: python -m pytest windmill/tests   (no network, no secrets needed)"""
import hashlib
import hmac
import importlib.util
import pathlib
import sys
import types
from datetime import datetime, timedelta, timezone

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
VARS = {"f/tools/shopify_client_id": "cid", "f/tools/shopify_client_secret": "sec",
        "f/tools/supabase_url": "http://db", "f/tools/supabase_service_key": "k", "f/tools/ai_router_url": "http://ai"}
sys.modules["wmill"] = types.SimpleNamespace(get_variable=VARS.__getitem__)

from f.tools import shopify_common as common  # noqa: E402


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "f/tools" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


connect, audit = load("shopify-connect"), load("shopify-store-audit")
SHOP = "a.myshopify.com"


def signed(**params):
    msg = "&".join(f"{k}={params[k]}" for k in sorted(params))
    return {**params, "hmac": hmac.new(b"sec", msg.encode(), hashlib.sha256).hexdigest()}


@pytest.mark.parametrize("raw", ["a", "A.myshopify.com", "https://a.myshopify.com/admin", "https://admin.shopify.com/store/a/themes"])
def test_shop_accepted(raw):
    assert common.normalize_shop(raw) == SHOP


@pytest.mark.parametrize("raw", ["", "a.com", "a.myshopify.com.evil.com", "evil.com#.myshopify.com", "a.myshopify.com@evil.com", "a b", "a.myshopify.com\n"[:-1] + ":81"])
def test_shop_rejected(raw):
    with pytest.raises(common.ShopifyError):
        common.normalize_shop(raw)


def test_state_is_bound_to_user_shop_and_time():
    s = common.make_state("u1", SHOP, "sec", now=1000)
    assert common.check_state(s, "u1", SHOP, "sec", now=1100)
    assert not common.check_state(s, "u2", SHOP, "sec", now=1100)
    assert not common.check_state(s, "u1", "b.myshopify.com", "sec", now=1100)
    assert not common.check_state(s, "u1", SHOP, "sec", now=1000 + common.STATE_MAX_AGE + 1)
    assert not common.check_state(s[:-1] + ("0" if s[-1] != "0" else "1"), "u1", SHOP, "sec", now=1100)
    assert not common.check_state("", "u1", SHOP, "sec")


@pytest.fixture
def flow(monkeypatch):
    saved = []
    monkeypatch.setattr(connect, "validate_jwt", lambda jwt, uid: ({"$id": "u1"}, None) if jwt else (None, "Authentication required"))
    monkeypatch.setattr(connect, "graphql", lambda *a: {"shop": {"name": "A Store"}})
    monkeypatch.setattr(connect, "request_token", lambda shop, f: {"access_token": "tok", "refresh_token": "ref", "scope": common.SCOPES})
    monkeypatch.setattr(connect, "save_connection", lambda *a: saved.append(a))
    return saved


def test_finish_saves_and_never_returns_a_token(flow):
    out = connect.main("finish", params=signed(code="c", shop=SHOP, state=common.make_state("u1", SHOP, "sec")), appwriteJwt="j")
    assert out["success"] and flow[0][:3] == ("u1", SHOP, "A Store")
    assert "tok" not in str(out).replace("Store", "") and "ref" not in str(out)


def test_finish_rejects_bad_signature_other_user_and_no_login(flow):
    good = signed(code="c", shop=SHOP, state=common.make_state("u1", SHOP, "sec"))
    assert not connect.main("finish", params={**good, "code": "x"}, appwriteJwt="j")["success"]
    other = signed(code="c", shop=SHOP, state=common.make_state("u2", SHOP, "sec"))
    assert not connect.main("finish", params=other, appwriteJwt="j")["success"]
    assert not connect.main("finish", params=good)["success"]
    assert flow == []


def test_finish_rejects_missing_scope(flow, monkeypatch):
    monkeypatch.setattr(connect, "request_token", lambda *a: {"access_token": "t", "scope": "read_products"})
    out = connect.main("finish", params=signed(code="c", shop=SHOP, state=common.make_state("u1", SHOP, "sec")), appwriteJwt="j")
    assert not out["success"] and flow == []


def test_token_refresh(monkeypatch):
    writes = []
    monkeypatch.setattr(common, "_sb", lambda *a, **k: writes.append(k["json"]))
    monkeypatch.setattr(common, "request_token", lambda s, f: {"access_token": "new", "refresh_token": "r2", "expires_in": 3600})
    at = lambda m: (datetime.now(timezone.utc) + timedelta(minutes=m)).isoformat()
    conn = {"id": "1", "account_id": SHOP, "access_token": "old", "refresh_token": "r1", "token_expires_at": at(30)}
    assert common.usable_token(conn) == "old" and not writes
    assert common.usable_token({**conn, "token_expires_at": at(1)}) == "new"
    assert writes[0]["refresh_token"] == "r2"


def product(**kw):
    return {"title": "Mug", "description": "x" * 200, "totalInventory": 5, "tracksInventory": True,
            "seo": {"title": "t", "description": "d"},
            "media": {"nodes": [{"alt": "a", "mediaContentType": "IMAGE"}] * 3}, **kw}


def store(products=(), policies=()):
    return {"shop": {"name": "A|B", "shopPolicies": [{"type": p, "body": "text"} for p in policies], "primaryDomain": {"url": "https://x"}},
            "productsCount": {"count": len(products)}, "collections": {"nodes": []}, "pages": {"nodes": []},
            "themes": {"nodes": [{"name": "Horizon"}]}, "products": list(products)}


ALL = ("REFUND_POLICY", "PRIVACY_POLICY", "SHIPPING_POLICY", "TERMS_OF_SERVICE", "CONTACT_INFORMATION")
HOME = {"title": "T", "h1": 1, "meta": {"description": "d", "viewport": "w", "og:image": "i"}, "seconds": 0.4}


def test_score_follows_the_store():
    good = store([product()], ALL)
    good["pages"]["nodes"] = [{"title": "About us", "handle": "about", "isPublished": True}]
    assert audit.score_of(audit.run_checks(good, HOME)) == 100
    assert audit.score_of(audit.run_checks(store(), None)) == 0
    half = audit.run_checks(store([product(), product(description="")], ALL), HOME)
    desc = next(c for c in half if c["check"].startswith("Description"))
    assert (desc["passed"], desc["total"], desc["examples"]) == (1, 2, ["Mug"])


def test_untracked_product_counts_as_in_stock():
    checks = audit.run_checks(store([product(tracksInventory=False, totalInventory=0)]), None)
    assert next(c for c in checks if c["check"] == "In stock")["passed"] == 1


def test_report_is_honest_about_gaps():
    s = store([product(title="Cup | <b>", description="")])
    checks = audit.run_checks(s, None)
    text = audit.build_report(s, checks, 50, "the store is behind a password page", "")
    assert "Home page not checked" in text and "action plan is not available" in text
    assert "Cup \\| \\<b\\>" in text and "Home page |" not in text


@pytest.mark.parametrize("ip", ["127.0.0.1", "172.17.0.1", "169.254.169.254", "10.0.0.1"])
def test_private_hosts_are_never_fetched(monkeypatch, ip):
    monkeypatch.setattr(audit.socket, "getaddrinfo", lambda *a, **k: [(0, 0, 0, "", (ip, 443))])
    monkeypatch.setattr(audit.requests, "get", lambda *a, **k: pytest.fail("fetched"))
    assert audit.fetch_home("https://shop.example")[0] is None


def test_no_store_connected(monkeypatch):
    monkeypatch.setattr(audit, "validate_jwt", lambda *a: ({"$id": "u1"}, None))
    monkeypatch.setattr(audit, "get_connections", lambda uid: [])
    out = audit.main(appwriteJwt="j")
    assert not out["success"] and "Connect your Shopify store" in out["error"] and "score" not in out
