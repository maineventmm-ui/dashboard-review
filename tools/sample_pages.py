"""Sample answers for three organizer pages that only ever ran on real data: Staff, Verified organizer and Refer an organizer.

The dashboards on this site run on sample data. These three pages were built straight against the backend, so on this
site they had nothing to show. This script runs the platform's own staff code on an in memory database, with a sample
crew working the same nights the home screen shows, and writes what the backend answers to site/more.js. The other two
pages have small answers, written out in site/more.js by hand in the same shape the backend returns.

    python tools/sample_pages.py /path/to/platform site/more.js

It needs the platform's backend requirements plus mongomock_motor. Nothing here touches a real database."""
import asyncio
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

PLATFORM, OUT = Path(sys.argv[1]), Path(sys.argv[2])
sys.path.insert(0, str(PLATFORM / "app" / "backend"))
os.environ.setdefault("JWT_SECRET", "sample-pages-only")
os.environ["FRONTEND_URL"] = "https://site.invalid"          # more.js swaps this for the address the page is on
from fastapi import FastAPI
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import staff
from auth_utils import get_db

db = AsyncMongoMockClient()["sample_pages"]
app = FastAPI()
app.include_router(staff.router)
ORG = {"id": "org-me", "role": "organizer", "name": "Main Event", "email": "team@example.com"}
app.dependency_overrides[get_db] = lambda: db
app.dependency_overrides[staff.ORG] = lambda: ORG
c = TestClient(app)
today = staff._now().date()


def at(days, hour):
    return (today + timedelta(days=days)).isoformat() + f"T{hour:02d}:00:00"


def ok(r):
    if r.status_code != 200:
        sys.exit(f"{r.request.method} {r.request.url.path} answered {r.status_code}: {r.text[:300]}")
    return r.json()


# the same nights the home screen shows (site/shim.js), with the same ids
EVENTS = [
    ("ev-throw", "Throwback Thursday", "NOIR Nightclub", "Atlanta, GA", -14, 22, 350),
    ("ev-pink", "Pink Sunday", "SOTO", "Houston, TX", -7, 15, 400),
    ("ev-rnb", "R&B Only", "NOIR Nightclub", "Atlanta, GA", 0, 22, 362),
    ("ev-brunch", "Sunday Soul Brunch", "The Gallery", "Houston, TX", 2, 13, 230),
    ("ev-ndo", "No Days Off: Art After Dark", "Camp North End", "Charlotte, NC", 5, 20, 400),
    ("ev-crawl", "Crawl Baby Crawl", "6 bars, Midtown", "Atlanta, GA", 6, 19, 1100),
    ("ev-hbcu", "HBCU Holiday Kickback", "Vice", "Charlotte, NC", 12, 22, 1104),
    ("ev-soul", "Soul Food Picnic", "Gordon Park", "Cleveland, OH", 30, 12, 2300),
]
TABLES = {   # booked sections, so bottle service has tables to work
    "ev-throw": [("S1", "Marcus Tate", 6, 50000, "Section (6 guests)", [("Don Julio 1942", 1)]), ("S2", "Keisha James", 6, 50000, "Section (6 guests)", [])],
    "ev-pink": [("S1", "Aaliyah Ross", 8, 60000, "Cabana (8 guests)", [("Veuve Clicquot", 2)])],
    "ev-rnb": [("S1", "Brianna Wells", 6, 50000, "Section (6 guests)", [("Don Julio 1942", 1)]), ("S2", "Darnell Price", 6, 50000, "Section (6 guests)", [("Hennessy VSOP", 1)]),
               ("S3", "Jordan Miles", 6, 50000, "Section (6 guests)", []), ("S4", "Imani Carter", 6, 50000, "Section (6 guests)", [("Casamigos Reposado", 1)])],
}
MENU = [("dj42", "Don Julio 1942", 60000), ("casa", "Casamigos Reposado", 40000), ("henn", "Hennessy VSOP", 35000), ("veuve", "Veuve Clicquot", 30000), ("titos", "Tito's", 25000)]


async def seed():
    await staff.ensure_indexes(db)
    await db.users.insert_one({"id": ORG["id"], "name": "Main Event", "role": "organizer"})
    for eid, title, venue, city, days, hour, cap in EVENTS:
        await db.events.insert_one({"id": eid, "organizer_id": ORG["id"], "title": title, "start_at": at(days, hour), "end_at": "", "venue": venue, "city": city,
                                    "capacity": cap, "status": "published", "floor": {"tables": [{"id": t[0], "tier": "tt-s"} for t in TABLES.get(eid, [])]}})
        for n, (tid, guest, party, minimum, kind, pre) in enumerate(TABLES.get(eid, [])):
            await db.orders.insert_one({"id": f"o-{eid}-{n}", "event_id": eid, "payment_status": "paid", "table_id": tid, "buyer_name": guest, "party_size": party,
                                        "min_spend_cents": minimum, "ticket_type_name": kind, "bottles": [{"name": b, "qty": q} for b, q in pre]})
    await db.bottle_menus.insert_one({"organizer_id": ORG["id"], "items": [{"id": i, "name": n, "price_cents": p, "active": True} for i, n, p in MENU]})


