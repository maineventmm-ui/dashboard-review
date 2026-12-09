"""Dashboard Review: the Main Event dashboards with a team review layer on top.

One small server. It signs people in with a passcode, serves the clickable dashboards only to people who are
signed in, and keeps everyone's grades, comments, layouts and the owner's decisions.

Settings (environment):
  OWNER_CODE      the owner's passcode. Without it nobody can sign in.
  SESSION_SECRET  any long random text. Signs the sign-in cookie and passcode fingerprints. Keep it the same
                  between releases or everyone is signed out and every passcode stops working.
  MONGO_URL       the database. Without it the server keeps data in a file, which a new release wipes.
  DB_NAME         database name (default dashboard_review)
  EXPORT_PUBLIC_KEY  optional. The owner's public key. With it set, /_rv/export hands out the whole review locked to
                  that key, for making reports away from the site. Only the matching private key opens it.
"""
import base64
import gzip
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import threading
import time
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

ROOT = Path(__file__).parent
SITE = ROOT / "site"
OWNER_CODE = os.environ.get("OWNER_CODE", "").strip()
SECRET = (os.environ.get("SESSION_SECRET") or "").encode() or secrets.token_bytes(32)
SECRET_SET = bool(os.environ.get("SESSION_SECRET"))
MONGO_URL = os.environ.get("MONGO_URL", "").strip()
DB_NAME = os.environ.get("DB_NAME", "dashboard_review")
COOKIE = "dr_session"
IDLE = int(os.environ.get("IDLE_SECONDS") or 600)     # signed out after this long without touching the site
EXPORT_PUBLIC_KEY = os.environ.get("EXPORT_PUBLIC_KEY", "").strip()
MAX_BODY = 300_000
DASHBOARDS = {"organizer", "venue", "promoter", "creator", "door"}
VERDICTS = {"keep", "improve", "combine", "cut"}
DECISIONS = {"keep", "improve", "combine", "cut", "later"}
KINDS = {"section", "tab", "accordion"}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")
PHONE = "--m"   # a feature or board id with this on the end is the phone version's own copy


def base_id(x):
    x = str(x)
    return x[:-len(PHONE)] if x.endswith(PHONE) else x
try:
    FEATURE_IDS = {f["id"] for f in json.loads((SITE / "review-data.js").read_text().split("=", 1)[1].rstrip().rstrip(";"))["features"]}
    BOARD_IDS = {b["id"] for b in json.loads((SITE / "review-data.js").read_text().split("=", 1)[1].rstrip().rstrip(";"))["boards"]}
except Exception:  # the site still starts without the list; ids are then checked by shape only
    FEATURE_IDS, BOARD_IDS = set(), set()


# ---------- storage: documents by collection and id ----------
class FileStore:
    """Used when no database is set. Fine for trying things out; a new release starts it empty."""
    durable = False

    def __init__(self, path):
        self.path, self.lock = Path(path), threading.Lock()
        try:
            self.data = json.loads(self.path.read_text())
        except Exception:
            self.data = {}

    def all(self, coll):
        with self.lock:
            return json.loads(json.dumps(self.data.get(coll, {})))

    def put(self, coll, _id, doc):
        with self.lock:
            self.data.setdefault(coll, {})[_id] = doc
            self._save()

    def delete(self, coll, _id):
        with self.lock:
            self.data.get(coll, {}).pop(_id, None)
            self._save()

    def _save(self):
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.data))
        tmp.replace(self.path)


class MongoStore:
    durable = True

    def __init__(self, url, name):
        from pymongo import MongoClient
        self.db = MongoClient(url, serverSelectionTimeoutMS=8000, appname="dashboard-review")[name]

    def all(self, coll):
        return {d.pop("_id"): d for d in self.db[coll].find({})}

    def put(self, coll, _id, doc):
        self.db[coll].replace_one({"_id": _id}, dict(doc), upsert=True)

    def delete(self, coll, _id):
        self.db[coll].delete_one({"_id": _id})


