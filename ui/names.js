// BYTE app · BYTE Names: the older web names (word.byte domains) of this wallet, the name page (renew, point to) and the
// address bar that resolves x.byte. Loaded after profiles.js; only adds pages and wraps loadPage. Concept and rules:
// docs/NAMES.md. One page claims a name: «Choose a name» (ui/nick.js, @word = word.byte); the older «Claim a name» page
// (namenew) is gone since 0.106 (task 909d, T16: two pages for one action).
(function () {
  Object.assign(TITLES, { names: "My names", namedetail: "Name" });
  const NM = (window.NM = { info: null, check: null, busy: false, cur: null });
  const call = async (path, d) => { const r = await meshRaw("/names" + path, d); if (r && r.error) throw new Error(r.error); return r; };
  const day = (t) => new Date(t * 1000).toLocaleDateString();
  // Names belong to the open profile (its own node, its own keys): nobody else can claim, renew or point them
  const who = () => Object.assign({ name: "Me", kind: "device" }, window.Profiles ? Profiles.active() : {});
  const ownWallet = () => ["device", "imported"].includes(who().kind);     // watch-only wallets cannot sign
  NM.load = async () => { try { NM.info = await call(""); NM.loadAlias(); } catch (e) { NM.info = null; } if (["names", "namedetail"].includes(S.page)) draw(true); };

  // ---- targets to choose from (no typing): this device, or one of its page services
  NM.targets = async () => {
    const st = await MeshNode.status(); const out = []; let me = null;
    try { me = await meshRaw("/info"); } catch (e) { /* no node */ }
    if (me && me.id) out.push({ label: "This device", kind: "node", value: me.id });
    ((st && st.targets && st.targets.pages) || []).forEach((p) => { if (p.node && p.service) out.push({ label: p.service + " on " + (p.name || "a device"), kind: "service", value: `${p.service}.${p.node}.byte` }); });
    return out;
  };

  // ---- page: my names
  // Confirmed names (task e220): a record without the confirmers' certificate is provisional; shown like «Offline payments
  // · not confirmed yet». The node lists my waiting records in `pending` (stage provisional | fee | lost).
  NM.disp = (n) => (String(n).startsWith("@") ? n : n + ".byte");
  NM.unconfirmed = (m) => (m && m.confirmed === false ? " · not confirmed yet" : "");
  NM.pendingRows = (list) => {
    const say = (p) => p.stage === "lost" ? "Someone else's confirmed name came first · nothing was charged"
      : p.stage === "reserved" ? `Reserved · confirmed in a few minutes${p.fee_due ? `, then the fee ${fmtAmount(p.fee_due)}` : ""}`   // commit-reveal: the name stays hidden until then
      : p.stage === "fee" ? "Confirmers agreed · fee being confirmed"
      : `Waiting for the confirmers · ${p.fee_due ? `fee ${fmtAmount(p.fee_due)} only when confirmed` : "works on devices that heard it"}`;
    const what = { claim: "new name", renew: "renewal", set: "change", transfer: "move" };   // plain words, not record names
    const rows = (list || []).map((p) => `<div class="row"><div class="tile warn">${ic("clock")}</div><div class="t"><b>${esc(NM.disp(p.name))} · ${esc(what[p.op] || p.op)}</b><small>${esc(say(p))}</small></div></div>`).join("");
    return rows ? `<div class="glass card"><h2>Not confirmed yet</h2>${rows}</div>` : "";
  };
  // the page «My names» itself is PAGES.nick (ui/nick.js): one list of names, the older domains under «Older web names»

  // ---- page: one older web name (point it somewhere, renew)
  PAGES.namedetail = () => {
    const m = NM.info && NM.info.mine.find((x) => x.name === NM.cur);
    if (!m) return `<div class="glass card"><div class="empty">${NM.info ? "Name not found" : "Loading …"}</div></div>`;
    const ent = (m.entries && m.entries[""]) || [];
    const opts = (NM.opts || []).map((o, i) => `<div class="row" data-point="${i}"><div class="tile quiet">${ic("arrow")}</div><div class="t"><b>${esc(o.label)}</b></div></div>`).join("");
    return `<div class="glass card"><h2>${esc(m.name)}.byte</h2>
      <div class="subline">${m.never_expires ? "Never expires" : `Valid until ${day(m.expires)}`}${m.status === "grace" ? " · expired, renew to keep it" : ""}${NM.unconfirmed(m)}</div>
      <div class="subline">Points to: ${ent.length ? esc(ent[0].kind + " " + ent[0].value.slice(0, 24)) : "nothing yet"}</div></div>
    <div class="glass card"><h2>Point it to</h2>${opts || `<div class="empty">Nothing to choose yet<small>Publish something first.</small></div>`}</div>
    ${m.never_expires ? "" : `<div class="glass card"><div class="row" id="nm-renew"><div class="tile quiet">${ic("load")}</div><div class="t"><b>Renew 1 year · ${fmtAmount(m.renew_price)}</b><small>what one relay place earns in ${esc(m.renew_text || "≈ 1 day")} · valid one year from today · your fee is shared with everyone who runs BYTE in the next round</small></div></div></div>`}`;
  };
  AFTER.namedetail = async () => {
    if (!NM.info) NM.load();
    if (!NM.opts) { NM.opts = await NM.targets(); if (S.page === "namedetail") draw(true); return; }
    document.querySelectorAll("[data-point]").forEach((r) => (r.onclick = async () => {
      const o = NM.opts[+r.dataset.point];
      try { await call("/set", { name: NM.cur, entries: { "": [{ kind: o.kind, value: o.value }] } }); toast(`${NM.cur}.byte points to ${o.label}`); NM.load(); } catch (e) { toast(errText(e, "Could not save")); }
    }));
    const rn = $("#nm-renew"); if (rn) rn.onclick = async () => { try { await call("/renew", { name: NM.cur }); toast("Renewed · valid one year from today"); NM.load(); } catch (e) { toast(errText(e, "Could not renew")); } };
  };

  // ---- Wallet page: no own row any more; the name card of nick.js opens the one «My names» page (15.12.2026)

  // ---- address bar: x.byte is a name unless it is the old SERVICE.NODE.byte form
  NM.open = (r, target) => {
    const t = (r.targets || [])[0];
    if (r.status === "free") { $("#page-frame").innerHTML = `<div class="glass card"><div class="empty">${esc(r.name)}.byte is free<small>As your name it is @${esc(r.name)} for contacts and ${esc(r.name)}.byte for your site.</small></div><div class="center"><button class="chip" id="nm-claim-free">Take @${esc(r.name)}</button></div></div>`; $("#nm-claim-free").onclick = () => go("nicknew", { name: r.name }); return true; }
    if (!t) { $("#page-frame").innerHTML = `<div class="glass card"><div class="empty">${esc(r.name)}.byte belongs to ${r.handle ? esc(r.handle) : "someone"}<small>No web site there yet.</small></div></div>`; return true; }
    if (t.kind === "service") { loadPage("https://" + t.value + "/"); return true; }
    if (t.kind === "content" && window.SITE) {               // a hosted web site (Hosting): its page in the safe site view
      let path = ""; try { path = decodeURIComponent(new URL(/^[a-z]+:\/\//i.test(target) ? target : "https://" + target).pathname).replace(/^\/+/, ""); } catch (e) { /* the start page */ }
      SITE.open(t.value, path || "index.html", (r.sub ? r.sub + "." : "") + r.name);
      return true;
    }
    $("#page-frame").innerHTML = `<div class="glass card"><div class="empty">${esc(r.name)}.byte points to a ${esc(t.kind)}<small>${esc(t.value.slice(0, 40))}</small></div></div>`;
    return true;
  };
  const prev = loadPage;
  loadPage = async function (target) {
    let host = ""; try { host = new URL(/^[a-z]+:\/\//i.test(target) ? target : "https://" + target).hostname; } catch (e) { return prev.apply(this, arguments); }
    if (!host.endsWith(".byte")) return prev.apply(this, arguments);
    if (!$("#page-frame")) { S.opt = Object.assign({}, S.opt, { target }); draw(); }
    // the whole address: a path below the name (shop.byte/blog/x.html, /app/…, /live/…) picks the entry (16.12.2026)
    let r = null; try { r = await call("/resolve", { text: String(target).replace(/^[a-z]+:\/\//i, "") }); } catch (e) { /* node without names: old behaviour */ }
    if (!r || r.status === "invalid" || (r.status === "free" && host.split(".").length > 2 && !r.short)) return prev.apply(this, arguments);
    return NM.open(r, target) || prev.apply(this, arguments);
  };

  // ---- Search: a hit on a page that has a name shows yourname.byte instead of SERVICE.NODE.byte
  NM.alias = {};
  NM.loadAlias = async () => { try { const r = await meshRaw("/names/aliases"); if (r && !r.error) NM.alias = r; } catch (e) { /* no node */ } };
  if (typeof BS !== "undefined" && BS.where) {
    const where = BS.where;
    BS.where = (u) => { try { const p = new URL(u); const n = NM.alias[p.hostname]; if (n) return n + (p.pathname.length > 1 ? p.pathname : ""); } catch (e) { /* plain */ } return where(u); };
    NM.loadAlias().then(() => { if (BS.paintStart) BS.paintStart(); });
  }
  if (ownWallet()) NM.load();
})();
