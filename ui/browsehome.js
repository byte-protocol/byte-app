// BYTE app · the Browse start page (task 2b3b W7, network start 3.1.2027): like a search engine's front page, the big
// search field at the top (finder.js, unchanged: words search ByteSearch, an address opens the site or the internet
// through a gateway, the pill switches to a web search) and under it, while the field is empty:
//   «Popular in BYTE»  real sites, most PAID visits first (not stars). The node counts them (GET /api/browse/home,
//                      byte-mesh mesh/paidvisits.py): visits this device paid for and paid deliveries of the sites it hosts,
//                      30 days. There is no network-wide count yet, so the list says «paid visits seen by this device».
//   «New in BYTE»      the newest real sites that are not already under Popular.
//   nothing at all     «No sites yet».
// On top (owner 1.1.2027 19:56): «Publish a site» (opens Publish) and «My sites», the own published sites.
// Only what the node knows is shown: no sample or made-up sites. An older node without the route: the old start list.
// Wraps FD.run / FD.resHtml / FD.bindRes (finder.js) like visitpay.js wraps hosting.js. Needs I, ic, esc, meshRaw, go, FD.
"use strict";

Object.assign(I, {
  bh_new: '<path d="M12 3.5l1.9 5 5.1 1.9-5.1 1.9-1.9 5-1.9-5-5.1-1.9 5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  bh_pub: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5"/><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
});

