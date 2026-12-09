"""Signed out after a quiet stretch. Run by tests/run.sh against a copy whose limit is 6 seconds."""
import sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]
results = []


def step(name, ok, note=""):
    results.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "   " + str(note)))


with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context()
    r = c.request.post(BASE + "/_rv/login", data={"code": "OWNR-TEST-2026"})
    step("Signs in", r.status == 200)
    time.sleep(3)
    step("The page's background check alone does not keep you signed in", c.request.get(BASE + "/_rv/state").status == 200)
    time.sleep(4)
    step("After the quiet limit you are signed out", c.request.get(BASE + "/_rv/state").status == 401)

    c2 = b.new_context()
    c2.request.post(BASE + "/_rv/login", data={"code": "OWNR-TEST-2026"})
    time.sleep(4)
    step("Touching the screen keeps you signed in", c2.request.get(BASE + "/_rv/state", headers={"X-Active": "1"}).status == 200)
    time.sleep(4)
    step("Still signed in, counted from the last touch", c2.request.get(BASE + "/_rv/state").status == 200)
    time.sleep(4)
    step("And signed out once that runs out", c2.request.get(BASE + "/_rv/state").status == 401)

    # in the browser: left alone, the page signs itself out and says why
    c3 = b.new_context(viewport={"width": 1280, "height": 800}); p = c3.new_page()
    p.goto(BASE); p.fill("#c", "OWNR-TEST-2026"); p.click("#b")
    p.wait_for_selector("#me-review", state="attached", timeout=30000)
    p.wait_for_selector("#c", timeout=30000); p.wait_for_timeout(800)
    step("Left alone, the page goes back to sign in and says why", "signed out" in p.inner_text("#e").lower(), p.inner_text("#e"))
    step("With no export key set, the export is switched off", b.new_context().request.get(BASE + "/_rv/export").status == 404)
    b.close()

print(f"{sum(results)} of {len(results)} passed")
sys.exit(0 if all(results) else 1)
