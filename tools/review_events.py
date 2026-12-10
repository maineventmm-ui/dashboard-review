"""One set of sample events for the review site, each with artwork that fits it.

The platform's clickable dashboards carry sample events in a few places. For the review site they are lined up:

  * Main Event's own shows keep their names everywhere (R&B Only, Crawl Baby Crawl, Sunday Soul Brunch,
    HBCU Holiday Kickback, No Days Off). The inner organizer pages used an older sample show for the same
    night at NOIR, so that one is renamed to R&B Only, and the events list shows the same shows as the home.
  * Every event picture is an artist photo or one of the loaded flyers, and an event shows the same picture
    on every page. A loaded flyer is only used on an event that carries that flyer's name.

Run it on a checkout of the platform BEFORE building the dashboards for this site, then put the checkout back:

    python tools/review_events.py /path/to/platform site/rec.js
    (build the dashboards, copy the build into site/)
    git -C /path/to/platform checkout -- app/frontend/src

The pictures themselves are set by tools/real_art.py.
"""
import sys
from pathlib import Path

SRC = Path(sys.argv[1]) / "app" / "frontend" / "src" / "preview"
changed = {}


def edit(rel, pairs):
    p = SRC / rel
    s = p.read_text()
    for old, new in pairs:
        if old not in s:
            sys.exit(f"{rel}: this text is gone, so the script needs a look:\n  {old[:110]}")
        s = s.replace(old, new)
    p.write_text(s)
    changed[rel] = changed.get(rel, 0) + len(pairs)


# ---- 1. one picture per event, the same on every page ----
edit("dash/club.js", [
    ('name: "R&B Thursdays", img: "concert-violet"', 'name: "R&B Thursdays", img: "ev-rnbthu"'),
    ('name: "NOIR Fridays", img: "concert-red"', 'name: "NOIR Fridays", img: "ev-noirfri"'),
    ('name: "NOIR Saturdays", img: "club-magenta"', 'name: "NOIR Saturdays", img: "ev-noirsat"'),
    ('name: vs.ev.title, img: "club-purple"', 'name: vs.ev.title, img: "ev-velvet"'),
    ('["concert-red", "Holiday Sweater Party",', '["fl-holiday", "Mayhem Ball",'),
    ('["concert-gold", "Sunday Brunch Takeover",', '["ev-takeover", "Tokischa After Party",'),
])
edit("dash/venue.js", [
    ('prom: "Main Event", img: "club-magenta"', 'prom: "Main Event", img: "ev-wnl"'),
    ('prom: "Lavish Group", img: "concert-violet"', 'prom: "Lavish Group", img: "ev-qcf"'),
    ('prom: "CLT Nights", img: "club-purple"', 'prom: "CLT Nights", img: "ev-satsocial"'),
])
edit("dash/creator.js", [
    ('{ img: "concert-violet", name: "Queen City Fridays"', '{ img: "ev-qcf", name: "Queen City Fridays"'),
    ('["concert-red", "Holiday Sweater Party",', '["fl-holiday", "Mayhem Ball",'),
    ('["concert-teal", "Neo Soul Night",', '["ev-neosoul", "Miley Listening Party",'),
])
edit("inf/data.js", [
    ('name: "Holiday Sweater Party"', 'name: "Mayhem Ball"'),
    ('about: "Ugly sweaters, hot toddies and a holiday playlist all night."', 'about: "A Lady Gaga party. Mayhem and every Gaga era at the club, all night."'),
    ('name: "Neo Soul Night"', 'name: "Miley Listening Party"'),
    ('img: "r-dj", photo: true', 'img: "ev-neosoul"'),
    ('about: "Live band, neo soul classics and a late DJ set."', 'about: "The new Miley record front to back, then a late DJ set."'),
    ('img: "r-bottles", photo: true', 'img: "ev-qcf", photo: true'),
])
# the sample collective's storefront: its events carry the names on the loaded flyers
edit("store/data.js", [
    ('title: "Day Shift", sub: "Saturday day party"', 'title: "Bad Bunny After Party", sub: "Concert after party"'),
    ('title: "Pink Sunday", sub: "Brunch and day party"', 'title: "Man\'s Best Party", sub: "A Sabrina Carpenter dance night"'),
    ('title: "Rotation", sub: "Rooftop house and R&B"', 'title: "Calvin Harris Night", sub: "House on the rooftop"'),
    ('title: "Throwback Thursday", sub: "90s and 2000s only"', 'title: "Perreo Party", sub: "Karol G concert after party"'),
    ('title: "Company Holiday", sub: "Holiday mixer"', 'title: "Un Official After Party", sub: "Rauw Alejandro concert after party"'),
])