asyncio.run(seed())

# the crew. Sample people, not anyone on the real team.
PEOPLE = [
    ("Tiana Brooks", "404-555-0101", ["door", "manager"], {"tier": "A"}),
    ("Devon Price", "404-555-0102", ["door"], {"tier": "B"}),
    ("Jaz Rivera", "404-555-0103", ["bottle"], {"tier": "B"}),
    ("Simone Ward", "713-555-0104", ["bottle"], {"tier": "C"}),
    ("Chris Okafor", "404-555-0105", ["bar"], {"rate_cents": 15000}),
    ("Lena Ortiz", "713-555-0106", ["bar"], {"tier": "C"}),
    ("Andre Banks", "704-555-0107", ["manager"], {"rate_cents": 25000}),
]
P = {}
for name, phone, roles, pay in PEOPLE:
    P[name] = ok(c.post("/api/organizer/staff", json={"name": name, "phone": phone, "roles": roles, **pay}))


def phone(name):
    p = P[name]
    return {"X-Staff-Token": ok(c.post("/api/staff/login", json={"key": p["link"].split("k=")[1], "pin": p["pin"]}))["token"]}


def put_on(eid, name, role, **extra):
    return ok(c.post(f"/api/organizer/events/{eid}/crew", json={"person_id": P[name]["id"], "role": role, **extra}))["shift"]["id"]


def door_night(eid, name, sid, came_in, left, scans, guests, done=True):
    h = phone(name)
    ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "in"}, headers=h))
    for n, out in ((came_in, False), (left, True)):                    # the clicker takes five at a time
        while n > 0:
            ok(c.post(f"/api/staff/shifts/{sid}/count", json={"delta": min(5, n), "out": out}, headers=h))
            n -= 5
    login = asyncio.run(db.event_staff.find_one({"event_id": eid, "person_id": P[name]["id"]}, {"_id": 0}))
    asyncio.run(staff.log_door(db, eid, login, "scan", scans))
    asyncio.run(staff.log_door(db, eid, login, "guest", guests))
    if done:
        ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "out"}, headers=h))


def bottle_night(name, sid, tables, done=True):
    h = phone(name)
    ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "in"}, headers=h))
    for tid, lines in tables:
        ok(c.post(f"/api/staff/shifts/{sid}/tables/{tid}/take", json={}, headers=h))
        for item, qty in lines:
            ok(c.post(f"/api/staff/shifts/{sid}/tables/{tid}/lines", json={"item_id": item, "qty": qty}, headers=h))
    if done:
        ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "out"}, headers=h))


def bar_night(name, sid, tips, done=True):
    h = phone(name)
    ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "in"}, headers=h))
    if tips:
        ok(c.post(f"/api/staff/shifts/{sid}/tips", json={"tips_cents": tips}, headers=h))
    if done:
        ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "out"}, headers=h))


def plain(name, sid, done=True):
    h = phone(name)
    ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "in"}, headers=h))
    if done:
        ok(c.post(f"/api/staff/shifts/{sid}/clock", json={"action": "out"}, headers=h))


# two weeks ago: Throwback Thursday, a finished night
door_night("ev-throw", "Tiana Brooks", put_on("ev-throw", "Tiana Brooks", "door"), 298, 0, 241, 38)
door_night("ev-throw", "Devon Price", put_on("ev-throw", "Devon Price", "door"), 0, 0, 19, 0)
bottle_night("Jaz Rivera", put_on("ev-throw", "Jaz Rivera", "bottle"), [("S1", [("dj42", 2), ("titos", 1)]), ("S2", [("henn", 2)])])
bar_night("Chris Okafor", put_on("ev-throw", "Chris Okafor", "bar"), 18400)
s = put_on("ev-throw", "Andre Banks", "manager"); plain("Andre Banks", s)
ok(c.patch(f"/api/organizer/shifts/{s}", json={"extra_cents": 5000, "extra_note": "Closed the building"}))