store = MongoStore(MONGO_URL, DB_NAME) if MONGO_URL else FileStore(os.environ.get("DATA_FILE", "/tmp/dashboard-review.json"))


# ---------- passcodes and sessions ----------
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"   # no 0 O 1 I L, so a code reads cleanly from a text


def norm_code(code):
    return re.sub(r"[^A-Z0-9]", "", str(code or "").upper())


def fingerprint(code):
    return hmac.new(SECRET, b"code:" + norm_code(code).encode(), hashlib.sha256).hexdigest()


# Passcodes made ahead of time (tools/make_seats.py). Only a slow, salted hash of each is in seats.json.
try:
    _seats = json.loads(Path(os.environ.get("SEATS_FILE") or (Path(__file__).parent / "seats.json")).read_text())
    SEAT_SALT, SEAT_ITER, SEATS = bytes.fromhex(_seats["salt"]), int(_seats["iter"]), {v: k for k, v in _seats["seats"].items()}
    SEAT_NAMES = {k: str(v)[:40] for k, v in (_seats.get("names") or {}).items()}     # a passcode can be made for a named person
except Exception:
    SEAT_SALT, SEAT_ITER, SEATS, SEAT_NAMES = b"", 0, {}, {}


def seat_for(code):
    """The seat a passcode made ahead of time belongs to, if nobody has taken it yet."""
    if not SEATS or len(code) != 12:
        return None
    k = SEATS.get(hashlib.pbkdf2_hmac("sha256", code.encode(), SEAT_SALT, SEAT_ITER).hex())
    return k if k and k not in store.all("seats") else None


def new_code():
    raw = "".join(secrets.choice(ALPHABET) for _ in range(8))
    return raw[:4] + "-" + raw[4:]


def sign(key):
    """Who is signed in and when they last did something. It stops working IDLE seconds after that."""
    body = f"{key}.{int(time.time())}"
    sig = hmac.new(SECRET, body.encode(), hashlib.sha256).digest()
    return body + "." + base64.urlsafe_b64encode(sig).decode().rstrip("=")


def unsign(value):
    try:
        key, at, sig = value.rsplit(".", 2)
        want = base64.urlsafe_b64encode(hmac.new(SECRET, f"{key}.{at}".encode(), hashlib.sha256).digest()).decode().rstrip("=")
        if hmac.compare_digest(sig, want) and -60 <= time.time() - int(at) <= IDLE:
            return key
    except Exception:
        pass
    return None


_people = {"at": 0.0, "data": {}}


def people(fresh=False):
    if fresh or time.time() - _people["at"] > 20:
        _people["data"], _people["at"] = store.all("people"), time.time()
    return _people["data"]


def owner_profile():
    p = people().get("owner") or {}
    return {"name": p.get("name") or "Main Event", "dash": p.get("dash") or "organizer", "role": "owner", "active": True}


def person(key):
    if key == "owner":
        return owner_profile() if OWNER_CODE else None
    p = people().get(key)
    return p if p and p.get("active", True) else None


def who(request):
    key = unsign(request.cookies.get(COOKIE, ""))
    if not key:
        return None, None
    p = person(key)
    return (key, p) if p else (None, None)


_tries = {}


def too_many(ip):
    now = time.time()
    hits = [t for t in _tries.get(ip, []) if now - t < 600]
    _tries[ip] = hits
    return len(hits) >= 8


