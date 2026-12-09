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
    m = st["marks"].get("navi-test", {}).get("f", {})
    step("A grade and call made on a phone are kept as the phone review", m.get("organizer-dashboard--m", {}).get("g") == 2 and m.get("organizer-dashboard--m", {}).get("v") == "cut" and "organizer-dashboard" not in m, m)
    step("A reviewer is not sent anyone's written feedback, the owner's decisions or the people list", "pins" not in st and "decisions" not in st and "people" not in st and st.get("sent") == 2, str(st.get("sent")))
    fb = co.request.get(BASE + "/_rv/state").json()["pins"].get("navi-test", {}).get("list", [])
    step("The owner gets both: the feature feedback and the spot comment", len(fb) == 2 and fb[0]["fid"] == "organizer-dashboard" and not fb[0]["spot"] and fb[1]["spot"] and bool(fb[1]["label"]) and fb[0]["view"] == "m", str(fb)[:200])
    r = cr.request.delete(BASE + "/_rv/feedback/navi-test/" + fb[0]["id"]); step("A reviewer can't clear feedback", r.status == 403)

    # owner sees it, decides
    po.reload(); po.wait_for_timeout(5000)
    po.get_by_role("button", name="Open the review panel").click() if po.get_by_role("button", name="Open the review panel").count() else None
    po.get_by_role("tab", name="Team").click(); po.wait_for_timeout(500)
    team = po.evaluate("document.querySelector('#me-review').shadowRoot.textContent")
    step("The owner is told what is new: 2 comments and 1 grade from Navi", "New since you last cleared" in team and "2 comments, 1 grade or call" in team and "From Navi Test" in team, team[:300])
    po.get_by_role("button", name="See the new ones").click(); po.wait_for_timeout(500)
    rows = po.evaluate("[...document.querySelector('#me-review').shadowRoot.querySelectorAll('.rt tbody tr')].map(r => r.innerText).join('|')")
    step("The results can show only what is new", "Dashboard (Box Office home)" in rows and "New" in rows and po.locator(".rt tbody tr").count() <= 2, rows[:200])
    po.get_by_role("button", name="Done").click(); po.wait_for_timeout(300)
    po.get_by_role("button", name="Mark all read").click(); po.wait_for_timeout(2500)
    team = po.evaluate("document.querySelector('#me-review').shadowRoot.textContent")
    step("Mark all read clears it, and what was written stays in the feed", "New since you last cleared" not in team and "Too busy on my phone." in team, team[:200])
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

    # the phone version is its own review, seen from the owner's computer
    row = "document.querySelector('#me-review').shadowRoot.querySelector('.rt tbody tr').innerText"
    step("Desktop results don't count a grade given on a phone", "2.0" not in po.evaluate(row), po.evaluate(row)[:80])
    po.get_by_role("group", name="Which version").get_by_role("button", name="Phone").click(); po.wait_for_timeout(400)
    step("Phone results show it", "2.0" in po.evaluate(row), po.evaluate(row)[:80])
    sel = po.get_by_label("Your decision on Dashboard (Box Office home)")
    step("The phone decision starts as the desktop one", sel.input_value() == "improve")
    sel.select_option("cut"); po.wait_for_timeout(1200)
    dd = co.request.get(BASE + "/_rv/state").json()["decisions"]
    step("Changing it for the phone leaves the desktop decision alone", dd.get("organizer-dashboard--m", {}).get("d") == "cut" and dd.get("organizer-dashboard", {}).get("d") == "improve", str(dd)[:200])
    po.get_by_role("button", name="Done").click(); po.wait_for_timeout(7000)
    FR = "document.querySelector('#me-review').shadowRoot.querySelector('iframe.pf')"
    w = po.evaluate("(() => { const f = " + FR + "; return f ? [f.contentWindow.innerWidth, f.contentWindow.__tkzPath || '', getComputedStyle(document.getElementById('root')).display] : null })()")
    step("On a computer the phone version opens in a phone sized frame", bool(w) and w[0] == 390 and w[1].startswith("/dashboard") and w[2] == "none", str(w))
    po.screenshot(path=SHOTS + "/dr-phoneframe.png")
    po.get_by_role("tab", name="This screen").click(); po.wait_for_timeout(300)
    po.get_by_role("button", name="Tap something to comment").click(); po.wait_for_timeout(300)
    box = po.evaluate("(() => { const r = " + FR + ".getBoundingClientRect(); return [r.left, r.top] })()")
    po.mouse.click(box[0] + 190, box[1] + 175); po.wait_for_timeout(400)
    po.get_by_label("Your comment").fill("Phone header is tight."); po.get_by_role("button", name="Send", exact=True).click(); po.wait_for_timeout(2500)
    fbo = co.request.get(BASE + "/_rv/state").json()["pins"].get("owner", {}).get("list", [])
    step("A comment made inside the phone frame is kept as a phone comment on that spot", len(fbo) == 1 and fbo[0]["view"] == "m" and fbo[0]["spot"] and bool(fbo[0]["label"]), str(fbo)[:200])
    po.screenshot(path=SHOTS + "/dr-phoneframe2.png")
    po.get_by_role("group", name="Which version").get_by_role("button", name="Desktop").click(); po.wait_for_timeout(1500)
    step("Back on Desktop the frame is gone and the dashboards are back", po.evaluate("!" + FR + " && getComputedStyle(document.getElementById('root')).display !== 'none'"))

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

    # the phone layout follows the desktop one until it is changed
    po.get_by_role("group", name="Which version").get_by_role("button", name="Phone").click(); po.wait_for_timeout(400)
    pv = po.evaluate("document.querySelector('#me-review').shadowRoot.querySelector('.pv').innerText")
    step("The phone layout starts as the desktop arrangement", "One tap reorder" in pv and "PHONE" in pv.upper(), pv[:120])
    po.get_by_role("button", name="Arrange", exact=True).click(); po.wait_for_timeout(300)
    po.locator(".col").nth(1).get_by_label("Show this group as").select_option("accordion"); po.wait_for_timeout(600)
    first = po.locator(".col").first.locator("[data-card]").first; cid = first.get_attribute("data-card")
    first.get_by_role("button").last.click(); po.get_by_role("button", name="Move to another group…").click(); po.wait_for_timeout(200)
    po.locator(".menu button").nth(1).click(); po.wait_for_timeout(1500)
    bs = co.request.get(BASE + "/_rv/state").json()["boards"]
    gm = bs.get("owner__organizer-menu--m", {}).get("groups", [{}, {}, {}])
    step("A card moves to another group from its menu, no dragging", cid not in gm[0].get("cards", []) and gm[2].get("cards", [None])[-1] == cid, str([cid, gm[2].get("cards")])[:200])
    kinds = lambda k: [g["kind"] for g in bs.get(k, {}).get("groups", [])][1:3]
    step("Changing the phone layout keeps the desktop one as it was", kinds("owner__organizer-menu--m") == ["accordion", "accordion"] and kinds("owner__organizer-menu") == ["tab", "accordion"], str([kinds("owner__organizer-menu--m"), kinds("owner__organizer-menu")]))
    po.screenshot(path=SHOTS + "/dr-phoneboard.png")

    # a reviewer is sent their own review only: nobody else's grades, calls, layouts or names
    code2 = co.request.post(BASE + "/_rv/people", data={"name": "Kamm Test", "dash": "venue"}).json()["code"]
    ck = b.new_context(viewport={"width": 1280, "height": 800}); pk = sign_in(ck, code2)
    pk.get_by_role("button", name="Start reviewing").click(); pk.wait_for_timeout(2500)
    sk = ck.request.get(BASE + "/_rv/state").json()
    step("A reviewer is sent nobody else's grades, calls, layouts or names", list(sk["marks"]) in ([], ["kamm-test"]) and not sk["boards"] and not sk["screens"] and sorted(sk["reviewers"]) == ["kamm-test", "owner"] and "pins" not in sk, str({k: list(sk[k]) for k in ("marks", "boards", "screens", "reviewers")}))
    step("A reviewer has no Team tab and no results table", pk.get_by_role("tab", name="Team").count() == 0 and pk.get_by_role("tab", name="Layout").count() == 1)
    so = co.request.get(BASE + "/_rv/state").json()
    step("The owner is sent everyone's", "navi-test" in so["marks"] and "owner__organizer-menu" in so["boards"] and "navi-test" in so["pins"] and "kamm-test" in so["reviewers"])
    # the guided start: one feature of their own dashboard at a time
    gtxt = lambda: pk.evaluate("document.querySelector('#me-review').shadowRoot.textContent")
    step("A first visit opens the guide on their own dashboard", pk.get_by_role("tab", name="Guide").get_attribute("aria-selected") == "true" and "Feature 1 of 67" in gtxt() and "0 of 67 done" in gtxt(), gtxt()[:200])
    pk.get_by_role("group", name="Grade from 1 to 5").get_by_role("button", name="4").click(); pk.wait_for_timeout(500)
    step("Grading does not jump ahead on its own", "Feature 1 of 67" in gtxt() and "1 of 67 done" in gtxt())
    pk.locator("textarea").first.fill("Guide note from Kamm."); pk.get_by_role("button", name="Next", exact=True).click(); pk.wait_for_timeout(2500)
    kp = co.request.get(BASE + "/_rv/state").json()["pins"].get("kamm-test", {}).get("list", [])
    step("Next sends what they typed and moves to the next feature", "Feature 2 of 67" in gtxt() and pk.evaluate("window.__tkzPath") != "/dashboard/promoter" and len(kp) == 1 and kp[0]["text"] == "Guide note from Kamm." and bool(kp[0]["fid"]), str(kp)[:160])
    pk.screenshot(path=SHOTS + "/dr-guide.png")
    step("The storefront editor is not part of this site", not pk.evaluate("window.__REVIEW_DATA.features.some(f => /storefront/i.test(f.title + f.page))"))
    co.request.delete(BASE + "/_rv/people/kamm-test?wipe=1")

    # moving whole sections on the live screen, and only the dashboards are here
    SR = "document.querySelector('#me-review').shadowRoot"
    LEFT = """(lab)=>{let out=null;const walk=(R)=>{R.querySelectorAll('h1,h2,h3,h4,b').forEach(h=>{if(out===null&&h.textContent.replace(/\\s+/g,' ').trim().startsWith(lab)){let c=h;for(let i=0;i<6&&c;i++){const r=c.getBoundingClientRect();if(r.width>250&&r.height>150){out=Math.round(r.left);break}c=c.parentElement}}});R.querySelectorAll('*').forEach(e=>{if(e.shadowRoot&&e.id!=='me-review')walk(e.shadowRoot)})};walk(document.getElementById('root'));return out}"""
    ca = b.new_context(viewport={"width": 1440, "height": 900}); pa = sign_in(ca, OWNER)
    pa.get_by_role("button", name="Start reviewing").click(); pa.wait_for_timeout(2500)
    step("The public site's top bar is not shown", pa.evaluate("(()=>{const h=document.querySelector('#root header.sb2');return !h||getComputedStyle(h).display==='none'})()"))
    pa.get_by_role("button", name="Close the review panel").click(); pa.wait_for_timeout(300)
    before = [pa.evaluate(LEFT, "Recent buyers"), pa.evaluate(LEFT, "Next payout")]
    pa.get_by_role("button", name="Move the sections of this screen around").click(); pa.wait_for_timeout(800)
    step("Every section of the home screen gets a tag to move it by", pa.evaluate(SR + ".querySelectorAll('.ah').length") >= 6)
    src = pa.evaluate("(()=>{const h=[..." + SR + ".querySelectorAll('.ah')].find(e=>e.textContent.includes('Next payout'));const r=h.getBoundingClientRect();return [r.left+20,r.top+12]})()")
    tg = pa.evaluate("(()=>{const h=[..." + SR + ".querySelectorAll('.ah')].find(e=>e.textContent.includes('Recent buyers'));const r=h.getBoundingClientRect();return [r.left+60,r.top+140]})()")
    pa.mouse.move(src[0], src[1]); pa.mouse.down(); pa.mouse.move(src[0] - 40, src[1] + 30, steps=4); pa.mouse.move(tg[0], tg[1], steps=10); pa.wait_for_timeout(200); pa.mouse.up(); pa.wait_for_timeout(1500)
    after = [pa.evaluate(LEFT, "Recent buyers"), pa.evaluate(LEFT, "Next payout")]
    step("Dragging a section moves it on the page", before[0] < before[1] and after[1] < after[0], str([before, after]))
    pa.screenshot(path=SHOTS + "/dr-arrange.png")
    pa.get_by_role("button", name="Done").click(); pa.wait_for_timeout(400)
    sc = co.request.get(BASE + "/_rv/state").json()["screens"].get("owner", {})
    step("The new order is saved for that screen, desktop version", sc.get("d", {}).get("/dashboard/promoter", {}).get("g0", {}).get("o", [])[:3] == [0, 2, 1] and not sc.get("m"), str(sc)[:200])
    pa.reload(); pa.wait_for_timeout(5000)
    step("It is still that way after a reload", pa.evaluate(LEFT, "Next payout") < pa.evaluate(LEFT, "Recent buyers"))
    pa.evaluate("window.__tkzNavigate('/events/rnb-only-atl')"); pa.wait_for_timeout(1500)
    pa.evaluate("window.__tkzNavigate('/organizer/storefront')"); pa.wait_for_timeout(1500)
    step("The storefront editor's page sends you back too", pa.evaluate("window.__tkzPath") == "/dashboard/promoter")
    step("A page from the public site sends you back to the dashboards", pa.evaluate("window.__tkzPath") == "/dashboard/promoter" and "only has the dashboards" in pa.evaluate(SR + ".textContent"))
    pa.get_by_role("button", name="Open the review panel").click(); pa.wait_for_timeout(400)
    pa.get_by_role("button", name="Sign out", exact=True).click(); pa.wait_for_selector("#c", timeout=15000)
    step("Sign out goes back to the sign in page, and the session is over", pa.inner_text("#b") == "Sign in" and ca.request.get(BASE + "/_rv/state").status == 401)
    pr.reload(); pr.wait_for_timeout(5000)
    if pr.get_by_role("button", name="Close the review panel").count(): pr.get_by_role("button", name="Close the review panel").click(); pr.wait_for_timeout(300)
    pr.get_by_role("button", name="Move the sections of this screen around").click(); pr.wait_for_timeout(900)
    n = pr.evaluate(SR + ".querySelectorAll('.ah').length")
    pr.evaluate(SR + ".querySelectorAll('.ah')[2].querySelectorAll('button')[0].click()"); pr.wait_for_timeout(1500)
    scn = co.request.get(BASE + "/_rv/state").json()["screens"].get("navi-test", {})
    step("On a phone the sections move with their arrows, saved as the phone version", n >= 5 and bool(scn.get("m", {}).get("/dashboard/promoter")) and not scn.get("d"), str([n, scn])[:200])
    pr.screenshot(path=SHOTS + "/dr-arrange-phone.png")

    # a passcode made ahead of time: the first person to use it names themselves, and it is theirs from then on
    cs = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); ps = sign_in(cs, "seat-test-2345")
    ps.wait_for_selector("text=Welcome", timeout=30000)
    ps.get_by_role("button", name="Start reviewing").click(); ps.wait_for_timeout(400)
    step("A passcode made ahead of time asks for the person's name first", ps.get_by_label("Your name").count() == 1)
    ps.get_by_label("Your name").fill("Mya Test"); ps.get_by_role("button", name="Start reviewing").click(); ps.wait_for_timeout(2500)
    ppl = co.request.get(BASE + "/_rv/state").json()["people"]
    step("The owner sees them by name under People", ppl.get("seat-test01", {}).get("name") == "Mya Test" and "code" not in str(ppl.get("seat-test01")) , str(ppl.get("seat-test01"))[:160])
    r = b.new_context().request.post(BASE + "/_rv/login", data={"code": "SEAT-TEST-2345"}); step("The same passcode signs that person back in", r.status == 200)
    co.request.delete(BASE + "/_rv/people/seat-test01?wipe=1")
    r = b.new_context().request.post(BASE + "/_rv/login", data={"code": "SEAT-TEST-2345"}); step("Once removed, that passcode can't be used again", r.status == 401)

    cz = b.new_context(); r = cz.request.post(BASE + "/_rv/login", data={"code": "seat-name-2345"})
    me2 = cz.request.get(BASE + "/_rv/state").json()["me"]
    step("A passcode made for a named person signs them in under that name", r.status == 200 and me2["name"] == "AZ" and me2["key"] == "seat-test02", str(me2))

    # access off
    co.request.delete(BASE + "/_rv/people/navi-test")
    r = cr.request.get(BASE + "/_rv/state"); step("Turning off a passcode signs that person out", r.status == 401)
    step("Their review stays in the results", "navi-test" in co.request.get(BASE + "/_rv/state").json()["marks"])

    # the sealed export: anyone can fetch it, only the private key opens it
    sys.path.insert(0, "tools"); from open_export import open_sealed
    cx = b.new_context(); r = cx.request.get(BASE + "/_rv/export"); sealed = r.text()
    step("The export comes back as one locked block, with nothing readable in it", r.status == 200 and "navi" not in sealed.lower() and "{" not in sealed, sealed[:80])
    doc = open_sealed(open("/tmp/dr-export.key").read(), sealed); flat = __import__("json").dumps(doc)
    step("With the private key it opens to everyone's review", "navi-test" in doc["marks"] and "navi-test" in doc["people"] and "navi-test" in doc["pins"] and bool(doc["boards"]), str({k: list(doc[k]) for k in ("people", "marks", "pins", "boards")})[:300])
    step("No passcode or passcode fingerprint is in the export", '"code"' not in flat and OWNER not in flat and "SEATTEST" not in flat)
    other = __import__("subprocess").run([sys.executable, "tools/export_key.py", "/tmp/dr-other.key"], capture_output=True); bad = False
    try: open_sealed(open("/tmp/dr-other.key").read(), sealed)
    except Exception: bad = True
    __import__("os").remove("/tmp/dr-other.key")
    step("Another key can't open it", bad)
    step("No page errors", not errors, errors[:3])
    b.close()
print(f"{sum(results)} of {len(results)} passed")
sys.exit(0 if all(results) else 1)