# last week: Pink Sunday
door_night("ev-pink", "Tiana Brooks", put_on("ev-pink", "Tiana Brooks", "door"), 352, 0, 311, 26)
bottle_night("Simone Ward", put_on("ev-pink", "Simone Ward", "bottle"), [("S1", [("veuve", 4), ("casa", 1)])])
bar_night("Lena Ortiz", put_on("ev-pink", "Lena Ortiz", "bar"), 22650)
plain("Andre Banks", put_on("ev-pink", "Andre Banks", "manager"))

# tonight: R&B Only, doors open, everyone on the clock
door_night("ev-rnb", "Tiana Brooks", put_on("ev-rnb", "Tiana Brooks", "door"), 187, 12, 142, 31, done=False)
door_night("ev-rnb", "Devon Price", put_on("ev-rnb", "Devon Price", "door"), 0, 0, 44, 0, done=False)
plain("Tiana Brooks", put_on("ev-rnb", "Tiana Brooks", "manager", rate_cents=5000), done=False)
bottle_night("Jaz Rivera", put_on("ev-rnb", "Jaz Rivera", "bottle", bump_cents=4000), [("S1", [("dj42", 2)]), ("S2", [("henn", 1), ("titos", 1)])], done=False)
bottle_night("Simone Ward", put_on("ev-rnb", "Simone Ward", "bottle", bump_cents=4000), [("S4", [("casa", 2)])], done=False)
bar_night("Chris Okafor", put_on("ev-rnb", "Chris Okafor", "bar"), 0, done=False)
put_on("ev-rnb", "Lena Ortiz", "bar")                                   # on the schedule, not clocked in yet

# coming up: on the schedule
put_on("ev-brunch", "Devon Price", "door"); put_on("ev-brunch", "Simone Ward", "bottle"); put_on("ev-brunch", "Lena Ortiz", "bar"); put_on("ev-brunch", "Andre Banks", "manager")
put_on("ev-crawl", "Tiana Brooks", "door"); put_on("ev-crawl", "Devon Price", "door")
put_on("ev-hbcu", "Tiana Brooks", "door"); put_on("ev-hbcu", "Jaz Rivera", "bottle", bump_cents=4000); put_on("ev-hbcu", "Chris Okafor", "bar")



async def clock_times():
    """The clock ins above all happened this second. Put them on the night they belong to: in 45 minutes before doors,
    out four and a half hours after, written in UTC for a venue on Eastern time."""
    starts = {e[0]: datetime.fromisoformat(at(e[4], e[5])).replace(tzinfo=timezone.utc) + timedelta(hours=5) for e in EVENTS}
    n = 0
    async for sh in db.staff_shifts.find({}, {"_id": 0, "id": 1, "event_id": 1, "clock_in": 1, "clock_out": 1}):
        t0, new = starts[sh["event_id"]], {}
        if sh.get("clock_in"):
            new["clock_in"] = (t0 - timedelta(minutes=45 - 4 * (n % 6))).isoformat()
        if sh.get("clock_out"):
            new["clock_out"] = (t0 + timedelta(hours=4, minutes=30 + 3 * (n % 5))).isoformat()
        if new:
            await db.staff_shifts.update_one({"id": sh["id"]}, {"$set": new})
        n += 1


asyncio.run(clock_times())
answers = {"GET /api/organizer/staff": ok(c.get("/api/organizer/staff")), "GET /api/organizer/staff-pay": ok(c.get("/api/organizer/staff-pay"))}
for eid, *_ in EVENTS:
    answers[f"GET /api/organizer/events/{eid}/crew"] = ok(c.get(f"/api/organizer/events/{eid}/crew"))

flat = json.dumps(answers)
for p in P.values():        # the organizer sees each person's staff link (sample ones here, from a database that no longer exists); a PIN never shows
    if f'"{p["pin"]}"' in flat:
        sys.exit("a PIN is in the answers, and it should never be")
pay = answers["GET /api/organizer/staff-pay"]
print(len(answers["GET /api/organizer/staff"]["people"]), "people,", len(answers["GET /api/organizer/staff"]["events"]), "nights,", len(pay["rows"]), "shifts in the pay report")

MORE = OUT.read_text() if OUT.exists() else ""
start, end = "/* staff:start (written by tools/sample_pages.py) */", "/* staff:end */"
block = f"{start}\n  var STAFF_DAY = {json.dumps(today.isoformat())};\n  var STAFF = {json.dumps(answers, separators=(',', ':'))};\n  {end}"
if start not in MORE:
    sys.exit(f"{OUT} has no staff block to fill. It should hold the two marker comments.")
OUT.write_text(MORE[:MORE.index(start)] + block + MORE[MORE.index(end) + len(end):])
print("wrote", OUT)
