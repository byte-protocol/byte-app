// BYTE app · Browser: ONE address and search field like a normal browser (owner 15.12. 12:36, 0.53): name.byte or @name opens
// the BYTE site, a normal address goes to the internet through BYTE (a gateway; never this device's own internet, owner 11.12.
// 21:26), words search ByteSearch = ONLY pages of the BYTE network (no internet pages in it); a quiet link under the results
// searches the internet through BYTE. Own browser view (Back, Next, address bar, the way a page came), Share on every result.
// Replaces search.js / bytesearch.js / suggest.js / browse.js. Runs after app.js and shares.js (uses $, ic, esc, I, PAGES,
// AFTER, S, NAV, TITLES, draw, go, toast, meshRaw, loadPage, sanitize, Mesh, MeshNode, SH, SHW, header, goBack, browseOpen).
// The node does the work (/mesh/find, /mesh/suggest): no account, no profile; recent searches stay on this device.
// Since 0.55 ByteSearch is a service in the BYTE network, not a part of the app (owner 15.12. 16:51): the field searches at
// the selected search (ByteSearch from the start, like Google in an ordinary browser; the pill at the left switches, adds
// and removes searches, choosing only), every search goes over BYTE and its few bytes are paid (16:56: shown above the hits),
// and «Get found» submits an own site for 1 BYTE per byte (/mesh/search/query, /search/engines, /search/submit).
"use strict";

Object.assign(I, {
  su_lens: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  fd_x: '<path d="M6 6l12 12M18 6 6 18"/>',
  fd_back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  fd_next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  fd_reload: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
  fd_more: '<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
  fd_share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  fd_repub: '<path d="M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3"/>',
  fd_all: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  fd_page: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5S14.6 18.1 12 20.5M12 3.5C9.4 5.9 8.2 8.7 8.2 12s1.2 6.1 3.8 8.5"/>',
  fd_music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  fd_video: '<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>',
  fd_image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
  fd_file: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4"/>',
  fd_clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  fd_reader: '<path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6"/>',
  fd_trend: '<path d="m4 16 5-5 4 4 7-8"/><path d="M15 7h5v5"/>',
  fd_down: '<path d="m7 10 5 5 5-5"/>',
  fd_plus: '<path d="M12 5v14M5 12h14"/>',
  fd_check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  fd_rocket: '<path d="M12 3c3.5 2.2 5 5.6 5 9.5L14.5 15h-5L7 12.5C7 8.6 8.5 5.2 12 3z"/><circle cx="12" cy="9.5" r="1.6"/><path d="M9.5 15 8 19.5l2.5-1.3M14.5 15l1.5 4.5-2.5-1.3"/>',
});

const FD_KINDS = [["all", "All", "fd_all"]];      // no type filters any more: the BYTE network hosts web sites (owner 11.12. 20:21); older publications still show up
const FD_ICON = { page: "fd_page", image: "fd_image", video: "fd_video", audio: "fd_music", file: "fd_file" };
const FD_NAME = { page: "Page", image: "Image", video: "Video", audio: "Music", file: "File" };

// Compatibility for the account page (wallets.js): what it reads from the old BYTE Search module
const BS = {
  name: "BYTE Search", top: null, pages: +(localStorage.getItem("byte.search.pages") || 50), crawl: "", crawling: false,
  async loadTop() { const r = await meshRaw("/find", { q: "", n: 12, wait: 0 }); BS.top = r && r.hits ? r : false; },
  async crawlNow() { return FD.scan(); },
  // names.js wraps `where` (a named page shows yourname.byte) and calls `paintStart` when the names are loaded
  where(u) { try { const p = new URL(u); return p.hostname.replace(/^www\./, "") + (p.pathname.length > 1 ? p.pathname : ""); } catch (e) { return u; } },
  paintStart() { FD.paintRes(); },
};

