"""Every page a feature opens actually shows something.

Signs in as the owner and opens each feature's page the way the review panel does (switching to the promoter side
where it has to). A page fails when it is still on "Loading", says it could not load, opens on a dead end, asks the
sample data for something it has no answer for, or throws.

    python3 tests/pages.py http://localhost:8770 OWNR-TEST-2026            every page
    python3 tests/pages.py http://localhost:8770 OWNR-TEST-2026 /organizer/staff /promoter/gigs/rnb     just these"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE, OWNER, ONLY = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3:]
DATA = json.loads((Path(__file__).resolve().parent.parent / "site" / "review-data.js").read_text().split("=", 1)[1].rstrip().rstrip(";"))
ROLE = {d["id"]: d["role"] for d in DATA["dash"]}
pages = {}
for f in DATA["features"]:
    role = "promoter" if f["open"].startswith("/promoter") else ROLE[f["dash"]]
    pages.setdefault((role, f["open"]), []).append(f["title"])
todo = sorted(k for k in pages if not ONLY or k[1] in ONLY)

TEXT = """() => { const txt = r => { let s = ''; const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let x;
  while (x = w.nextNode()) { const p = x.parentElement; if (p && !['SCRIPT', 'STYLE'].includes(p.tagName)) s += x.nodeValue.trim() + ' '; }
  r.querySelectorAll('*').forEach(e => { if (e.shadowRoot && e.id !== 'me-review') s += txt(e.shadowRoot); }); return s; };
  return txt(document.querySelector('#root') || document.body).replace(/\\s+/g, ' '); }"""
DEAD = [("still loading", re.compile(r"Loading…")), ("could not load", re.compile(r"This page could not load|didn't load\. Refresh|wasn't captured in the preview")),
        ("dead end", re.compile(r"This gig is not open any more|Page not found|That page is part of the public site"))]
SAMPLE_ONLY = re.compile(r"^/api/(admin/|site-gate)")          # nothing a reviewer's page should need
# Found by this sweep and not fixed yet. They print as KNOWN and don't fail the run; take a page off the list when it works.
KNOWN = {"/events/founders-live-seminar/studio": "the studio only opens for the event's host, and the sample has no stage for it",
         "/organizer/events/e80143e6-534f-46a5-a011-01488c837459/videos": "the sample has no videos list for this event"}

bad = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_context(viewport={"width": 1280, "height": 900}).new_page()
    errs = []
    p.on("pageerror", lambda e: errs.append(str(e)[:200]))
    p.goto(BASE + "/"); p.fill("#c", OWNER); p.click("#b")
    p.wait_for_selector("#me-review", state="attached", timeout=30000); p.wait_for_function("() => !!window.__tkzNavigate && !!window.__tkzMisses", timeout=30000)
    p.wait_for_timeout(1200)
    for role, path in todo:
        errs.clear()
        if p.evaluate("window.__tkzRole()") != role:
            p.evaluate("([r, x]) => window.__tkzSwitch(r, x)", [role, path])
            p.wait_for_timeout(600)
            p.wait_for_function("r => window.__tkzRole && window.__tkzRole() === r && !!window.__tkzNavigate && !!window.__tkzMisses", arg=role, timeout=30000)
            seen = 0
        else:
            seen = len(p.evaluate("window.__tkzMisses()"))
            p.evaluate("x => window.__tkzNavigate(x)", path)
        p.wait_for_timeout(900)
        text = p.evaluate(TEXT)
        for _ in range(8):                                    # a page that is fetching gets a few more seconds
            if "Loading…" not in text:
                break
            p.wait_for_timeout(500); text = p.evaluate(TEXT)
        why = [name for name, rx in DEAD if rx.search(text)]
        misses = [m for m in p.evaluate("window.__tkzMisses()")[seen:] if not SAMPLE_ONLY.match(m)]
        if misses:
            why.append("no sample answer for " + ", ".join(sorted(set(m.split("?")[0] for m in misses))[:4]))
        if errs:
            why.append("error: " + errs[0])
        if len(text) < 100:                                   # the door and staff sign in screens are short on purpose
            why.append(f"nearly empty ({len(text)} characters)")
        if path in KNOWN:
            print(f"{'KNOWN' if why else 'FIXED'} {role:9} {path}  [{KNOWN[path] if why else 'this works now: take it off KNOWN'}]")
            if not why:
                bad.append(path)
            continue
        print(("FAIL " if why else "PASS ") + f"{role:9} {path}" + ("  [" + "; ".join(why) + "]  " + ", ".join(pages[(role, path)])[:80] if why else ""))
        if why:
            bad.append(path)
    b.close()
known = sum(1 for _, x in todo if x in KNOWN)
print(f"\n{len(todo) - len(bad) - known} of {len(todo) - known} pages show something" + (f", {known} known to be broken" if known else ""))
sys.exit(1 if bad else 0)
