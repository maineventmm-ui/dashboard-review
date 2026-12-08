"""End to end check. Start the server first:
   OWNER_CODE=OWNR-TEST-2026 SESSION_SECRET=x DATA_FILE=/tmp/dr-test.json uvicorn server:app --port 8770
then: python tests/e2e.py [http://localhost:8770] [folder for screenshots]"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8770"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
OWNER = "OWNR-TEST-2026"
results, errors = [], []


def step(name, ok, extra=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (("  [" + str(extra)[:200] + "]") if extra and not ok else ""))


def sign_in(ctx, code):
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)[:300]))
    p.goto(BASE + "/")
    p.fill("#c", code)
    p.click("#b")
    return p


with sync_playwright() as pw:
    b = pw.chromium.launch()
    # signed out
    c0 = b.new_context(); p0 = c0.new_page(); p0.goto(BASE + "/")
    step("Signed out: the passcode page, nothing else", p0.locator("#c").count() == 1 and "Dashboard review" in p0.inner_text("body"))
    r = c0.request.get(BASE + "/static/js/app.js"); step("Signed out: the dashboards' files are refused", r.status == 401)
    r = c0.request.get(BASE + "/_rv/state"); step("Signed out: no review data", r.status == 401)
    p0.fill("#c", "WRONG-CODE"); p0.click("#b"); p0.wait_for_timeout(600)
    step("A wrong passcode says so", "didn't match" in p0.inner_text("#e"))

    # owner
    co = b.new_context(viewport={"width": 1440, "height": 900}); po = sign_in(co, OWNER.lower().replace("-", " "))
    po.wait_for_selector("text=Welcome", timeout=30000)
    step("Owner signs in (spaces and lower case are fine) and is welcomed", True)
    po.get_by_role("button", name="Start reviewing").click(); po.wait_for_timeout(2500)
    po.get_by_role("tab", name="People").click()
    po.get_by_label("Their name").fill("Navi Test"); po.get_by_role("button", name="Add and get their passcode").click()
    po.wait_for_selector(".code"); code = po.inner_text(".code").strip()
    step("Owner adds a person and gets a passcode once", len(code) == 9 and code[4] == "-", code)
    po.screenshot(path=SHOTS + "/dr-people.png")
    po.get_by_role("button", name="I've sent it").click()
    r = co.request.get(BASE + "/_rv/state").json()
    step("The passcode itself is not kept or sent back", code not in str(r) and "code" not in r["people"]["navi-test"])

    # reviewer on a phone
    cr = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); pr = sign_in(cr, code)
    pr.wait_for_selector("text=Welcome, Navi", timeout=30000)
    step("The reviewer signs in with it and is welcomed by name", True)
    pr.get_by_role("button", name="Start reviewing").click(); pr.wait_for_timeout(3000)
    step("The reviewer has no People tab", pr.get_by_role("tab", name="People").count() == 0)
    r = cr.request.post(BASE + "/_rv/people", data={"name": "Sneaky"}); step("A reviewer can't add people", r.status == 403)
    r = cr.request.put(BASE + "/_rv/decisions/organizer-organizer-orders", data={"d": "cut"}); step("A reviewer can't set a decision", r.status == 403)
    pr.get_by_role("group", name="Grade from 1 to 5").first.get_by_role("button", name="2").click()
    pr.get_by_role("button", name="Cut", exact=True).first.click()
    pr.get_by_label("Your feedback on Dashboard (Box Office home)").fill("Too busy on my phone.")
    pr.get_by_role("button", name="Send", exact=True).first.click(); pr.wait_for_timeout(1500)
    step("What they wrote clears from their screen once sent", pr.get_by_label("Your feedback on Dashboard (Box Office home)").input_value() == "")
    pr.get_by_role("button", name="Close the review panel").click(); pr.wait_for_timeout(300)
    pr.get_by_role("button", name="Comment on something on this screen").click(); pr.wait_for_timeout(300)
    pr.mouse.click(190, 175); pr.wait_for_timeout(400)
    pr.get_by_label("Your comment").fill("Love this flyer up top."); pr.get_by_role("button", name="Send", exact=True).click(); pr.wait_for_timeout(1500)
    shadow = pr.evaluate("document.querySelector('#me-review').shadowRoot.textContent")
    step("A comment on a spot is sent and leaves nothing on their screen", "Love this flyer" not in shadow and pr.locator(".mk").count() == 0)
    pr.screenshot(path=SHOTS + "/dr-phone.png")
    st = cr.request.get(BASE + "/_rv/state").json()
    m = st["marks"].get("navi-test", {}).get("f", {}).get("organizer-dashboard", {})
    step("The grade and call reach the site", m.get("g") == 2 and m.get("v") == "cut", m)
    step("A reviewer is not sent anyone's written feedback, the owner's decisions or the people list", "pins" not in st and "decisions" not in st and "people" not in st and st.get("sent") == 2, str(st.get("sent")))
    fb = co.request.get(BASE + "/_rv/state").json()["pins"].get("navi-test", {}).get("list", [])
    step("The owner gets both: the feature feedback and the spot comment", len(fb) == 2 and fb[0]["fid"] == "organizer-dashboard" and not fb[0]["spot"] and fb[1]["spot"] and bool(fb[1]["label"]), str(fb)[:200])
    r = cr.request.delete(BASE + "/_rv/feedback/navi-test/" + fb[0]["id"]); step("A reviewer can't clear feedback", r.status == 403)

    # owner sees it, decides
    po.reload(); po.wait_for_timeout(5000)
    po.get_by_role("button", name="Open the review panel").click() if po.get_by_role("button", name="Open the review panel").count() else None
    po.get_by_role("tab", name="Team").click(); po.wait_for_timeout(500)
    step("The owner's feed shows what was written", "Too busy on my phone." in po.evaluate("document.querySelector('#me-review').shadowRoot.textContent") and "Love this flyer up top." in po.evaluate("document.querySelector('#me-review').shadowRoot.textContent"))
    step("The owner sees the reviewer's take", "Navi Test" in po.locator("#me-review").inner_text() if False else "Navi Test" in po.evaluate("document.querySelector('#me-review').shadowRoot.textContent"))
    po.get_by_role("button", name="Open the results table and make your calls").click(); po.wait_for_timeout(500)
    po.get_by_label("Which features").select_option("reviewed"); po.wait_for_timeout(300)
    po.get_by_label("Your decision on Dashboard (Box Office home)").select_option("improve")
    po.get_by_label("Note on Dashboard (Box Office home)").fill("Simplify the phone layout first.")
    po.wait_for_timeout(1500); po.screenshot(path=SHOTS + "/dr-results.png")
    d = co.request.get(BASE + "/_rv/state").json()["decisions"].get("organizer-dashboard", {})
    step("The owner's decision and note are saved", d.get("d") == "improve" and "Simplify" in d.get("n", ""), d)
    with po.expect_download() as dl:
        po.get_by_role("button", name="Download CSV").click()
    csv = open(dl.value.path(), encoding="utf-8-sig").read()
    step("The CSV has the feature, the reviewer's take and the decision", "Dashboard (Box Office home)" in csv and "Too busy on my phone." in csv and "Improve" in csv and "Navi Test" in csv)
    po.get_by_role("button", name="Done").click(); po.wait_for_timeout(300)

    # layout board and preview
    po.get_by_role("tab", name="Layout").click(); po.get_by_role("button", name="Organizer: tools menu").click(); po.wait_for_timeout(600)
    po.locator(".col").nth(1).get_by_label("Show this group as").select_option("tab")
    po.locator(".col").nth(2).get_by_label("Show this group as").select_option("accordion"); po.wait_for_timeout(300)
    card = po.locator("[data-card]").first; bb = card.bounding_box(); col = po.locator(".col").nth(3).bounding_box()
    po.mouse.move(bb["x"] + 80, bb["y"] + 15); po.mouse.down(); po.mouse.move(bb["x"] + 120, bb["y"] + 40, steps=4); po.mouse.move(col["x"] + 100, col["y"] + 150, steps=8); po.mouse.up(); po.wait_for_timeout(400)
    po.locator(".col").first.get_by_role("button", name="+ Add an idea").click(); po.get_by_placeholder("Name the idea").fill("One tap reorder"); po.get_by_role("button", name="Add it").click(); po.wait_for_timeout(1200)
    bd = co.request.get(BASE + "/_rv/state").json()["boards"].get("owner__organizer-menu", {})
    step("The arrangement saves: a tab, an accordion, a moved card, an idea", [g["kind"] for g in bd.get("groups", [])][1:3] == ["tab", "accordion"] and len(bd.get("ideas", {})) == 1 and "organizer-organizer-tools" in bd["groups"][3]["cards"], str(bd)[:200])
    po.get_by_role("button", name="Preview", exact=True).click(); po.wait_for_timeout(400); po.screenshot(path=SHOTS + "/dr-preview.png")
    pv = po.evaluate("document.querySelector('#me-review').shadowRoot.querySelector('.pv').innerText")
    step("Preview shows it as a menu: tab bar, sections, the folded group, the idea", "Main" in pv and "Fans and smart tools" in pv and "One tap reorder" in pv and "New idea" in pv and "Planning" in pv, pv[:200])
    po.get_by_role("tab", name="Fans and smart tools").click(); po.wait_for_timeout(300)
    step("The tab opens its own page", "Morning recap" in po.evaluate("document.querySelector('#me-review').shadowRoot.querySelector('.pv').innerText"))

    # the reviewer sees the owner's layout, not the owner's decisions
    pr.reload(); pr.wait_for_timeout(5000)
    txt = pr.evaluate("JSON.stringify(Object.keys(JSON.parse(localStorage.getItem('me-review-data')).boards))")
    step("The reviewer's copy has the owner's arrangement to look at", "owner__organizer-menu" in txt, txt)

    # access off
    co.request.delete(BASE + "/_rv/people/navi-test")
    r = cr.request.get(BASE + "/_rv/state"); step("Turning off a passcode signs that person out", r.status == 401)
    step("Their review stays in the results", "navi-test" in co.request.get(BASE + "/_rv/state").json()["marks"])
    step("No page errors", not errors, errors[:3])
    b.close()
print(f"{sum(results)} of {len(results)} passed")
sys.exit(0 if all(results) else 1)