const BH = {
  data: null, at: 0, busy: null, MAX_AGE_MS: 15000,
  // the start page stands while the field is empty and the search is ByteSearch's side (not the internet scope)
  on() { return !FD.q.trim() && FD.scope !== "web" && BH.data !== false; },
  async load(force) {
    if (BH.busy) return BH.busy;
    if (!force && BH.data && Date.now() - BH.at < BH.MAX_AGE_MS) return BH.data;
    BH.busy = meshRaw("/browse/home").catch(() => null).then((r) => {
      // a node without the route answers «not found» (or nothing): the old start list of finder.js
      BH.data = r && !r.error && Array.isArray(r.popular) && Array.isArray(r.new) ? r : (BH.data || false);
      BH.at = Date.now(); BH.busy = null;
      return BH.data;
    });
    return BH.busy;
  },
  visits(n) { return n === 1 ? "1 paid visit" : `${n} paid visits`; },
  when(t) { const a = FD.ago(t); return a ? `Published ${a}` : ""; },
  where(h) { const d = FD.dom(h.id); return d ? d + ".byte" : h.domain || ""; },
  row(h, i, pop) {
    const meta = pop ? BH.visits(h.visits || 0) : BH.when(h.time);
    return `<button class="bh-row" data-bh="${i}">${FD.face(h)}<span class="bh-t"><b>${esc(h.title || BH.where(h) || "A BYTE site")}</b>`
      + `<span class="fd-url">${esc(BH.where(h))}</span>${h.text ? `<small>${esc(h.text)}</small>` : ""}`
      + `${meta ? `<em class="bh-meta">${pop ? ic("fd_trend") : ic("fd_clock")}${esc(meta)}</em>` : ""}</span></button>`;
  },
  sect(title, icon, note, hits, pop, start) {
    if (!hits.length) return "";
    return `<section class="glass bh-sect"><h3 class="bh-h">${ic(icon)}<span>${title}</span>${note ? `<small>${note}</small>` : ""}</h3>`
      + hits.map((h, k) => BH.row(h, start + k, pop)).join("") + `</section>`;
  },
  // «Publish a site» and «My sites» stand on top, right under the search (owner 1.1.2027 19:56: Publish sat behind Settings ›
  // My profile, «the wrong place»); My sites = the own published sites (HO.sites(): a publication with an index.html and
  // the name pointing to it), a tap opens the site
  mine() { return typeof HO !== "undefined" && HO.sites ? HO.sites() : []; },
  mineHtml() {
    const l = BH.mine();
    const pub = `<button class="bh-pubbig" id="bh-publish">${ic("bh_pub")}<span><b>Publish a site</b><small>Your own site at ${esc(BH.ownAddr())}</small></span></button>`;
    return `<section class="glass bh-sect bh-mine">${pub}${l.length ? `<h3 class="bh-h">${ic("ho_host")}<span>My sites</span></h3>${l.slice(0, 4).map((x) =>
      `<button class="bh-row" data-bh-mine="${esc(x.v.id)}" data-bh-dom="${esc(x.name)}">${typeof SH !== "undefined" && SH.icon ? SH.icon(x.v) : ic("fd_page")}<span class="bh-t"><b>${esc(x.name ? x.name + ".byte" : x.v.title || "My site")}</b><small>${esc(x.v.title || "")}${x.v.size && typeof SH !== "undefined" ? ` · ${esc(SH.size(x.v.size))}` : ""}</small></span></button>`).join("")}` : ""}</section>`;
  },
  ownAddr() { const n = window.NK && NK.info && NK.info.nick ? String(NK.info.nick).replace(/^@/, "") : ""; return n ? n + ".byte" : "yourname.byte"; },
  html() {
    const d = BH.data;
    if (!d) return FD.skeleton();
    const pop = d.popular || [], nw = d.new || [];
    BH.hits = pop.concat(nw);
    if (!BH.hits.length) {
      return BH.mineHtml() + `<div class="glass bh-empty"><span class="bh-ball">${ic("fd_page")}</span><b>No sites yet</b>`
        + `<small>Sites that people put on BYTE show up here. Publish the first one.</small></div>`;
    }
    return BH.mineHtml() + BH.sect("Popular in BYTE", "fd_trend", "by paid visits", pop, true, 0)
      + BH.sect("New in BYTE", "bh_new", "", nw, false, pop.length);
  },
  bind() {
    document.querySelectorAll("[data-bh]").forEach((b) => (b.onclick = () => { const h = (BH.hits || [])[+b.dataset.bh]; if (h) FD.open(h); }));
    const p = $("#bh-publish"); if (p) p.onclick = () => FD.publish();
    document.querySelectorAll("[data-bh-mine]").forEach((b) => (b.onclick = () => HO.openSite(b.dataset.bhMine, b.dataset.bhDom || null)));
    // the own sites need the shares and the names once; then the start page draws itself again
    if (typeof SH !== "undefined" && !SH.data && !BH.askedMine) { BH.askedMine = true; SH.load().then(() => { if (S.page === "mesh" && BH.on()) FD.paintRes(); }).catch(() => {}); }
    if (window.NK && !NK.info && !BH.askedNames) { BH.askedNames = true; NK.load().then(() => { if (S.page === "mesh" && BH.on()) FD.paintRes(); }).catch(() => {}); }
  },
};
window.BH = BH;

{
  const run = FD.run, resHtml = FD.resHtml, bindRes = FD.bindRes;
  // an empty field asks the node for the start page (free, on this device) instead of an empty paid search
  FD.run = function (q, kind, more) {
    if (!q && !more && FD.scope !== "web" && BH.data !== false) {
      FD.token++; FD.busy = false; FD.error = "";
      BH.load().then(() => { if (BH.data === false) return run.call(FD, q, kind, more); FD.paintRes(); });
      return FD.paintRes();
    }
    return run.apply(FD, arguments);
  };
  FD.resHtml = function () { return BH.on() ? BH.html() : resHtml.apply(FD, arguments); };
  FD.bindRes = function () { bindRes.apply(FD, arguments); if (BH.on()) BH.bind(); };
  // the field is a little bigger on the start page, like a search engine's front page
  const after = AFTER.mesh;
  AFTER.mesh = function () { const r = after.apply(this, arguments); const t = $(".fd-top"); if (t) t.classList.toggle("bh-top", BH.on()); return r; };
  const paint = FD.paintRes;
  FD.paintRes = function () { paint.apply(FD, arguments); const t = $(".fd-top"); if (t) t.classList.toggle("bh-top", BH.on()); };
}