def client_ip(request):
    return (request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?"))


# ---------- the site's files, only for people who are signed in ----------
class Static:
    def __init__(self, root):
        self.files = {}
        for p in sorted(root.rglob("*")):
            if not p.is_file() or p.name.startswith("."):
                continue
            rel = p.relative_to(root).as_posix()
            raw = p.read_bytes()
            ctype = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
            text = ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "image/svg+xml")
            self.files[rel] = {
                "raw": raw, "gz": gzip.compress(raw, 6) if text and len(raw) > 1024 else None,
                "type": ctype + ("; charset=utf-8" if text else ""), "etag": '"' + hashlib.sha1(raw).hexdigest()[:20] + '"',
            }

    def serve(self, rel, request):
        f = self.files.get(rel)
        if not f:
            return None
        headers = {"ETag": f["etag"], "Cache-Control": "private, no-cache" if rel.endswith((".html", "review.js", "review-data.js")) else "private, max-age=3600", "Vary": "Accept-Encoding"}
        if request.headers.get("if-none-match") == f["etag"]:
            return Response(status_code=304, headers=headers)
        if f["gz"] and "gzip" in request.headers.get("accept-encoding", ""):
            headers["Content-Encoding"] = "gzip"
            return Response(f["gz"], media_type=f["type"], headers=headers)
        return Response(f["raw"], media_type=f["type"], headers=headers)