const FD = {
  scope: "byte", webWay: null, webQ: "",   // no ByteSearch/Internet switch any more (0.53): webQ = the words searched on the internet
  q: "", kind: "all", res: null, web: null, webBusy: false, busy: false, error: "", sugg: [], suggOpen: false, sel: -1, token: 0, st: 0,
  offset: 0, scroll: 0, hist: [], pos: -1, scanning: false, scanNote: "", recentKey: "byte.recent.searches",
  eng: null, startRes: null,          // the searches of this browser (node: /search/engines); the start list, fetched once per visit
  engine() { const e = FD.eng; return (e && e.list.find((x) => x.selected)) || { id: "bytesearch", name: "ByteSearch", kind: "byte", handle: "@bytesearch" }; },
  async loadEngines() { const r = await meshRaw("/search/engines").catch(() => null); if (r && Array.isArray(r.list)) { FD.eng = r; FD.engAt = Date.now(); } FD.paintEngine(); return FD.eng; },
  paintEngine() { const b = $("#fd-eng"); if (b) b.innerHTML = FD.engineBtn(); const q = $("#fd-q"); if (q) q.placeholder = FD.placeholder(); },
  engineBtn() { const e = FD.engine(); return `${ic(e.kind === "web" ? "mesh" : "su_lens")}<span>${esc(e.name)}</span>${ic("fd_down")}`; },
  placeholder() { return Math.min(innerWidth, screen.width || innerWidth) < 400 ? "Search" : `Search with ${FD.engine().name} or type an address`; },   // a 360 px phone cut «… or type a…» (phone B, task 4c8f), then «Search with ByteSe…» (task 2b3b W7): the pill names the search already; the phone B WebView 81 reported innerWidth ≥ 400 at the first paint, screen.width is the phone's width
  // the same publication twice in «New and popular» (phone C 23.12.2026: «phone B Kompost Garten 3437b9d4.share.byte» doubled,
  // task 4c8f): one row per id / address
  uniq(hits) {
    const seen = new Set();
    const shown = (h) => { try { return h.source !== "share" ? FD.where(h.url) : (FD.dom(h.id) ? FD.dom(h.id) + ".byte" : h.domain || ""); } catch (e) { return h.url || ""; } };
    return (hits || []).filter((h) => {
      const k1 = `${h.source || ""}|${h.id || h.url || h.title || ""}`, k2 = `t|${String(h.title || "").trim().toLowerCase()}|${String(shown(h) || "").toLowerCase()}`;
      if (seen.has(k1) || (h.title && seen.has(k2))) return false;
      seen.add(k1); seen.add(k2); return true;
    });
  },
  webOn() { return S.settings.internetResults !== false; },
  isAddress(t) { return /^(https?:\/\/|byte-share:)\S+$/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t) || /^@[a-z0-9-]{1,32}$/i.test(t); },
  // ByteSearch shows only the BYTE network: hosted sites and published content, pages under .byte; internet pages the
  // crawler read stay out (owner 15.12. 12:36: «ordinary internet pages appear in ByteSearch, that makes no sense»)
  isByte(h) { if (h.source === "share") return true; try { return /\.byte$/i.test(new URL(h.url).hostname); } catch (e) { return false; } },
  byteOnly(r) { if (r && Array.isArray(r.hits)) { const n = r.hits.length; r.hits = r.hits.filter((h) => FD.isByte(h)); if (r.total) r.total = Math.max(r.hits.length, r.total - (n - r.hits.length)); } return r; },
  webSearch(q) { FD.webQ = q; FD.loadWeb(q, FD.token); },
  // The node runs but has no link yet (the app just started: the phone waits for its neighbours to call, 0.112 dials them
  // back too): a web search can have no gateway then. The page says so and the same search runs ONCE more by itself
  // when the first link is there (phone E 24.12.2026 21:42: «No destination for this request» 51 s after the start).
  noLink() { return !!(S.mesh && Array.isArray(S.mesh.links) && !S.mesh.links.length); },
  waitLink: null,
  waitFor(q, kind, web) { FD.waitLink = FD.noLink() ? { q, kind, web: !!web } : null; },
  linkCheck() {   // called after every status round (refreshData below): one repeat, then the user decides again
    const w = FD.waitLink; if (!w || FD.noLink() || !S.mesh) return;
    FD.waitLink = null;
    if (S.page !== "mesh" || browseOpen() || FD.q.trim() !== w.q) return;
    if (w.web) FD.webSearch(w.q); else FD.run(w.q, w.kind);
  },
  lookingHtml(note) {
    return `<div class="fd-empty fd-looking">${ic("load", "i spin")}<b>Looking for BYTE devices</b><small>${esc(note || "This device is not connected to any BYTE device yet. The search runs again by itself as soon as one answers.")}</small><div class="chips"><button class="chip" id="fd-retry">${ic("fd_reload")}Try again</button></div></div>`;
  },
  recent() { try { const l = JSON.parse(localStorage.getItem(FD.recentKey) || "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string").slice(0, 6) : []; } catch (e) { return []; } },
  remember(q) { try { localStorage.setItem(FD.recentKey, JSON.stringify([q, ...FD.recent().filter((x) => x !== q)].slice(0, 6))); } catch (e) { /* nothing is kept */ } },
  forget() { try { localStorage.removeItem(FD.recentKey); } catch (e) { /* nothing */ } },
  ago(t) {
    if (!t) return "";
    const d = Math.max(0, (Date.now() / 1000 - t) / 86400);
    return d < 1 ? "today" : d < 2 ? "yesterday" : d < 30 ? Math.floor(d) + " days ago" : d < 365 ? Math.floor(d / 30) + " mo ago" : Math.floor(d / 365) + " y ago";
  },
  where(u) { return BS.where(u); },

  // ---- talking to the node (a newer answer always wins; an old one is dropped)
  async run(q, kind, more) {
    if (FD.scope === "web") {                                            // the internet: only through a gateway
      const my = ++FD.token; FD.res = null; FD.error = ""; FD.busy = false;
      if (!q || FD.isAddress(q)) { FD.web = []; FD.webBusy = false; return FD.paintRes(); }
      return FD.loadWeb(q, my);
    }
    const my = ++FD.token;
    if (!q && FD.startRes && !more) { FD.res = FD.startRes; FD.resQ = ""; FD.busy = false; FD.error = ""; return FD.paintAll(); }
    // a web search (DuckDuckGo, Bing, …) runs through a gateway, read by the node (byte-mesh search_service.web_hits): same
    // call, same list, with the gateway and the cost on top (owner 16.12.2026: Google search in the app did not work)
    FD.busy = true; FD.error = ""; if (!more) { FD.offset = 0; } FD.paintRes();
    const t0 = Date.now();
    // at the selected search, over BYTE and paid (0.55); an older node without it: the own index as before
    const relays = FD.relaysOnce; FD.relaysOnce = undefined;      // «Search with X relays» once; the setting stays
    // the engine goes along: a switch counts at once in the app, the node may still be saving it (task f6a4)
    let r = await meshRaw("/search/query", { q, kind, n: 20, offset: more ? FD.offset : 0, relays, engine: FD.eng ? FD.engine().id : undefined }).catch(() => null);
    if (r && r.error === "not found") r = await meshRaw("/find", { q, kind, n: 20, offset: more ? FD.offset : 0, wait: 0 }).catch(() => null);
    if (my !== FD.token) return;
    FD.busy = false;
    if (!r || r.error) { FD.res = more ? FD.res : null; FD.error = r && r.error ? r.error : "node"; Core.diag("search", { q, kind, error: FD.error, ms: Date.now() - t0, node: Core.nodeState() }); return FD.paintAll(); }
    if (!(r.engine && r.engine.kind === "web")) FD.byteOnly(r);   // a web search shows the web, of course
    if (more && FD.res) { r.hits = FD.res.hits.concat(r.hits); }
    r.hits = FD.uniq(r.hits);
    FD.res = r; FD.resQ = q; FD.offset = r.hits.length; if (!q && !more && !r.fallback) FD.startRes = r; FD.paintAll();
    if (q && r.fallback && !r.hits.length) FD.waitFor(q, kind, false); else FD.waitLink = null;
    Core.diag("search", FD.diagOf(q, kind, r, t0));
    FD.names(r, my);
  },
  // above the hits: which search answered, the bytes and what they cost (owner 15.12. 16:56: «visible in the app»)
  costHtml(r) {
    const e = r.engine || {};
    if (!e.name) return "";
    if (r.blocked) return `<div class="fd-head2 fd-wayline fd-warn">${ic("offline")}${esc(r.note || e.blocked || e.name + " cannot be read through a gateway")}</div>`;
    if (r.fallback) {
      if (!r.hits.length && FD.noLink()) return "";   // the empty state below says it (lookingHtml)
      const pv = r.privacy && r.privacy.possible, n = pv ? pv.relays : null;
      const more = n !== null && n !== undefined ? ` <button class="chip" id="fd-relays" data-n="${n}">Search with ${n} relay${n === 1 ? "" : "s"}</button>` : "";
      return `<div class="fd-head2 fd-wayline fd-warn">${ic("offline")}${esc((r.privacy && r.privacy.short) || r.note || e.name + " is not in reach right now")} · showing only what this device knows${more}</div>`;
    }
    const web = e.kind === "web" || e.via === "gateway";
    const relays = Math.max(0, (r.route || []).length - 2);   // the route lists this device and the gateway too
    const k = (icon, text) => text ? `<span class="fd-k">${icon === "byte" ? `<img src="${logo()}" alt="">` : ic(icon)}${esc(text)}</span>` : "";
    const time = r.ms ? (r.ms < 1000 ? Math.max(1, Math.round(r.ms)) + " ms" : (r.ms / 1000).toFixed(1) + " s") : "";
    const parts = e.own ? k("byte", "free") : `${web && r.gateway ? k("mesh", r.gateway) : ""}${k("byte", fmtAmount(r.cost || 0))}${k("fd_clock", time)}<span class="fd-k">${typeof PV !== "undefined" ? PV.dotN(relays) : ""}${relays ? `${relays} relay${relays === 1 ? "" : "s"}` : "direct"}</span>`;
    const note = web && r.note && !r.hits.length ? `<div class="fd-head2 fd-wayline fd-warn">${ic("offline")}${esc(r.note)}</div>` : "";
    return `<div class="fd-head2 fd-wayline fd-cost"><span class="fd-way ${web ? "" : "byte"}">${web ? ic("mesh") : `<img src="${logo()}" alt="">`}${esc(e.title || e.name)}</span>${parts}</div>${note}`;
  },
  // what the diagnosis folder keeps about a search (Core.diag): query, hits, first titles, the way, the node's state
  diagOf(q, kind, r, t0) {
    return { q, kind, hits: r.hits.length, total: r.total || r.hits.length, titles: r.hits.slice(0, 5).map((h) => h.title || h.domain || h.url || ""),
      via_bluetooth: r.via_bluetooth || "", ms: Date.now() - t0, node: Core.nodeState() };
  },
  async loadWeb(q, my) {
    FD.web = null; FD.webBusy = true; FD.paintRes();
    const sources = [
      ["https://html.duckduckgo.com/html/?q=", (d) => [...d.querySelectorAll(".result")].map((r) => {
        const a = r.querySelector("a.result__a"); if (!a) return null;
        let u = a.getAttribute("href") || ""; const m = u.match(/[?&]uddg=([^&]+)/); if (m) u = decodeURIComponent(m[1]);
        if (u.startsWith("//")) u = "https:" + u;
        const sn = r.querySelector(".result__snippet");
        return { url: u, title: a.textContent.trim(), text: sn ? sn.textContent.trim().slice(0, 200) : "" };
      })],
      ["https://www.mojeek.com/search?q=", (d) => [...d.querySelectorAll("ul.results-standard > li")].map((r) => {
        const a = r.querySelector("a.title"); if (!a) return null;
        const sn = r.querySelector("p.s");
        return { url: a.getAttribute("href"), title: a.textContent.trim(), text: sn ? sn.textContent.trim().slice(0, 200) : "" };
      })],
    ];
    let out = null; FD.webWay = null;
    for (const [base, parse] of sources) {
      const r = S.mesh ? await MeshNode.browser({ type: "web", max_response: 400000 }, base + encodeURIComponent(q), "full") : null;
      if (my !== FD.token) return;
      if (!r || !r.html || !((r.stat || {}).route || []).slice(1).length) continue;
      FD.webWay = gatewayOf(r.stat);
      const l = parse(new DOMParser().parseFromString(r.html, "text/html")).filter((x) => x && /^https?:\/\//.test(x.url));
      if (l.length) { out = l.slice(0, 8); break; }
    }
    if (my !== FD.token) return;
    FD.web = out || []; FD.webBusy = false; FD.paintRes();
    if (!FD.web.length) FD.waitFor(q, FD.kind, true); else FD.waitLink = null;
  },
  async suggest(text) {
    const my = ++FD.st;
    const r = text.trim().length >= 2 ? await meshRaw("/suggest", { q: text }).catch(() => null) : null;
    if (my !== FD.st) return;
    FD.sugg = (r && r.suggestions) || []; FD.sel = -1; FD.paintSugg();
  },
  async scan() {
    if (FD.scanning) return;
    FD.scanning = true; BS.crawling = true; FD.scanNote = "Looking at the pages in the network …"; BS.crawl = FD.scanNote; FD.paintRes();
    let r = null;
    try { r = await meshRaw("/search/network", { pages: BS.pages || 50 }); } catch (e) { /* below */ }
    FD.scanNote = !r || r.error ? "The node on this device is not reachable"
      : !r.services ? "No page services found in the network yet"
      : `Read ${r.pages_read} pages from ${r.services} sites, ${r.index} in the index`;
    BS.crawl = FD.scanNote; FD.scanning = false; BS.crawling = false;
    await BS.loadTop();
    FD.run(FD.q.trim(), FD.kind);
  },

  // ---- drawing (only the parts that changed; the field itself is never rebuilt, so typing never stutters)
  face(h) {
    const b = h.icon && /^[A-Za-z0-9+/=]+$/.test(h.icon) ? (h.icon.startsWith("iVBOR") ? "image/png" : h.icon.startsWith("UklG") ? "image/webp" : "") : "";
    const img = b ? `<img class="fd-img" alt="" width="32" height="32" src="data:${b};base64,${h.icon}">` : `<span class="fd-img fd-letter" aria-hidden="true">${esc(((h.title || h.domain || "?").trim()[0] || "?").toUpperCase())}</span>`;
    return `<span class="fd-face">${img}<i class="fd-badge">${ic(FD_ICON[h.kind] || "fd_file")}</i></span>`;
  },
  hit(h, i, web) {
    const meta = [!web && h.kind !== "page" && h.size ? SH.size(h.size) : "", !web && FD.ago(h.time)].filter(Boolean).join(" · ");
    const price = !web && h.price ? `<span class="sh-price" title="Price to view">${fmtAmount(h.price)}</span>` : "";
    const rep = h.reshares > 0 ? `<span class="fd-rep" title="Republished by independent devices">${ic("fd_repub")}${h.reshares}</span>` : "";
    const kind = web ? "Internet" : FD_NAME[h.kind] || "File";
    const sub = web || h.source !== "share" ? FD.where(h.url) : (FD.dom(h.id) ? FD.dom(h.id) + ".byte" : h.domain);
    return `<div class="fd-hit" role="link" tabindex="0" data-${web ? "w" : "i"}="${i}">${FD.face(web ? { kind: "page", title: h.title, domain: sub } : h)}
      <div class="fd-body"><b>${esc(h.title || sub)}</b><span class="fd-url">${esc(sub)} · ${kind}</span>${h.text ? `<p>${esc(h.text)}</p>` : ""}${meta || rep || price ? `<span class="fd-meta">${esc(meta)}${rep}${price}</span>` : ""}</div>
      <button class="fd-act" data-share="${web ? "w" : ""}${i}" aria-label="Share">${ic("fd_share")}</button></div>`;
  },
  // while a search runs: which search, and the way for a web search (the gateway reads the engine's page)
  busyHtml() {
    const e = FD.engine(), q = FD.q.trim();
    if (!FD.busy || !q) return "";
    return `<div class="fd-busy">${ic(e.kind === "web" ? "mesh" : "su_lens")}<span>${esc(e.name)}${e.kind === "web" ? " · through a gateway" : ""} …</span></div>`;
  },
  skeleton() { return `<div class="fd-skels" aria-hidden="true">${"<div class=\"fd-skel\"><i></i><div><u></u><u></u><u></u></div></div>".repeat(4)}</div>`; },
  // a hosted site that came in after the app started: fetch the names again (at most every 10 s) so it shows yourname.byte
  names(r, my) {
    if (!window.NM || !NM.loadAlias || Date.now() - (FD.aliasAt || 0) < 10000 || !r.hits.some((h) => h.source === "share" && h.kind === "page" && !FD.dom(h.id))) return;
    FD.aliasAt = Date.now();
    NM.loadAlias().then(() => { if (my === FD.token) FD.paintRes(); });
  },
  dom(id) { return (((window.NM && NM.alias) || {})[id] || "").replace(/\.byte$/, ""); },
  // how a page came: the BYTE network itself, or the internet through a gateway (with relays and price); never direct
  wayHtml(o) {
    const w = o.way || {}, size = o.data ? SH.size(o.data) : "", ms = o.ms ? (o.ms / 1000).toFixed(1) + " s" : "";
    const tail = (l) => l.filter(Boolean).map((x) => ` · ${esc(x)}`).join("");
    if (w.kind === "byte") return `<span class="fd-way byte"><img src="${logo()}" alt="">BYTE network</span>${tail([w.own ? "your own site · free" : w.host ? "hosted by " + w.host + (w.paid ? " · " + fmtByte(w.paid) + " paid" : " · free") + (w.relays ? ` · ${w.relays} relay${w.relays === 1 ? "" : "s"}` : "") : w.via ? "via " + w.via : "", w.stage, size, ms, w.noJs ? "scripts off on this device" : ""])}${/pictures on a tap/.test(w.stage || "") ? ` <button class="chip" id="fd-pics">Load pictures</button>` : ""}`;
    if (w.kind === "gateway") return `<span class="fd-way gw">${ic("mesh")}${esc(w.gateway || "a gateway")}</span><span class="fd-k"><img src="${logo()}" alt="">${w.cost ? esc(fmtByte(w.cost)) : "free"}</span>${size ? `<span class="fd-k fd-size">${esc(size)}</span>` : ""}${ms ? `<span class="fd-k fd-time">${ic("fd_clock")}${esc(ms)}</span>` : ""}<span class="fd-k">${typeof PV !== "undefined" ? PV.dotN(w.relays || 0) : ""}${w.relays ? `${w.relays} relay${w.relays === 1 ? "" : "s"}` : "direct"}</span>${w.reader ? `<span class="fd-k">${w.shrunk ? "reader mode · the page was too big" : "reader mode"}</span>` : w.pictures === false ? `<span class="fd-k">without pictures · the page was too big</span>` : ""}`;
    if (w.kind === "none") return `<span class="fd-way none">${ic("mesh")}No gateway</span>`;
    return esc([size, ms, o.route || ""].filter(Boolean).join(" · "));
  },
  // 0.119: the frame shows a page 800 px wide and scaled down («Desktop») when the owner chose it, or by itself when the page
  // has no phone viewport (a desktop-only site overflowed the screen on phone E, 25.12.2026 14:37); «Phone» forces the
  // phone layout. S.settings.pageWide: true / false = the owner's choice, unset = by the page.
  wideNow() { return S.settings.pageWide != null ? !!S.settings.pageWide : !!(window.WEB && WEB.desktop); },
  // The browser menu (the three dots in the bar): Forward, Reader / Full page, Desktop / Phone (by the page = automatic)
  menu(o) {
    const full = pageMode() === "full", gw = o.way && o.way.kind === "gateway" && !o.site, wide = FD.wideNow();
    const canFwd = FD.pos < FD.hist.length - 1;
    const row = (id, icon, b, s, off) => `<button class="row fd-s2" id="${id}" ${off ? "disabled" : ""}><div class="tile quiet">${ic(icon)}</div><div class="t"><b>${b}</b>${s ? `<small>${s}</small>` : ""}</div></button>`;
    FD.sheetOpen(`<h2>This page</h2>${row("fd-m-fwd", "fd_next", "Forward", canFwd ? "" : "Nothing ahead", !canFwd)}
      ${gw ? row("fd-m-mode", full ? "fd_reader" : "br_globe", full ? "Reader" : "Full page", full ? "Only the text, fewer bytes" : "The whole page with its layout and pictures") : ""}
      ${gw && full && o.web ? row("fd-m-wide", wide ? "phone" : "laptop", wide ? "Phone layout" : "Desktop layout", S.settings.pageWide == null ? `Now ${wide ? "desktop" : "phone"}, chosen by the page` : "Your choice · a tap switches") : ""}
      ${S.settings.pageWide != null && gw && o.web ? row("fd-m-auto", "fd_reload", "Layout by the page", "Desktop pages scaled to fit, phone pages as they are") : ""}`,
      (el, close) => {
        const b = (id, fn) => { const x = el.querySelector("#" + id); if (x) x.onclick = () => { close(); fn(); }; };
        b("fd-m-fwd", () => FD.step(1));
        b("fd-m-mode", () => { S.settings.pageMode = full ? "reader" : "full"; save(); if (o.target) loadPage(o.target, true); });
        b("fd-m-wide", () => { S.settings.pageWide = !wide; save(); const f = $("#web-frame"); if (f) f.classList.toggle("wide", !wide); });
        b("fd-m-auto", () => { delete S.settings.pageWide; save(); const f = $("#web-frame"); if (f) f.classList.toggle("wide", FD.wideNow()); });
      });
  },
  chips() {
    if (FD.scope === "web" || FD_KINDS.length < 2) return "";
    const c = (FD.res && FD.res.counts) || {};
    return FD_KINDS.map(([k, n, i]) => {
      const num = k === "all" ? (FD.res && FD.q.trim() ? FD.res.total : 0) : c[k] || 0;
      return `<button class="chip fd-chip ${FD.kind === k ? "on" : ""}" data-kind="${k}">${ic(i)}${n}${num && FD.q.trim() ? `<em>${num > 99 ? "99+" : num}</em>` : ""}</button>`;
    }).join("");
  },
  // the node answered the search with an error (its text in FD.error): say what it means. Before, every answer with an
  // error read «Search is not available · The BYTE node on this device is not running yet» (Android: «No BYTE device in
  // reach») while the node ran: the PC with DuckDuckGo as its search got «Relay BYTE-PearlF9 cannot pay this page forward …
  // holds 146.49 BYTE, 98602.56 BYTE needed» (in-depth review area 4, 1.1.2027). «node» = no answer at all (the cases below)
  errorHtml(text) {
    const t = String(text || "");
    const known = [[/cannot pay this page forward|does not cover the relaying/i, "Internet search is not possible right now", "Nobody nearby can pay the way to the internet for this search."],
      [/Balance is not enough|not enough BYTE/i, "Not enough BYTE for this search", ""],
      [/relays? (reachable|available)|no route|no destination/i, "Too few devices in reach for this search", "Try again when more devices are connected."],
      [/timed? ?out|no reply/i, "The search did not answer in time", "Try again in a moment."],
      [/not in reach/i, "This search is not in reach right now", ""]].find(([re]) => re.test(t));
    const head = known ? known[1] : "The search did not work";
    const why = known ? known[2] : t.replace(/^<urlopen error |>$/g, "").replace(/\[Errno -?\d+\]\s*/g, "").trim().slice(0, 120);
    return `<div class="fd-empty">${ic("offline")}<b>${esc(head)}</b>${why ? `<small>${esc(why)}</small>` : ""}<div class="chips"><button class="chip" id="fd-retry">${ic("fd_reload")}Try again</button></div></div>`;
  },
  empty() {
    const q = FD.q.trim(), r = FD.res;
    if (!r && FD.error && FD.error !== "node" && FD.error !== "not found") return FD.errorHtml(FD.error);
    if (!r && FD.error && Core.hostKind() === "android") {
      // the node inside this app: say what it does right now instead of a guess (failed: the last lines of its log)
      const ns = Core.nodeState() || {}, st = String(ns.state || ""), bad = /^failed/.test(st);
      const why = bad ? `The node inside this app did not start (${esc(st)}). The app keeps trying; meanwhile search and sites come over Bluetooth from a BYTE computer nearby.`
        : /^(unpacking|starting)/.test(st) ? `The node inside this app is ${esc(st)} … give it a moment. Until then search and sites come over Bluetooth from a BYTE computer nearby.`
        : "Search and sites come over Bluetooth from a BYTE computer nearby. Switch Bluetooth on under Connect and stay close to it; nothing to start on this phone.";
      const log = bad && ns.log ? `<pre class="fd-log">${esc(String(ns.log).slice(-700))}</pre>` : "";
      return `<div class="fd-empty">${ic("offline")}<b>No BYTE device in reach</b><small>${why}</small>${log}<div class="chips"><button class="chip on" id="fd-connect">${ic("mesh")}Connect</button><button class="chip" id="fd-retry">${ic("fd_reload")}Try again</button></div></div>`;
    }
    if (!r && FD.error) return `<div class="fd-empty">${ic("offline")}<b>Search is not available</b><small>The BYTE node on this device is not running yet. It starts with the app; give it a moment, then try again.</small><div class="chips">${`<button class="chip" id="fd-retry">${ic("fd_reload")}Try again</button>`}</div></div>`;
    // the words in the field were not sent yet (typed after the last search, or a search switched while typing): the
    // invitation, never «No results» for a search that never ran (task 10b2)
    // Publish and Get found stand once, in the row under the field (fd-tools); the empty states repeat none of them (task 909d, T13)
    if (!q || (r && !r.hits.length && FD.resQ !== undefined && FD.resQ !== q && !FD.busy)) return `<div class="fd-empty">${ic("fd_page")}<b>Search with ${esc(FD.engine().name)}</b><small>Words search over BYTE for a few bytes · name.byte opens a BYTE site · an address opens the internet through BYTE</small></div>`;
    const kindName = (FD_KINDS.find((x) => x[0] === FD.kind) || [])[1];
    if (r && r.engine && (r.engine.kind === "web" || r.blocked)) {
      if (r.fallback && FD.noLink()) return FD.lookingHtml(r.note);
      const other = (FD.eng && FD.eng.list.find((x) => x.kind === "web" && !x.blocked && x.id !== r.engine.id)) || (FD.eng && FD.eng.choices.find((x) => x.kind === "web" && !x.blocked));
      return `<div class="fd-empty">${ic("mesh")}<b>${r.blocked ? `${esc(r.engine.name)} cannot answer through a gateway` : `No results from ${esc(r.engine.name)}`}</b><small>${esc(r.note || (r.fallback ? "No gateway in reach right now." : "Try other words."))}</small><div class="chips">${other ? `<button class="chip on" id="fd-other-web" data-id="${esc(other.id)}" data-inlist="${FD.eng && FD.eng.list.some((x) => x.id === other.id) ? 1 : 0}">${ic("su_lens")}Search with ${esc(other.name)}</button>` : ""}<button class="chip" id="fd-retry">${ic("fd_reload")}Try again</button></div></div>`;
    }
    return `<div class="fd-empty">${ic("su_lens")}<b>No results for “${esc(q)}”</b><small>${FD.kind !== "all" ? `Nothing under ${esc(kindName)}. Try “All”. ` : ""}Check the spelling or use fewer or more general words. A new site is found once ${esc(FD.engine().name)} has read it, or sooner when it is submitted.</small>${FD.kind !== "all" ? `<div class="chips"><button class="chip" data-kind="all">${ic("fd_all")}Show all</button></div>` : ""}</div>`;
  },
  resHtml() {
    const q = FD.q.trim(), r = FD.res;
    if (FD.scope === "web") {
      const addr = FD.isAddress(q) ? `<div class="fd-open"><button class="fd-hit fd-addr" id="fd-go-addr">${FD.face({ kind: "page", title: q })}<div class="fd-body"><b>Open ${esc(q)}</b><span class="fd-url">Internet · through a gateway</span></div></button></div>` : "";
      if (!q) return `<div class="fd-empty">${ic("mesh")}<b>The internet, through BYTE</b><small>Pages come from another BYTE device that offers a gateway (its way out to the internet), paid per relay at their own price (usually free). This device's own internet is never used here.</small></div>`;
      if (addr) return addr;
      if (FD.web === null || FD.webBusy) return FD.skeleton();
      const way = FD.webWay ? `<div class="fd-head2 fd-wayline">${FD.wayHtml({ way: FD.webWay })}</div>` : "";
      return FD.web.length ? way + `<div class="fd-list">${FD.web.map((h, i) => FD.hit(h, i, true)).join("")}</div>`
        : FD.noLink() ? FD.lookingHtml() : `<div class="fd-empty">${ic("mesh")}<b>No internet results</b><small>${S.mesh ? "No internet gateway in reach, or the search engine did not answer." : "Not on the BYTE network."} This device's own internet is never used here.</small></div>`;
    }
    if (FD.isAddress(q) && !r) return `<div class="fd-open"><button class="fd-hit fd-addr" id="fd-go-addr">${FD.face({ kind: "page", title: q })}<div class="fd-body"><b>Open ${esc(q)}</b><span class="fd-url">Address</span></div></button></div>`;
    if (!r) return FD.busy || !FD.error ? FD.busyHtml() + FD.skeleton() : FD.empty();
    let out = "";
    if (FD.isAddress(q)) out += `<div class="fd-open"><button class="fd-hit fd-addr" id="fd-go-addr">${FD.face({ kind: "page", title: q })}<div class="fd-body"><b>Open ${esc(q)}</b><span class="fd-url">Address</span></div></button></div>`;
    if (!r.hits.length) { if (q) out += FD.costHtml(r); out += FD.empty(); }
    else {
      const head = !q ? `<div class="fd-head2">${ic("fd_trend")}${r.starter && !r.hits.some((h) => h.source === "share") ? "Suggestions" : "New and popular in the network"}</div>` : r.corrected ? `<div class="fd-head2">Showing results for <b>${esc(r.corrected)}</b></div>` : "";
      if (q) out += FD.costHtml(r);
      if (r.via_bluetooth) out += `<div class="fd-head2 fd-wayline"><span class="fd-way byte"><img src="${logo()}" alt="">BYTE network</span> · through ${esc(r.via_bluetooth)} over Bluetooth</div>`;
      out += head + `<div class="fd-list ${FD.busy ? "fd-dim" : ""}">${r.hits.map((h, i) => FD.hit(h, i, false)).join("")}</div>`;
      if (r.total > r.hits.length) out += `<div class="chips fd-more"><button class="chip" id="fd-more">Show more</button></div>`;
    }
    if (FD.scanNote) out += `<div class="fd-note">${esc(FD.scanNote)}</div>`;
    return out + FD.webHtml(q);
  },
  // under the BYTE results: a quiet link «Search the internet» (through BYTE); its results stand apart below
  webHtml(q) {
    if (!q || FD.isAddress(q)) return "";
    if (FD.webQ !== q) return `<button class="fd-weblink" id="fd-web">${ic("mesh")}<span>Search the internet for “${esc(q)}”</span><small>through BYTE</small></button>`;
    const head = `<div class="fd-head2">${ic("mesh")}From the internet${FD.webWay ? ` · ${FD.wayHtml({ way: FD.webWay })}` : " · through BYTE"}</div>`;
    if (FD.web === null || FD.webBusy) return head + FD.skeleton();
    return head + (FD.web.length ? `<div class="fd-list">${FD.web.map((h, i) => FD.hit(h, i, true)).join("")}</div>`
      : FD.noLink() ? FD.lookingHtml() : `<div class="fd-empty">${ic("mesh")}<b>No internet results</b><small>${S.mesh ? "No internet gateway in reach, or the search engine did not answer." : "Not on the BYTE network."} This device's own internet is never used here.</small></div>`);
  },
  paintRes() { const e = $("#fd-res"); if (!e) return; e.innerHTML = FD.resHtml(); FD.bindRes(); const c = $("#fd-chips"); if (c) c.innerHTML = FD.chips(), FD.bindChips(); },
  paintAll() { FD.paintRes(); },
  paintSugg() {
    const e = $("#fd-sug"); if (!e) return;
    const q = FD.q.trim();
    let items = [];
    if (!q) items = FD.recent().map((t) => ({ text: t, kind: "recent" }));
    else {
      if (FD.isAddress(q)) items.push({ text: q, kind: "open" });
      items = items.concat(FD.sugg.filter((s) => s.text.toLowerCase() !== q.toLowerCase()));
    }
    FD.items = items.slice(0, 8);
    const show = FD.suggOpen && FD.items.length;
    e.hidden = !show;
    if (!show) return;
    const icn = { recent: "fd_clock", open: "fd_next", word: "su_lens", page: "fd_page", image: "fd_image", video: "fd_video", audio: "fd_music", file: "fd_file" };
    e.innerHTML = FD.items.map((s, i) => `<button class="fd-s ${i === FD.sel ? "sel" : ""}" data-s="${i}">${ic(icn[s.kind] || "su_lens")}<span>${s.kind === "open" ? "Open " : ""}${FD.bold(s.text, q)}</span></button>`).join("")
      + (!q && FD.items.length ? `<button class="fd-s fd-clear" id="fd-clear">Clear recent searches</button>` : "");
    e.querySelectorAll("[data-s]").forEach((b) => (b.onmousedown = (ev) => { ev.preventDefault(); FD.pick(FD.items[+b.dataset.s]); }));
    const c = $("#fd-clear"); if (c) c.onmousedown = (ev) => { ev.preventDefault(); FD.forget(); FD.paintSugg(); };
  },
  bold(t, q) { const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1; return i < 0 ? esc(t) : esc(t.slice(0, i)) + `<strong>${esc(t.slice(i, i + q.length))}</strong>` + esc(t.slice(i + q.length)); },
  pick(s) {
    if (!s) return;
    if (s.kind === "open") return FD.openAddress(s.text);
    FD.q = s.text; const i = $("#fd-q"); if (i) i.value = FD.q;
    FD.submit();
  },
  submit() {
    const q = FD.q.trim();
    FD.suggOpen = false; FD.paintSugg(); const i = $("#fd-q"); if (i) i.blur();
    if (FD.isAddress(q)) return FD.openAddress(q);
    if (q) FD.remember(q);
    FD.run(q, FD.kind);
  },

  // ---- the searches: the pill at the left of the field (choose, add from a list, remove; never type an address)
  sheetOpen(html, bind) {
    const old = $("#fd-sheet"); if (old) old.remove();
    const el = document.createElement("div"); el.id = "fd-sheet"; el.className = "fd-sheet";
    el.innerHTML = `<div class="fd-sheet-bg"></div><div class="glass fd-sheet-card">${html}<button class="chip" id="fd-close" style="margin-top:8px">Close</button></div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 180); };
    requestAnimationFrame(() => el.classList.add("in"));
    el.querySelector(".fd-sheet-bg").onclick = close; $("#fd-close").onclick = close;
    if (bind) bind(el, close);
    return close;
  },
  // opens at once from what the app knows (the list is fetched when Browse opens); the node's newest list follows in the
  // background and the sheet redraws (task f6a4: the sheet waited 4.5 s for the node before it opened)
  engines() {
    const sheetHtml = () => {
      const st = FD.eng || { list: [FD.engine()], choices: [] };
      const where = (e) => e.blocked ? e.blocked : e.kind === "web" ? "Internet" : e.reachable === false ? "not in reach right now" : e.own ? "your own search" : (e.handle ? e.handle.slice(1) + ".byte" : "BYTE network");
      const row = (e) => `<div class="row fd-s2 fd-eng-row"><button class="fd-eng-pick" data-sel="${esc(e.id)}"><div class="tile ${e.selected ? "" : "quiet"}">${ic(e.selected ? "fd_check" : e.kind === "web" ? "mesh" : "su_lens")}</div><div class="t"><b>${esc(e.name)}</b><small>${esc(where(e))}</small></div></button>${st.list.length > 1 ? `<button class="fd-x" data-rm="${esc(e.id)}" aria-label="Remove ${esc(e.name)}">${ic("fd_x")}</button>` : ""}</div>`;
      const add = (c) => `<button class="row fd-s2" data-add="${esc(c.id)}"><div class="tile quiet">${ic("fd_plus")}</div><div class="t"><b>${esc(c.name)}</b><small>${esc(c.kind === "web" ? "Internet" : c.where || "")}</small></div></button>`;
      const byteSite = (FD.engine().handle || "").slice(1);
      return `<h2>Search with</h2>${st.list.map(row).join("")}
      ${st.choices.length ? `<div class="fd-head2">${ic("fd_plus")}Add a search</div>${st.choices.map(add).join("")}` : FD.eng ? "" : `<div class="fd-skels" aria-hidden="true"><div class="fd-skel"><i></i><div><u></u><u></u></div></div></div>`}
      ${FD.engine().kind === "byte" ? `<div class="fd-head2">${ic("fd_rocket")}Be found</div><button class="row fd-s2" id="fd-get-found"><div class="tile quiet">${ic("fd_rocket")}</div><div class="t"><b>Submit your site</b><small>${esc(FD.engine().name)} reads it at once · 1 ${E.name} per byte</small></div></button>${byteSite ? `<button class="row fd-s2" id="fd-visit" data-site="${esc(byteSite)}"><div class="tile quiet">${ic("fd_page")}</div><div class="t"><b>${esc(byteSite)}.byte</b><small>How ${esc(FD.engine().name)} works, prices, run your own search</small></div></button>` : ""}` : ""}`;
    };
    // a choice counts at once: the pill, the field and the search change now, the node is told alongside (it answers in ms)
    const change = async (d, close) => {
      close();
      const prev = FD.eng;
      if (FD.eng && typeof d.select === "string") FD.eng = Object.assign({}, FD.eng, { list: FD.eng.list.map((x) => Object.assign({}, x, { selected: x.id === d.select })) });
      FD.startRes = null; FD.res = null; FD.paintEngine();
      if (typeof d.select === "string") FD.run(FD.q.trim(), FD.kind);
      const r = await meshRaw("/search/engines", d).catch(() => null);
      if (!r || r.error) { FD.eng = prev; FD.paintEngine(); return toast((r && r.error) || "Not possible"); }
      const same = (FD.eng && FD.eng.list.find((x) => x.selected) || {}).id === r.selected;
      FD.eng = r; FD.paintEngine();
      if (!same || typeof d.select !== "string") { FD.startRes = null; FD.res = null; FD.run(FD.q.trim(), FD.kind); }
    };
    const bind = (el, close) => {
      el.querySelectorAll("[data-sel]").forEach((b) => (b.onclick = () => change({ select: b.dataset.sel }, close)));
      el.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => change({ remove: b.dataset.rm }, close)));
      el.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => change({ add: b.dataset.add }, close)));
      const gf = el.querySelector("#fd-get-found"); if (gf) gf.onclick = () => { close(); FD.getFound(); };
      const vs = el.querySelector("#fd-visit"); if (vs) vs.onclick = () => { close(); FD.openAddress(vs.dataset.site + ".byte"); };
    };
    const close = FD.sheetOpen(sheetHtml(), bind), sheet = $("#fd-sheet");
    FD.loadEngines().then(() => {
      const card = sheet.isConnected && !sheet.classList.contains("out") && sheet.querySelector(".fd-sheet-card"); if (!card) return;
      card.innerHTML = sheetHtml() + `<button class="chip" id="fd-close" style="margin-top:8px">Close</button>`;
      card.querySelector("#fd-close").onclick = close; bind(card, close);
    });
  },
  // «Get found»: choose one of the own sites, see its size and the price (1 BYTE per byte), submit; the search reads it at once
  async getFound(engineId) {
    if (!SH.data && SH.load) await SH.load().catch(() => {});
    if (!FD.eng) await FD.loadEngines();
    const sites = window.HO ? HO.sites() : [];
    const e = engineId && FD.eng ? (FD.eng.list.find((x) => x.id === engineId) || FD.engine()) : FD.engine();
    if (!sites.length) {
      return FD.sheetOpen(`<h2>Get found by ${esc(e.name)}</h2><p class="fd-note">Publish a web site first; then submit it here, or wait until ${esc(e.name)} finds it by itself.</p><button class="chip on" id="fd-gf-pub">${ic("ho_host")}Publish</button>`,
        (el, close) => { el.querySelector("#fd-gf-pub").onclick = () => { close(); go("hosting"); }; });
    }
    const label = (s) => s.name ? s.name + ".byte" : s.v.title || "Your site";
    FD.sheetOpen(`<h2>Get found by ${esc(e.name)}</h2><p class="fd-note">${esc(e.name)} finds every site by itself after a while. Submitted, it reads yours at once; it costs as many ${E.name} as the site has bytes.</p>
      <div id="fd-gf-list">${sites.map((s, i) => `<button class="row fd-s2" data-gf="${i}"><div class="tile quiet">${ic("fd_page")}</div><div class="t"><b>${esc(label(s))}</b><small>${esc(SH.size(s.v.size || 0))}</small></div></button>`).join("")}</div>
      <div id="fd-gf-quote"></div>`,
    (el) => {
      el.querySelectorAll("[data-gf]").forEach((b) => (b.onclick = async () => {
        const s = sites[+b.dataset.gf], box = el.querySelector("#fd-gf-quote");
        el.querySelectorAll("[data-gf]").forEach((x) => x.classList.toggle("on", x === b));
        box.innerHTML = FD.skeleton();
        const qt = await meshRaw("/search/submit", { site: s.v.id, engine: e.id, quote: true }).catch(() => null);
        if (!qt || qt.error) { box.innerHTML = `<p class="fd-note">${esc((qt && qt.error) || "Not possible right now")}</p>`; return; }
        const short = !qt.engine.own && qt.balance < qt.price;
        box.innerHTML = `<p class="fd-note">${esc(SH.size(qt.size))} · ${qt.engine.own ? "your own search · free" : `${fmtAmount(qt.price)} (1 ${E.name} per byte)`}${qt.engine.reachable ? "" : ` · ${esc(e.name)} is not in reach right now`}</p>
          <button class="chip on" id="fd-gf-go"${!qt.engine.reachable || short ? " disabled" : ""}>${ic("fd_rocket")}${short ? `Not enough ${E.name}` : `Submit${qt.engine.own ? "" : ` · ${fmtAmount(qt.price)}`}`}</button>`;
        const go2 = box.querySelector("#fd-gf-go");
        go2.onclick = async () => {
          go2.disabled = true; go2.textContent = "Submitting …";
          const r = await meshRaw("/search/submit", { site: s.v.id, engine: e.id }).catch(() => null);
          if (!r || r.error) { go2.disabled = false; go2.textContent = "Try again"; return toast((r && r.error) || "Could not submit"); }
          box.innerHTML = `<p class="fd-note">${ic("fd_check")} ${esc(r.text || "Submitted")}</p>`;
          FD.startRes = null;
        };
      }));
    });
  },
  // links on a search's own web site (bytesearch.byte): «byte:submit» opens Get found, «byte:add-search» adds that search
  async action(what, domain) {
    await FD.loadEngines();
    const h = domain ? "@" + String(domain).replace(/\.byte$/, "") : "";
    const inList = FD.eng && FD.eng.list.find((x) => x.handle === h);
    if (what === "add-search") {
      if (inList) { await meshRaw("/search/engines", { select: inList.id }); }
      else {
        const c = FD.eng && FD.eng.choices.find((x) => x.handle === h);
        if (!c) return toast("This search is not in reach right now");
        await meshRaw("/search/engines", { add: c.id });
      }
      await FD.loadEngines(); FD.startRes = null; FD.res = null;
      return toast(`${FD.engine().name} is your search now`);
    }
    if (what === "submit") return FD.getFound(inList ? inList.id : undefined);
  },

  // ---- opening results: pages in the browser view, published content in its own page (plays at once)
  async open(h) {
    if (h.source !== "share") return FD.openAddress(h.url);
    if (h.kind === "page") return FD.openSite(h.id);
    try { SH.cur = await SH.api("/" + h.id); } catch (e) { return toast(errText(e, "Not available")); }
    SH.fileIdx = 0; SH.sheet = ""; SH.stopMedia(); FD.scroll = $("#content") ? $("#content").scrollTop : 0;
    go("sharedetail");
    if (["audio", "video", "image"].includes(h.kind)) setTimeout(() => { if (S.page === "sharedetail" && SH.cur && SH.cur.id === h.id && $("#sh-playbtn")) SH.play(h.id, SH.fileIdx); }, 250);
  },
  openSite(id, path) {                                        // a hosted web site: its pages in the safe site view (hosting.js)
    FD.scroll = $("#content") ? $("#content").scrollTop : 0;
    SITE.open(id, path || "index.html", FD.dom(id));
  },
  async openAddress(text) {
    let t = text.trim();
    if (/^@[a-z0-9-]{1,32}$/i.test(t)) t = t.slice(1).toLowerCase() + ".byte";   // @name = name.byte (one name for contact and site)
    if (window.SITE && SITE.known[t]) { const k = SITE.known[t]; return SITE.open(k.id, k.path, k.domain); }
    const sp = t.match(/^byte-share:([0-9a-f]{16,64})\/(\S+)$/i);       // a page inside a hosted site
    if (sp) return FD.openSite(sp[1].toLowerCase(), sp[2]);
    if (/^byte-share:/i.test(t)) {
      try { const v = await SH.api("/resolve", { link: t }); const kind = (v.files || []).some((f) => /index\.html$/i.test(f.name)) ? "page" : ((v.files || [])[0] || {}).kind || "file";
        return FD.open({ source: "share", id: v.id, kind: kind === "text" ? "file" : kind, url: t }); } catch (e) { return toast(errText(e, "Not found")); }
    }
    if (!/^https?:\/\//i.test(t)) t = "https://" + t;
    FD.scroll = $("#content") ? $("#content").scrollTop : 0;
    return loadPage(t);
  },
  push(target) {
    if (FD.hist[FD.pos] === target) return;
    FD.hist = FD.hist.slice(0, FD.pos + 1); FD.hist.push(target); FD.pos = FD.hist.length - 1;
  },
  step(d) {
    const p = FD.pos + d;
    if (p < 0) return FD.leave();
    if (p >= FD.hist.length) return;
    FD.pos = p; const t = FD.hist[p];
    const k = window.SITE && SITE.known[t];
    if (k) return SITE.open(k.id, k.path, k.domain, true);
    if (/^byte-share:/.test(t)) return FD.openAddress(t);
    loadPage(t, true);
  },
  leave() { S.opt = {}; FD.hist = []; FD.pos = -1; if (typeof loadPage === "function") loadPage.session = null; draw(); setTimeout(() => { const c = $("#content"); if (c) c.scrollTo({ top: FD.scroll, behavior: "instant" }); }, 0); },

  // ---- Share sheet on every result: link, system share, people in reach
  sheet(h) {
    const link = h.source === "share" ? "byte-share:" + h.id : h.url;
    const people = ((S.mesh && S.mesh.targets && S.mesh.targets.recipients) || []).slice(0, 6);
    const old = $("#fd-sheet"); if (old) old.remove();
    const el = document.createElement("div"); el.id = "fd-sheet"; el.className = "fd-sheet";
    el.innerHTML = `<div class="fd-sheet-bg"></div><div class="glass fd-sheet-card"><h2>${esc(h.title || link)}</h2>
      <button class="row fd-s2" id="fd-copy"><div class="tile quiet">${ic("sh_link")}</div><div class="t"><b>Copy link</b></div></button>
      ${navigator.share ? `<button class="row fd-s2" id="fd-sys"><div class="tile quiet">${ic("fd_share")}</div><div class="t"><b>Share with an app</b></div></button>` : ""}
      ${h.source === "share" && !h.mine && !h.saved ? `<button class="row fd-s2" id="fd-rep"><div class="tile quiet">${ic("fd_repub")}</div><div class="t"><b>Republish</b><small>Keep a copy here and pass it on</small></div></button>` : ""}
      ${people.map((p) => `<button class="row fd-s2" data-to="${esc(p.node)}"><div class="tile">${ic("person")}</div><div class="t"><b>${esc(p.name)}</b><small>Send the link</small></div></button>`).join("")}
      <button class="chip" id="fd-close" style="margin-top:8px">Close</button></div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 180); };
    requestAnimationFrame(() => el.classList.add("in"));
    el.querySelector(".fd-sheet-bg").onclick = close; $("#fd-close").onclick = close;
    $("#fd-copy").onclick = async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch (e) { toast(link); } close(); };
    const sys = $("#fd-sys"); if (sys) sys.onclick = () => { navigator.share({ title: h.title, text: h.title, url: /^https?:/.test(link) ? link : undefined, ...( /^https?:/.test(link) ? {} : { text: h.title + "\n" + link }) }).catch(() => {}); close(); };
    const rep = $("#fd-rep"); if (rep) rep.onclick = async () => { close(); try { await SH.api("/save", { id: h.id }); toast("Republished: a copy is kept here"); h.saved = true; } catch (e) { toast(errText(e, "Could not republish")); } };
    el.querySelectorAll("[data-to]").forEach((b) => (b.onclick = async () => {
      close();
      try { if (h.source === "share") await SH.api("/forward", { id: h.id, to: [b.dataset.to] }); else await meshRaw("/chat", { to: b.dataset.to, text: h.title + "\n" + link }); toast("Sent"); } catch (e) { toast("Could not send"); }
    }));
  },

  // ---- binding
  bindChips() { document.querySelectorAll("[data-kind]").forEach((b) => (b.onclick = () => { FD.kind = b.dataset.kind; FD.run(FD.q.trim(), FD.kind); const c = $("#fd-chips"); if (c) { c.innerHTML = FD.chips(); FD.bindChips(); } })); },
  bindRes() {
    const ow = $("#fd-other-web"); if (ow) ow.onclick = async () => { const id = ow.dataset.id; await meshRaw("/search/engines", ow.dataset.inlist === "1" ? { select: id } : { add: id }).catch(() => null); await FD.loadEngines(); FD.startRes = null; FD.res = null; FD.run(FD.q.trim(), FD.kind); };
    const rows = (sel, list) => document.querySelectorAll(sel).forEach((e) => {
      const i = +(e.dataset.i !== undefined ? e.dataset.i : e.dataset.w);
      e.onclick = (ev) => { if (ev.target.closest(".fd-act")) return; FD.open(Object.assign({ source: "page" }, list[i])); };
      e.onkeydown = (ev) => { if (ev.key === "Enter") FD.open(Object.assign({ source: "page" }, list[i])); };
    });
    if (FD.res) rows("[data-i]", FD.res.hits);
    if (FD.web) rows("[data-w]", FD.web.map((x) => Object.assign({ source: "web", kind: "page" }, x)));
    document.querySelectorAll(".fd-act").forEach((b) => (b.onclick = () => { const w = b.dataset.share.startsWith("w"); const i = +b.dataset.share.replace("w", ""); FD.sheet(w ? Object.assign({ source: "web", kind: "page" }, FD.web[i]) : FD.res.hits[i]); }));
    const m = $("#fd-more"); if (m) m.onclick = () => FD.run(FD.q.trim(), FD.kind, true);
    const sc = $("#fd-scan"); if (sc) sc.onclick = () => FD.scan();
    const gf = $("#fd-found"); if (gf) gf.onclick = () => FD.getFound();
    const rl = $("#fd-relays"); if (rl) rl.onclick = () => { FD.relaysOnce = +rl.dataset.n; FD.run(FD.q.trim(), FD.kind); };
    const rt = $("#fd-retry"); if (rt) rt.onclick = () => FD.run(FD.q.trim(), FD.kind);
    const cn = $("#fd-connect"); if (cn) cn.onclick = () => go("home");       // the Connect part (ways, Bluetooth) is on Home
    const pb = $("#fd-publish2"); if (pb) pb.onclick = () => FD.publish();
    const ga = $("#fd-go-addr"); if (ga) ga.onclick = () => FD.openAddress(FD.q);
    const wb = $("#fd-web"); if (wb) wb.onclick = () => FD.webSearch(FD.q.trim());
    FD.bindChips();
  },
  publish() { go("hosting"); },                                   // Publish is now Hosting: whole web sites only (owner 11.12. 20:21)
  // Publish = the old Host tab (web site, program, go live), since 0.51 one tap from Browse: the BYTE web, reading and publishing
};
window.FD = FD; window.BS = BS;