# ---- left out of this site: the storefront editor. Storefronts are set up for people, not built from the dashboard ----
edit("dash/core.js", [('["/organizer/storefront", "Storefront"], ', '')])
p = SRC.parent / "App.js"
t = p.read_text()
if '["/organizer/storefront", "", "Storefront"], ' not in t:
    sys.exit("App.js: the storefront entry is gone, so the script needs a look")
p.write_text(t.replace('["/organizer/storefront", "", "Storefront"], ', ''))
changed["../App.js"] = 1
edit("vx/orgPages.js", [("['store','Storefront','home'],", "")])      # and its link in the marketing pages' menu

# ---- 2. the organizer's inner pages show Main Event's own shows ----
# the events list, twice: the same shows and numbers as the home (date, place, capacity, sold, gross)
LIST = [
    ("{id:'rw',t:'Rod Wave Afterparty',d:%s(10,22),v:'NOIR Nightclub',c:'Atlanta',cap:650,sold:512,gross:24830,",
     "{id:'rw',t:'R&B Only',d:%s(11,3),v:'NOIR Nightclub',c:'Atlanta',cap:350,sold:286,gross:12360,"),
    ("t:'Midnight Circuit: Warehouse Sessions',d:%s(10,23),v:'The Vault DTLA',c:'Los Angeles',cap:900,sold:388,gross:15910,",
     "t:'Crawl Baby Crawl: Midtown',d:%s(11,13),v:'Midtown, 6 bars',c:'Atlanta',cap:800,sold:612,gross:24480,"),
    ("t:'Neon Horizon Festival',d:%s(11,5),v:'Pier 70',c:'San Francisco',cap:2200,sold:1540,gross:103180,",
     "t:'Crawl Baby Crawl: South End',d:%s(11,13),v:'South End, 5 bars',c:'Charlotte',cap:300,sold:120,gross:3000,"),
    ("t:'Founders and Futures Summit',d:%s(11,18),v:'Moscone West',c:'San Francisco',cap:1200,sold:430,gross:96320,",
     "t:'HBCU Holiday Kickback',d:%s(11,18),v:'Vice',c:'Charlotte',cap:500,sold:132,gross:4400,"),
]
pairs = [(a % f, b % f) for a, b in LIST for f in ("D", "o5D")]
pairs += [
    ("t:'Gucci Mane Orchestra Experience',d:D(10,26),v:'Carnegie Hall',c:'New York',cap:2800,sold:2410,gross:301250,",
     "t:'Sunday Soul Brunch',d:D(11,6),v:'SOTO',c:'Houston',cap:300,sold:174,gross:9690,"),
    ("gross:4400,st:'paused'}", "gross:4400,st:'live'}"),
    ("'Sat, Nov 21 · NOIR Nightclub'", "'Thu, Dec 3 · NOIR Nightclub'"),
    ("488 buyers of Founders and Futures Summit", "132 buyers of HBCU Holiday Kickback"),
    ("name:'Neon Horizon West Coast Run',sub:'Two cities, one skyline'", "name:'Crawl Baby Crawl: Winter Run',sub:'Two cities, one wristband each'"),
    ("'+o5dt(o5D(10,22))+'<span class=\"g\"><b>Rod Wave Afterparty</b>", "'+o5dt(o5D(11,3))+'<span class=\"g\"><b>R&B Only</b>"),
    ("Sun, Nov 22", "Thu, Dec 3"),          # that night at NOIR, wherever the page prints its day
    ("'SUNDAY · NOV 22'", "'THURSDAY · DEC 3'"),
    ("head:'The afterparty you heard about',body:'NOIR Nightclub, Sunday night.", "head:'The R&B night you heard about',body:'NOIR Nightclub, Thursday night."),
    ('text-transform:uppercase">Pink Sunday</b>', 'text-transform:uppercase">Man&#39;s Best Party</b>'),   # the storefront preview names the flyer in front
]
edit("vx/orgPages.js", pairs)
edit("vx/pages.js", [("Sun, Nov 22", "Thu, Dec 3")])
# the public page for that night shows the same headliner as its flyer
edit("ah/kit.jsx", [('"rod-wave-afterparty": ["Rod Wave", "artist-rodwave"]', '"rod-wave-afterparty": ["SZA", "artist-sza"]')])

