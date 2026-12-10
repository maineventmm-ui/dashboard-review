/* TICKETZ click-through preview: answers the app's /api calls in the browser
   from responses recorded off the real backend. No network, nothing saved. */
(function () {
  "use strict";
  var REC = window.__TKZ_REC || {};
  var ROLES = ["guest", "attendee", "organizer", "promoter"];
  var LABEL = { guest: "Guest", attendee: "Attendee", organizer: "Organizer", promoter: "Promoter", admin: "Admin" };
  var HOME = { guest: "/", attendee: "/my-tickets", organizer: "/organizer", promoter: "/promoter", admin: "/admin" };

  // ---- storage that never throws (the app reads sessionStorage directly) ----
  var mem = {};
  var memStore = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; },
    clear: function () { mem = {}; },
    key: function (i) { return Object.keys(mem)[i] || null; },
    get length() { return Object.keys(mem).length; }
  };
  var store;
  try { store = window.sessionStorage; store.setItem("__t", "1"); store.removeItem("__t"); }
  catch (e) {
    store = memStore;
    try { Object.defineProperty(window, "sessionStorage", { value: memStore, configurable: true }); } catch (e2) {}
  }
  function sget(k) { try { return store.getItem(k); } catch (e) { return memStore.getItem(k); } }
  function sset(k, v) { try { store.setItem(k, v); } catch (e) { memStore.setItem(k, v); } }
  function sdel(k) { try { store.removeItem(k); } catch (e) { memStore.removeItem(k); } }

  // ---- load the app bundle by absolute URL before the path is rewritten ----
  var APP_SRC = new URL("static/js/app.js", location.href).href;
  function loadApp() {
    var sc = document.createElement("script");
    sc.src = APP_SRC;
    document.body.appendChild(sc);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadApp); else loadApp();

  // ---- event artwork bundled with the preview (outside photo hosts are blocked in the panel) ----
  var IMG_BASE = new URL("img/", location.href).href;
  var IMG_MAP = {
    "13331340": "conference-gold", "1563841930606": "summit", "1744779456869": "artist-moneybagg",
    "1459749411175": "artist-rodwave", "1533174072545": "club-magenta", "1770287329282": "conference-green",
    "4218027": "artist-gucci", "29872348": "artist-sza", "1514525253161": "artist-newedition",
    "31719679": "artist-dejloaf", "1565035010268": "artist-wutang", "1778501138238": "artist-lox",
    "1470225620780": "concert-blue", "1470229722913": "concert-gold",
    "1758272420977": "conference-blue", "1758598305805": "summit"
  };
  window.__TKZ_IMG_BASE = IMG_BASE;
  var PHOTO_RE = /https:\/\/images\.(?:pexels|unsplash)\.com\/[^"\\\s]+/g;
  function localImage(url) {
    for (var id in IMG_MAP) if (url.indexOf(id) >= 0) return IMG_BASE + IMG_MAP[id] + ".jpg";
    return null;
  }
  // events that share a stock photo but should get their own picture
  var BY_TITLE = [["Goggins", "artist-goggins"]];
  function walk(o) {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (typeof o.title === "string" && typeof o.cover_image === "string") {
      BY_TITLE.forEach(function (t) { if (o.title.indexOf(t[0]) >= 0) o.cover_image = IMG_BASE + t[1] + ".jpg"; });
    }
    for (var k in o) if (o[k] && typeof o[k] === "object") walk(o[k]);
  }
  Object.keys(REC).forEach(function (r) {
    Object.keys(REC[r]).forEach(function (k) {
      var v = REC[r][k];
      if (v && v.body && v.body.indexOf("Goggins") >= 0) {
        try { var j = JSON.parse(v.body); walk(j); v.body = JSON.stringify(j); } catch (e) {}
      }
      if (v && v.body && v.body.indexOf("images.") >= 0) {
        v.body = v.body.replace(PHOTO_RE, function (u) { return localImage(u) || u; });
      }
    });
  });

  // ---- routing: the app expects to live at "/" ----
  var ORIGIN_HREF = sget("tkz_preview_origin") || location.href;
  sset("tkz_preview_origin", ORIGIN_HREF);
  var start = sget("tkz_preview_next") || ({ attendee: "/my-tickets", promoter: "/promoter", guest: "/" }[sget("tkz_preview_role")] || "/dashboard/promoter");
  sdel("tkz_preview_next");
  window.__TKZ_START = start;
  if (!window.__TKZ_MEMORY_ROUTER) { try { history.replaceState(null, "", start); } catch (e) {} }

  var role = sget("tkz_preview_role") || "organizer";
  if (!sget("tkz_preview_role")) { sset("tkz_preview_role", "organizer"); sset("tkz_authed", "1"); }
  if (ROLES.indexOf(role) < 0) role = "guest";

  function setRole(r) {
    role = r;
    sset("tkz_preview_role", r);
    if (r === "guest") sdel("tkz_authed"); else sset("tkz_authed", "1");
  }
  function switchTo(r) {
    setRole(r);
    sset("tkz_preview_next", HOME[r]);
    try { history.replaceState(null, "", ORIGIN_HREF); } catch (e) {}
    location.replace(ORIGIN_HREF);
  }

  function roleForEmail(email) {
    email = String(email || "").toLowerCase().trim();
    if (email.indexOf("@ticketz.demo") < 0) return null;
    var who = email.split("@")[0];
    return ROLES.indexOf(who) > 0 ? who : null;
  }

  // ---- response lookup ----
  function apiPart(url) {
    var s = String(url);
    var i = s.indexOf("/api/");
    if (i < 0) { if (/\/api$/.test(s.split("?")[0])) i = s.indexOf("/api"); else return null; }
    return s.slice(i);
  }
  function json(status, obj) { return { status: status, ct: "application/json", body: JSON.stringify(obj) }; }
  function fallbacks() {
    var order = [role, "guest"];
    if (role === "admin") order.push("organizer");
    if (role === "organizer") order.push("admin");
    return order;
  }

  // ---- sample data for the Box Office home, dated from today ----
  var BOX = (function () {
    var now = new Date(), H = 3600e3, D = 864e5;
    function at(days, hour, min) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, min || 0); return d.toISOString(); }
    function img(n) { return IMG_BASE + n + ".jpg"; }
    function tt(name, price, tot, sold) { return { name: name, price: price, quantity_total: tot, quantity_sold: sold }; }
    var ev = [
      { id: "ev-rnb", title: "R&B Only", slug: "rnb-only", venue: "NOIR Nightclub", city: "Atlanta, GA", start: at(0, 22), img: "flyer-rnb", t: [tt("General Admission", 20, 260, 214), tt("VIP", 35, 90, 90), tt("Section (6 guests)", 500, 12, 11)] },
      { id: "ev-brunch", title: "Sunday Soul Brunch", slug: "sunday-soul-brunch", venue: "The Gallery", city: "Houston, TX", start: at(2, 13), img: "flyer-brunch", t: [tt("General Admission", 35, 220, 141), tt("Brunch table (6 guests)", 600, 10, 6)] },
      { id: "ev-ndo", title: "No Days Off: Art After Dark", slug: "no-days-off-art-after-dark", venue: "Camp North End", city: "Charlotte, NC", start: at(5, 20), img: "fl-nodaysoff", t: [tt("Free RSVP", 0, 400, 233)] },
      { id: "ev-crawl", title: "Crawl Baby Crawl", slug: "crawl-baby-crawl-midtown", venue: "6 bars, Midtown", city: "Atlanta, GA", start: at(6, 19), img: "fl-crawl-midtown", t: [tt("GA wristband", 40, 900, 612), tt("VIP wristband", 60, 200, 148)] },
      { id: "ev-hbcu", title: "HBCU Holiday Kickback", slug: "hbcu-holiday-kickback", venue: "Vice", city: "Charlotte, NC", start: at(12, 22), img: "flyer-hbcu", t: [tt("Before 11 PM", 15, 500, 128), tt("General Admission", 25, 600, 74), tt("Owner's Section (10 guests)", 2000, 4, 1)] },
      { id: "ev-soul", title: "Soul Food Picnic", slug: "soul-food-picnic-cleveland", venue: "Gordon Park", city: "Cleveland, OH", start: at(30, 12), img: "fl-soulfood-cle", t: [tt("General Admission", 25, 2000, 386), tt("Family 4 pack", 80, 300, 41)] },
      { id: "ev-pink", title: "Pink Sunday", slug: "pink-sunday", venue: "SOTO", city: "Houston, TX", start: at(-7, 15), img: "co-fr-pinksunday", t: [tt("General Admission", 25, 400, 352)] },
      { id: "ev-throw", title: "Throwback Thursday", slug: "throwback-thursday", venue: "NOIR Nightclub", city: "Atlanta, GA", start: at(-14, 22), img: "co-fr-throwback", t: [tt("General Admission", 20, 350, 298)] },
      { id: "ev-d1", title: "Horror Story 2027", slug: "horror-story-2027", venue: "", city: "Durham, NC", start: at(320, 22), img: "", draft: true, t: [tt("General Admission", 30, 500, 0)] },
      { id: "ev-d2", title: "New Year's Eve Gala", slug: "nye-gala", venue: "", city: "Charlotte, NC", start: at(25, 21), img: "", draft: true, t: [tt("General Admission", 75, 300, 0)] }
    ];
    var events = ev.map(function (e) {
      var sold = 0, rev = 0, cap = 0;
      e.t.forEach(function (x) { sold += x.quantity_sold; cap += x.quantity_total; rev += x.quantity_sold * x.price; });
      return { id: e.id, title: e.title, slug: e.slug, status: e.draft ? "draft" : "published", start_at: e.start, venue: e.venue, city: e.city,
        cover_image: e.img ? img(e.img) : "", capacity: cap, tickets_sold: sold, revenue: rev, ticket_types: e.t };
    });
    var names = ["Brianna Wells", "Marcus Tate", "Keisha James", "Darnell Price", "Aaliyah Ross", "Jordan Miles", "Tiana Scott", "Chris Bell", "Simone Grant", "Nia Brooks", "Trey Coleman", "Imani Carter", "Kevin Lewis", "Monique Tate", "Andre Hill", "Jasmine Moore", "Dre Carter", "Kia Monroe"];
    var srcs = ["promoter", "direct", "promoter", "discovery", "bio", "direct", "promoter", "embed"];
    var orders = [], k = 0;
    var mins = [2, 9, 18, 26, 41, 64, 75, 110, 160, 230, 300, 420, 600, 800, 1000, 1300];
    for (var i = 0; i < 420; i++) {
      var e = events[[0, 0, 0, 3, 3, 1, 4, 0, 3, 2, 5, 1, 0, 4][i % 14]], t = e.ticket_types[i % e.ticket_types.length];
      var q = t.price >= 500 ? 1 : 1 + (i * 7) % 4, m = i < mins.length ? mins[i] : 1300 + i * 95;
      var ts = new Date(now.getTime() - m * 60e3).toISOString();
      orders.push({ id: "o" + i, event_id: e.id, event_title: e.title, buyer_name: names[i % names.length], buyer_email: "buyer" + i + "@example.com",
        ticket_type_name: t.name, quantity: q, gross_amount: t.price * q, payment_status: "paid", status: "paid", source: srcs[i % srcs.length], created_at: ts, paid_at: ts });
    }
    function daily(days, scale) {
      var out = [];
      for (var d = days - 1; d >= 0; d--) {
        var day = new Date(now.getTime() - d * D), ix = days - d, tk = d > 60 ? 0 : Math.round(scale * (2 + (ix % 5) + (d < 10 ? 6 : 0) + (d < 3 ? 10 : 0)));
        out.push({ day: day.toISOString().slice(0, 10), tickets: tk, cents: tk * 2300, visits: tk * 9 });
      }
      return out;
    }
    var byEvent = events.filter(function (e) { return e.status !== "draft"; }).map(function (e, i) { return { id: e.id, visits: [3920, 1400, 2600, 11200, 7800, 4100, 5200, 4400][i] || 1000, bought_pct: [10.5, 9.1, 12.4, 8.2, 6.3, 7.7, 9.8, 8.9][i] || 8, pace: i === 4 ? "behind" : "on_track", days_left: 12 }; });
    function overview(q) {
      var one = /event_id=/.test(q), dd = daily(90, one ? 1 : 3.4);
      var tk = 0, c = 0, v = 0; dd.forEach(function (x) { tk += x.tickets; c += x.cents; v += x.visits; });
      if (/days=7(&|$)/.test(q)) { dd = dd.slice(-7); tk = 0; c = 0; v = 0; dd.forEach(function (x) { tk += x.tickets; c += x.cents; v += x.visits; }); v = 30800; tk = 1402; c = 3648000; }
      return { daily: dd, totals: { visits: one ? 3920 : v, tickets: tk, cents: c, bought_pct: one ? 10.5 : 8.9 }, by_event: byEvent };
    }
    var sources = { rows: [
      { key: "promoter", label: "Promoter links", visits: 1490, tickets: 141, bought_pct: 9.5 },
      { key: "instagram", label: "Instagram", visits: 1330, tickets: 96, bought_pct: 7.2 },
      { key: "text", label: "Text blasts", visits: 470, tickets: 61, bought_pct: 13 },
      { key: "direct", label: "Your page and shares", visits: 630, tickets: 52, bought_pct: 8.3 }],
      promoters: [{ name: "Kia Monroe", tickets: 58, owed: 29000 }, { name: "Dre Carter", tickets: 41, owed: 20500 }, { name: "Tasha Bell", tickets: 24, owed: 12000 }, { name: "Marcus Hill", tickets: 18, owed: 9000 }] };
    return {
      "GET /api/organizer/events?bo=1": events,
      "GET /api/organizer/orders?bo=1": orders,
      "GET /api/connect/accounts/mine": [{ owner_type: "organizer", onboarding_complete: true, charges_enabled: true, payouts_enabled: true }],
      "GET /api/account/profile": { setup_complete: true, profile: { display_name: "Main Event", month_goal: 90000 } },
      "GET /api/payouts/balances": { advanceable_pool_cents: 1824050, available_cents: 1824050, pending_cents: 7663000 },
      overview: overview, sources: sources
    };
  })();
  function boxAnswer(method, path) {
    if (!window.__TKZ_BOX) return null;
    var noQ = path.split("?")[0], q = path.split("?")[1] || "";
    if (BOX[method + " " + path]) return json(200, BOX[method + " " + path]);
    if (method === "GET" && noQ === "/api/organizer/analytics/overview") return json(200, BOX.overview(q));
    if (method === "GET" && noQ === "/api/organizer/analytics/sources") return json(200, BOX.sources);
    if (BOX[method + " " + noQ] && !/^\/api\/organizer\/(events|orders)$/.test(noQ)) return json(200, BOX[method + " " + noQ]);
    if (method === "PUT" && noQ === "/api/account/goal") return json(200, { ok: true });
    return null;
  }
  function find(method, path) {
    var bx = boxAnswer(method, path); if (bx) return bx;
    var noQ = path.split("?")[0];
    var order = fallbacks();
    for (var i = 0; i < order.length; i++) {
      var d = REC[order[i]] || {};
      if (d[method + " " + path]) return d[method + " " + path];
      if (d[method + " " + noQ]) return d[method + " " + noQ];
      var pre = method + " " + noQ + "?";
      for (var k in d) if (k.indexOf(pre) === 0) return d[k];
    }
    return null;
  }
  function parseBody(body) {
    if (!body || typeof body !== "string") return {};
    try { return JSON.parse(body); } catch (e) { return {}; }
  }

  var MISSES = [];                                   // GETs the sample data had no answer for, so a test can catch an empty screen
  window.__tkzMisses = function () { return MISSES.slice(); };
  window.__tkzFind = function (m, path) { return find(String(m).toUpperCase(), path); };
  window.__tkzSwitch = function (r, path) { if (ROLES.indexOf(r) < 0) return; setRole(r); sset("tkz_preview_next", path || HOME[r]); try { history.replaceState(null, "", ORIGIN_HREF); } catch (e) {} location.replace(ORIGIN_HREF); };
  window.__tkzRole = function () { return role; };

  function resolve(method, url, body) {
    var path = apiPart(url);
    method = String(method || "GET").toUpperCase();
    var p = path.split("?")[0];
    var bx0 = boxAnswer(method, path); if (bx0) return bx0;
    if (typeof window.__tkzMock === "function" && p.indexOf("/api/auth/") !== 0) {
      try {
        var mr = window.__tkzMock(method, path, parseBody(body), role);
        if (mr) return { status: mr.status, ct: "application/json", body: JSON.stringify(mr.body) };
      } catch (e) { if (window.console) console.warn("preview mock", e); }
    }

    if (p === "/api/site-gate/check" || p === "/api/site-gate/unlock") return json(200, { ok: true });
    if (p === "/api/auth/heartbeat") return json(200, { ok: true });
    if (p === "/api/auth/logout") { setRole("guest"); return json(200, { ok: true }); }
    if (p === "/api/auth/login") {
      var r = roleForEmail(parseBody(body).email);
      if (!r || !REC[r] || !REC[r]["POST /api/auth/login"]) {
        return json(401, { detail: "Preview: sign in with organizer@ticketz.demo, promoter@ticketz.demo, or attendee@ticketz.demo (any password), or use the switcher at the bottom." });
      }
      setRole(r);
      return REC[r]["POST /api/auth/login"];
    }
    if (p === "/api/auth/register") { var rr = parseBody(body).role; rr = (rr === "organizer" || rr === "promoter") && REC[rr] ? rr : "attendee"; setRole(rr); return REC[rr]["POST /api/auth/login"]; }
    if (p === "/api/auth/me") {
      if (role === "guest") return json(401, { detail: "Not authenticated" });
      return REC[role]["POST /api/auth/login"];
    }

    var hit = find(method, path);
    if (hit) return hit;
    if (method === "GET") { MISSES.push(path); if (MISSES.length > 200) MISSES.shift(); return json(404, { detail: "This screen's data wasn't captured in the preview." }); }
    if (/\/(visit|track|click|view|join|impression)s?$/.test(p)) return json(200, { ok: true });
    return json(400, { detail: "Preview mode: this action isn't saved. Everything else on the page is real data from the app." });
  }

  // ---- fake XMLHttpRequest (axios) ----
  var RealXHR = window.XMLHttpRequest;
  function FakeXHR() {
    this.readyState = 0; this.status = 0; this.statusText = ""; this.response = null; this.responseText = "";
    this.responseURL = ""; this.responseType = ""; this.timeout = 0; this.withCredentials = false;
    this.onreadystatechange = null; this.onload = null; this.onloadend = null; this.onerror = null;
    this.onabort = null; this.ontimeout = null; this.onprogress = null;
    this._ls = {}; this._rh = {}; this.upload = { addEventListener: function () {}, removeEventListener: function () {} };
  }
  FakeXHR.UNSENT = 0; FakeXHR.OPENED = 1; FakeXHR.HEADERS_RECEIVED = 2; FakeXHR.LOADING = 3; FakeXHR.DONE = 4;
  FakeXHR.prototype.open = function (m, u) { this._m = m; this._u = u; this.readyState = 1; };
  FakeXHR.prototype.setRequestHeader = function (k, v) { this._rh[k] = v; };
  FakeXHR.prototype.addEventListener = function (t, f) { (this._ls[t] = this._ls[t] || []).push(f); };
  FakeXHR.prototype.removeEventListener = function (t, f) { var a = this._ls[t] || []; var i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  FakeXHR.prototype.getAllResponseHeaders = function () { return this._ct ? "content-type: " + this._ct + "\r\n" : ""; };
  FakeXHR.prototype.getResponseHeader = function (n) { return String(n).toLowerCase() === "content-type" ? (this._ct || null) : null; };
  FakeXHR.prototype.overrideMimeType = function () {};
  FakeXHR.prototype.abort = function () { this._aborted = true; this._fire("abort"); this._fire("loadend"); };
  FakeXHR.prototype._fire = function (t) {
    var ev = { type: t, target: this, currentTarget: this, loaded: 0, total: 0, lengthComputable: false };
    var h = this["on" + t]; if (typeof h === "function") h.call(this, ev);
    (this._ls[t] || []).slice().forEach(function (f) { f.call(this, ev); }, this);
  };
  FakeXHR.prototype.send = function (body) {
    var self = this;
    if (!apiPart(self._u)) {
      setTimeout(function () { self.readyState = 4; self._fire("readystatechange"); self._fire("error"); self._fire("loadend"); }, 0);
      return;
    }
    setTimeout(function () {
      if (self._aborted) return;
      var r = resolve(self._m, self._u, body);
      self.status = r.status;
      self.statusText = r.status < 400 ? "OK" : "Error";
      self._ct = r.ct || "application/json";
      self.responseURL = new URL(self._u, location.href).href;
      self.responseText = r.body;
      if (self.responseType === "json") { try { self.response = JSON.parse(r.body); } catch (e) { self.response = null; } }
      else if (self.responseType === "blob") self.response = new Blob([r.body], { type: self._ct });
      else if (self.responseType === "arraybuffer") self.response = new TextEncoder().encode(r.body).buffer;
      else self.response = r.body;
      self.readyState = 4;
      self._fire("readystatechange"); self._fire("load"); self._fire("loadend");
    }, 40 + Math.random() * 80);
  };
  window.XMLHttpRequest = FakeXHR;

  // ---- fetch (a couple of screens use it directly) ----
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (!apiPart(url)) return realFetch ? realFetch(input, init) : Promise.reject(new TypeError("offline"));
    var method = (init && init.method) || (input && input.method) || "GET";
    var r = resolve(method, url, init && init.body);
    return new Promise(function (res) {
      setTimeout(function () { res(new Response(r.body, { status: r.status, headers: { "content-type": r.ct || "application/json" } })); }, 60);
    });
  };

  // ---- photos from outside hosts are blocked in the panel: swap in a styled placeholder ----
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function placeholder(src, alt) {
    var h = hue(src || alt || "x"), a = h % 360, b = (a + 40 + (h >> 8) % 60) % 360;
    var label = String(alt || "").replace(/[<>&"]/g, "").slice(0, 42);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + a + ',45%,22%)"/>' +
      '<stop offset="1" stop-color="hsl(' + b + ',55%,10%)"/></linearGradient>' +
      '<radialGradient id="r" cx=".75" cy=".2" r=".7"><stop offset="0" stop-color="hsla(43,70%,55%,.35)"/><stop offset="1" stop-color="hsla(43,70%,55%,0)"/></radialGradient></defs>' +
      '<rect width="800" height="500" fill="url(#g)"/><rect width="800" height="500" fill="url(#r)"/>' +
      (label ? '<text x="40" y="455" fill="rgba(255,255,255,.55)" font-family="Inter,Arial,sans-serif" font-size="26" font-weight="600">' + label + '</text>' : "") +
      "</svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  document.addEventListener("error", function (e) {
    var el = e.target;
    if (el && el.tagName === "IMG" && !el.dataset.tkzPh) {
      el.dataset.tkzPh = "1";
      el.src = localImage(el.getAttribute("src") || "") || placeholder(el.getAttribute("src"), el.getAttribute("alt"));
    }
  }, true);

  // ---- the "view as" switcher ----
  function mountBar() {
    var css = document.createElement("style");
    css.textContent =
      ".tkz-pv{position:fixed;z-index:2147483000;left:max(12px,env(safe-area-inset-left,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));" +
      "max-width:calc(100vw - 24px);display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px;border-radius:12px;" +
      "background:rgba(14,16,21,.92);border:1px solid #2A2E3A;box-shadow:0 8px 28px rgba(0,0,0,.45);backdrop-filter:blur(8px);" +
      "font:500 12px/1.2 Inter,system-ui,sans-serif;color:#C9CDD6}" +
      ".tkz-pv b{font-weight:600;color:#D4AF37;letter-spacing:.06em;text-transform:uppercase;font-size:10.5px;padding:0 6px}" +
      ".tkz-pv button{all:unset;cursor:pointer;padding:6px 10px;border-radius:8px;color:#C9CDD6}" +
      ".tkz-pv button:hover{background:#1C1F27;color:#fff}.tkz-pv button:focus-visible{outline:2px solid #D4AF37}" +
      ".tkz-pv button[aria-pressed=true]{background:#D4AF37;color:#0A0B0E;font-weight:600}" +
      ".tkz-pv .x{padding:6px 8px;color:#7C8394}" +
      ".tkz-pv .nw{border:1px solid rgba(56,189,248,.45);color:#BAE6FD;background:rgba(56,189,248,.1)}" +
      ".tkz-pv.min .nw{display:none}" +
      "@media (max-width:639px){.tkz-pv{bottom:calc(92px + env(safe-area-inset-bottom,0px))}}" +
      ".tkz-pv.min button:not(.x):not([aria-pressed=true]){display:none}" +
      ".tkz-old{position:fixed;z-index:2147483001;left:12px;bottom:70px;width:min(360px,calc(100vw - 24px));max-height:70vh;overflow:auto;padding:10px;border-radius:12px;background:rgba(14,16,21,.97);border:1px solid #2A2E3A;box-shadow:0 12px 40px rgba(0,0,0,.6);font:500 13px/1.3 Inter,system-ui,sans-serif;color:#C9CDD6}" +
      ".tkz-old[hidden]{display:none}.tkz-old .h{margin:2px 6px 6px;color:#7C8394;font-size:12px}.tkz-old b{display:block;margin:10px 6px 4px;color:#D4AF37;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase}" +
      ".tkz-old button{all:unset;display:block;cursor:pointer;padding:7px 8px;border-radius:7px}.tkz-old button:hover,.tkz-old button:focus-visible{background:#1C1F27;color:#fff}";
    document.head.appendChild(css);
    var bar = document.createElement("div");
    bar.className = "tkz-pv";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Preview: view as");
    var t = document.createElement("b"); t.textContent = "View as"; bar.appendChild(t);
    ROLES.forEach(function (r) {
      var btn = document.createElement("button");
      btn.type = "button"; btn.textContent = LABEL[r];
      btn.setAttribute("aria-pressed", r === role ? "true" : "false");
      btn.addEventListener("click", function () { if (r !== role) switchTo(r); else bar.classList.toggle("min"); });
      bar.appendChild(btn);
    });
    var vn = document.createElement("button");
    vn.type = "button"; vn.className = "nw"; vn.textContent = "Venue";
    vn.addEventListener("click", function () { if (role === "organizer" && window.__tkzNavigate) window.__tkzNavigate("/venue"); else window.__tkzSwitch("organizer", "/venue"); });
    bar.appendChild(vn);
    var nw = document.createElement("button");
    nw.type = "button"; nw.className = "nw"; nw.textContent = "What's new";
    nw.addEventListener("click", function () { if (window.__tkzNavigate) window.__tkzNavigate("/whats-new"); });
    bar.appendChild(nw);
    var OLD = [["Analytics", [["Advanced analytics", "analytics/advanced"], ["Audience map (regions, megaregions, globe)", "analytics/audience"], ["Conversion funnel", "analytics/funnel"], ["Traffic sources", "analytics/traffic"], ["Revenue breakdown", "analytics/revenue"]]], ["Your account", [["Manage events", "events"], ["Orders", "orders"], ["Payouts", "payouts"], ["Bio page", "bio"], ["My team", "team"], ["Event builder", "builder"], ["New tour", "tours/new"]]], ["Fans and smart tools", [["Fan memberships", "memberships"], ["Nightlife Pass", "pass"], ["Morning recap", "recap"], ["Paste a flyer", "flyer"], ["Pricing advisor", "pricing"], ["Find a venue", "venues"]]], ["Sell more", [["Table notify and first access", "table-access"], ["Guest lists and payouts", "guest-lists"], ["Floor plans and seating", "maps"], ["Event options", "event-options"], ["Tonight: open sections", "live"], ["Group pay", "group-pay"], ["Earn your ticket back", "referrals"], ["Smart waitlist", "waitlists"], ["Instagram DMs", "instagram"], ["Presales and auto-replies", "fan-replies"], ["Send a bottle", "gifts"], ["Weekends and bundles", "weekends"], ["Guests and VIPs", "guests"]]], ["Marketing", [["Email marketing", "marketing/email"], ["Text blasts (SMS)", "marketing/sms"], ["Push notifications", "marketing/push"], ["Promo codes", "marketing/promo-codes"], ["Affiliate links", "marketing/affiliate-links"], ["Embedded links", "tools/embeds"]]], ["Extensions", [["Connections", "connections"], ["Integrations", "tools/integrations"], ["Automation rules", "tools/automation"], ["Webhooks and API", "tools/webhooks"], ["Checkout embed", "tools/checkout-embed"], ["Third-party apps", "tools/apps"], ["Influencer marketplace", "marketplace"]]]];
    var op = document.createElement("div"); op.className = "tkz-old"; op.hidden = true;
    var oh = document.createElement("p"); oh.className = "h"; oh.textContent = "The earlier version of each organizer page"; op.appendChild(oh);
    OLD.forEach(function (g) {
      var gh = document.createElement("b"); gh.textContent = g[0]; op.appendChild(gh);
      g[1].forEach(function (it) {
        var a = document.createElement("button"); a.type = "button"; a.textContent = it[0];
        a.addEventListener("click", function () { op.hidden = true; var to = "/organizer/classic/" + it[1]; if (role === "organizer" && window.__tkzNavigate) window.__tkzNavigate(to); else window.__tkzSwitch("organizer", to); });
        op.appendChild(a);
      });
    });
    document.body.appendChild(op);
    var ob = document.createElement("button");
    ob.type = "button"; ob.className = "nw"; ob.textContent = "Old pages";
    ob.addEventListener("click", function () { op.hidden = !op.hidden; });
    bar.appendChild(ob);
    var x = document.createElement("button");
    x.type = "button"; x.className = "x"; x.title = "Collapse"; x.textContent = "–";
    x.addEventListener("click", function () { bar.classList.toggle("min"); x.textContent = bar.classList.contains("min") ? "+" : "–"; });
    bar.appendChild(x);
    if (window.innerWidth < 640) { bar.classList.add("min"); x.textContent = "+"; }
    document.body.appendChild(bar);
  }
  if (window.__TKZ_REVIEW) { /* the team review panel switches dashboards itself */ }
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountBar); else mountBar();
})();
