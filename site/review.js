/* Dashboard Review: the team review layer.
   Sits on top of the clickable dashboards. Each person grades features, comments on a feature or on a spot of
   the screen, and arranges each dashboard's features on a board with a preview. The owner sees the results and
   makes the final call per feature. Everything saves to the site; this device keeps a safety copy.
   There are two versions of every dashboard, Desktop and Phone. Grades, calls, decisions and layouts are kept for
   each. The phone version starts as a copy of the desktop one and keeps its own once somebody changes it. */
(function () {
  "use strict";
  var DATA = window.__REVIEW_DATA || { features: [], boards: [], dash: [] };
  var F = DATA.features, FB = {}, DASH = {}, BOARD = {};
  F.forEach(function (f) { FB[f.id] = f; f._rx = f.rx ? new RegExp(f.rx) : null; });
  DATA.dash.forEach(function (d) { DASH[d.id] = d; });
  DATA.boards.forEach(function (b) { BOARD[b.id] = b; });
  var VERDICT = [["keep", "Keep"], ["improve", "Improve"], ["combine", "Combine"], ["cut", "Cut"]];
  var VNAME = { keep: "Keep", improve: "Improve", combine: "Combine", cut: "Cut" };
  var KINDS = [["section", "Section"], ["tab", "Tab"], ["accordion", "Accordion"]];

  // ---------- this site is only the dashboards: the public site's header and pages are left out ----------
  var ALLOW = {};
  F.forEach(function (f) { var seg = String(f.open || f.page || "").split("/")[1]; if (seg && seg !== "events") ALLOW[seg] = 1; });
  function onSite(p) { p = String(p || ""); if (/^\/organizer\/storefront/.test(p)) return false; if (ALLOW[p.split("/")[1] || ""]) return true; for (var i = 0; i < F.length; i++) if (F[i]._rx && F[i]._rx.test(p)) return true; return false; }
  (function () {
    var st = document.createElement("style"), last = "";
    st.textContent = "#root header.sb2{display:none!important}html.me-rv-away #root{visibility:hidden}";
    document.head.appendChild(st);
    function check(p) {
      if (!p) return;
      if (onSite(p)) { last = p; document.documentElement.classList.remove("me-rv-away"); return; }
      document.documentElement.classList.add("me-rv-away");
      var home = last || (window.__tkzRole && window.__tkzRole() === "promoter" ? "/dashboard/creator" : "/dashboard/promoter");
      setTimeout(function () {
        if (window.__tkzNavigate) window.__tkzNavigate(home);
        try { var say = window.__rvToast || (window.parent !== window && window.parent.__rvToast); if (say) say("That page is part of the public site. This site only has the dashboards."); } catch (e) { /* no panel to say it in */ }
      }, 0);
    }
    window.addEventListener("tkz-route", function (e) { check(e.detail || ""); });
    check(window.__tkzPath || "");
  })();

  var EMBED = false;
  try { EMBED = window.parent !== window && !!window.parent.__RV_HOST; } catch (e) { /* somebody else's frame */ }
  if (EMBED) return;          // inside the phone frame the dashboards run alone; the panel outside drives them
  window.__RV_HOST = true;

  // ---------- small helpers ----------
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } }
  function ssGet(k) { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); }
  function ago(t) { if (!t) return ""; var m = Math.round((Date.now() - t) / 60000); if (m < 1) return "just now"; if (m < 60) return m + "m ago"; var hh = Math.round(m / 60); if (hh < 24) return hh + "h ago"; return Math.round(hh / 24) + "d ago"; }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else if (k === "value") e.value = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  // ---------- state ----------
  var ui = ssGet("me-review-ui") || {};
  var S = {
    who: lsGet("me-review-who"), open: !!ui.open, tab: ui.tab || "page", path: window.__tkzPath || "",
    q: "", fdash: ui.fdash || "mine", todo: false, sort: "low",
    gd: { dash: (ui.gd && ui.gd.dash) || "", id: (ui.gd && ui.gd.id) || "", end: false }, drafts: {},
    mode: "connecting", note: "", durable: true,
    data: { reviewers: {}, marks: {}, pins: {}, boards: {}, screens: {}, decisions: {}, people: {} },
    board: { open: !!ui.board, id: ui.boardId || "organizer-menu", whose: "", preview: !!ui.preview, ptab: 0, acc: {} },
    results: { open: !!ui.results, dash: "all", show: "", q: "", sort: "low" },
    pick: false, compose: null, expand: {}, signin: false, newCode: null,
    view: ui.view === "m" ? "m" : "d",
  };
  // Which version is being reviewed. A phone always reviews the phone version of the live dashboards;
  // the results and the layout board can show either one anywhere.
  var VS = "--m", VNAMES = { d: "Desktop", m: "Phone" };
  function narrow() { return window.innerWidth < 720; }
  if (narrow()) S.view = "m";
  function view() { return narrow() && !(S.results.open || S.board.open) ? "m" : S.view; }
  function vk(id, v) { return (v || view()) === "m" ? id + VS : id; }
  var cache = lsGet("me-review-data");
  if (cache && cache.marks) { S.data.marks = cache.marks || {}; S.data.boards = cache.boards || {}; S.data.screens = cache.screens || {}; S.data.reviewers = cache.reviewers || {}; }
  function saveUi() { ssSet("me-review-ui", { open: S.open, tab: S.tab, fdash: S.fdash, board: S.board.open, boardId: S.board.id, preview: S.board.preview, results: S.results.open, view: S.view, gd: { dash: S.gd.dash, id: S.gd.id } }); }
  function me() { return S.who ? S.who.key : ""; }

  // ---------- saving: the site keeps everyone's work, this device keeps a safety copy ----------
  var API = "/_rv", rvFetch = window.__rvFetch || window.fetch.bind(window);
  var dirty = {}, inflight = {}, timers = {}, etag = "", loaded = false, failing = 0;
  var OFFLINE = "Can't reach the site right now. Your work is kept on this device and sends when it's back.";
  function docData(path) { var p = path.split("/"); return S.data[p[0]][p[1]]; }
  function mirror() { lsSet("me-review-data", { marks: S.data.marks, boards: S.data.boards, screens: S.data.screens, reviewers: S.data.reviewers }); }
  function call(method, path, body) {
    return rvFetch(API + path, { method: method, credentials: "same-origin", headers: body !== undefined ? { "Content-Type": "application/json" } : {}, body: body !== undefined ? JSON.stringify(body) : undefined }).then(function (r) {
      if (r.status === 401) { location.reload(); throw { code: "signedout" }; }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw { code: r.status, message: j.error || "That didn't save." }; return j; });
    }, function () { throw { code: "network", message: OFFLINE }; });
  }
  function setMode(m, note) { note = note || ""; if (S.mode === m && S.note === note) return; S.mode = m; S.note = note; render(); }
  function pump(path) {
    if (!loaded || inflight[path]) return;
    var p = path.split("/"), coll = p[0], body = docData(path), req;
    if (coll === "marks") req = call("PUT", "/marks", body || { t: Date.now(), f: {} });
    else if (coll === "screens") req = call("PUT", "/screens", body || { t: Date.now(), d: {}, m: {} });
    else if (coll === "boards") req = body ? call("PUT", "/boards/" + p[1].split("__")[1], body) : call("DELETE", "/boards/" + p[1].split("__")[1]);
    else return;
    inflight[path] = true; dirty[path] = false;
    req.then(function () {
      inflight[path] = false; failing = 0; etag = "";
      if (dirty[path]) pump(path); else if (!Object.keys(dirty).some(function (k) { return dirty[k]; })) setMode("shared");
    }, function (err) {
      inflight[path] = false;
      if (err.code === "signedout") return;
      dirty[path] = true; failing++;
      setMode("local", err.message);
      setTimeout(function () { if (dirty[path]) pump(path); }, Math.min(30000, 3000 * failing));
    });
  }
  function save(path) { dirty[path] = true; mirror(); pump(path); }
  function saveSoon(path) { dirty[path] = true; clearTimeout(timers[path]); timers[path] = setTimeout(function () { mirror(); pump(path); }, 700); }
  function mineDoc(coll, id) { var k = me(); return !!k && (id === k || id.indexOf(k + "__") === 0); }
  function apply(st) {
    var first = !loaded; loaded = true;
    S.who = st.me; lsSet("me-review-who", st.me);
    S.data.reviewers = st.reviewers || {}; S.data.decisions = st.decisions || {}; S.data.people = st.people || {}; S.durable = st.durable !== false;
    S.data.pins = st.pins || {}; S.sent = st.sent || 0; S.seen = (st.me && st.me.seen) || 0; if (st.idle) idleLimit = st.idle;
    ["marks", "boards", "screens"].forEach(function (coll) {
      var next = {}, cur = S.data[coll] || {}, srv = st[coll] || {};
      Object.keys(srv).forEach(function (id) {
        var path = coll + "/" + id, body = srv[id];
        if (mineDoc(coll, id)) {
          if (dirty[path] || inflight[path]) { if (cur[id]) next[id] = cur[id]; return; }                           // my unsent change (or removal) stands
          if (cur[id] && (cur[id].t || 0) > (body.t || 0)) { next[id] = cur[id]; dirty[path] = true; return; }      // newer on this device: send it
        }
        next[id] = body;
      });
      Object.keys(cur).forEach(function (id) { if (mineDoc(coll, id) && !(id in srv) && !(id in next)) { next[id] = cur[id]; dirty[coll + "/" + id] = true; } });   // never reached the site: send it
      S.data[coll] = next;
    });
    mirror();
    var waiting = Object.keys(dirty).filter(function (k) { return dirty[k]; });
    if (!waiting.length) { S.mode = "shared"; S.note = ""; }
    waiting.forEach(pump);
    if ((first && lsGet("me-review-welcomed") !== S.who.key) || (S.who.seat && !S.who.name && !S.signin)) { S.signin = "welcome"; S.open = true; }   // a passcode made ahead of time asks who is using it
    render();
  }
  function load() {
    var hd = etag ? { "If-None-Match": etag } : {};
    if (Date.now() - lastInput < 30000) hd["X-Active"] = "1";       // they touched the screen since the last check, so they stay signed in
    return rvFetch(API + "/state", { credentials: "same-origin", headers: hd }).then(function (r) {
      if (r.status === 401) { location.reload(); return null; }
      if (r.status === 304) { if (S.mode === "connecting") setMode("shared"); return null; }
      if (!r.ok) throw new Error("state");
      etag = r.headers.get("ETag") || "";
      return r.json().then(apply);
    }).catch(function () { if (S.mode !== "local") setMode("local", OFFLINE); });
  }
  function refresh() { etag = ""; return load(); }

  // ---------- signed out after ten quiet minutes ----------
  var lastInput = Date.now(), idleWarned = false, idleLimit = 600;
  function touched() { lastInput = Date.now(); idleWarned = false; }
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (ev) { window.addEventListener(ev, touched, { capture: true, passive: true }); });
  function signOut(why) {
    try { sessionStorage.removeItem("me-review-ui"); } catch (e) { /* nothing kept */ }
    var done = function () { location.replace(location.pathname + (why ? "?" + why : "")); };
    call("POST", "/logout").then(done, done);
  }
  function idleCheck() {
    if (!S.who) return;
    var quiet = (Date.now() - lastInput) / 1000;
    if (quiet >= idleLimit) { signOut("idle"); return; }
    if (quiet >= idleLimit - 60 && !idleWarned) { idleWarned = true; toast("Still there? You'll be signed out in a minute."); }
  }
  setInterval(idleCheck, 5000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) idleCheck(); });

  // ---------- reading and changing the review ----------
  function myMarks() { var k = me(); if (!S.data.marks[k]) S.data.marks[k] = { t: 0, f: {} }; return S.data.marks[k]; }
  function mark(fid, key, v) { var m = S.data.marks[key || me()], f = (m && m.f) || {}; return ((v || view()) === "m" && f[fid + VS]) || f[fid] || {}; }
  function ownPhone(fid) { var m = S.data.marks[me()]; return !!(m && m.f && m.f[fid + VS]); }
  function setMark(fid, patch, soon) {
    if (!me()) return;
    var d = myMarks(), id = vk(fid), cur = d.f[id] || (id !== fid && d.f[fid] ? clone(d.f[fid]) : {}), k;   // the phone starts from the desktop review
    for (k in patch) { if (patch[k] == null || patch[k] === "") delete cur[k]; else cur[k] = patch[k]; }
    cur.t = Date.now();
    if (!cur.g && !cur.v) delete d.f[id]; else d.f[id] = cur;
    d.t = Date.now();
    (soon ? saveSoon : save)("marks/" + me());
  }
  function reviewed(key) { return F.filter(function (f) { var m = mark(f.id, key); return m.g || m.v; }).length; }
  function others(fid) {
    return Object.keys(S.data.marks).filter(function (k) { return k !== me(); }).map(function (k) { var m = mark(fid, k); return (m.g || m.v) ? { key: k, name: nameOf(k), m: m } : null; }).filter(Boolean);
  }
  function nameOf(k) { var r = S.data.reviewers[k]; return (r && r.name) || k; }
  function tally(fid) {
    var out = { n: 0, sum: 0, keep: 0, improve: 0, combine: 0, cut: 0, notes: 0 };
    Object.keys(S.data.marks).forEach(function (k) { var m = mark(fid, k); if (m.g) { out.n++; out.sum += m.g; } if (m.v) out[m.v]++; });
    out.notes = feedbackFor(fid).length;
    out.avg = out.n ? out.sum / out.n : 0;
    return out;
  }
  // Written feedback goes to the owner and does not stay on the writer's screen. Only the owner is sent it back.
  function ownerName() { return (S.data.reviewers.owner || {}).name || "the owner"; }
  function allFeedback() {
    var out = [];
    Object.keys(S.data.pins).forEach(function (k) { ((S.data.pins[k] || {}).list || []).forEach(function (p) { out.push({ key: k, p: p }); }); });
    return out.sort(function (a, b) { return (b.p.t || 0) - (a.p.t || 0); });
  }
  function feedbackFor(fid) { return allFeedback().filter(function (x) { return x.p.fid === fid; }); }
  function pinsFor(path) { return allFeedback().filter(function (x) { return x.p.spot && x.p.path === path && (x.p.view || "d") === view(); }).reverse(); }
  function sendFeedback(item, done) {
    item.view = view();
    call("POST", "/feedback", item).then(function () { S.sent = (S.sent || 0) + 1; toast("Sent to " + ownerName() + ". Thanks."); if (S.who.owner) refresh(); if (done) done(true); },
      function (e) { if (e.code !== "signedout") toast(e.code === "network" ? "Couldn't send. Check your connection and try again." : (e.message || "Couldn't send. Try again.")); if (done) done(false); });
  }
  // What came in since the owner last cleared it: comments, grades and calls, layouts. Nothing here is the owner's own.
  function isNew(t) { return !!(S.who && S.who.owner) && (t || 0) > (S.seen || 0); }
  function fresh() {
    var out = { comments: 0, grades: 0, layouts: 0, people: {}, fids: {}, n: 0 };
    if (!S.who || !S.who.owner) return out;
    allFeedback().forEach(function (x) { if (x.key !== me() && isNew(x.p.t)) { out.comments++; out.people[x.key] = 1; if (x.p.fid) out.fids[x.p.fid] = 1; } });
    Object.keys(S.data.marks).forEach(function (k) { if (k === me()) return; var f = (S.data.marks[k] || {}).f || {}; Object.keys(f).forEach(function (id) { if (isNew(f[id].s || f[id].t)) { out.grades++; out.people[k] = 1; out.fids[id.slice(-VS.length) === VS ? id.slice(0, -VS.length) : id] = 1; } }); });
    Object.keys(S.data.screens).forEach(function (k) { if (k !== me() && isNew((S.data.screens[k] || {}).s)) { out.layouts++; out.people[k] = 1; } });
    Object.keys(S.data.boards).forEach(function (k) { var p = bparts(k); if (p.who !== me() && isNew((S.data.boards[k] || {}).s || (S.data.boards[k] || {}).t)) { out.layouts++; out.people[p.who] = 1; } });
    out.n = out.comments + out.grades + out.layouts;
    return out;
  }
  function freshText(n) {
    var part = function (c, one, many) { return c ? c + " " + (c === 1 ? one : many) : ""; };
    return [part(n.comments, "comment", "comments"), part(n.grades, "grade or call", "grades and calls"), part(n.layouts, "layout", "layouts")].filter(Boolean).join(", ");
  }
  function clearFresh() { call("PUT", "/me", { seen: true }).then(function () { S.onlyNew = false; if (S.results.show === "new") S.results.show = ""; toast("Cleared. New things will show up here."); refresh(); }, function (e) { if (e.code !== "signedout") toast(e.message || "That didn't save."); }); }
  function dropFeedback(x) { call("DELETE", "/feedback/" + x.key + "/" + x.p.id).then(refresh, function (e) { toast(e.message || "That didn't work."); }); }
  function feedbackRow(x, showWhere) {
    var f = FB[x.p.fid];
    return h("div", { class: "pin", "data-pin": x.p.id }, [h("div", { class: "x" }, [
      h("div", { class: "row" }, [h("b", { text: nameOf(x.key) }), x.key !== me() && isNew(x.p.t) ? h("span", { class: "chip new", text: "New" }) : null, h("span", { class: "chip", text: VNAMES[x.p.view === "m" ? "m" : "d"] }), h("span", { class: "mut sm", text: ago(x.p.t) }), h("span", { class: "sp" }), h("button", { class: "ib", type: "button", title: "Clear this once you've read it", "aria-label": "Clear this comment", onclick: function () { dropFeedback(x); } }, ["×"])]),
      showWhere || x.p.spot ? h("div", { class: "on", text: (showWhere && f ? f.title : "") + (showWhere && f && x.p.spot ? " · " : "") + (x.p.spot ? "On: " + (x.p.label || "a spot on the screen") : "") }) : null,
      h("p", { text: x.p.text }),
      showWhere && f ? h("button", { class: "btn sm", type: "button", style: "margin-top:6px", onclick: function () { S.results.open = false; S.open = true; S.tab = "page"; saveUi(); goTo(f.open, f.dash); render(true); } }, ["Open it"]) : null,
    ])]);
  }
  function normPath(p) { return p === "/dashboard" ? "/dashboard/promoter" : p; }
  function pageFeature() { var p = normPath(S.path); for (var i = 0; i < F.length; i++) if (F[i]._rx && F[i]._rx.test(p)) return F[i]; return null; }
  function pageSections() { var p = normPath(S.path); return F.filter(function (f) { return f.section && f.page === p; }); }
  function goTo(path, dashId) {
    var d = DASH[dashId] || DASH.organizer, role = d.role;
    if (/^\/promoter/.test(path)) role = "promoter";
    var w = AW(), cur = w.__tkzRole ? w.__tkzRole() : role;
    saveUi();
    if (cur !== role && w.__tkzSwitch) w.__tkzSwitch(role, path);
    else if (w.__tkzNavigate) { w.__tkzNavigate(path); w.scrollTo(0, 0); }
  }

  // ---------- boards ----------
  function defaultBoard(bid) {
    var b = BOARD[bid];
    return { t: 0, groups: b.groups.map(function (g, i) { return { id: "g" + i, name: g.name, kind: g.kind || "section", cards: g.cards.slice() }; }), cut: [], merged: {}, ideas: {}, notes: {} };
  }
  function bparts(k) { var p = k.split("__"), b = p[1] || "", m = b.slice(-VS.length) === VS; return { who: p[0], bid: m ? b.slice(0, -VS.length) : b, v: m ? "m" : "d" }; }
  function rawBoard(key, bid, v) { var d = S.data.boards[key + "__" + vk(bid, v)]; return d && d.groups ? d : null; }
  function getBoard(key, bid) { return rawBoard(key, bid) || (view() === "m" ? rawBoard(key, bid, "d") : null); }   // the phone follows the desktop layout until it has its own
  function myBoard(bid, create) {
    var k = me() + "__" + vk(bid);
    if (!rawBoard(me(), bid)) { var base = getBoard(me(), bid); if (!create) return base || defaultBoard(bid); S.data.boards[k] = base ? clone(base) : defaultBoard(bid); }
    return S.data.boards[k];
  }
  function touchBoard(bid, soon) { var b = myBoard(bid, true); b.t = Date.now(); (soon ? saveSoon : save)("boards/" + me() + "__" + vk(bid)); }
  function arrangers(bid) { var seen = {}; Object.keys(S.data.boards).forEach(function (k) { var p = bparts(k); if (p.bid === bid && getBoard(p.who, bid)) seen[p.who] = 1; }); return Object.keys(seen); }
  function cardTitle(b, cid) { if (FB[cid]) return FB[cid].title; return (b.ideas && b.ideas[cid] && b.ideas[cid].title) || "Idea"; }
  function boardChanged(key, bid) { return !!getBoard(key, bid); }

  // ---------- the layer ----------
  var host = document.createElement("div");
  host.id = "me-review";
  host.style.cssText = "position:fixed;inset:0;z-index:2147483600;pointer-events:none";
  var root = host.attachShadow({ mode: "open" });
  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box}",
    ".w{--bg:#0F0F12;--bg2:#141417;--bg3:#1B1B1F;--sunk:#0E0E10;--line:rgba(255,255,255,.075);--line2:rgba(255,255,255,.13);--ink:#F3F2EF;--txt2:#B9B7B2;--mut:#8C8A85;--acc:#F26A1E;--accink:#1A0A02;--accsoft:rgba(242,106,30,.14);--accline:rgba(242,106,30,.5);--ok:#3DBE7C;--imp:#6E9BFF;--com:#A78BFA;--cut:#E5574B;--gold:#E8B34A;--mono:'Geist Mono',ui-monospace,'SF Mono',Menlo,monospace;font:500 13px/1.45 Geist,Inter,system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}",
    ".w button,.w input,.w textarea,.w select{font:inherit;color:inherit}",
    ".w button{cursor:pointer}",
    ".w :focus-visible{outline:2px solid var(--acc);outline-offset:2px}",
    ".launch{position:fixed;right:0;top:42%;pointer-events:auto;display:flex;align-items:center;gap:8px;padding:12px 12px 12px 14px;border:1px solid var(--line2);border-right:0;border-radius:10px 0 0 10px;background:var(--bg3);color:var(--ink);font-weight:600;font-size:12.5px;box-shadow:0 10px 30px rgba(0,0,0,.45);writing-mode:vertical-rl;letter-spacing:.01em}",
    ".launch.say{top:calc(42% + 150px);padding:12px}.launch.arr{top:calc(42% + 262px);padding:12px}",
    ".aw{position:fixed;overflow:hidden;pointer-events:none}.af{position:absolute;box-sizing:border-box;border:1.5px solid var(--accline);border-radius:18px;background:rgba(242,106,30,.04);pointer-events:none}.af.src{opacity:.45}.af.tgt{border-color:var(--acc);background:rgba(242,106,30,.14)}.af.l{border-left:7px solid var(--gold)}.af.r{border-right:7px solid var(--gold)}.af.t{border-top:7px solid var(--gold)}.af.b{border-bottom:7px solid var(--gold)}",
    ".ah{position:absolute;left:8px;pointer-events:auto;display:flex;align-items:center;gap:5px;max-width:calc(100% - 16px);background:var(--acc);color:var(--accink);border-radius:999px;padding:4px 5px 4px 10px;font-weight:700;font-size:12px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:0 6px 18px rgba(0,0,0,.45)}.ah span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ah button{all:unset;cursor:pointer;flex:none;width:26px;height:26px;border-radius:999px;background:rgba(26,10,2,.16);text-align:center;font-weight:800;font-size:14px}.ah button[disabled]{opacity:.3;cursor:default}",
    ".ag{position:fixed;pointer-events:none;background:var(--gold);color:#201400;font-weight:800;font-size:12px;padding:6px 11px;border-radius:999px;box-shadow:0 10px 26px rgba(0,0,0,.5);max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".abar{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 20px);background:var(--bg3);border:1px solid var(--line2);border-radius:12px;padding:9px 10px 9px 14px;box-shadow:0 14px 40px rgba(0,0,0,.6);font-size:12.5px}.abar span{min-width:0;flex:1}.abar .btn{flex:none;white-space:nowrap;width:auto}@media (max-width:719px){.abar{width:calc(100vw - 20px)}}",
    ".launch i.nw{background:var(--gold);color:#201400}.chip.new{background:var(--gold);color:#201400}.newbar{border-color:rgba(232,179,74,.5);background:rgba(232,179,74,.07)}",
    ".launch i{writing-mode:horizontal-tb;font-style:normal;background:var(--acc);color:var(--accink);border-radius:999px;padding:2px 7px;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}",
    ".drawer{position:fixed;top:0;right:0;bottom:0;width:min(408px,100vw);pointer-events:auto;display:flex;flex-direction:column;background:var(--bg);border-left:1px solid var(--line);box-shadow:-18px 0 50px rgba(0,0,0,.55)}",
    "@media (max-width:719px){.drawer{top:auto;left:0;width:100vw;height:72vh;border-left:0;border-top:1px solid var(--line);border-radius:16px 16px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}.launch{top:auto;bottom:calc(300px + env(safe-area-inset-bottom,0px))}.launch.arr{top:auto;bottom:calc(194px + env(safe-area-inset-bottom,0px))}.launch.say{top:auto;bottom:calc(84px + env(safe-area-inset-bottom,0px))}}",
    ".hd{display:flex;align-items:center;gap:10px;padding:12px 14px 10px;border-bottom:1px solid var(--line)}",
    ".hd .t{flex:1;min-width:0}.hd .t b{display:block;font-size:15px;font-weight:600;letter-spacing:-.01em}.hd .t span{display:block;color:var(--mut);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".ib{all:unset;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;color:var(--mut);cursor:pointer}.ib:hover{background:var(--bg3);color:var(--ink)}",
    ".who{all:unset;display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:8px;border:1px solid var(--line2);background:var(--bg3);font-weight:600;font-size:12px;max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}",
    ".dot{width:7px;height:7px;border-radius:50%;background:var(--mut);flex:none}.dot.ok{background:var(--ok)}.dot.warn{background:var(--gold)}",
    ".note{margin:0;padding:8px 14px;background:rgba(232,179,74,.08);color:var(--gold);font-size:12px;border-bottom:1px solid var(--line)}",
    ".tabs{display:flex;gap:2px;padding:8px 10px 0;border-bottom:1px solid var(--line);overflow-x:auto}.tabs button{white-space:nowrap!important}",
    ".pb{height:8px;border-radius:999px;background:var(--line);overflow:hidden;margin:8px 0 10px}.pb i{display:block;height:100%;background:var(--acc);border-radius:999px;transition:width .25s}.gdc{border-color:var(--line2)}.gdf{flex:none;display:flex;align-items:center;gap:10px;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line);background:var(--bg)}.gdf .btn{min-width:84px}.lnk.sm{font-size:12px}@media (max-width:719px){.drawer.gd{height:62vh}.drawer.gd .vbar{display:none}}",
    ".tabs button{all:unset;cursor:pointer;padding:9px 9px;color:var(--mut);font-weight:500;font-size:13px;border-bottom:2px solid transparent}.tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--acc)}",
    ".body{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}",
    ".card{background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:14px;box-shadow:0 1px 0 rgba(255,255,255,.03) inset}",
    ".eyebrow{margin:0 0 5px;color:var(--mut);font:600 10.5px/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase}",
    "h3{margin:0;font-size:17px;font-weight:600;line-height:1.22;letter-spacing:-.02em;text-wrap:balance}",
    "h4{margin:0 0 8px;font-size:14px;font-weight:600;color:var(--ink);letter-spacing:-.01em}",
    "p{margin:0}.desc{margin-top:6px;color:var(--txt2);font-size:13px}.path{margin-top:6px;color:var(--mut);font:500 11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}",
    ".lab{display:block;margin:14px 0 6px;color:var(--mut);font:600 10.5px/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase}",
    ".grade{display:flex;gap:6px}.grade button{all:unset;cursor:pointer;flex:1;text-align:center;padding:9px 0;border-radius:8px;background:var(--bg3);border:1px solid var(--line2);font-weight:600;font-variant-numeric:tabular-nums}.grade button[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:var(--accink)}",
    ".scale{display:flex;justify-content:space-between;margin-top:4px;color:var(--mut);font-size:10.5px}",
    ".ver{display:flex;gap:6px;flex-wrap:wrap}.ver button{all:unset;cursor:pointer;padding:7px 12px;border-radius:8px;border:1px solid var(--line2);background:var(--bg3);font-weight:600;font-size:12.5px}",
    ".ver button[data-v=keep][aria-pressed=true]{background:rgba(61,190,124,.14);border-color:var(--ok);color:var(--ok)}.ver button[data-v=improve][aria-pressed=true]{background:rgba(110,155,255,.14);border-color:var(--imp);color:var(--imp)}.ver button[data-v=combine][aria-pressed=true]{background:rgba(167,139,250,.14);border-color:var(--com);color:var(--com)}.ver button[data-v=cut][aria-pressed=true]{background:rgba(229,87,75,.14);border-color:var(--cut);color:var(--cut)}",
    "textarea,input[type=text],select{width:100%;background:var(--sunk);border:1px solid var(--line2);border-radius:10px;padding:9px 11px;color:var(--ink)}textarea::placeholder,input::placeholder{color:var(--mut)}textarea{min-height:74px;resize:vertical;line-height:1.4}select{appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--mut) 50%),linear-gradient(135deg,var(--mut) 50%,transparent 50%);background-position:calc(100% - 16px) 50%,calc(100% - 11px) 50%;background-size:5px 5px;background-repeat:no-repeat;padding-right:28px}",
    ".btn{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 13px;border-radius:8px;background:var(--bg3);border:1px solid var(--line2);font-weight:600;font-size:12.5px}.btn:hover{border-color:var(--line2)}.btn.pri{background:var(--acc);border-color:transparent;color:var(--accink);border-radius:10px}.btn.sm{padding:6px 9px;font-size:12px}.btn.dash{border-color:var(--accline);color:var(--acc);background:var(--accsoft)}.btn[disabled]{opacity:.5;cursor:default}",
    ".row{display:flex;align-items:center;gap:8px}.sp{flex:1}.mut{color:var(--mut)}.sm{font-size:12px}",
    ".peer{padding:8px 0;border-top:1px solid var(--line)}.peer:first-of-type{border-top:0}.peer b{font-weight:600}.peer p{color:var(--txt2);margin-top:2px;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600;background:var(--bg3);color:var(--mut)}.chip.keep{color:var(--ok);background:rgba(61,190,124,.14)}.chip.improve{color:var(--imp);background:rgba(110,155,255,.14)}.chip.combine{color:var(--com);background:rgba(167,139,250,.14)}.chip.cut{color:var(--cut);background:rgba(229,87,75,.14)}.chip.g{color:var(--accink);background:var(--acc)}",
    ".sec{border-top:1px solid var(--line)}.sec:first-of-type{border-top:0}.sec>button{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;width:100%;padding:10px 0}.sec>button b{flex:1;min-width:0;font-weight:600}.sec .in{padding:0 0 12px}",
    ".pin{display:flex;gap:9px;padding:9px 0;border-top:1px solid var(--line)}.pin:first-of-type{border-top:0}.num{flex:none;width:22px;height:22px;border-radius:50%;background:var(--gold);color:#201400;font-weight:800;font-size:11px;display:flex;align-items:center;justify-content:center}.pin .x{min-width:0;flex:1}.pin .on{color:var(--mut);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pin p{white-space:pre-wrap;overflow-wrap:anywhere}",
    ".flt{display:flex;gap:6px;flex-wrap:wrap}.flt button{all:unset;cursor:pointer;padding:5px 10px;border-radius:999px;border:1px solid var(--line);font-size:12px;font-weight:600;color:var(--mut)}.flt button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--bg)}",
    ".bar{height:6px;border-radius:999px;background:var(--bg3);overflow:hidden}.bar i{display:block;height:100%;background:var(--acc);border-radius:999px}",
    ".grp{margin:6px 0 0;color:var(--mut);font:600 10.5px/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase}",
    ".fr{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;width:100%;padding:9px 10px;border-radius:9px;border:1px solid transparent}.fr:hover{background:var(--bg2);border-color:var(--line)}.fr .tt{flex:1;min-width:0}.fr .tt b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fr .tt span{display:block;color:var(--mut);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fr.cur{border-color:var(--acc);background:rgba(242,106,30,.07)}",
    ".tr{border-top:1px solid var(--line);padding:9px 0}.tr:first-of-type{border-top:0}.tr>button{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;width:100%}.tr .tt{flex:1;min-width:0}.tr .tt b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tr .tt span{color:var(--mut);font-size:11.5px}.avg{font-weight:800;font-variant-numeric:tabular-nums;min-width:30px;text-align:right}",
    ".modal{position:fixed;inset:0;pointer-events:auto;background:rgba(4,6,10,.72);display:flex;align-items:center;justify-content:center;padding:16px}.modal .box{width:min(440px,100%);max-height:calc(100vh - 32px);overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:20px;box-shadow:0 30px 80px rgba(0,0,0,.6)}.modal h2{margin:0 0 6px;font-size:20px;font-weight:800;letter-spacing:-.01em}",
    ".names{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}",
    // spot comments
    ".catch{position:fixed;inset:0;pointer-events:auto;cursor:crosshair;background:rgba(242,106,30,.04)}.hint{position:fixed;left:50%;top:14px;transform:translateX(-50%);pointer-events:auto;background:var(--acc);color:var(--accink);font-weight:700;padding:8px 14px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.45);display:flex;gap:10px;align-items:center}.hint button{all:unset;cursor:pointer;text-decoration:underline}",
    ".ring{position:fixed;pointer-events:none;border:2px solid var(--gold);border-radius:8px;background:rgba(232,179,74,.08)}",
    ".mk{position:fixed;pointer-events:auto;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50% 50% 50% 4px;background:var(--gold);color:#201400;font-weight:800;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #201400;box-shadow:0 4px 12px rgba(0,0,0,.5);cursor:pointer}",
    ".pop{position:fixed;pointer-events:auto;width:min(300px,calc(100vw - 24px));background:var(--bg);border:1px solid var(--gold);border-radius:12px;padding:12px;box-shadow:0 20px 50px rgba(0,0,0,.6)}",
    // board
    ".board{position:fixed;inset:0;pointer-events:auto;background:var(--bg);display:flex;flex-direction:column}.bh{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid var(--line)}.bh h2{margin:0 6px 0 0;font-size:16px;font-weight:800}.bh select{width:auto;min-width:0;max-width:260px}.bhelp{padding:8px 16px;color:var(--mut);font-size:12px;border-bottom:1px solid var(--line)}",
    ".cols{flex:1;display:flex;gap:12px;align-items:flex-start;overflow:auto;padding:16px;overscroll-behavior:contain}",
    ".col{flex:none;width:262px;background:var(--bg2);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;max-height:100%}.col.over{border-color:var(--acc)}.col.bin{border-style:dashed;border-color:rgba(251,113,133,.5)}",
    ".ch{padding:10px 10px 6px}.ch input{font-weight:700;background:transparent;border-color:transparent;padding:5px 6px}.ch input:hover,.ch input:focus{border-color:var(--line);background:var(--bg)}.ch .cname{font-weight:700;padding:5px 6px}.cm{display:flex;gap:4px;align-items:center;margin-top:4px}.cm select{width:auto;padding:4px 24px 4px 8px;font-size:11.5px;border-radius:999px}.cm .ib{width:26px;height:26px}.cnt{margin-left:auto;color:var(--mut);font-size:11.5px;font-variant-numeric:tabular-nums}",
    ".cl{flex:1;overflow:auto;padding:4px 8px 8px;min-height:44px;display:flex;flex-direction:column;gap:6px}",
    ".bc{position:relative;display:flex;gap:6px;align-items:flex-start;background:var(--bg3);border:1px solid var(--line);border-radius:9px;padding:8px 6px 8px 4px;user-select:none;-webkit-user-select:none}.bc.drag{opacity:.35}.bc .gr{flex:none;width:18px;align-self:stretch;display:flex;align-items:center;justify-content:center;color:#5B667B;cursor:grab;touch-action:none}.bc .tx{flex:1;min-width:0}.bc .tx b{display:block;font-weight:600;font-size:12.5px;line-height:1.3}.bc .tx span{display:block;color:var(--mut);font-size:11px;margin-top:2px}.bc.idea{border-style:dashed;border-color:var(--acc)}.bc .mg{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px}.bc .mg button{all:unset;cursor:pointer;font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:999px;background:rgba(167,139,250,.14);color:var(--com)}",
    "@media (max-width:719px){.col{width:min(262px,82vw)}.bc .ib{width:34px;height:34px}.menu button{padding:12px 12px;font-size:14px}.bh{flex-wrap:wrap;row-gap:8px}}",
    ".bc .ib{width:24px;height:24px}.menu{position:fixed;pointer-events:auto;min-width:190px;max-width:280px;max-height:60vh;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:6px;box-shadow:0 18px 44px rgba(0,0,0,.6)}.menu button{all:unset;cursor:pointer;display:block;width:100%;padding:8px 10px;border-radius:7px;font-size:12.5px;box-sizing:border-box}.menu button:hover{background:var(--bg3)}.menu .mh{padding:6px 10px 4px;color:var(--mut);font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase}",
    ".ghost{position:fixed;pointer-events:none;width:246px;opacity:.95;transform:rotate(2deg);box-shadow:0 18px 40px rgba(0,0,0,.6);z-index:5}.ins{height:3px;border-radius:2px;background:var(--acc);margin:-2px 0}",
    ".addc{all:unset;cursor:pointer;margin:0 8px 8px;padding:7px;border-radius:8px;border:1px dashed var(--line);color:var(--mut);text-align:center;font-size:12px;font-weight:600}.addc:hover{color:var(--ink);border-color:var(--acc)}.addg{flex:none;width:200px;all:unset;cursor:pointer;padding:14px;border-radius:12px;border:1px dashed var(--line);color:var(--mut);font-weight:600;text-align:center;box-sizing:border-box}",
    ".seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}.seg button{all:unset;cursor:pointer;padding:7px 12px;font-size:12.5px;font-weight:600;color:var(--mut)}.seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}",
    ".pv{flex:1;overflow:auto;padding:22px 16px 48px;background:#0B0C10;overscroll-behavior:contain}.pvin{max-width:1040px;margin:0 auto}.pvh{margin-bottom:16px}.pvh h3{font-size:22px;letter-spacing:-.01em}.pvh p{color:var(--mut);margin-top:4px}",
    ".pvtabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:18px;overflow-x:auto}.pvtabs button{all:unset;cursor:pointer;padding:10px 14px;font-weight:600;color:var(--mut);border-bottom:2px solid transparent;white-space:nowrap}.pvtabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--pa)}",
    ".pvsec{margin-bottom:24px}.pvsec>h4{margin:0 0 10px;font-size:11.5px;color:var(--mut)}.pvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}.pvgrid.stack{grid-template-columns:1fr}",
    ".pvt{all:unset;box-sizing:border-box;display:block;background:#14161C;border:1px solid #23262F;border-radius:12px;padding:12px 14px;min-width:0}button.pvt{cursor:pointer}button.pvt:hover{border-color:var(--pa)}.pvt b{display:block;font-weight:600}.pvt span{display:block;color:var(--mut);font-size:12px;margin-top:3px}.pvt.idea{border-style:dashed;border-color:var(--pa)}.pvt .tag{display:inline-block;margin:0 0 6px;padding:1px 7px;border-radius:999px;background:var(--pa);color:#0B0C10;font-size:10.5px;font-weight:800}.pvt .nt{color:var(--gold)}.pvgrid.stack .pvt{padding:16px}",
    ".pvacc{border:1px solid #23262F;border-radius:12px;margin-bottom:10px;background:#101218}.pvacc>button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;width:100%;padding:13px 14px;font-weight:600}.pvacc>button i{font-style:normal;color:var(--mut);font-weight:500;font-size:12px}.pvacc .in{padding:0 12px 12px}.pvcut{margin-top:26px;color:var(--mut);font-size:12.5px}.pvempty{color:var(--mut);font-size:12.5px;padding:6px 2px}",
    ".res{position:fixed;inset:0;pointer-events:auto;background:var(--bg);display:flex;flex-direction:column}.res .bh select,.res .bh input{width:auto;min-width:0}.res .bh input{flex:1 1 140px;max-width:240px}.rtw{flex:1;overflow:auto;padding:0 16px 32px;overscroll-behavior:contain}",
    ".rt{border-collapse:collapse;width:100%;min-width:940px}.rt th{position:sticky;top:0;z-index:1;background:var(--bg);text-align:left;font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--mut);padding:12px 8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}.rt td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}.rt .n{text-align:right;font-variant-numeric:tabular-nums}.rt .ft{all:unset;cursor:pointer;display:block}.rt .ft b{display:block;font-weight:600}.rt .ft span{display:block;color:var(--mut);font-size:11.5px}.rt tr.x td{background:var(--bg2);padding:4px 12px 12px}.rt .big{font-weight:800;font-size:15px}",
    ".dec{display:flex;flex-direction:column;gap:6px;min-width:170px}.dec select{padding:7px 26px 7px 9px;font-weight:700}.dec select[data-d=keep]{border-color:var(--ok);color:var(--ok)}.dec select[data-d=improve]{border-color:var(--imp);color:var(--imp)}.dec select[data-d=combine]{border-color:var(--com);color:var(--com)}.dec select[data-d=cut]{border-color:var(--cut);color:var(--cut)}.dec select[data-d=later]{border-color:var(--gold);color:var(--gold)}.dec input{padding:7px 9px;font-size:12.5px}",
    ".code{font:800 26px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;margin:8px 0;user-select:all;-webkit-user-select:all}.warn{border-color:rgba(251,191,36,.5);background:rgba(232,179,74,.07)}",
    ".vbar{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--line)}.vbar .mut{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.seg.vs button{padding:5px 11px}.lnk{all:unset;cursor:pointer;color:var(--acc);text-decoration:underline}.pvin.ph{max-width:390px}",
    ".pfw{position:fixed;inset:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#07080B;padding:14px}.pfw.dock{right:408px}.pfb{box-sizing:content-box;width:390px;max-width:calc(100% - 20px);height:min(844px,calc(100vh - 84px));border:10px solid #1B1F2A;border-radius:40px;overflow:hidden;background:#0A0B0E;box-shadow:0 30px 80px rgba(0,0,0,.6)}.pf{display:block;width:100%;height:100%;border:0;background:#0A0B0E}.pfn{margin:0;color:var(--mut);font-size:12px}",
    ".toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none;background:var(--ink);color:var(--bg);font-weight:700;padding:9px 14px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.5)}",
  ].join("");
  root.appendChild(h("style", { text: CSS }));
  var W = h("div", { class: "w" });
  root.appendChild(W);
  var layer = { phone: h("div"), launch: h("div"), marks: h("div"), arr: h("div"), drawer: h("div"), over: h("div"), toast: h("div") };
  [layer.phone, layer.marks, layer.arr, layer.launch, layer.drawer, layer.over, layer.toast].forEach(function (n) { W.appendChild(n); });

  // The panel wears the dashboard's own colors. When somebody switches the dashboard to light, the panel follows.
  var THEME = [["--bg", "--side"], ["--bg2", "--panel"], ["--bg3", "--panel2"], ["--sunk", "--sunk"], ["--line", "--line"], ["--line2", "--line2"], ["--ink", "--t1"], ["--txt2", "--t2"], ["--mut", "--t3"],
    ["--acc", "--acc"], ["--accink", "--accInk"], ["--accsoft", "--accSoft"], ["--accline", "--accLine"], ["--ok", "--ok"], ["--gold", "--warn"], ["--cut", "--bad"], ["--imp", "--info"]];
  function syncTheme() {
    try {
      var base = document.getElementById("root"), src = null, all = base ? base.querySelectorAll("*") : [];
      for (var i = 0; i < all.length && !src; i++) if (all[i].shadowRoot) { var kids = all[i].shadowRoot.querySelectorAll("div,main,section"); for (var j = 0; j < kids.length && j < 12 && !src; j++) if (getComputedStyle(kids[j]).getPropertyValue("--panel").trim()) src = kids[j]; }
      if (!src) return;
      var cs = getComputedStyle(src);
      THEME.forEach(function (t) { var v = cs.getPropertyValue(t[1]).trim(); if (v && W.style.getPropertyValue(t[0]) !== v) W.style.setProperty(t[0], v); });
    } catch (e) { /* it keeps the colors it has */ }
  }

  // ---------- the phone version on a computer: the same dashboards in a phone sized frame ----------
  var frame = null, frameReady = false;
  function framed() { return !!S.who && view() === "m" && !narrow(); }
  function AW() { try { if (frame && frameReady && frame.contentWindow && frame.contentWindow.document) return frame.contentWindow; } catch (e) { /* still loading */ } return window; }
  function AD() { return AW().document; }
  function off() { if (AW() === window) return { x: 0, y: 0, r: window.innerWidth, b: window.innerHeight }; var rc = frame.getBoundingClientRect(); return { x: rc.left, y: rc.top, r: rc.right, b: rc.bottom }; }
  function setPath(p) { if (!p || p === S.path) return; S.path = p; arrMoved(); if (!S.pick && !S.compose) render(); }
  function syncFrame() {
    var want = framed();
    document.documentElement.classList.toggle("me-rv-phone", want);
    if (want && !frame) {
      try { if (S.path) sessionStorage.setItem("tkz_preview_next", S.path); } catch (e) { /* opens on the home screen instead */ }
      frame = h("iframe", { class: "pf", title: "The phone version of the dashboards", src: location.pathname });
      frame.addEventListener("load", function () {
        frameReady = true;
        try { var fw = frame.contentWindow; fw.addEventListener("tkz-route", function (e) { setPath(e.detail || ""); }); fw.addEventListener("scroll", schedMarks, true); fw.addEventListener("scroll", placeArr, true); ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (ev) { fw.addEventListener(ev, touched, { capture: true, passive: true }); }); setPath(fw.__tkzPath || ""); } catch (e) { /* the timer below picks the screen up */ }
        render();
      });
      layer.phone.textContent = "";
      layer.phone.appendChild(h("div", { class: "pfw" }, [h("div", { class: "pfb" }, [frame]), h("p", { class: "pfn", text: "Phone version" })]));
    } else if (!want && frame) {
      var role = "", path = S.path;
      try { role = frame.contentWindow.__tkzRole(); } catch (e) { /* stay where the desktop copy is */ }
      layer.phone.textContent = ""; frame = null; frameReady = false;
      var mine = window.__tkzRole ? window.__tkzRole() : role;
      if (role && role !== mine && window.__tkzSwitch) { saveUi(); window.__tkzSwitch(role, path); }
      else if (window.__tkzNavigate && path) window.__tkzNavigate(path);
    }
    if (frame && layer.phone.firstChild) layer.phone.firstChild.classList.toggle("dock", S.open && !S.board.open && !S.results.open && !S.signin && window.innerWidth >= 860);
  }
  setInterval(function () { if (!frame || !frameReady) return; try { setPath(frame.contentWindow.__tkzPath || ""); } catch (e) { /* mid reload */ } }, 600);
  function viewSeg(always) {
    if (narrow() && !always) return h("span", { class: "chip", text: "Phone version" });
    return h("div", { class: "seg vs", role: "group", "aria-label": "Which version" }, [["d", "Desktop"], ["m", "Phone"]].map(function (o) {
      return h("button", { type: "button", "aria-pressed": view() === o[0] ? "true" : "false", text: o[1], onclick: function () { if (view() === o[0]) return; S.view = o[0]; S.board.ptab = 0; saveUi(); render(true); } });
    }));
  }

  window.__rvToast = function (m) { toast(m); };
  function toast(msg) { layer.toast.textContent = ""; var t = h("div", { class: "toast", role: "status", text: msg }); layer.toast.appendChild(t); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 1900); }
  function copyText(text, msg) {
    var done = function () { toast(msg || "Copied"); };
    var fallback = function () { var ta = h("textarea", { value: text, style: "position:fixed;left:12px;bottom:12px;width:260px;height:80px;pointer-events:auto" }); layer.toast.appendChild(ta); ta.focus(); ta.select(); toast("Press Ctrl or Cmd + C to copy"); setTimeout(function () { if (ta.parentNode) ta.parentNode.removeChild(ta); }, 9000); };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
  }

  // ---------- pieces ----------
  var pending = false;
  function typing() { var a = root.activeElement; return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type === "text")); }
  var rendering = false, lastView = "";
  function render(force) {
    if (!force && typing()) { pending = true; return; }
    pending = false;
    if (rendering) return;
    rendering = true; lastView = view() + (framed() ? "f" : "");
    try { syncTheme(); syncFrame(); renderLaunch(); renderDrawer(); renderOver(); placeMarks(); syncSections(true); } finally { rendering = false; }
  }
  root.addEventListener("focusout", function () { setTimeout(function () { if (pending && !typing()) render(); }, 0); });

  function renderLaunch() {
    layer.launch.textContent = "";
    if (S.open || S.board.open || S.results.open || S.pick || ARR.on || !S.who) return;
    var total = F.length, n = reviewed(me());
    layer.launch.appendChild(h("button", { class: "launch", "aria-label": "Open the review panel", onclick: function () { S.open = true; saveUi(); render(true); } }, [h("i", { text: n + "/" + total }), "Review", fresh().n ? h("i", { class: "nw", text: fresh().n + " new" }) : null]));
    layer.launch.appendChild(h("button", { class: "launch say", "aria-label": "Comment on something on this screen", onclick: function () { S.pick = true; S.pickBack = false; render(true); } }, ["Comment"]));
    layer.launch.appendChild(h("button", { class: "launch arr", "aria-label": "Move the sections of this screen around", onclick: function () { startArrange(false); } }, ["Arrange"]));
  }

  function markEditor(f, compact) {
    var m = mark(f.id), box = h("div");
    box.appendChild(h("span", { class: "lab", text: "Your grade" }));
    var gr = h("div", { class: "grade", role: "group", "aria-label": "Grade from 1 to 5" });
    [1, 2, 3, 4, 5].forEach(function (g) { gr.appendChild(h("button", { type: "button", "aria-pressed": m.g === g ? "true" : "false", text: String(g), onclick: function () { setMark(f.id, { g: m.g === g ? null : g }); render(true); } })); });
    box.appendChild(gr);
    if (!compact) box.appendChild(h("div", { class: "scale" }, [h("span", { text: "1 · not working" }), h("span", { text: "5 · love it" })]));
    box.appendChild(h("span", { class: "lab", text: "What should happen to it" }));
    var vr = h("div", { class: "ver", role: "group" });
    VERDICT.forEach(function (v) { vr.appendChild(h("button", { type: "button", "data-v": v[0], "aria-pressed": m.v === v[0] ? "true" : "false", text: v[1], onclick: function () { setMark(f.id, { v: m.v === v[0] ? null : v[0], w: m.v === v[0] || v[0] !== "combine" ? null : m.w }); render(true); } })); });
    box.appendChild(vr);
    if (m.v === "combine") {
      var sel = h("select", { "aria-label": "Combine with", style: "margin-top:8px", onchange: function () { setMark(f.id, { w: sel.value || null }); } }, [h("option", { value: "", text: "Combine with which feature?" })]);
      F.filter(function (x) { return x.dash === f.dash && x.id !== f.id; }).forEach(function (x) { var o = h("option", { value: x.id, text: x.title }); if (m.w === x.id) o.selected = true; sel.appendChild(o); });
      box.appendChild(sel);
    }
    if (view() === "m") {
      var base = mark(f.id, null, "d");
      if (ownPhone(f.id)) box.appendChild(h("p", { class: "mut sm", style: "margin-top:8px" }, ["This is your phone review. ", (base.g || base.v) ? h("button", { class: "lnk", type: "button", onclick: function () { var d = myMarks(); delete d.f[f.id + VS]; d.t = Date.now(); save("marks/" + me()); render(true); } }, ["Use my desktop review"]) : null]));
      else if (base.g || base.v) box.appendChild(h("p", { class: "mut sm", style: "margin-top:8px", text: "Same as your desktop review until you change it." }));
    }
    box.appendChild(h("span", { class: "lab", text: compact ? "Say something about it" : "How do you feel about this feature?" }));
    var ta = h("textarea", { placeholder: "Say what you think. Only " + ownerName() + " sees it.", "aria-label": "Your feedback on " + f.title, maxlength: "1500" });
    ta.value = S.drafts[f.id] || "";
    ta.addEventListener("input", function () { S.drafts[f.id] = ta.value; });
    if (compact) ta.style.minHeight = "56px";
    var send = h("button", { class: "btn sm pri", type: "button", onclick: function () {
      var text = ta.value.trim(); if (!text) { ta.focus(); return; }
      send.disabled = true;
      sendFeedback({ fid: f.id, path: normPath(S.path), text: text }, function (ok) { send.disabled = false; if (ok) { ta.value = ""; delete S.drafts[f.id]; ta.blur(); render(true); } });
    } }, ["Send"]);
    box.appendChild(ta);
    box.appendChild(h("div", { class: "row", style: "margin-top:8px" }, [h("span", { class: "sp" }), send]));
    if (S.who.owner) {
      var fb = feedbackFor(f.id), ot = others(f.id);
      if (ot.length || fb.length) box.appendChild(h("span", { class: "lab", text: "What the team said (only you see this)" }));
      ot.forEach(function (o) {
        box.appendChild(h("div", { class: "peer" }, [h("div", { class: "row" }, [h("b", { text: o.name }), o.m.g ? h("span", { class: "chip g", text: String(o.m.g) }) : null, o.m.v ? h("span", { class: "chip " + o.m.v, text: VNAME[o.m.v] + (o.m.v === "combine" && FB[o.m.w] ? " with " + FB[o.m.w].title : "") }) : null])]));
      });
      fb.forEach(function (x) { box.appendChild(feedbackRow(x, false)); });
    }
    return box;
  }

  // ---------- the guided review: one feature of your dashboard at a time ----------
  var gdFoot = null;
  function gdList() { var d = DASH[S.gd.dash] ? S.gd.dash : ((S.who && S.who.dash) || "organizer"); S.gd.dash = d; return F.filter(function (f) { return f.dash === d; }); }
  function gdDone(list) { return list.filter(function (f) { var m = mark(f.id); return m.g || m.v; }).length; }
  function gdGo(f) { S.gd.id = f ? f.id : ""; S.gd.end = !f; saveUi(); if (f) goTo(f.open, f.dash); render(true); }
  function tabGuide() {
    var out = [], list = gdList(), done = gdDone(list), cur = S.gd.end ? null : (FB[S.gd.id] && FB[S.gd.id].dash === S.gd.dash ? FB[S.gd.id] : null);
    if (!cur && !S.gd.end) { cur = list.filter(function (f) { var m = mark(f.id); return !(m.g || m.v); })[0] || null; S.gd.id = cur ? cur.id : ""; if (!cur) S.gd.end = true; }      // it stays on this one until they tap Next
    var sel = dashSelect(S.gd.dash); sel.setAttribute("aria-label", "Which dashboard to go through");
    sel.onchange = function () { S.gd.dash = sel.value; S.gd.id = ""; S.gd.end = false; S.gd.pick = false; saveUi(); render(true); };
    gdFoot = null;
    out.push(h("div", { class: "card", style: "padding:10px 12px" }, [h("div", { class: "row" }, [h("span", { class: "sm" }, [h("b", { text: done + " of " + list.length + " done" }), " · " + DASH[S.gd.dash].name]), h("span", { class: "sp" }), h("button", { class: "lnk sm", type: "button", onclick: function () { S.gd.pick = !S.gd.pick; render(true); } }, ["Change dashboard"])]),
      h("div", { class: "pb", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(list.length), "aria-valuenow": String(done), "aria-label": "How far through this dashboard you are" }, [h("i", { style: "width:" + (done / Math.max(1, list.length) * 100) + "%" })]), S.gd.pick ? sel : null]));
    if (!cur) {
      var left = list.length - done;
      out.push(h("div", { class: "card" }, [h("p", { class: "eyebrow", text: left ? "End of the list" : "All done" }), h("h3", { text: left ? "You went through all of it. " + left + " still have no grade." : "That's the whole " + DASH[S.gd.dash].name + " dashboard. Thank you." }),
        h("p", { class: "desc", text: "It's all with " + ownerName() + "." }),
        h("div", { class: "row", style: "margin-top:10px;flex-wrap:wrap" }, [
          left ? h("button", { class: "btn dash pri", type: "button", onclick: function () { S.gd.end = false; gdGo(list.filter(function (f) { var m = mark(f.id); return !(m.g || m.v); })[0]); } }, ["Do the ones I skipped"]) : null,
          h("button", { class: "btn dash", type: "button", onclick: function () { goTo(DASH[S.gd.dash].home, S.gd.dash); setTimeout(function () { startArrange(true); }, 900); } }, ["Move its home screen around"]),
          h("button", { class: "btn dash", type: "button", onclick: function () { S.gd.end = false; gdGo(list[0]); } }, ["Go back through them"])])]));
      return out;
    }
    var i = list.indexOf(cur), ed = markEditor(cur, true), ta = ed.querySelector("textarea"), onIt = pageFeature() === cur;
    function step(d) {
      var nxt = list[i + d] || null, text = ta ? ta.value.trim() : "";
      if (d > 0 && text) { sendFeedback({ fid: cur.id, path: normPath(S.path), text: text }, function (ok) { if (ok) { delete S.drafts[cur.id]; gdGo(nxt); } }); return; }
      if (d < 0 && !nxt) return;
      gdGo(nxt);
    }
    out.push(h("div", { class: "card gdc" }, [h("p", { class: "eyebrow", text: "Feature " + (i + 1) + " of " + list.length + " · " + cur.area }), h("h3", { text: cur.title }), h("p", { class: "desc", text: cur.desc }),
      onIt ? h("p", { class: "mut sm", text: narrow() ? "It's on the screen behind this panel." : "It's on the screen now." }) : h("button", { class: "btn sm", type: "button", style: "margin-top:8px", onclick: function () { goTo(cur.open, cur.dash); if (narrow()) { S.open = false; saveUi(); render(true); } } }, ["Show it to me"]),
      ed]));
    gdFoot = h("div", { class: "gdf" }, [h("button", { class: "btn", type: "button", disabled: i === 0, onclick: function () { step(-1); } }, ["Back"]), h("span", { class: "mut sm sp", style: "text-align:center", text: "Not sure? Tap Next." }), h("button", { class: "btn pri", type: "button", onclick: function () { step(1); } }, [i === list.length - 1 ? "Finish" : "Next"])]);
    return out;
  }

  function tabPage() {
    var out = [], f = pageFeature(), secs = pageSections();
    var gl = gdList(), gn = gdDone(gl);
    out.push(h("div", { class: "card", style: "padding:10px 12px" }, [h("div", { class: "row" }, [h("span", { class: "sm" }, [h("b", { text: "Guided review" }), " · " + gn + " of " + gl.length + " done"]), h("span", { class: "sp" }), h("button", { class: "btn sm pri", type: "button", onclick: function () { S.tab = "guide"; saveUi(); render(true); } }, [gn ? "Continue" : "Start"])])]));
    if (f) {
      out.push(h("div", { class: "card" }, [h("p", { class: "eyebrow", text: (DASH[f.dash] || {}).name + " · " + f.area }), h("h3", { text: f.title }), h("p", { class: "desc", text: f.desc }), h("p", { class: "path", text: f.page }), markEditor(f)]));
    } else {
      out.push(h("div", { class: "card" }, [h("p", { class: "eyebrow", text: "This screen" }), h("h3", { text: "Not on the feature list" }), h("p", { class: "desc", text: "This screen isn't on the review list. You can still comment on it below." })]));
    }
    if (secs.length) {
      var sc = h("div", { class: "card" }, [h("h4", { text: "Parts of this screen" })]);
      secs.forEach(function (s) {
        var m = mark(s.id), open = !!S.expand[s.id];
        var row = h("div", { class: "sec" }, [h("button", { type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { S.expand[s.id] = !open; render(true); } }, [h("b", { text: s.title }), m.g ? h("span", { class: "chip g", text: String(m.g) }) : null, m.v ? h("span", { class: "chip " + m.v, text: VNAME[m.v] }) : null, h("span", { class: "mut", text: open ? "–" : "+" })])]);
        if (open) row.appendChild(h("div", { class: "in" }, [h("p", { class: "mut sm", text: s.desc }), markEditor(s, true)]));
        sc.appendChild(row);
      });
      out.push(sc);
    }
    var mineOrd = !!screenOrder(me()), others = Object.keys(S.data.screens).filter(function (k) { return k !== me() && screenOrder(k); });
    var ac = h("div", { class: "card" }, [h("h4", { text: "Move the sections around" }), h("p", { class: "mut sm", text: "Drag whole sections of this screen where you want them. It stays how you leave it." }),
      h("div", { class: "row", style: "margin-top:10px" }, [h("button", { class: "btn dash", type: "button", onclick: function () { startArrange(true); } }, [mineOrd ? "Keep arranging" : "Move sections around"]), mineOrd ? h("button", { class: "btn sm", type: "button", onclick: resetScreen }, ["Put it back"]) : null])]);
    if (others.length) {
      var ws = h("select", { "aria-label": "Whose arrangement of this screen", style: "margin-top:10px", onchange: function () { ARR.who = ws.value; render(true); } }, [h("option", { value: "", text: mineOrd ? "Showing my arrangement" : "Showing it the way it is today" })]);
      others.forEach(function (k) { var o = h("option", { value: k, text: "Show " + nameOf(k) + "'s arrangement" }); if (ARR.who === k) o.selected = true; ws.appendChild(o); });
      ac.appendChild(ws);
    }
    out.push(ac);
    var pc = h("div", { class: "card" }, [h("h4", { text: "Comment on anything you see" }), h("p", { class: "mut sm", text: "Tap anything on this screen and say what you think." + (S.sent ? " " + S.sent + " sent so far." : "") }), h("button", { class: "btn dash", type: "button", style: "display:flex;margin-top:10px", onclick: function () { S.pick = true; S.pickBack = true; S.open = false; render(true); } }, ["Tap something to comment"])]);
    if (S.who.owner) {
      var here = allFeedback().filter(function (x) { return x.p.path === normPath(S.path) && (x.p.spot || !f || x.p.fid !== f.id); });
      if (here.length) pc.appendChild(h("span", { class: "lab", text: "On this screen (only you see this)" }));
      pinsFor(normPath(S.path)).forEach(function (x, i) { var row = feedbackRow(x, false); row.insertBefore(h("span", { class: "num", text: String(i + 1) }), row.firstChild); pc.appendChild(row); });
    }
    out.push(pc);
    return out;
  }

  function dashOfWho() { return (S.who && S.who.dash) || "organizer"; }
  function tabFeatures() {
    var out = [], total = F.length, n = reviewed(me());
    out.push(h("div", null, [h("div", { class: "row sm", style: "margin-bottom:6px" }, [h("b", { text: "You've reviewed " + n + " of " + total }), h("span", { class: "sp" }), h("span", { class: "mut", text: Math.round(n / total * 100) + "%" })]), h("div", { class: "bar" }, [h("i", { style: "width:" + (n / total * 100) + "%" })])]));
    var jump = h("select", { "aria-label": "Open a dashboard", onchange: function () { var v = jump.value; jump.value = ""; if (!v) return; var p = v.split("|"); S.tab = "page"; goTo(p[1], p[0]); render(true); } }, [h("option", { value: "", text: "Open a dashboard…" })]);
    [["organizer", "/dashboard/promoter", "Organizer home"], ["venue", "/dashboard/venue", "Venue home"], ["venue", "/dashboard/club", "Club and lounge home"], ["promoter", "/dashboard/creator", "Influencer home"], ["promoter", "/promoter", "Promoter portal"], ["creator", "/creator", "Creator studio"], ["organizer", "/organizer/tools", "Organizer: all tools"], ["venue", "/venue", "Venue: all tools"], ["door", "/door", "Door"]].forEach(function (o) { jump.appendChild(h("option", { value: o[0] + "|" + o[1], text: o[2] })); });
    out.push(jump);
    var q = h("input", { type: "text", placeholder: "Search features", "aria-label": "Search features", value: S.q, oninput: function () { S.q = q.value; drawList(); } });
    out.push(q);
    var fl = h("div", { class: "flt" });
    [["mine", "My dashboard"], ["all", "All"]].concat(DATA.dash.map(function (d) { return [d.id, d.name]; })).forEach(function (o) {
      if (o[0] === dashOfWho()) return;
      fl.appendChild(h("button", { type: "button", "aria-pressed": S.fdash === o[0] ? "true" : "false", text: o[1], onclick: function () { S.fdash = o[0]; saveUi(); render(true); } }));
    });
    fl.appendChild(h("button", { type: "button", "aria-pressed": S.todo ? "true" : "false", text: "Not done yet", onclick: function () { S.todo = !S.todo; render(true); } }));
    out.push(fl);
    var list = h("div");
    out.push(list);
    var cur = pageFeature();
    function drawList() {
      list.textContent = "";
      var want = S.fdash === "mine" ? dashOfWho() : S.fdash, ql = S.q.trim().toLowerCase(), lastGrp = "", shown = 0;
      F.forEach(function (f) {
        if (want !== "all" && f.dash !== want) return;
        var m = mark(f.id);
        if (S.todo && (m.g || m.v)) return;
        if (ql && (f.title + " " + f.desc + " " + f.area).toLowerCase().indexOf(ql) < 0) return;
        var grp = (want === "all" ? (DASH[f.dash] || {}).name + " · " : "") + f.area;
        if (grp !== lastGrp) { list.appendChild(h("p", { class: "grp", text: grp })); lastGrp = grp; }
        var t = tally(f.id);
        shown++;
        list.appendChild(h("button", { class: "fr" + (cur && cur.id === f.id ? " cur" : ""), type: "button", title: f.desc, onclick: function () { S.tab = "page"; if (f.section) S.expand[f.id] = true; goTo(f.open, f.dash); render(true); } }, [h("span", { class: "tt" }, [h("b", { text: f.title }), h("span", { text: f.desc })]), m.v ? h("span", { class: "chip " + m.v, text: VNAME[m.v] }) : null, m.g ? h("span", { class: "chip g", text: String(m.g) }) : null, t.n > (m.g ? 1 : 0) ? h("span", { class: "chip", title: "Team average", text: "avg " + t.avg.toFixed(1) }) : null]));
      });
      if (!shown) list.appendChild(h("p", { class: "mut", style: "padding:14px 4px", text: S.todo ? "Nothing left here. Every feature in this view has a grade or a call." : "No feature matches that search." }));
    }
    drawList();
    return out;
  }

  function tabLayout() {
    var out = [];
    out.push(h("div", { class: "card" }, [h("p", { class: "eyebrow", text: "Layout board" }), h("h3", { text: "Arrange each dashboard your way" }), h("p", { class: "desc", text: "Each feature is a card. Group them, combine them, cut them, then hit Preview to see the menu." })]));
    var mineBoards = DATA.boards.filter(function (b) { return b.dash === dashOfWho(); }), rest = DATA.boards.filter(function (b) { return b.dash !== dashOfWho(); });
    [["Your dashboard", mineBoards], ["The other dashboards", rest]].forEach(function (g) {
      if (!g[1].length) return;
      var c = h("div", { class: "card" }, [h("h4", { text: g[0] })]);
      g[1].forEach(function (b) {
        var who = arrangers(b.id).map(nameOf);
        c.appendChild(h("div", { class: "sec" }, [h("button", { type: "button", onclick: function () { S.board.open = true; S.board.id = b.id; S.board.whose = ""; S.board.ptab = 0; S.open = false; saveUi(); render(true); } }, [h("b", { text: b.name }), who.length ? h("span", { class: "chip", text: who.length + " arranged" }) : null, h("span", { class: "mut", text: "Open" })])]));
      });
      out.push(c);
    });
    return out;
  }

  function summaryText() {
    var lines = ["Dashboard review summary", "Reviewers: " + Object.keys(S.data.marks).map(function (k) { return nameOf(k) + " (" + reviewed(k) + ")"; }).join(", "), ""];
    DATA.dash.forEach(function (d) {
      lines.push(d.name.toUpperCase());
      F.filter(function (f) { return f.dash === d.id; }).forEach(function (f) {
        var t = tally(f.id); if (!t.n && !t.keep && !t.improve && !t.combine && !t.cut && !t.notes) return;
        lines.push("  " + f.title + ": " + (t.n ? "avg " + t.avg.toFixed(1) + " from " + t.n : "no grade") + (t.keep ? ", keep " + t.keep : "") + (t.improve ? ", improve " + t.improve : "") + (t.combine ? ", combine " + t.combine : "") + (t.cut ? ", cut " + t.cut : ""));
        feedbackFor(f.id).forEach(function (x) { lines.push("     " + nameOf(x.key) + (x.p.spot ? " (on \"" + (x.p.label || "") + "\")" : "") + ": " + String(x.p.text).replace(/\s+/g, " ")); });
      });
      lines.push("");
    });
    var loose = allFeedback().filter(function (x) { return !FB[x.p.fid]; });
    if (loose.length) { lines.push("OTHER SCREENS"); loose.forEach(function (x) { lines.push("  " + x.p.path + " · " + nameOf(x.key) + ": " + String(x.p.text).replace(/\s+/g, " ")); }); }
    return lines.join("\n");
  }
  function tabTeam() {
    var out = [], keys = Object.keys(S.data.reviewers).filter(function (k) { return S.data.marks[k] || k === me(); });
    var rc = h("div", { class: "card" }, [h("h4", { text: "Who has reviewed" })]);
    if (!keys.length) rc.appendChild(h("p", { class: "mut sm", text: "Nobody yet." }));
    keys.sort(function (a, b) { return reviewed(b) - reviewed(a); }).forEach(function (k) {
      var n = reviewed(k);
      rc.appendChild(h("div", { class: "peer" }, [h("div", { class: "row" }, [h("b", { text: nameOf(k) + (k === me() ? " (you)" : "") }), h("span", { class: "mut sm", text: ((DASH[(S.data.reviewers[k] || {}).dash] || {}).name || "") }), h("span", { class: "sp" }), h("span", { class: "sm", text: n + " of " + F.length })]), h("div", { class: "bar", style: "margin-top:6px" }, [h("i", { style: "width:" + (n / F.length * 100) + "%" })])]));
    });
    out.push(rc);
    var rows = F.map(function (f) { return { f: f, t: tally(f.id) }; }).filter(function (r) { return r.t.n || r.t.keep || r.t.improve || r.t.combine || r.t.cut || r.t.notes; });
    var sorts = { low: function (a, b) { return (a.t.avg || 9) - (b.t.avg || 9); }, cut: function (a, b) { return (b.t.cut + b.t.combine) - (a.t.cut + a.t.combine) || (a.t.avg || 9) - (b.t.avg || 9); }, high: function (a, b) { return b.t.avg - a.t.avg; }, notes: function (a, b) { return b.t.notes - a.t.notes; } };
    rows.sort(sorts[S.sort] || sorts.low);
    var sel = h("select", { "aria-label": "Sort the results", onchange: function () { S.sort = sel.value; render(true); } });
    [["low", "Lowest grade first"], ["cut", "Most cut or combine calls"], ["high", "Highest grade first"], ["notes", "Most notes"]].forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if (S.sort === o[0]) op.selected = true; sel.appendChild(op); });
    var tc = h("div", { class: "card" }, [h("div", { class: "row", style: "margin-bottom:8px" }, [h("h4", { text: "Results so far", style: "margin:0" }), h("span", { class: "sp" }), h("button", { class: "btn sm", type: "button", onclick: function () { copyText(summaryText(), "Summary copied"); } }, ["Copy summary"])]), h("button", { class: "btn pri", type: "button", style: "display:flex;margin-bottom:10px", onclick: function () { S.results.open = true; S.open = false; saveUi(); render(true); } }, [S.who && S.who.owner ? "Open the results table and make your calls" : "Open the full results table"]), sel]);
    if (!rows.length) tc.appendChild(h("p", { class: "mut sm", style: "margin-top:10px", text: "Grades and calls show up here as the team reviews." }));
    rows.forEach(function (r) {
      var open = !!S.expand["t-" + r.f.id];
      var row = h("div", { class: "tr" }, [h("button", { type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { S.expand["t-" + r.f.id] = !open; render(true); } }, [h("span", { class: "tt" }, [h("b", { text: r.f.title }), h("span", { text: (DASH[r.f.dash] || {}).name })]), r.t.keep ? h("span", { class: "chip keep", text: "Keep " + r.t.keep }) : null, r.t.improve ? h("span", { class: "chip improve", text: "Improve " + r.t.improve }) : null, r.t.combine ? h("span", { class: "chip combine", text: "Combine " + r.t.combine }) : null, r.t.cut ? h("span", { class: "chip cut", text: "Cut " + r.t.cut }) : null, h("span", { class: "avg", text: r.t.n ? r.t.avg.toFixed(1) : "–" })])]);
      if (open) {
        Object.keys(S.data.marks).forEach(function (k) { var m = mark(r.f.id, k); if (!(m.g || m.v)) return; row.appendChild(h("div", { class: "peer", style: "padding-left:4px" }, [h("div", { class: "row" }, [h("b", { text: nameOf(k) }), m.g ? h("span", { class: "chip g", text: String(m.g) }) : null, m.v ? h("span", { class: "chip " + m.v, text: VNAME[m.v] + (m.v === "combine" && FB[m.w] ? " with " + FB[m.w].title : "") }) : null])])); });
        feedbackFor(r.f.id).forEach(function (x) { row.appendChild(feedbackRow(x, false)); });
        row.appendChild(h("button", { class: "btn sm", type: "button", style: "margin-top:8px", onclick: function () { S.tab = "page"; goTo(r.f.open, r.f.dash); render(true); } }, ["Open this feature"]));
      }
      tc.appendChild(row);
    });
    out.push(tc);
    if (S.who.owner) {
      var nw = fresh(), every = allFeedback(), all = S.onlyNew ? every.filter(function (x) { return x.key !== me() && isNew(x.p.t); }) : every;
      var lc = h("div", { class: "card" }, [h("div", { class: "row" }, [h("h4", { text: "What people wrote · " + all.length, style: "margin:0" }), h("span", { class: "sp" }), nw.comments ? h("button", { class: "btn sm", type: "button", "aria-pressed": S.onlyNew ? "true" : "false", onclick: function () { S.onlyNew = !S.onlyNew; render(true); } }, [S.onlyNew ? "Show all" : "Only new"]) : null]), all.length ? null : h("p", { class: "mut sm", text: S.onlyNew ? "Nothing new." : "Nothing yet. Only you see what the team writes." })]);
      all.slice(0, 40).forEach(function (x) { lc.appendChild(feedbackRow(x, true)); });
      out.splice(1, 0, lc);
      if (nw.n) {
        var names = Object.keys(nw.people).map(nameOf);
        out.unshift(h("div", { class: "card newbar" }, [h("p", { class: "eyebrow", style: "color:var(--gold)", text: "New since you last cleared" }), h("h3", { text: freshText(nw) }), h("p", { class: "desc", text: "From " + names.slice(0, 4).join(", ") + (names.length > 4 ? " and " + (names.length - 4) + " more" : "") + ". They stay New until you clear them." }),
          h("div", { class: "row", style: "margin-top:10px" }, [h("button", { class: "btn sm pri", type: "button", onclick: function () { S.results.open = true; S.results.show = "new"; S.open = false; saveUi(); render(true); } }, ["See the new ones"]), h("button", { class: "btn sm", type: "button", onclick: clearFresh }, ["Mark all read"])])]));
      }
    }
    return out;
  }

  // On a wide screen the dashboards move over so the panel sits beside them instead of on top of them.
  var dockCss = document.createElement("style");
  dockCss.textContent = "html.me-rv-phone #root{display:none}html.me-rv-dock #root{position:fixed;left:0;top:0;bottom:0;width:calc(100vw - 408px);overflow:auto;transform:translateZ(0)}";
  function dock() {
    var on = S.open && !S.board.open && !S.results.open && !S.signin && !!S.who && window.innerWidth >= 1180 && !frame;
    if (!dockCss.parentNode) document.head.appendChild(dockCss);
    var was = document.documentElement.classList.contains("me-rv-dock");
    if (on !== was) { document.documentElement.classList.toggle("me-rv-dock", on); try { window.dispatchEvent(new Event("resize")); } catch (e) { /* old browsers */ } }
  }
  window.addEventListener("resize", function () { if (rendering) return; if (view() + (framed() ? "f" : "") !== lastView) render(); else { syncFrame(); dock(); } });
  function renderDrawer() {
    layer.drawer.textContent = "";
    dock();
    if (!S.open || S.board.open || S.results.open || S.pick || !S.who) return;
    if ((S.tab === "people" || S.tab === "team") && !S.who.owner) S.tab = "page";      // everyone's results are the owner's to see
    var f = pageFeature();
    var d = h("aside", { class: "drawer", "aria-label": "Team review" });
    d.appendChild(h("div", { class: "hd" }, [
      h("div", { class: "t" }, [h("b", { text: "Team review" }), h("span", null, [h("span", { class: "dot " + (S.mode === "shared" ? "ok" : S.mode === "local" ? "warn" : ""), style: "display:inline-block;margin-right:6px;vertical-align:1px" }), S.mode === "shared" ? "Saved" : S.mode === "local" ? "Kept on this device for now" : "Connecting"])]),
      h("button", { class: "who", type: "button", title: "Your settings", onclick: function () { S.signin = "you"; render(true); } }, [S.who.name]),
      h("button", { class: "btn sm", type: "button", onclick: function () { signOut(""); } }, ["Sign out"]),
      h("button", { class: "ib", type: "button", "aria-label": "Close the review panel", onclick: function () { S.open = false; saveUi(); render(true); } }, ["×"]),
    ]));
    if (S.note) d.appendChild(h("p", { class: "note", text: S.note }));
    d.appendChild(h("div", { class: "vbar" }, [viewSeg()]));
    var tabs = h("div", { class: "tabs", role: "tablist" });
    [["guide", "Guide"], ["page", "This screen"], ["features", "Features"], ["layout", "Layout"]].concat(S.who.owner ? [["team", "Team"], ["people", "People"]] : []).forEach(function (t) { tabs.appendChild(h("button", { type: "button", role: "tab", "aria-selected": S.tab === t[0] ? "true" : "false", text: t[1], onclick: function () { S.tab = t[0]; saveUi(); render(true); } })); });
    d.appendChild(tabs);
    var body = h("div", { class: "body" });
    if (S.tab === "guide") d.classList.add("gd");
    var parts = S.tab === "guide" ? tabGuide() : S.tab === "features" ? tabFeatures() : S.tab === "layout" ? tabLayout() : S.tab === "team" ? tabTeam() : S.tab === "people" ? tabPeople() : tabPage();
    parts.forEach(function (p) { body.appendChild(p); });
    d.appendChild(body);
    if (S.tab === "guide" && gdFoot) d.appendChild(gdFoot);       // Back and Next stay in reach under the scrolling part
    layer.drawer.appendChild(d);
    void f;
  }

  // ---------- welcome, settings, sign out ----------
  function dashSelect(cur) {
    var sel = h("select", { "aria-label": "Dashboard" });
    DATA.dash.forEach(function (d) { var o = h("option", { value: d.id, text: d.name }); if (d.id === cur) o.selected = true; sel.appendChild(o); });
    return sel;
  }
  function youBox() {
    var first = S.signin === "welcome", w = S.who, sel = dashSelect(w.dash);
    var name = w.owner || w.seat ? h("input", { type: "text", "aria-label": "Your name", value: w.name, placeholder: "First and last name", maxlength: "40" }) : null;
    function go() {
      if (w.seat && !w.name && !name.value.trim()) { name.focus(); toast("Type your name first."); return; }
      var moved = sel.value !== w.dash, body = { dash: sel.value };
      if (name && name.value.trim()) body.name = name.value.trim().slice(0, 40);
      if (moved || (body.name && body.name !== w.name)) call("PUT", "/me", body).then(refresh, function (e) { if (e.code !== "signedout") toast("That didn't save. Try again."); });
      S.who.dash = sel.value; if (body.name) S.who.name = body.name;
      lsSet("me-review-welcomed", w.key);
      S.signin = false; S.open = true; S.fdash = "mine";
      if (first) { S.tab = "guide"; S.gd.dash = sel.value; S.gd.id = ""; S.gd.end = false; }      // a first visit starts with the guide, one feature at a time
      saveUi(); render(true);
      if (first || moved) goTo(DASH[sel.value].home, sel.value);
    }
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": first ? "Welcome" : "Your settings" }, [h("div", { class: "box" }, [
      h("p", { class: "eyebrow", text: "Main Event · dashboards" }),
      h("h2", { text: first ? (w.name ? "Welcome, " + w.name.split(" ")[0] : "Welcome") : "Your settings" }),
      first ? h("p", { class: "desc", text: w.owner ? "This is your view. Go through it the way the team will, or skip to the Team tab to read what they said." : "Take your time and review this stuff. Grade it, write feelings on it, say if you think it doesn't belong and so on. Take your time." }) : null,
      name ? h("span", { class: "lab", text: "Your name" }) : null, name,
      h("span", { class: "lab", text: first ? "Which dashboard is yours" : "The dashboard you use most" }), sel,
      h("div", { class: "row", style: "margin-top:16px" }, [
        first ? null : h("button", { class: "btn", type: "button", onclick: function () { signOut(""); } }, ["Sign out"]),
        h("span", { class: "sp" }),
        first ? null : h("button", { class: "btn", type: "button", onclick: function () { S.signin = false; render(true); } }, ["Cancel"]),
        h("button", { class: "btn pri", type: "button", onclick: go }, [first ? "Start reviewing" : "Save"]),
      ]),
    ])]);
  }

  // ---------- people (the owner adds reviewers and hands out passcodes) ----------
  function tabPeople() {
    var out = [];
    if (!S.durable) out.push(h("div", { class: "card warn" }, [h("h4", { text: "Not saving for good yet", style: "color:#FDE68A" }), h("p", { class: "sm", text: "The database or the secret isn't set on the host, so people, passcodes and reviews are lost at the next release. Set MONGO_URL and SESSION_SECRET before the team starts." })]));
    if (S.newCode) {
      out.push(h("div", { class: "card", style: "border-color:var(--acc)" }, [h("p", { class: "eyebrow", text: "Passcode for " + S.newCode.name }), h("p", { class: "code", text: S.newCode.code }), h("p", { class: "mut sm", text: "Send it to them yourself. It is shown this once: after you close this, the only way to get one is a new passcode." }),
        h("div", { class: "row", style: "margin-top:10px" }, [h("button", { class: "btn sm pri", type: "button", onclick: function () { copyText(S.newCode.code, "Passcode copied"); } }, ["Copy"]), h("button", { class: "btn sm", type: "button", onclick: function () { S.newCode = null; render(true); } }, ["I've sent it"])])]));
    }
    var nm = h("input", { type: "text", placeholder: "Their name", "aria-label": "Their name", maxlength: "40" }), sel = dashSelect("organizer");
    function add() {
      var v = nm.value.trim(); if (!v) { nm.focus(); return; }
      call("POST", "/people", { name: v, dash: sel.value }).then(function (j) { S.newCode = { name: v, code: j.code }; refresh(); render(true); }, function (e) { toast(e.message || "That didn't work."); });
    }
    nm.addEventListener("keydown", function (e) { if (e.key === "Enter") add(); });
    out.push(h("div", { class: "card" }, [h("h4", { text: "Add someone" }), nm, h("span", { class: "lab", text: "The dashboard they use most" }), sel, h("button", { class: "btn pri", type: "button", style: "display:flex;margin-top:12px", onclick: add }, ["Add and get their passcode"])]));
    var keys = Object.keys(S.data.people), lc = h("div", { class: "card" }, [h("h4", { text: "The team · " + keys.length })]);
    if (!keys.length) lc.appendChild(h("p", { class: "mut sm", text: "Nobody yet. Add each person above and send them their passcode." }));
    keys.sort(function (a, b) { return (S.data.people[a].made || 0) - (S.data.people[b].made || 0); }).forEach(function (k) {
      var p = S.data.people[k], n = reviewed(k);
      lc.appendChild(h("div", { class: "peer" }, [
        h("div", { class: "row" }, [h("b", { text: p.name || k }), h("span", { class: "mut sm", text: (DASH[p.dash] || {}).name || "" }), h("span", { class: "sp" }), p.active ? null : h("span", { class: "chip cut", text: "Access off" })]),
        h("p", { class: "mut sm", style: "margin-top:2px", text: (p.seen ? "Last signed in " + ago(p.seen) : "Hasn't signed in yet") + " · reviewed " + n + " of " + F.length }),
        h("div", { class: "row", style: "margin-top:8px" }, [
          h("button", { class: "btn sm", type: "button", onclick: function () { call("POST", "/people/" + k + "/code").then(function (j) { S.newCode = { name: p.name || k, code: j.code }; refresh(); render(true); var b = root.querySelector(".body"); if (b) b.scrollTop = 0; }, function (e) { toast(e.message || "That didn't work."); }); } }, [p.active ? "New passcode" : "Turn access back on"]),
          h("button", { class: "btn sm", type: "button", onclick: function (e) { openMenu(e.currentTarget, function (m) {
            m.appendChild(h("div", { class: "mh", text: "Remove " + (p.name || k) + "?" }));
            if (p.active) m.appendChild(h("button", { type: "button", text: "Turn off their passcode, keep their review", onclick: function () { closeMenu(); call("DELETE", "/people/" + k).then(refresh, function (er) { toast(er.message || "That didn't work."); }); } }));
            m.appendChild(h("button", { type: "button", text: "Remove them and delete their review", onclick: function () { closeMenu(); call("DELETE", "/people/" + k + "?wipe=1").then(refresh, function (er) { toast(er.message || "That didn't work."); }); } }));
            m.appendChild(h("button", { type: "button", text: "Cancel", onclick: closeMenu }));
          }); } }, ["Remove"]),
        ]),
      ]));
    });
    out.push(lc);
    return out;
  }

  // ---------- results table, with the owner's decision column ----------
  var DECIDE = [["", "No call yet"], ["keep", "Keep"], ["improve", "Improve"], ["combine", "Combine"], ["cut", "Cut"], ["later", "Later"]], DNAME = { keep: "Keep", improve: "Improve", combine: "Combine", cut: "Cut", later: "Later" };
  var decTimers = {};
  function dec(fid) { var D = S.data.decisions; return (view() === "m" && D[fid + VS]) || D[fid] || null; }
  function setDecision(fid0, patch, soon) {
    var fid = vk(fid0), cur = S.data.decisions[fid] || clone(dec(fid0) || { d: "", n: "" }), k;   // the phone call starts from the desktop one
    for (k in patch) cur[k] = patch[k];
    if (!cur.d && !String(cur.n || "").trim()) delete S.data.decisions[fid]; else S.data.decisions[fid] = cur;
    clearTimeout(decTimers[fid]);
    decTimers[fid] = setTimeout(function () { call("PUT", "/decisions/" + fid, { d: cur.d || "", n: cur.n || "" }).then(function () { etag = ""; }, function (e) { if (e.code !== "signedout") toast(e.message || "That call didn't save."); }); }, soon ? 700 : 0);
  }
  function resultRows() {
    var R = S.results, ql = R.q.trim().toLowerCase(), owner = S.who.owner, NW = fresh();
    var rows = F.map(function (f) { return { f: f, t: tally(f.id), d: dec(f.id) }; }).filter(function (r) {
      var touched = r.t.n || r.t.keep || r.t.improve || r.t.combine || r.t.cut || r.t.notes;
      if (R.dash !== "all" && r.f.dash !== R.dash) return false;
      if (ql && (r.f.title + " " + r.f.area).toLowerCase().indexOf(ql) < 0) return false;
      if (R.show === "new") return !!NW.fids[r.f.id];
      if (R.show === "reviewed") return !!touched;
      if (R.show === "need") return !!touched && !(r.d && r.d.d);
      if (R.show === "decided") return !!(r.d && r.d.d);
      return true;
    });
    var by = { low: function (a, b) { return (a.t.avg || 9) - (b.t.avg || 9); }, high: function (a, b) { return b.t.avg - a.t.avg; }, cut: function (a, b) { return (b.t.cut + b.t.combine) - (a.t.cut + a.t.combine) || (a.t.avg || 9) - (b.t.avg || 9); }, notes: function (a, b) { return b.t.notes - a.t.notes; }, list: function () { return 0; } };
    void owner;
    return rows.sort(by[R.sort] || by.low);
  }
  function csvCell(v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function downloadCsv() {
    var keys = Object.keys(S.data.marks).concat(Object.keys(S.data.pins).filter(function (k) { return !S.data.marks[k]; })), head = ["Version", "Feature", "Dashboard", "Area", "Page", "Average grade", "Grades", "Keep", "Improve", "Combine", "Cut"].concat(S.who.owner ? ["Decision", "Decision note"] : [], keys.map(nameOf));
    var lines = [head.map(csvCell).join(",")];
    F.forEach(function (f) {
      var t = tally(f.id), d = dec(f.id) || {};
      var row = [VNAMES[view()], f.title, (DASH[f.dash] || {}).name, f.area, f.page, t.n ? t.avg.toFixed(1) : "", t.n, t.keep, t.improve, t.combine, t.cut].concat(S.who.owner ? [DNAME[d.d] || "", d.n || ""] : [], keys.map(function (k) { var m = mark(f.id, k); return [m.g ? m.g + " of 5" : "", m.v ? VNAME[m.v] + (m.v === "combine" && FB[m.w] ? " with " + FB[m.w].title : "") : "", feedbackFor(f.id).filter(function (x) { return x.key === k; }).map(function (x) { return x.p.text; }).join(" | ")].filter(Boolean).join(" · "); }));
      lines.push(row.map(csvCell).join(","));
    });
    try {
      var url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" })), a = document.createElement("a");
      a.href = url; a.download = "dashboard-review-results-" + VNAMES[view()].toLowerCase() + ".csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    } catch (e) { copyText(lines.join("\n"), "Couldn't download here, so the table is copied instead"); }
  }
  function resultsView() {
    var R = S.results, owner = S.who.owner, rows = resultRows();
    var ds = h("select", { "aria-label": "Dashboard", onchange: function () { R.dash = ds.value; render(true); } }, [h("option", { value: "all", text: "All dashboards" })]);
    DATA.dash.forEach(function (d) { var o = h("option", { value: d.id, text: d.name }); if (R.dash === d.id) o.selected = true; ds.appendChild(o); });
    var sh = h("select", { "aria-label": "Which features", onchange: function () { R.show = sh.value; render(true); } });
    [["", "Every feature"], ["reviewed", "Reviewed by someone"]].concat(owner ? [["new", "New since you last cleared"], ["need", "Needs your call"], ["decided", "You've decided"]] : []).forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if (R.show === o[0]) op.selected = true; sh.appendChild(op); });
    var so = h("select", { "aria-label": "Sort", onchange: function () { R.sort = so.value; render(true); } });
    [["low", "Lowest grade first"], ["high", "Highest grade first"], ["cut", "Most cut or combine calls"], ["notes", "Most notes"], ["list", "In list order"]].forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if (R.sort === o[0]) op.selected = true; so.appendChild(op); });
    var q = h("input", { type: "text", placeholder: "Search", "aria-label": "Search features", value: R.q, oninput: function () { R.q = q.value; drawBody(); } });
    var decided = F.filter(function (f) { var d = dec(f.id); return d && d.d; }).length;
    var head = h("div", { class: "bh" }, [h("h2", { text: "Results" }), viewSeg(true), ds, sh, so, q, h("span", { class: "sp" }), owner ? h("span", { class: "mut sm", text: decided + " of " + F.length + " decided" }) : null, h("button", { class: "btn sm", type: "button", onclick: downloadCsv }, ["Download CSV"]), h("button", { class: "btn sm pri", type: "button", onclick: function () { R.open = false; S.open = true; S.tab = "team"; saveUi(); render(true); } }, ["Done"])]);
    var cols = ["Feature", "Grade", "Keep", "Improve", "Combine", "Cut", "Comments"].concat(owner ? ["Your decision"] : []);
    var tb = h("tbody"), table = h("table", { class: "rt" }, [h("thead", null, [h("tr", null, cols.map(function (c, i) { return h("th", { scope: "col", class: i > 0 && i < 7 ? "n" : "", text: c }); }))]), tb]);
    var NWR = fresh();
    function drawBody() {
      rows = resultRows(); tb.textContent = "";
      if (!rows.length) { tb.appendChild(h("tr", null, [h("td", { colspan: String(cols.length), class: "mut", style: "padding:28px 8px", text: R.show === "need" ? "Nothing is waiting on you." : "Nothing matches." })])); return; }
      rows.forEach(function (r) {
        var f = r.f, t = r.t, open = !!S.expand["r-" + f.id], num = function (v, cls) { return h("td", { class: "n" }, [v ? h("span", { class: "chip " + cls, text: String(v) }) : h("span", { class: "mut", text: "·" })]); };
        var tr = h("tr", null, [
          h("td", null, [h("button", { class: "ft", type: "button", "aria-expanded": open ? "true" : "false", title: f.desc, onclick: function () { S.expand["r-" + f.id] = !open; render(true); } }, [h("b", null, [f.title, NWR.fids[f.id] ? h("span", { class: "chip new", style: "margin-left:6px", text: "New" }) : null]), h("span", { text: (DASH[f.dash] || {}).name + " · " + f.area })])]),
          h("td", { class: "n" }, [h("span", { class: "big", text: t.n ? t.avg.toFixed(1) : "–" }), h("span", { class: "mut sm", text: t.n ? "  from " + t.n : "" })]),
          num(t.keep, "keep"), num(t.improve, "improve"), num(t.combine, "combine"), num(t.cut, "cut"), h("td", { class: "n", text: t.notes ? String(t.notes) : "" }),
        ]);
        if (owner) {
          var d = dec(f.id) || {};
          var dsel = h("select", { "aria-label": "Your decision on " + f.title, "data-d": d.d || "", onchange: function () { setDecision(f.id, { d: dsel.value }); render(true); } });
          DECIDE.forEach(function (o) { var op = h("option", { value: o[0], text: o[1] }); if ((d.d || "") === o[0]) op.selected = true; dsel.appendChild(op); });
          var dn = h("input", { type: "text", placeholder: "Note for the build list", "aria-label": "Note on " + f.title, value: d.n || "", maxlength: "1000", oninput: function () { setDecision(f.id, { n: dn.value }, true); } });
          tr.appendChild(h("td", null, [h("div", { class: "dec" }, [dsel, dn])]));
        }
        tb.appendChild(tr);
        if (open) {
          var cell = h("td", { colspan: String(cols.length) }, [h("p", { class: "mut sm", style: "padding:8px 0 2px", text: f.desc })]), any = false;
          Object.keys(S.data.marks).forEach(function (k) { var m = mark(f.id, k); if (!(m.g || m.v)) return; any = true; cell.appendChild(h("div", { class: "peer" }, [h("div", { class: "row" }, [h("b", { text: nameOf(k) }), m.g ? h("span", { class: "chip g", text: String(m.g) }) : null, m.v ? h("span", { class: "chip " + m.v, text: VNAME[m.v] + (m.v === "combine" && FB[m.w] ? " with " + FB[m.w].title : "") }) : null])])); });
          feedbackFor(f.id).forEach(function (x) { any = true; cell.appendChild(feedbackRow(x, false)); });
          if (!any) cell.appendChild(h("p", { class: "mut sm", text: "Nobody has reviewed this one yet." }));
          cell.appendChild(h("button", { class: "btn sm", type: "button", style: "margin-top:8px", onclick: function () { R.open = false; S.open = true; S.tab = "page"; saveUi(); goTo(f.open, f.dash); render(true); } }, ["Open this feature"]));
          tb.appendChild(h("tr", { class: "x" }, [cell]));
        }
      });
    }
    drawBody();
    return h("div", { class: "res", role: "dialog", "aria-label": "Results" }, [head, h("div", { class: "bhelp", text: owner ? "Everyone's grades and calls. The decision column is yours alone." : "Everyone's grades and calls so far. Tap a feature to read each person's take." }), h("div", { class: "rtw" }, [table])]);
  }

  // ---------- comments on a spot ----------
  function deepAt(x, y) {
    var o = off();
    if (x < o.x || y < o.y || x > o.r || y > o.b) return null;
    x -= o.x; y -= o.y;
    var el = AD().elementFromPoint(x, y), guard = 0;
    while (el && el.shadowRoot && guard++ < 6) { var inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el;
  }
  function labelOf(el) {
    var n = el, t = "", guard = 0;
    while (n && guard++ < 5) { t = (n.textContent || "").replace(/\s+/g, " ").trim(); if (t.length >= 2 && t.length <= 140) break; if (t.length > 140) { t = t.slice(0, 80); break; } n = n.parentElement || (n.getRootNode && n.getRootNode().host); }
    return { el: (t && n && n.nodeType === 1) ? n : el, label: t.slice(0, 80), tag: ((t && n && n.tagName) || el.tagName || "").toLowerCase() };
  }
  function findByLabel(p) {
    if (!p.label) return null;
    var hit = null;
    (function walk(r) {
      if (hit) return;
      var all = r.querySelectorAll(p.tag || "*");
      for (var i = 0; i < all.length && !hit; i++) { var e = all[i]; if (e === host) continue; var t = (e.textContent || "").replace(/\s+/g, " ").trim(); if (t.slice(0, 80) === p.label) { var rc = e.getBoundingClientRect(); if (rc.width && rc.height) hit = e; } }
      if (!hit) { var every = r.querySelectorAll("*"); for (var j = 0; j < every.length && !hit; j++) if (every[j].shadowRoot && every[j] !== host) walk(every[j].shadowRoot); }
    })(AD());
    return hit;
  }
  var markTimer = null;
  function placeMarks() {
    layer.marks.textContent = "";
    if (S.board.open || S.results.open || S.signin || !S.who) return;
    var pins = pinsFor(normPath(S.path)), o = off(), aw = AW();
    pins.forEach(function (x, i) {
      var el = findByLabel(x.p), px, py;
      if (el) { var rc = el.getBoundingClientRect(); px = Math.max(o.x + 14, o.x + rc.left - 4); py = Math.max(o.y + 14, o.y + rc.top - 4); }
      else { px = o.x + (x.p.rx || 0.5) * aw.innerWidth; py = o.y + (x.p.py || 100) - aw.scrollY; }
      if (py < o.y - 20 || py > o.b + 20) return;
      layer.marks.appendChild(h("button", { class: "mk", type: "button", style: "left:" + px + "px;top:" + py + "px", title: nameOf(x.key) + ": " + x.p.text, "aria-label": "Comment " + (i + 1) + " by " + nameOf(x.key), onclick: function () { S.open = true; S.tab = "page"; saveUi(); render(true); var row = root.querySelector('[data-pin="' + x.p.id + '"]'); if (row && row.scrollIntoView) row.scrollIntoView({ block: "center" }); } }, [String(i + 1)]));
    });
  }
  function schedMarks() { if (markTimer) return; markTimer = setTimeout(function () { markTimer = null; if (!S.pick && !S.compose && !drag) placeMarks(); }, 120); }
  window.addEventListener("scroll", schedMarks, true);
  window.addEventListener("resize", schedMarks);
  setInterval(function () { if (!typing() && !S.pick && !S.compose && !S.board.open && !drag) placeMarks(); }, 1500);

  function pickLayer() {
    var catcher = h("div", { class: "catch", onclick: function (e) {
      catcher.style.display = "none";
      var el = deepAt(e.clientX, e.clientY);
      catcher.style.display = "";
      if (!el) return;
      var L = labelOf(el), rc = L.el.getBoundingClientRect(), o = off();
      S.pick = false;
      S.compose = { label: L.label, tag: L.tag, x: e.clientX, y: e.clientY, rect: { l: o.x + rc.left, t: o.y + rc.top, w: rc.width, h: rc.height } };
      render(true);
    } });
    return [catcher, h("div", { class: "hint" }, ["Tap the thing you want to talk about", h("button", { type: "button", onclick: function () { S.pick = false; S.open = !!S.pickBack; render(true); } }, ["Cancel"])])];
  }
  function composeLayer() {
    var c = S.compose, r = c.rect;
    var left = Math.max(12, Math.min(window.innerWidth - 312, c.x - 150)), top = c.y + 18;
    if (top > window.innerHeight - 220) top = Math.max(12, c.y - 210);
    var ta = h("textarea", { placeholder: "What do you think of this?", "aria-label": "Your comment" });
    var pf = pageFeature();
    function saveIt() {
      var text = ta.value.trim(); if (!text) { ta.focus(); return; }
      sendFeedback({ fid: pf ? pf.id : "", path: normPath(S.path), spot: true, label: c.label, tag: c.tag, rx: (c.x - off().x) / AW().innerWidth, py: c.y - off().y + AW().scrollY, text: text.slice(0, 1500) }, function (ok) {
        if (!ok) return;
        S.compose = null; S.open = !!S.pickBack; saveUi(); render(true);
      });
    }
    setTimeout(function () { ta.focus(); }, 30);
    return [
      h("div", { class: "ring", style: "left:" + (r.l - 4) + "px;top:" + (r.t - 4) + "px;width:" + (r.w + 8) + "px;height:" + (r.h + 8) + "px" }),
      h("div", { class: "pop", style: "left:" + left + "px;top:" + top + "px", role: "dialog", "aria-label": "Comment on this spot" }, [h("p", { class: "mut sm", style: "margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", text: "On: " + (c.label || "this spot") }), ta, h("div", { class: "row", style: "margin-top:8px" }, [h("span", { class: "sp" }), h("button", { class: "btn sm", type: "button", onclick: function () { S.compose = null; S.open = !!S.pickBack; render(true); } }, ["Cancel"]), h("button", { class: "btn sm pri", type: "button", onclick: saveIt }, ["Send"])])]),
    ];
  }

  // ---------- moving whole sections around on the live screen ----------
  // A section is a card on the page; sections that sit side by side or stacked in one container can be put in any
  // order. The order is kept per screen, per person, for Desktop and for Phone, and laid over the live page.
  var ARR = { on: false, back: false, who: "", groups: [], drag: false }, arrTouched = [], arrSeen = new WeakSet(), arrAt = 0, arrTimer = null;
  function myScreens(create) { var k = me(); if (!S.data.screens[k]) { if (!create) return { d: {}, m: {} }; S.data.screens[k] = { t: 0, d: {}, m: {} }; } var sc = S.data.screens[k]; if (!sc.d) sc.d = {}; if (!sc.m) sc.m = {}; return sc; }
  function screenOrder(who) { var sc = S.data.screens[who], pg = sc && sc[view()] && sc[view()][normPath(S.path)]; return pg && Object.keys(pg).length ? pg : null; }
  function shownOrder() { return screenOrder(ARR.who && S.data.screens[ARR.who] ? ARR.who : me()); }
  function isCard(e, vw, win) {
    var r = e.getBoundingClientRect(), tap = e.tagName === "BUTTON" || e.tagName === "A";
    if (r.width < (tap ? Math.max(240, vw * 0.6) : Math.min(220, vw * 0.5)) || r.height < (vw < 720 ? 44 : 64)) return false;
    var cs = win.getComputedStyle(e);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed" || cs.position === "sticky") return false;
    var bg = cs.backgroundColor;
    return (parseFloat(cs.borderTopLeftRadius) || 0) >= 8 && ((parseFloat(cs.borderTopWidth) || 0) > 0 || (!!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent"));
  }
  function scanSections() {
    var doc = AD(), win = AW(), base = doc.getElementById("root"), groups = [], roots = [];
    if (!base) return groups;
    var vw = win.innerWidth;
    (function walk(r) { roots.push(r); var all = r.querySelectorAll("*"); for (var i = 0; i < all.length; i++) if (all[i].shadowRoot) walk(all[i].shadowRoot); })(base);
    roots.forEach(function (R) {
      if (!arrSeen.has(R)) { arrSeen.add(R); try { new MutationObserver(arrKick).observe(R, { childList: true, subtree: true }); } catch (e) { /* the timer covers it */ } }
      var all = R.querySelectorAll("div,section,article,button,a,details"), cands = [], i;
      for (i = 0; i < all.length; i++) if (!all[i].closest("nav,aside,header,footer,table") && !(all[i].parentElement && all[i].parentElement.closest("button,a")) && isCard(all[i], vw, win)) cands.push(all[i]);
      var set = new Set(cands), by = new Map(), guard = 0, again = true;
      while (again && guard++ < 6) {
        again = false; by = new Map();
        cands.forEach(function (e) {
          if (!set.has(e)) return;
          for (var p = e.parentElement; p; p = p.parentElement) if (set.has(p)) return;
          var u = e; while (u.parentElement && u.parentElement !== base && u.parentElement.children.length === 1) u = u.parentElement;
          var P = u.parentElement; if (!P) return;
          if (!by.has(P)) by.set(P, []);
          by.get(P).push({ el: u, card: e });
        });
        by.forEach(function (items) {     // a lone card that wraps other cards is the page's frame, not a section: look inside it
          if (items.length !== 1) return;
          var c = items[0].card;
          for (var j = 0; j < cands.length; j++) if (cands[j] !== c && set.has(cands[j]) && c.contains(cands[j])) { set.delete(c); again = true; return; }
        });
      }
      by.forEach(function (items, P) {
        if (items.length < 2) return;
        items.forEach(function (u) { u.label = sectionName(u.card); });
        groups.push({ P: P, units: items, key: "g" + groups.length });
      });
    });
    return groups;
  }
  function sectionName(card) {      // its heading, or the first words printed on it
    var hd = card.querySelector("h1,h2,h3,h4"), t = hd ? hd.textContent : "";
    if (!t.replace(/\s+/g, "")) {
      var all = card.querySelectorAll("*");
      for (var i = 0; i < all.length && !t; i++) for (var n = all[i].firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.replace(/\s+/g, " ").trim().length >= 2) { t = n.nodeValue; break; }
    }
    return (t || card.textContent || "").replace(/\s+/g, " ").trim().slice(0, 36) || "Section";
  }
  function setOrd(el, v) { v = String(v); if (el.style.order !== v) el.style.order = v; }
  function clearOrder(P) {
    if (!P.hasAttribute("data-rv-ord")) return;
    for (var i = 0; i < P.children.length; i++) P.children[i].style.order = "";
    if (P.hasAttribute("data-rv-flex")) { P.style.display = ""; P.style.flexDirection = ""; P.removeAttribute("data-rv-flex"); }
    P.removeAttribute("data-rv-ord");
  }
  function seqOf(g, ord) { var sv = ord && ord[g.key], n = g.units.length; if (sv && sv.n === n && sv.o && sv.o.length === n) return sv.o.slice(); return g.units.map(function (u, i) { return i; }); }
  function applyOrders(groups) {
    var ord = shownOrder();
    groups.forEach(function (g) {
      var sv = ord && ord[g.key], P = g.P, n = g.units.length, kids = P.children, i;
      g.seq = seqOf(g, ord);
      if (!sv || sv.n !== n || !sv.o || sv.o.length !== n) { clearOrder(P); return; }
      if (!/flex|grid/.test(AW().getComputedStyle(P).display)) { P.style.display = "flex"; P.style.flexDirection = "column"; P.setAttribute("data-rv-flex", "1"); }
      var slots = g.units.map(function (u) { return Array.prototype.indexOf.call(kids, u.el); });
      for (i = 0; i < kids.length; i++) setOrd(kids[i], i * 10);
      sv.o.forEach(function (ui, pos) { if (g.units[ui]) setOrd(g.units[ui].el, slots[pos] * 10); });
      if (!P.hasAttribute("data-rv-ord")) { P.setAttribute("data-rv-ord", "1"); arrTouched.push(P); }
    });
  }
  function arrMoved() {       // another screen: undo what was laid over the last one, then look at the new one once it has drawn
    arrTouched.forEach(function (P) { try { clearOrder(P); } catch (e) { /* it is gone with its page */ } });
    arrTouched = []; ARR.groups = []; ARR.who = "";
    [120, 500, 1300].forEach(function (ms) { setTimeout(function () { syncSections(true); }, ms); });
  }
  function arrKick() { if (ARR.drag || (!ARR.on && !shownOrder())) return; if (Date.now() - arrAt > 250) syncSections(true); else if (!arrTimer) arrTimer = setTimeout(function () { arrTimer = null; syncSections(true); }, 260); }
  function syncSections(force) {
    if (ARR.drag || !S.who) return;
    if (S.board.open || S.results.open || S.signin) { layer.arr.textContent = ""; return; }
    if (!ARR.on && !shownOrder() && !arrTouched.length) { if (layer.arr.firstChild) layer.arr.textContent = ""; return; }
    if (!force && Date.now() - arrAt < 900) return;
    arrAt = Date.now();
    try { ARR.groups = scanSections(); applyOrders(ARR.groups); } catch (e) { ARR.groups = []; }
    arrTouched = arrTouched.filter(function (P) { return P.isConnected && P.hasAttribute("data-rv-ord"); });
    drawArrange();
  }
  setInterval(function () { if (!typing()) syncSections(false); }, 1500);
  function saveSeq(g, seq) {
    var sc = myScreens(true), v = view(), path = normPath(S.path), same = seq.every(function (x, i) { return x === i; });
    if (!sc[v][path]) sc[v][path] = {};
    if (same) delete sc[v][path][g.key]; else sc[v][path][g.key] = { n: g.units.length, o: seq };
    if (!Object.keys(sc[v][path]).length) delete sc[v][path];
    sc.t = Date.now(); ARR.who = "";
    save("screens/" + me());
    syncSections(true);
  }
  function resetScreen() { var sc = myScreens(true), v = view(); delete sc[v][normPath(S.path)]; sc.t = Date.now(); save("screens/" + me()); syncSections(true); render(true); toast("Back the way it is today."); }
  function startArrange(back) { ARR.on = true; ARR.back = !!back; ARR.who = ""; S.open = false; S.pick = false; saveUi(); render(true); if (!ARR.groups.length) toast("This screen has no sections to move. Try a dashboard's home."); }
  function stopArrange() { ARR.on = false; ARR.drag = false; S.open = !!ARR.back; saveUi(); render(true); }
  function scrollApp(dy) { var r = document.getElementById("root"); if (AW() === window && document.documentElement.classList.contains("me-rv-dock") && r) r.scrollTop += dy; else AW().scrollBy(0, dy); }
  function placeArr() {
    if (!ARR.on) return;
    var o = off(), wrap = layer.arr.firstChild;
    if (!wrap || !wrap.classList.contains("aw")) return;
    wrap.style.left = o.x + "px"; wrap.style.top = o.y + "px"; wrap.style.width = (o.r - o.x) + "px"; wrap.style.height = (o.b - o.y) + "px";
    ARR.groups.forEach(function (g) { g.units.forEach(function (u) {
      if (!u.frame) return;
      var rc = u.el.getBoundingClientRect();
      u.frame.style.left = rc.left + "px"; u.frame.style.top = rc.top + "px"; u.frame.style.width = rc.width + "px"; u.frame.style.height = rc.height + "px";
      u.handle.style.top = (rc.top >= 16 ? -14 : Math.max(8, Math.min(rc.height - 42, 8 - rc.top))) + "px";      // on the top edge, or held in view while its section scrolls
    }); });
  }
  function drawArrange() {
    layer.arr.textContent = "";
    if (!ARR.on) return;
    var wrap = h("div", { class: "aw" });
    ARR.groups.forEach(function (g) {
      g.units.forEach(function (u, ui) {
        var pos = g.seq.indexOf(ui);
        u.handle = h("div", { class: "ah", title: "Drag to move this section" }, [h("span", { text: "⠿ " + u.label }),
          h("button", { type: "button", "aria-label": "Move " + u.label + " earlier", disabled: pos <= 0, onclick: function () { nudge(g, ui, -1); } }, ["‹"]),
          h("button", { type: "button", "aria-label": "Move " + u.label + " later", disabled: pos >= g.seq.length - 1, onclick: function () { nudge(g, ui, 1); } }, ["›"])]);
        u.handle.addEventListener("pointerdown", function (e) { if (e.button || e.target.closest("button")) return; dragSection(e, g, ui); });
        u.frame = h("div", { class: "af" }, [u.handle]);
        wrap.appendChild(u.frame);
      });
    });
    layer.arr.appendChild(wrap);
    layer.arr.appendChild(h("div", { class: "abar", role: "dialog", "aria-label": "Moving sections" }, [h("span", { text: !ARR.groups.length ? "No sections to move on this screen." : narrow() ? "Drag a tag, or tap ‹ ›." : "Drag a section by its tag, or tap ‹ › to move it." }),
      screenOrder(me()) ? h("button", { class: "btn sm", type: "button", onclick: resetScreen }, ["Put it back"]) : null,
      h("button", { class: "btn sm pri", type: "button", onclick: stopArrange }, ["Done"])]));
    placeArr();
  }
  function nudge(g, ui, d) { var seq = g.seq.slice(), i = seq.indexOf(ui), j = i + d; if (i < 0 || j < 0 || j >= seq.length) return; seq.splice(i, 1); seq.splice(j, 0, ui); saveSeq(g, seq); }
  function dragSection(e, g, ui) {
    e.preventDefault();
    var sx = e.clientX, sy = e.clientY, moved = false, ghost = null, tgt = -1, after = false, src = g.units[ui];
    function mv(ev) {
      if (!moved) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return; moved = true; ARR.drag = true; ghost = h("div", { class: "ag", text: src.label }); layer.arr.appendChild(ghost); src.frame.classList.add("src"); }
      ev.preventDefault();
      ghost.style.left = (ev.clientX + 14) + "px"; ghost.style.top = (ev.clientY + 14) + "px";
      var o = off(), x = ev.clientX - o.x, y = ev.clientY - o.y, pw = g.P.getBoundingClientRect().width || 1;
      if (ev.clientY > o.b - 70) scrollApp(18); else if (ev.clientY < o.y + 70) scrollApp(-18);
      tgt = -1;
      g.units.forEach(function (u, j) {
        u.frame.classList.remove("tgt", "l", "r", "t", "b");
        if (j === ui || tgt >= 0) return;
        var rc = u.el.getBoundingClientRect();
        if (x < rc.left || x > rc.right || y < rc.top || y > rc.bottom) return;
        tgt = j;
        var side = rc.width < pw * 0.8;       // it shares its row, so left and right are before and after
        after = side ? x > rc.left + rc.width / 2 : y > rc.top + rc.height / 2;
        u.frame.classList.add("tgt", side ? (after ? "r" : "l") : (after ? "b" : "t"));
      });
      placeArr();
    }
    function up() {
      window.removeEventListener("pointermove", mv, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      ARR.drag = false;
      if (!moved) return;
      if (tgt < 0) { syncSections(true); return; }
      var seq = g.seq.slice(); seq.splice(seq.indexOf(ui), 1);
      seq.splice(seq.indexOf(tgt) + (after ? 1 : 0), 0, ui);
      saveSeq(g, seq);
    }
    window.addEventListener("pointermove", mv, true); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
  }
  window.addEventListener("scroll", placeArr, true);
  window.addEventListener("resize", function () { if (ARR.on) syncSections(true); });
  setInterval(placeArr, 300);

  // ---------- the layout board ----------
  var drag = null, menuEl = null;
  function closeMenu() { if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl); menuEl = null; }
  function openMenu(anchor, build) {
    closeMenu();
    var rc = anchor.getBoundingClientRect();
    menuEl = h("div", { class: "menu", role: "menu" });
    build(menuEl);
    layer.over.appendChild(menuEl);
    var mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
    menuEl.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, rc.right - mw)) + "px";
    menuEl.style.top = (rc.bottom + mh + 8 > window.innerHeight ? Math.max(8, rc.top - mh - 4) : rc.bottom + 4) + "px";
    setTimeout(function () { var off = function (e) { if (menuEl && e.composedPath().indexOf(menuEl) < 0) { closeMenu(); root.removeEventListener("pointerdown", off, true); } }; root.addEventListener("pointerdown", off, true); }, 0);
  }
  function removeCard(b, cid) { b.groups.forEach(function (g) { g.cards = g.cards.filter(function (c) { return c !== cid; }); }); b.cut = (b.cut || []).filter(function (c) { return c !== cid; }); }

  function boardView() {
    var bid = S.board.id, def = BOARD[bid], ro = !!S.board.whose && S.board.whose !== me();
    var b = ro ? (getBoard(S.board.whose, bid) || defaultBoard(bid)) : myBoard(bid, false);
    if (!b.cut) b.cut = []; if (!b.merged) b.merged = {}; if (!b.ideas) b.ideas = {}; if (!b.notes) b.notes = {};
    function edit(fn, soon) { var mb = myBoard(bid, true); if (!mb.cut) mb.cut = []; if (!mb.merged) mb.merged = {}; if (!mb.ideas) mb.ideas = {}; if (!mb.notes) mb.notes = {}; fn(mb); touchBoard(bid, soon); }
    var bs = h("select", { "aria-label": "Which board", onchange: function () { S.board.id = bs.value; S.board.whose = ""; S.board.ptab = 0; saveUi(); render(true); } });
    DATA.boards.forEach(function (x) { var o = h("option", { value: x.id, text: x.name }); if (x.id === bid) o.selected = true; bs.appendChild(o); });
    var ws = h("select", { "aria-label": "Whose arrangement", onchange: function () { S.board.whose = ws.value; render(true); } });
    ws.appendChild(h("option", { value: "", text: "My arrangement" }));
    arrangers(bid).forEach(function (w) { if (w === me()) return; var o = h("option", { value: w, text: nameOf(w) + "'s arrangement" }); if (S.board.whose === w) o.selected = true; ws.appendChild(o); });
    var phone = view() === "m", mineHere = !!rawBoard(me(), bid);
    var seg = h("div", { class: "seg", role: "group", "aria-label": "Arrange or preview" }, [["", "Arrange"], ["1", "Preview"]].map(function (o) { return h("button", { type: "button", "aria-pressed": (!!S.board.preview) === (!!o[0]) ? "true" : "false", text: o[1], onclick: function () { S.board.preview = !!o[0]; saveUi(); render(true); } }); }));
    var head = h("div", { class: "bh" }, [h("h2", { text: "Layout board" }), viewSeg(true), bs, ws, seg, h("span", { class: "sp" }),
      !ro && mineHere ? h("button", { class: "btn sm", type: "button", onclick: function (e) { openMenu(e.currentTarget, function (m) { m.appendChild(h("div", { class: "mh", text: phone ? "Make the phone layout follow your desktop one again?" : "Put it back the way it is today?" })); m.appendChild(h("button", { type: "button", text: phone ? "Yes, match desktop" : "Yes, start over", onclick: function () { closeMenu(); delete S.data.boards[me() + "__" + vk(bid)]; save("boards/" + me() + "__" + vk(bid)); render(true); } })); m.appendChild(h("button", { type: "button", text: "Keep my arrangement", onclick: closeMenu })); }); } }, [phone ? "Match desktop" : "Start over"]) : null,
      h("button", { class: "btn sm pri", type: "button", onclick: function () { S.board.open = false; S.open = true; S.tab = "layout"; saveUi(); render(true); } }, ["Done"])]);
    var help = h("div", { class: "bhelp", text: ro ? "You're looking at " + nameOf(S.board.whose) + "'s arrangement. Switch back to yours to make changes." : (narrow() ? "Tap a card's ⋯ to move it. " : "Drag a card by its grip, or use its ⋯. ") + (phone && !mineHere ? "Same as your desktop layout until you change it. " : "") + (boardChanged(me(), bid) ? "Saved " + ago(b.t) + "." : "This is how it is today.") });
    var cols = h("div", { class: "cols" });

    function cardEl(cid, gid) {
      var f = FB[cid], idea = !f, merged = b.merged[cid] || [];
      var tx = h("div", { class: "tx" }, [h("b", { text: cardTitle(b, cid) }), h("span", { text: idea ? ((b.ideas[cid] || {}).note || "New idea") : f.desc.length > 84 ? f.desc.slice(0, 82) + "…" : f.desc })]);
      if (b.notes[cid]) tx.appendChild(h("span", { style: "color:#FDE68A", text: "Note: " + b.notes[cid] }));
      if (merged.length) { var mg = h("div", { class: "mg" }); merged.forEach(function (mid) { mg.appendChild(h("button", { type: "button", disabled: ro, title: ro ? "" : "Split it back out", text: "+ " + cardTitle(b, mid) + (ro ? "" : " ×"), onclick: function () { if (ro) return; edit(function (mb) { mb.merged[cid] = (mb.merged[cid] || []).filter(function (x) { return x !== mid; }); if (!mb.merged[cid].length) delete mb.merged[cid]; var g = mb.groups.filter(function (x) { return x.cards.indexOf(cid) >= 0; })[0] || mb.groups[0]; if (g) g.cards.splice(g.cards.indexOf(cid) + 1, 0, mid); }); render(true); } })); }); tx.appendChild(mg); }
      var el = h("div", { class: "bc" + (idea ? " idea" : ""), "data-card": cid }, [h("span", { class: "gr", "aria-hidden": "true", text: "⠿" }), tx]);
      if (!ro) {
        el.appendChild(h("button", { class: "ib", type: "button", "aria-label": "Options for " + cardTitle(b, cid), onclick: function (e) {
          openMenu(e.currentTarget, function (m) {
            if (gid !== "__cut") {
              var here = b.groups.filter(function (x) { return x.id === gid; })[0], at = here ? here.cards.indexOf(cid) : -1;
              var step = function (d) { return function () { closeMenu(); edit(function (mb) { var g = mb.groups.filter(function (x) { return x.id === gid; })[0]; if (!g) return; var i = g.cards.indexOf(cid), j = d === "top" ? 0 : i + d; if (i < 0 || j < 0 || j >= g.cards.length) return; g.cards.splice(i, 1); g.cards.splice(j, 0, cid); }); render(true); }; };
              if (b.groups.length > 1) m.appendChild(h("button", { type: "button", text: "Move to another group…", onclick: function () { openMenu(el, function (m2) {
                m2.appendChild(h("div", { class: "mh", text: "Move it to which group?" }));
                b.groups.forEach(function (g) { if (g.id === gid) return; m2.appendChild(h("button", { type: "button", text: (g.name || "Group") + (g.kind && g.kind !== "section" ? " · " + (g.kind === "tab" ? "tab" : "accordion") : ""), onclick: function () { closeMenu(); edit(function (mb) { removeCard(mb, cid); var mg = mb.groups.filter(function (x) { return x.id === g.id; })[0]; if (mg) mg.cards.push(cid); }); render(true); } })); });
              }); } }));
              if (at > 0) m.appendChild(h("button", { type: "button", text: "Move up", onclick: step(-1) }));
              if (here && at >= 0 && at < here.cards.length - 1) m.appendChild(h("button", { type: "button", text: "Move down", onclick: step(1) }));
              if (at > 1) m.appendChild(h("button", { type: "button", text: "Move to the top", onclick: step("top") }));
            }
            m.appendChild(h("button", { type: "button", text: "Combine with…", onclick: function (ev) { var anchor = el; openMenu(anchor, function (m2) { m2.appendChild(h("div", { class: "mh", text: "Fold which feature into this one?" })); var any = false; b.groups.forEach(function (g) { g.cards.forEach(function (oc) { if (oc === cid) return; any = true; m2.appendChild(h("button", { type: "button", text: cardTitle(b, oc), onclick: function () { closeMenu(); edit(function (mb) { removeCard(mb, oc); mb.merged[cid] = (mb.merged[cid] || []).concat([oc], mb.merged[oc] || []); delete mb.merged[oc]; }); render(true); } })); }); }); if (!any) m2.appendChild(h("div", { class: "mh", text: "Nothing else on this board" })); }); void ev; } }));
            m.appendChild(h("button", { type: "button", text: b.notes[cid] ? "Edit the note" : "Add a note", onclick: function () { closeMenu(); var anchor = el; openMenu(anchor, function (m2) { var ta = h("textarea", { value: b.notes[cid] || "", placeholder: "Why here, or what to change", style: "min-height:64px" }); m2.style.padding = "10px"; m2.style.width = "260px"; m2.appendChild(ta); m2.appendChild(h("div", { class: "row", style: "margin-top:8px" }, [h("span", { class: "sp" }), h("button", { class: "btn sm pri", type: "button", style: "width:auto", onclick: function () { var v = ta.value.trim().slice(0, 400); closeMenu(); edit(function (mb) { if (v) mb.notes[cid] = v; else delete mb.notes[cid]; }); render(true); } }, ["Save note"])])); setTimeout(function () { ta.focus(); }, 20); }); } }));
            if (gid === "__cut") m.appendChild(h("button", { type: "button", text: "Bring it back", onclick: function () { closeMenu(); edit(function (mb) { removeCard(mb, cid); (mb.groups[0] || (mb.groups[0] = { id: uid(), name: "Group", kind: "section", cards: [] })).cards.push(cid); }); render(true); } }));
            else m.appendChild(h("button", { type: "button", text: idea ? "Remove this idea" : "Cut it", onclick: function () { closeMenu(); edit(function (mb) { removeCard(mb, cid); if (idea) { delete mb.ideas[cid]; delete mb.notes[cid]; } else mb.cut.push(cid); }); render(true); } }));
            if (f && !f.section) m.appendChild(h("button", { type: "button", text: "Open this feature", onclick: function () { closeMenu(); S.board.open = false; S.open = true; S.tab = "page"; saveUi(); goTo(f.open, f.dash); render(true); } }));
          });
        } }, ["⋯"]));
        el.addEventListener("pointerdown", function (e) {
          if (e.button || e.target.closest("button")) return;
          var grip = e.target.closest(".gr");
          if (e.pointerType !== "mouse" && !grip) return;
          var sx = e.clientX, sy = e.clientY, started = false, rc = el.getBoundingClientRect();
          function move(ev) {
            if (!started) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return; started = true; closeMenu(); var g = el.cloneNode(true); g.className = "bc ghost" + (idea ? " idea" : ""); W.appendChild(g); el.classList.add("drag"); drag = { cid: cid, ghost: g, dx: sx - rc.left, dy: sy - rc.top, ins: h("div", { class: "ins" }), to: null, at: 0 }; }
            ev.preventDefault();
            drag.ghost.style.left = (ev.clientX - drag.dx) + "px"; drag.ghost.style.top = (ev.clientY - drag.dy) + "px";
            var crc = cols.getBoundingClientRect();
            if (ev.clientX > crc.right - 50) cols.scrollLeft += 14; else if (ev.clientX < crc.left + 50) cols.scrollLeft -= 14;
            var over = null;
            root.elementsFromPoint(ev.clientX, ev.clientY).some(function (n) { var c = n.closest && n.closest(".col"); if (c) { over = c; return true; } return false; });
            Array.prototype.forEach.call(cols.querySelectorAll(".col.over"), function (c) { c.classList.remove("over"); });
            if (drag.ins.parentNode) drag.ins.parentNode.removeChild(drag.ins);
            drag.to = null;
            if (over) {
              over.classList.add("over");
              var list = over.querySelector(".cl"), cards = Array.prototype.filter.call(list.querySelectorAll(".bc"), function (c) { return c !== el; }), at = cards.length;
              for (var i = 0; i < cards.length; i++) { var r2 = cards[i].getBoundingClientRect(); if (ev.clientY < r2.top + r2.height / 2) { at = i; break; } }
              if (at < cards.length) list.insertBefore(drag.ins, cards[at]); else list.appendChild(drag.ins);
              drag.to = over.getAttribute("data-col"); drag.at = at;
            }
          }
          function up() {
            window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
            if (!started) return;
            var d = drag; drag = null;
            if (d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
            if (d.to) edit(function (mb) {
              removeCard(mb, cid);
              if (d.to === "__cut") { if (mb.ideas[cid]) { delete mb.ideas[cid]; delete mb.notes[cid]; } else mb.cut.splice(Math.min(d.at, mb.cut.length), 0, cid); }
              else { var g = mb.groups.filter(function (x) { return x.id === d.to; })[0]; if (g) g.cards.splice(Math.min(d.at, g.cards.length), 0, cid); }
            });
            render(true);
          }
          window.addEventListener("pointermove", move, true); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
        });
      }
      return el;
    }

    b.groups.forEach(function (g, gi) {
      var nameEl = ro ? h("div", { class: "cname", text: g.name }) : h("input", { type: "text", value: g.name, "aria-label": "Group name", maxlength: "40", oninput: function () { var v = nameEl.value; edit(function (mb) { var mg = mb.groups.filter(function (x) { return x.id === g.id; })[0]; if (mg) mg.name = v.slice(0, 40); }, true); } });
      var ks = h("select", { "aria-label": "Show this group as", disabled: ro, onchange: function () { edit(function (mb) { var mg = mb.groups.filter(function (x) { return x.id === g.id; })[0]; if (mg) mg.kind = ks.value; }); render(true); } });
      KINDS.forEach(function (k) { var o = h("option", { value: k[0], text: k[1] }); if ((g.kind || "section") === k[0]) o.selected = true; ks.appendChild(o); });
      var tools = h("div", { class: "cm" }, [ks]);
      if (!ro) {
        tools.appendChild(h("button", { class: "ib", type: "button", title: "Move this group left", "aria-label": "Move this group left", disabled: gi === 0, onclick: function () { edit(function (mb) { var i = mb.groups.map(function (x) { return x.id; }).indexOf(g.id); if (i > 0) { var t = mb.groups[i - 1]; mb.groups[i - 1] = mb.groups[i]; mb.groups[i] = t; } }); render(true); } }, ["←"]));
        tools.appendChild(h("button", { class: "ib", type: "button", title: "Move this group right", "aria-label": "Move this group right", disabled: gi === b.groups.length - 1, onclick: function () { edit(function (mb) { var i = mb.groups.map(function (x) { return x.id; }).indexOf(g.id); if (i >= 0 && i < mb.groups.length - 1) { var t = mb.groups[i + 1]; mb.groups[i + 1] = mb.groups[i]; mb.groups[i] = t; } }); render(true); } }, ["→"]));
        tools.appendChild(h("button", { class: "ib", type: "button", title: "Remove this group (its cards move to the next one)", "aria-label": "Remove this group", onclick: function () { edit(function (mb) { var i = mb.groups.map(function (x) { return x.id; }).indexOf(g.id); if (i < 0) return; var gone = mb.groups.splice(i, 1)[0]; if (gone.cards.length) { if (!mb.groups.length) mb.groups.push({ id: uid(), name: "Group", kind: "section", cards: [] }); var to = mb.groups[Math.min(i, mb.groups.length - 1)]; to.cards = to.cards.concat(gone.cards); } }); render(true); } }, ["×"]));
      }
      tools.appendChild(h("span", { class: "cnt", text: String(g.cards.length) }));
      var list = h("div", { class: "cl" });
      g.cards.forEach(function (cid) { if (FB[cid] || b.ideas[cid]) list.appendChild(cardEl(cid, g.id)); });
      var col = h("section", { class: "col", "data-col": g.id, "aria-label": g.name }, [h("div", { class: "ch" }, [nameEl, tools]), list]);
      if (!ro) col.appendChild(h("button", { class: "addc", type: "button", onclick: function (e) { openMenu(e.currentTarget, function (m) { var ti = h("input", { type: "text", placeholder: "Name the idea", maxlength: "60" }), no = h("textarea", { placeholder: "What would it do?", style: "min-height:56px;margin-top:6px" }); m.style.padding = "10px"; m.style.width = "260px"; m.appendChild(ti); m.appendChild(no); m.appendChild(h("div", { class: "row", style: "margin-top:8px" }, [h("span", { class: "sp" }), h("button", { class: "btn sm pri", type: "button", style: "width:auto", onclick: function () { var t = ti.value.trim(); if (!t) { ti.focus(); return; } closeMenu(); edit(function (mb) { var id = "idea-" + uid(); mb.ideas[id] = { title: t.slice(0, 60), note: no.value.trim().slice(0, 300) }; var mg = mb.groups.filter(function (x) { return x.id === g.id; })[0]; if (mg) mg.cards.push(id); }); render(true); } }, ["Add it"])])); setTimeout(function () { ti.focus(); }, 20); }); } }, ["+ Add an idea"]));
      cols.appendChild(col);
    });
    if (!ro) cols.appendChild(h("button", { class: "addg", type: "button", onclick: function () { edit(function (mb) { mb.groups.push({ id: uid(), name: "New group", kind: "tab", cards: [] }); }); render(true); setTimeout(function () { var c = root.querySelector(".cols"); if (c) c.scrollLeft = c.scrollWidth; }, 30); } }, ["+ Add a group"]));
    var cutList = h("div", { class: "cl" });
    b.cut.forEach(function (cid) { if (FB[cid]) cutList.appendChild(cardEl(cid, "__cut")); });
    cols.appendChild(h("section", { class: "col bin", "data-col": "__cut", "aria-label": "Cut" }, [h("div", { class: "ch" }, [h("div", { class: "cname", style: "color:#FECDD3", text: "Cut" }), h("div", { class: "cm" }, [h("span", { class: "mut sm", text: "Drop here what shouldn't be on this dashboard" }), h("span", { class: "cnt", text: String(b.cut.length) })])]), cutList]));
    if (S.board.preview) return h("div", { class: "board", role: "dialog", "aria-label": "Layout preview" }, [head, previewEl(b, def, ro)]);
    return h("div", { class: "board", role: "dialog", "aria-label": "Layout board" }, [head, help, cols]);
  }

  // The board drawn as the menu or screen it describes: sections stay open, tabs become a tab bar, accordions fold.
  var ACCENT = { organizer: "#F26A1E", venue: "#2FB8A2", promoter: "#FF5A8E", creator: "#C084FC", door: "#4C8DFF" };
  function previewEl(b, def, ro) {
    var stack = /-home$/.test(def.id) || view() === "m", live = function (g) { return g.cards.filter(function (c) { return FB[c] || (b.ideas || {})[c]; }); };
    var tabs = b.groups.filter(function (g) { return g.kind === "tab"; }), main = b.groups.filter(function (g) { return g.kind !== "tab"; }), pages = [];
    if (main.length) pages.push({ name: tabs.length ? "Main" : "", groups: main });
    tabs.forEach(function (g) { pages.push({ name: g.name || "Tab", groups: [g], tab: true }); });
    var cur = Math.max(0, Math.min(S.board.ptab || 0, pages.length - 1)), page = pages[cur];
    function tile(cid) {
      var f = FB[cid], idea = !f ? b.ideas[cid] : null, merged = ((b.merged || {})[cid] || []).map(function (m) { return cardTitle(b, m); });
      var kids = [idea ? h("span", { class: "tag", text: "New idea" }) : null, h("b", { text: cardTitle(b, cid) + (merged.length ? " + " + merged.join(" + ") : "") }), h("span", { text: idea ? (idea.note || "") : f.desc }), (b.notes || {})[cid] ? h("span", { class: "nt", text: "Note: " + b.notes[cid] }) : null];
      if (f && !f.section) return h("button", { class: "pvt", type: "button", title: "Open this feature", onclick: function () { S.board.open = false; S.open = true; S.tab = "page"; saveUi(); goTo(f.open, f.dash); render(true); } }, kids);
      return h("div", { class: "pvt" + (idea ? " idea" : "") }, kids);
    }
    function grid(g) { var cs = live(g); return cs.length ? h("div", { class: "pvgrid" + (stack ? " stack" : "") }, cs.map(tile)) : h("p", { class: "pvempty", text: "Nothing in here yet." }); }
    var inner = h("div", { class: "pvin" + (view() === "m" ? " ph" : "") }, [h("div", { class: "pvh" }, [h("p", { class: "eyebrow", style: "color:var(--pa)", text: VNAMES[view()] + " · " + (ro ? nameOf(S.board.whose) + "'s layout" : boardChanged(me(), def.id) ? "Your layout" : "How it is today") }), h("h3", { text: def.name.replace(/^.*?: /, "").replace(/^./, function (c) { return c.toUpperCase(); }) + " · " + (DASH[def.dash] || {}).name }), h("p", { class: "sm", text: stack ? "The parts of the screen in the order you put them, top to bottom." : "The menu the way you arranged it. Tap a feature to open it." })])]);
    if (pages.length > 1) inner.appendChild(h("div", { class: "pvtabs", role: "tablist" }, pages.map(function (pg, i) { return h("button", { type: "button", role: "tab", "aria-selected": i === cur ? "true" : "false", text: pg.name, onclick: function () { S.board.ptab = i; render(true); } }); })));
    if (!page) inner.appendChild(h("p", { class: "pvempty", text: "This board has no groups yet." }));
    else page.groups.forEach(function (g) {
      if (g.kind === "accordion") {
        var open = !!S.board.acc[g.id];
        inner.appendChild(h("div", { class: "pvacc" }, [h("button", { type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { S.board.acc[g.id] = !open; render(true); } }, [h("span", { text: g.name || "Group" }), h("i", { text: String(live(g).length) }), h("span", { class: "sp" }), h("span", { class: "mut", text: open ? "–" : "+" })]), open ? h("div", { class: "in" }, [grid(g)]) : null]));
      } else if (page.tab) inner.appendChild(h("div", { class: "pvsec" }, [grid(g)]));
      else inner.appendChild(h("div", { class: "pvsec" }, [h("h4", { text: g.name || "Group" }), grid(g)]));
    });
    var cut = (b.cut || []).filter(function (c) { return FB[c]; });
    if (cut.length) inner.appendChild(h("p", { class: "pvcut", text: "Cut from this dashboard: " + cut.map(function (c) { return FB[c].title; }).join(", ") + "." }));
    return h("div", { class: "pv", style: "--pa:" + (ACCENT[def.dash] || ACCENT.organizer) }, [inner]);
  }

  var keepScroll = { x: 0, lists: {} };
  function renderOver() {
    var oldR0 = root.querySelector(".rtw"), keepR = oldR0 ? oldR0.scrollTop : 0;
    var oldCols = root.querySelector(".cols");
    if (oldCols) { keepScroll.x = oldCols.scrollLeft; Array.prototype.forEach.call(oldCols.querySelectorAll(".col"), function (c) { var l = c.querySelector(".cl"); if (l) keepScroll.lists[c.getAttribute("data-col")] = l.scrollTop; }); }
    menuEl = null;
    layer.over.textContent = "";
    if (!S.who) return;
    if (S.signin) { layer.over.appendChild(youBox()); return; }
    if (S.results.open && !S.who.owner) S.results.open = false;
    if (S.results.open) { var rs = keepR; layer.over.appendChild(resultsView()); var nr = root.querySelector(".rtw"); if (nr) nr.scrollTop = rs; return; }
    if (S.pick) { pickLayer().forEach(function (n) { layer.over.appendChild(n); }); return; }
    if (S.compose) { composeLayer().forEach(function (n) { layer.over.appendChild(n); }); return; }
    if (S.board.open && S.who) {
      layer.over.appendChild(boardView());
      var nc = root.querySelector(".cols");
      if (nc) { nc.scrollLeft = keepScroll.x; Array.prototype.forEach.call(nc.querySelectorAll(".col"), function (c) { var l = c.querySelector(".cl"), v = keepScroll.lists[c.getAttribute("data-col")]; if (l && v) l.scrollTop = v; }); }
    }
  }

  // ---------- wiring ----------
  window.addEventListener("tkz-route", function (e) { if (frame) return; S.path = e.detail || ""; arrMoved(); var r = document.getElementById("root"); if (r && document.documentElement.classList.contains("me-rv-dock")) r.scrollTop = 0; if (!S.pick && !S.compose) render(); });
  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (menuEl) { closeMenu(); return; }
    if (ARR.on && !ARR.drag) { stopArrange(); return; }
    if (S.pick) { S.pick = false; S.open = !!S.pickBack; render(true); } else if (S.compose) { S.compose = null; S.open = !!S.pickBack; render(true); }
  });
  function start() {
    document.body.appendChild(host);
    render(true);
    load();
    setInterval(function () { if (!document.hidden) load(); }, 20000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