# everywhere else the old sample show is named, in order: the phrases that carry its day first, then the name alone
WORDS = [
    ("Rod Wave Afterparty · Sun Nov 22", "R&B Only · Thu Dec 3"),
    ("Rod Wave Afterparty (Nov 22)", "R&B Only (Dec 3)"),
    ("Rod Wave Afterparty · Nov 22", "R&B Only · Dec 3"),
    ("<b>Nov 22</b>Rod Wave Afterparty", "<b>Dec 3</b>R&B Only"),
    ("This Sunday: Rod Wave Afterparty", "This Thursday: R&B Only"),
    ("Rod Wave Afterparty is Sunday", "R&B Only is Thursday"),
    ("Saturday is the Rod Wave afterparty", "Thursday is R&B Only"),
    ("Rod Wave Afterparty", "R&B Only"),
    ("Rod Wave afterparty", "R&B Only"),
    ("Rod Wave", "R&B Only"),
    ("Midnight Circuit: Warehouse Sessions','The Vault DTLA · Los Angeles'", "Crawl Baby Crawl: Midtown','Midtown, 6 bars · Atlanta'"),
    ("Midnight Circuit: Warehouse Sessions", "Crawl Baby Crawl: Midtown"),
    ("Neon Horizon West Coast Run", "Crawl Baby Crawl: Winter Run"),
    ("Neon Horizon Festival", "Crawl Baby Crawl: South End"),
    ("Midnight Circuit", "Crawl Baby Crawl"),
    ("Neon Horizon", "Crawl Baby Crawl"),
    ("Founders and Futures Summit", "HBCU Holiday Kickback"),
    ("Gucci Mane Orchestra Experience", "Sunday Soul Brunch"),
]
SKIP = ("home/homeData.js", "pages/browseData.js", "homeEvents.js")     # artist name lists and the public home's own events
for p in sorted(list(SRC.rglob("*.js")) + list(SRC.rglob("*.jsx"))):
    rel = p.relative_to(SRC).as_posix()
    if rel in SKIP or rel.startswith("store/fonts/"):
        continue
    s = p.read_text()
    n = 0
    for old, new in WORDS:
        c = s.count(old)
        if c:
            s = s.replace(old, new)
            n += c
    if n:
        p.write_text(s)
        changed[rel] = changed.get(rel, 0) + n

# ---- three organizer pages that were built straight against the backend ----
# Staff, Verified organizer and Refer an organizer only load on the live site. Here they load too, and site/more.js
# answers them (see tools/sample_pages.py), so they show a working page instead of "Loading" forever.
edit("vx/liveOrg.js", [
    ('export function liveMount(page, env) {\n  if (!LIVE) return;',
     'export function liveMount(page, env) {\n  if (!LIVE) { if (page === "overify" || page === "oref" || page === "ostaff") { adminMount(page); staffMount(page); } return; }'),
])

# the recorded sample answers this site ships (site/rec.js) name the same shows
if len(sys.argv) > 2:
    rec = Path(sys.argv[2])
    s = rec.read_text()
    n = sum(s.count(old) for old, _ in WORDS)
    for old, new in WORDS:
        s = s.replace(old, new)
    rec.write_text(s)
    changed[rec.name] = n

for rel in sorted(changed):
    print(f"{changed[rel]:4d}  {rel}")
print(len(changed), "files changed")