// ---- the Search page: field, suggestions, filters, results; or the browser view while a page is open
{
  const meshPage = PAGES.mesh, meshAfter = AFTER.mesh;
  const open = () => { const o = S.opt || {}; return !!(o.html || o.target); };
  PAGES.mesh = (...a) => {
    if (open()) {
      const o = S.opt, t = o.target || "";
      const meta = [o.data ? fmtBytes(o.data) : "", o.price !== undefined && o.price !== "" ? `${fmtByte(o.price)}` : "", o.ms ? (o.ms / 1000).toFixed(1) + " s" : "", o.route || ""].filter(Boolean).join(" · ");
      // 0.119: one slim row like a mobile browser (back · address · reload · menu), the facts in one small line under it,
      // Reader / Desktop / Forward in the menu (phone E 25.12.2026 14:37: the chips overlapped and were cut at 360 px)
      return `<div class="glass fd-bar"><button class="fd-nav" id="fd-b" aria-label="Back">${ic("fd_back")}</button>
        <input id="fd-addr" type="text" inputmode="url" autocomplete="off" spellcheck="false" aria-label="Address" value="${esc(t)}"><button class="fd-nav" id="fd-r" aria-label="Reload">${ic("fd_reload")}</button><button class="fd-nav" id="fd-more" aria-label="More">${ic("fd_more")}</button></div>
        ${o.exit ? `<div class="shield-status">${ic("mesh")}Internet from ${esc(o.exit.name)}</div>` : ""}<div class="fd-meta2">${o.way ? FD.wayHtml(o) : esc(meta)}</div>
        <div class="glass page-frame${o.site || o.web ? " site-box" : ""}" id="page-frame">${o.site ? `<iframe id="site-frame" class="site-frame" title="BYTE site" referrerpolicy="no-referrer" sandbox="${SITE.js() ? "allow-scripts" : "allow-same-origin"}"></iframe>`
          : o.web ? `<iframe id="web-frame" class="site-frame${FD.wideNow() ? " wide" : ""}" title="Web page" referrerpolicy="no-referrer" sandbox="${WEB.sandbox()}"></iframe>`
            : o.html || `<div class="center">${ic("load", "i spin")}<p>Loading …</p></div>`}</div>`;
    }
    return `<div class="fd-top"><div class="glass fd-field"><button class="fd-eng" id="fd-eng" aria-label="Search engine" title="Search engine">${FD.engineBtn()}</button><input id="fd-q" type="text" inputmode="search" enterkeyhint="search" placeholder="${esc(FD.placeholder())}" aria-label="Search or address" value="${esc(FD.q)}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="fd-x" id="fd-x" aria-label="Clear" ${FD.q ? "" : "hidden"}>${ic("fd_x")}</button></div><div class="glass fd-sug" id="fd-sug" hidden></div></div>
      <div class="fd-chips" id="fd-chips">${FD.chips()}</div>

      <div id="fd-res">${FD.resHtml()}</div>`;
  };
  AFTER.mesh = (...a) => {
    if (open()) {
      const o = S.opt;
      $("#fd-b").onclick = () => FD.step(-1);
      const more = $("#fd-more"); if (more) more.onclick = () => FD.menu(o);
      $("#fd-r").onclick = () => { if (o.site) SITE.reload(); else if (o.target) loadPage(o.target, true); };
      const pf = $("#page-frame");                                   // links of internet pages stay in the BYTE browser
      if (pf && !o.site) pf.onclick = (e) => { const a = e.target.closest && e.target.closest("a[data-href]"); if (!a) return; e.preventDefault(); loadPage(a.getAttribute("data-href")); };
      if (o.site) SITE.mount();
      if (o.web) WEB.mount();
      const ad = $("#fd-addr"); ad.onfocus = () => ad.select();
      ad.onkeydown = (e) => { if (e.key !== "Enter") return; const v = ad.value.trim(); if (!v) return; if (FD.isAddress(v)) FD.openAddress(v); else { FD.q = v; FD.leave(); FD.submit(); } };
      return;
    }
    const q = $("#fd-q"); let timer = 0;
    q.oninput = () => {
      FD.q = q.value; $("#fd-x").hidden = !FD.q; FD.suggOpen = true; FD.paintSugg();
      // suggestions come from this device (free); the search itself goes out on Enter: every search is a paid request (0.55)
      clearTimeout(timer); timer = setTimeout(() => { FD.suggest(FD.q); const t = FD.q.trim(); if (!t) FD.run("", FD.kind); else if (FD.isAddress(t)) { FD.res = null; FD.paintRes(); } }, 140);
    };
    q.onfocus = () => { FD.suggOpen = true; FD.paintSugg(); };
    q.onblur = () => { setTimeout(() => { FD.suggOpen = false; FD.paintSugg(); }, 120); };
    q.onkeydown = (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (FD.sel >= 0 && FD.items && FD.items[FD.sel]) FD.pick(FD.items[FD.sel]); else FD.submit(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = (FD.items || []).length; if (n) { FD.sel = e.key === "ArrowDown" ? (FD.sel + 1 >= n ? -1 : FD.sel + 1) : (FD.sel - 1 < -1 ? n - 1 : FD.sel - 1); FD.paintSugg(); } }
      else if (e.key === "Escape") { FD.suggOpen = false; FD.paintSugg(); }
    };
    $("#fd-x").onclick = () => { FD.q = ""; q.value = ""; $("#fd-x").hidden = true; FD.sugg = []; q.focus(); FD.run("", FD.kind); };
    $("#fd-eng").onclick = () => FD.engines();
    if (!FD.eng || Date.now() - (FD.engAt || 0) > 60000) FD.loadEngines();
    FD.bindRes(); FD.bindChips();
    if (!FD.res && !FD.busy) FD.run(FD.q.trim(), FD.kind);
  };

  // a page opened by an address: switch to the browser view first, remember it, `.byte` pages come from the node that hosts them
  const baseLoad = loadPage;
  loadPage = async function (target, noHistory) {
    if (!target) return;
    const sh = /^byte-share:/i.test(target);
    if (sh) return FD.openAddress(target);
    if (!$("#page-frame")) { S.opt = Object.assign({}, S.opt, { target, html: undefined }); draw(); }
    if (!noHistory) FD.push(target);
    let u; try { u = new URL(target); } catch (e) { return baseLoad.apply(this, arguments); }
    if (!u.hostname.endsWith(".byte")) return baseLoad.apply(this, arguments);
    const [svc, node] = u.hostname.split(".");
    const st = await MeshNode.status();
    const p = ((st && st.targets && st.targets.pages) || []).find((x) => x.service === svc && String(x.node).startsWith(node));
    const r = p ? await MeshNode.browser({ type: "page", node: p.node, service: p.service }, "", "auto") : null;
    S.opt = Object.assign({}, S.opt, { target, web: null }, r && r.html ? pageView(r, target)
      : { html: `<div class="empty">This BYTE page is not reachable right now</div>` });
    return draw();
  };

  // Back: first through the opened pages, then to the results (which are still there), then the usual way
  const back = goBack;
  goBack = function () { if (browseOpen()) return FD.step(-1); return back.apply(this, arguments); };

  // Header: title "Search" and the labelled Publish button; the status pills step aside on a phone
  const h = header;
  header = function () {
    h();
    if (S.page === "mesh" && browseOpen()) { const t = $("#header h1"); const o = S.opt || {}, tg = o.target || ""; let w = ""; try { w = o.site ? (o.site.domain ? (o.site.domain.includes("/") ? o.site.domain.replace("/", ".byte/") : o.site.domain + ".byte") : "BYTE site") : BS.where(tg).split("/")[0]; } catch (x) { w = ""; } if (t && w && t.textContent !== w) t.textContent = w; }
    const e = $("#header"), on = S.page === "mesh" && !browseOpen();
    e.classList.toggle("hd-browse", on);
    // A page open = (almost) the whole screen for the page (owner 24.12.2026 13:59): no title row above the address bar,
    // no room kept for the hidden tab bar; the address bar's back arrow leaves the page (FD.step(-1) → FD.leave)
    const full = S.page === "mesh" && browseOpen();
    e.style.display = full ? "none" : "";
    document.body.classList.toggle("browsing", full);
    const old = $("#hd-share"); if (old) old.remove();              // Publish on BYTE became the Hosting tab
    if (!on) return;
    const t = $("#header h1"), w = "Browse"; if (t && t.textContent !== w) t.textContent = w;
  };

  // after every status round: a search that waited for the first link runs once more (FD.linkCheck)
  if (typeof refreshData === "function") { const rd = refreshData; refreshData = function () { rd.apply(this, arguments); try { FD.linkCheck(); } catch (e) { /* never stops the round */ } }; }

  void meshPage; void meshAfter;
}

// Settings > Advanced (expert): run a search on this device, like ByteSearch does on its own account (0.55). Its crawler reads
// the sites of the network (paid like every read) and the browsers that add it ask it over BYTE.
if (window.Hub) {
  Hub.add("advanced", 34, () => {
    if (!Hub.expert()) return "";
    const on = !!(FD.eng && FD.eng.own && FD.eng.own.on);
    return Hub.card(`<div class="row"><div class="tile quiet">${ic("su_lens")}</div><div class="t"><b>Run a search</b><small>${on ? "On. This device reads the BYTE sites and answers searches; anyone can add it in Browse." : "Off. Any device can run a search; others add it in Browse, next to ByteSearch."}</small></div>${Hub.sw("s-search", on, "Run a search")}</div>`);
  }, () => {
    const b = $("#s-search");
    if (!FD.eng) FD.loadEngines().then(() => { if (S.page === "set_advanced") draw(); });
    if (b) b.onclick = async () => { const on = !(FD.eng && FD.eng.own && FD.eng.own.on); await meshRaw("/search/service", { on }).catch(() => null); await FD.loadEngines(); draw(); };
  });
}