static = Static(SITE)
LOGIN_HTML = (ROOT / "login.html").read_text()
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; "
       "frame-ancestors 'self'; base-uri 'self'; form-action 'self'")


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if request.method not in ("GET", "HEAD") and path.startswith("/_rv/"):
        origin = request.headers.get("origin")
        if origin and origin.split("://", 1)[-1] != request.headers.get("host", ""):
            return JSONResponse({"error": "That request came from another site."}, status_code=403)
        if int(request.headers.get("content-length") or 0) > MAX_BODY:
            return JSONResponse({"error": "That is too much to save at once."}, status_code=413)
    response = await call_next(request)
    # Being signed in lasts while the person is doing something: anything they open or save counts, and the page's own
    # background check counts only when it says they touched the screen since the last one.
    if response.status_code < 400 and path not in ("/_rv/login", "/_rv/logout", "/_rv/export", "/healthz"):
        key = unsign(request.cookies.get(COOKIE, ""))
        if key and (path != "/_rv/state" or request.headers.get("x-active") == "1"):
            keep(response, key, request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https")
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = CSP
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


def keep(res, key, secure):
    res.set_cookie(COOKIE, sign(key), max_age=IDLE + 60, httponly=True, secure=secure, samesite="lax", path="/")


def fail(msg, code=400):
    return JSONResponse({"error": msg}, status_code=code)


@app.get("/healthz")
def healthz():
    """Up, and whether what people do is being kept: a real write and read against the database. No names, no data."""
    if not store.durable:
        return {"ok": True, "saving": "not saved: no database is set, so a restart wipes everything"}
    try:
        stamp = int(time.time() * 1000)
        store.put("health", "check", {"t": stamp})
        kept = (store.all("health").get("check") or {}).get("t") == stamp
        return {"ok": True, "saving": "database", "database": "write and read worked" if kept else "wrote but could not read it back",
                "people": len(store.all("people")), "reviews": len(store.all("marks")), "layouts": len(store.all("boards")) + len(store.all("screens"))}
    except Exception as e:
        return JSONResponse({"ok": False, "saving": "database", "database": "cannot reach it: " + type(e).__name__}, status_code=503)


# ---------- the whole review, locked to the owner's key ----------
_pulls = {}


def seal(pub_b64, data):
    """Locks data so that only the private half of pub_b64 opens it: a throwaway X25519 key, HKDF, ChaCha20-Poly1305."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
    from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
    pub = base64.b64decode(pub_b64)
    once = X25519PrivateKey.generate()
    once_pub = once.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"dashboard-review export 1" + once_pub + pub).derive(once.exchange(X25519PublicKey.from_public_bytes(pub)))
    nonce = secrets.token_bytes(12)
    return base64.b64encode(once_pub + nonce + ChaCha20Poly1305(key).encrypt(nonce, data, None)).decode()


@app.get("/_rv/export")
def export(request: Request):
    """Everyone's grades, calls, comments and layouts in one piece, for the owner to make reports from. It is switched
    off unless EXPORT_PUBLIC_KEY is set, and what it hands out is locked to that key: without the private half, which
    is never on this server, it is noise. No passcodes or passcode fingerprints are in it."""
    if not EXPORT_PUBLIC_KEY:
        return fail("Not found.", 404)
    ip, now = client_ip(request), time.time()
    hits = [t for t in _pulls.get(ip, []) if now - t < 600]
    if len(hits) >= 12:
        return fail("Too many requests. Try again in a few minutes.", 429)
    _pulls[ip] = hits + [now]
    ppl = people(fresh=True)
    doc = {
        "at": int(now * 1000),
        "owner": owner_profile()["name"],
        "people": {k: {"name": v.get("name") or "", "dash": v.get("dash") or "organizer", "active": v.get("active", True), "seat": bool(v.get("seat")),
                       "seen": v.get("seen") or 0, "made": v.get("made") or 0} for k, v in ppl.items() if k != "owner"},
        "marks": store.all("marks"), "pins": store.all("pins"), "boards": store.all("boards"),
        "screens": store.all("screens"), "decisions": store.all("decisions"),
    }
    try:
        sealed = seal(EXPORT_PUBLIC_KEY, gzip.compress(json.dumps(doc, separators=(",", ":")).encode()))
    except Exception as e:
        return fail("The export key on this site isn't usable: " + type(e).__name__, 503)
    return Response(sealed, media_type="text/plain", headers={"Cache-Control": "no-store"})


@app.get("/robots.txt")
def robots():
    return Response("User-agent: *\nDisallow: /\n", media_type="text/plain")


@app.post("/_rv/login")
async def login(request: Request):
    ip = client_ip(request)
    if too_many(ip):
        return fail("Too many tries. Wait ten minutes and try again.", 429)
    try:
        code = norm_code((await request.json()).get("code"))
    except Exception:
        return fail("Type your passcode.")
    key = None
    if code and OWNER_CODE and hmac.compare_digest(code, norm_code(OWNER_CODE)):
        key = "owner"
    elif len(code) >= 6:
        fp = fingerprint(code)
        for k, p in people(fresh=True).items():
            if k != "owner" and p.get("active", True) and hmac.compare_digest(p.get("code", ""), fp):
                key = k
                break
        if not key:
            k = seat_for(code)
            if k:      # first use: the passcode becomes this person's, and the site asks their name
                now = int(time.time() * 1000)
                store.put("seats", k, {"t": now})
                store.put("people", k, {"name": SEAT_NAMES.get(k, ""), "dash": "organizer", "active": True, "code": fp, "made": now, "seat": True})
                people(fresh=True)
                key = k
    if not key:
        _tries.setdefault(ip, []).append(time.time())
        return fail("That passcode didn't match. Check it and try again." if OWNER_CODE else "This site isn't set up yet.", 401)
    if key != "owner":
        p = dict(people()[key]); p["seen"] = int(time.time() * 1000); store.put("people", key, p); people(fresh=True)
    res = JSONResponse({"ok": True})
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    keep(res, key, secure)
    return res


@app.post("/_rv/logout")
def logout():
    res = JSONResponse({"ok": True})
    res.delete_cookie(COOKIE, path="/")
    return res


def clean_text(v, n):
    return str(v or "")[:n]


def clean_marks(body):
    out = {}
    for fid, m in list((body.get("f") or {}).items())[:800]:
        if not isinstance(m, dict) or not ID_RE.match(str(fid)) or (FEATURE_IDS and base_id(fid) not in FEATURE_IDS):
            continue
        c = {"t": int(m.get("t") or 0)}
        if m.get("g") in (1, 2, 3, 4, 5):
            c["g"] = m["g"]
        if m.get("v") in VERDICTS:
            c["v"] = m["v"]
        if m.get("w") and ID_RE.match(str(m["w"])):
            c["w"] = m["w"]
        if m.get("n"):
            c["n"] = clean_text(m["n"], 2000)
        if len(c) > 1:
            out[fid] = c
    return {"t": int(body.get("t") or 0), "f": out}


def clean_board(body):
    ok_card = lambda c: isinstance(c, str) and ID_RE.match(c)
    groups = []
    for g in (body.get("groups") or [])[:40]:
        if isinstance(g, dict):
            groups.append({"id": clean_text(g.get("id"), 24), "name": clean_text(g.get("name"), 40), "kind": g.get("kind") if g.get("kind") in KINDS else "section", "cards": [c for c in (g.get("cards") or [])[:200] if ok_card(c)]})
    return {
        "t": int(body.get("t") or 0), "groups": groups, "cut": [c for c in (body.get("cut") or [])[:200] if ok_card(c)],
        "merged": {k: [c for c in v[:50] if ok_card(c)] for k, v in list((body.get("merged") or {}).items())[:200] if ok_card(k) and isinstance(v, list)},
        "ideas": {k: {"title": clean_text(v.get("title"), 60), "note": clean_text(v.get("note"), 300)} for k, v in list((body.get("ideas") or {}).items())[:100] if ok_card(k) and isinstance(v, dict)},
        "notes": {k: clean_text(v, 400) for k, v in list((body.get("notes") or {}).items())[:200] if ok_card(k)},
    }


def state_for(key, p):
    ppl = people()
    reviewers = {k: {"name": v.get("name") or ("New reviewer" if v.get("seat") else k), "dash": v.get("dash") or "organizer"} for k, v in ppl.items() if k != "owner"}
    reviewers["owner"] = {"name": owner_profile()["name"], "dash": owner_profile()["dash"]}
    out = {
        "me": {"key": key, "name": p.get("name") or ("" if p.get("seat") else key), "seat": bool(p.get("seat")), "dash": p.get("dash") or "organizer", "owner": key == "owner", "seen": int((ppl.get("owner") or {}).get("seen") or 0) if key == "owner" else 0},
        "reviewers": reviewers, "marks": store.all("marks"), "boards": store.all("boards"), "screens": store.all("screens"),
        "durable": store.durable and SECRET_SET, "idle": IDLE,
    }
    if key != "owner":   # a reviewer is sent their own review and nobody else's: no grades, calls, layouts or names
        out["reviewers"] = {k: v for k, v in reviewers.items() if k in (key, "owner")}
        out["marks"] = {k: v for k, v in out["marks"].items() if k == key}
        out["boards"] = {k: v for k, v in out["boards"].items() if k.startswith(key + "__")}
        out["screens"] = {k: v for k, v in out["screens"].items() if k == key}
    pins = store.all("pins")
    out["sent"] = len((pins.get(key) or {}).get("list", []))
    if key == "owner":   # what people wrote, and the owner's own calls, go to the owner only
        out["pins"] = pins
        out["decisions"] = store.all("decisions")
        out["people"] = {k: {"name": v.get("name"), "dash": v.get("dash"), "active": v.get("active", True), "seen": v.get("seen") or 0, "made": v.get("made") or 0} for k, v in ppl.items() if k != "owner"}
    return out


@app.get("/_rv/state")
def state(request: Request):
    key, p = who(request)
    if not key:
        return fail("Sign in again.", 401)
    body = json.dumps(state_for(key, p), separators=(",", ":"), sort_keys=True)
    etag = '"' + hashlib.sha1(body.encode()).hexdigest()[:20] + '"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    return Response(body, media_type="application/json", headers={"ETag": etag, "Cache-Control": "no-store"})


async def body_of(request):
    try:
        b = await request.json()
        return b if isinstance(b, dict) else {}
    except Exception:
        return {}


@app.put("/_rv/marks")
async def put_marks(request: Request):
    key, _ = who(request)
    if not key:
        return fail("Sign in again.", 401)
    doc = clean_marks(await body_of(request))
    old, now = ((store.all("marks").get(key) or {}).get("f") or {}), int(time.time() * 1000)
    same = lambda a, b: all(a.get(k) == b.get(k) for k in ("g", "v", "w"))
    for fid, m in doc["f"].items():     # when each grade or call last changed, by this site's clock
        m["s"] = old[fid].get("s", 0) if fid in old and same(old[fid], m) else now
    store.put("marks", key, doc)
    return {"ok": True}


def clean_screens(body):
    """Each person's order of the sections on a screen: per version (d desktop, m phone), per page, per group."""
    out = {"t": int(body.get("t") or 0)}
    for v in ("d", "m"):
        pages = {}
        for path, groups in list((body.get(v) or {}).items())[:300]:
            if not isinstance(groups, dict) or not isinstance(path, str) or len(path) > 200 or "$" in path or "." in path:
                continue
            g2 = {}
            for gk, g in list(groups.items())[:20]:
                o = g.get("o") if isinstance(g, dict) else None
                if re.fullmatch(r"g\d{1,2}", str(gk)) and isinstance(o, list) and 2 <= len(o) <= 60 and sorted(o) == list(range(len(o))) and g.get("n") == len(o):
                    g2[gk] = {"n": len(o), "o": o}
            if g2:
                pages[path] = g2
        out[v] = pages
    return out


@app.put("/_rv/screens")
async def put_screens(request: Request):
    key, _ = who(request)
    if not key:
        return fail("Sign in again.", 401)
    doc = clean_screens(await body_of(request))
    doc["s"] = int(time.time() * 1000)
    store.put("screens", key, doc)
    return {"ok": True}


@app.post("/_rv/feedback")
async def add_feedback(request: Request):
    """Something a person wrote about a feature or a spot on a screen. It is kept for the owner; the writer is not sent it back."""
    key, _ = who(request)
    if not key:
        return fail("Sign in again.", 401)
    b = await body_of(request)
    text = clean_text(b.get("text"), 1500).strip()
    if not text:
        return fail("Write something first.")
    fid = str(b.get("fid") or "")
    doc = store.all("pins").get(key) or {"t": 0, "list": []}
    if len(doc["list"]) >= 500:
        return fail("That is a lot of comments. Ask the owner to clear some.")
    now = int(time.time() * 1000)
    try:
        rx, py = float(b.get("rx") or 0), float(b.get("py") or 0)
    except (TypeError, ValueError):
        rx, py = 0.0, 0.0
    doc["list"].append({"id": secrets.token_hex(6), "fid": fid if ID_RE.match(fid) and (not FEATURE_IDS or fid in FEATURE_IDS) else "", "path": clean_text(b.get("path"), 200), "spot": bool(b.get("spot")),
                        "label": clean_text(b.get("label"), 80), "tag": re.sub(r"[^a-z0-9]", "", clean_text(b.get("tag"), 12).lower()), "rx": rx, "py": py, "view": "m" if b.get("view") == "m" else "d", "text": text, "t": now})
    doc["t"] = now
    store.put("pins", key, doc)
    return {"ok": True}


@app.delete("/_rv/feedback/{key}/{pid}")
def clear_feedback(key: str, pid: str, request: Request):
    if not owner_only(request):
        return fail("Only the owner clears comments.", 403)
    doc = store.all("pins").get(key)
    if doc:
        doc["list"] = [p for p in doc.get("list", []) if p.get("id") != pid]
        store.put("pins", key, doc)
    return {"ok": True}


@app.put("/_rv/boards/{bid}")
async def put_board(bid: str, request: Request):
    key, _ = who(request)
    if not key:
        return fail("Sign in again.", 401)
    if not ID_RE.match(bid) or (BOARD_IDS and base_id(bid) not in BOARD_IDS):
        return fail("No such board.", 404)
    doc = clean_board(await body_of(request))
    doc["s"] = int(time.time() * 1000)
    store.put("boards", f"{key}__{bid}", doc)
    return {"ok": True}


@app.delete("/_rv/boards/{bid}")
def delete_board(bid: str, request: Request):
    key, _ = who(request)
    if not key:
        return fail("Sign in again.", 401)
    if ID_RE.match(bid):
        store.delete("boards", f"{key}__{bid}")
    return {"ok": True}


@app.put("/_rv/me")
async def put_me(request: Request):
    key, p = who(request)
    if not key:
        return fail("Sign in again.", 401)
    b = await body_of(request)
    cur = dict(people(fresh=True).get(key) or {})
    if b.get("dash") in DASHBOARDS:
        cur["dash"] = b["dash"]
    if (key == "owner" or cur.get("seat")) and clean_text(b.get("name"), 40).strip():
        cur["name"] = clean_text(b.get("name"), 40).strip()
    if key == "owner" and b.get("seen"):
        cur["seen"] = int(time.time() * 1000)   # everything up to now has been read
    store.put("people", key, cur)
    people(fresh=True)
    return {"ok": True}


def owner_only(request):
    key, _ = who(request)
    return key == "owner"


@app.put("/_rv/decisions/{fid}")
async def put_decision(fid: str, request: Request):
    if not owner_only(request):
        return fail("Only the owner makes the final call.", 403)
    if not ID_RE.match(fid) or (FEATURE_IDS and base_id(fid) not in FEATURE_IDS):
        return fail("No such feature.", 404)
    b = await body_of(request)
    d, n = b.get("d") if b.get("d") in DECISIONS else "", clean_text(b.get("n"), 1000)
    if not d and not n.strip():
        store.delete("decisions", fid)
    else:
        store.put("decisions", fid, {"d": d, "n": n, "t": int(time.time() * 1000)})
    return {"ok": True}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:30]


@app.post("/_rv/people")
async def add_person(request: Request):
    if not owner_only(request):
        return fail("Only the owner adds people.", 403)
    b = await body_of(request)
    name = clean_text(b.get("name"), 40).strip()
    if not slug(name):
        return fail("Type a name.")
    ppl = people(fresh=True)
    if len(ppl) >= 200:
        return fail("That is a lot of people. Remove someone first.")
    key, n = slug(name), 2
    while key in ppl or key == "owner":
        key, n = f"{slug(name)}-{n}", n + 1
    code = new_code()
    store.put("people", key, {"name": name, "dash": b.get("dash") if b.get("dash") in DASHBOARDS else "organizer", "code": fingerprint(code), "active": True, "made": int(time.time() * 1000)})
    people(fresh=True)
    return {"ok": True, "key": key, "code": code}   # shown to the owner once; only its fingerprint is kept


@app.post("/_rv/people/{key}/code")
def reset_code(key: str, request: Request):
    if not owner_only(request):
        return fail("Only the owner does that.", 403)
    p = people(fresh=True).get(key)
    if not p or key == "owner":
        return fail("No such person.", 404)
    code = new_code()
    store.put("people", key, {**p, "code": fingerprint(code), "active": True})
    people(fresh=True)
    return {"ok": True, "code": code}


@app.delete("/_rv/people/{key}")
def remove_person(key: str, request: Request, wipe: int = 0):
    if not owner_only(request):
        return fail("Only the owner does that.", 403)
    p = people(fresh=True).get(key)
    if not p or key == "owner":
        return fail("No such person.", 404)
    if wipe:   # the person and everything they wrote
        store.delete("people", key); store.delete("marks", key); store.delete("pins", key); store.delete("screens", key)
        for bid in list(store.all("boards")):
            if bid.startswith(key + "__"):
                store.delete("boards", bid)
    else:      # they can no longer sign in; their review stays in the results
        store.put("people", key, {**p, "active": False, "code": ""})
    people(fresh=True)
    return {"ok": True}


@app.get("/{path:path}")
def site(path: str, request: Request):
    key, _ = who(request)
    if path.startswith("_rv/"):
        return fail("Not found.", 404)
    if not key:
        if path in ("", "index.html"):
            return Response(LOGIN_HTML, media_type="text/html; charset=utf-8", headers={"Cache-Control": "no-store"})
        return Response("Sign in first.", status_code=401, media_type="text/plain")
    res = static.serve(path or "index.html", request)
    return res or Response("Not found.", status_code=404, media_type="text/plain")
