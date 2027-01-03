// BYTE app · «Visitors get paid»: the owner of a site pays each visitor for opening it (task 2b3b, 1.1.2027).
// Publish page: one card «Visitors» with three plain choices: Free / Visitors pay / Visitors get paid. «Visitors pay» is the
// per-byte price of ui/hosting.js (HO.payHtml, node cfg host); «Visitors get paid» sets an amount per visit and a budget
// (node POST /api/visitpay/set {amount, budget} in units, byte-mesh mesh/visitpay.py) and makes the pages free.
// Browser: before a site loads the app asks the node (/api/visitpay/check) and says «This site pays you X BYTE for
// visiting»; once the site is shown it asks for the reward (/api/visitpay/claim). Each visitor is paid once per site and day,
// own devices get nothing. The payment is a normal receipt: History shows «Paid for visiting …» / «Paid a visitor of …».
// Runs after hosting.js (wraps HO.payHtml, AFTER.hosting and SITE.mount; hosting.js itself is not changed).
"use strict";

const VP = {
  info: null, mode: null, busy: false, err: "", banner: {},
  unit() { return (VP.info && VP.info.unit) || 100; },
  // «12.5» BYTE typed -> units; empty or bad = NaN
  toUnits(s) { const v = parseFloat(String(s == null ? "" : s).replace(",", ".")); return isFinite(v) && v >= 0 ? Math.round(v * VP.unit()) : NaN; },
  num(u) { return (Math.round(+u / VP.unit() * 100) / 100).toString(); },
  async load() {
    try { const r = await meshRaw("/visitpay"); VP.info = r && !r.error && r.unit ? r : null; } catch (e) { VP.info = null; }
    return VP.info;
  },
  // the current choice: a running visit reward wins, else free or the per-byte price
  current() {
    if (VP.mode) return VP.mode;
    if (VP.info && VP.info.amount > 0) return "paid";
    const free = typeof CNX !== "undefined" && CNX.hostOf(S.mesh) <= 0;
    return free ? "free" : "pay";
  },
  CHOICES: [["free", "Free", "Your pages cost a visitor nothing"], ["pay", "Visitors pay", "A visitor pays for the bytes your pages send"],
    ["paid", "Visitors get paid", "You pay every visitor a fixed amount, once a day"]],
  // the line under «Visitors get paid»
  paidLine(a, b) {
    if (!(a > 0)) return "Set how much one visit earns";
    const n = b > 0 ? Math.floor(b / a) : 0;
    return `Each visitor gets ${VP.num(a)} BYTE once a day · ${n ? `${n} visit${n === 1 ? "" : "s"} for ${VP.num(b)} BYTE` : "set a budget"} · paid from your balance`;
  },
  statusLine() {
    const i = VP.info; if (!i || !(i.amount > 0)) return "";
    if (i.paused) return i.left < i.amount ? `Budget used up · ${i.visits} visitor${i.visits === 1 ? "" : "s"} paid · add to the budget to go on` : "Paused · your balance is lower than one visit";
    return `${i.visits} visitor${i.visits === 1 ? "" : "s"} paid · ${i.left_text} BYTE left of ${i.budget_text}`;
  },
  // the amount and budget of «Visitors get paid» (also the «Pay visitors» choice of the Publish page, ui/hosting.js)
  paidCard() {
    const i = VP.info || {};
    const a = VP.draftA !== undefined ? VP.draftA : i.amount > 0 ? VP.num(i.amount) : "1";
    const b = VP.draftB !== undefined ? VP.draftB : i.budget > 0 ? VP.num(i.left > 0 ? i.left : i.budget) : "100";
    return `<div class="glass card ho-paycard vp-card">
      <label class="cn-field"><small>BYTE per visit</small><input id="vp-amount" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(a)}" aria-label="BYTE you pay one visitor"></label>
      <label class="cn-field"><small>Budget · the most you pay in total</small><input id="vp-budget" type="number" inputmode="decimal" min="0" step="1" value="${esc(b)}" aria-label="Budget in BYTE"></label>
      <small class="ho-note" id="vp-line">${esc(VP.paidLine(VP.toUnits(a), VP.toUnits(b)))}</small>
      ${VP.statusLine() ? `<small class="ho-note" id="vp-status">${esc(VP.statusLine())}</small>` : ""}
      <div class="center"><button type="button" class="chip on" id="vp-save" ${VP.busy ? "disabled" : ""}>Save</button></div>
      <div class="ho-err" id="vp-err">${esc(VP.err)}</div></div>`;
  },
  html(orig) {
    const m = VP.current(), known = !!VP.info;
    const chip = ([k, label]) => `<button type="button" class="chip ${m === k ? "on" : ""}" data-vp-mode="${k}" ${known || k !== "paid" ? "" : "disabled"}>${esc(label)}</button>`;
    const why = (VP.CHOICES.find((c) => c[0] === m) || [])[2] || "";
    let body = "";
    if (m === "pay") body = orig ? orig() : "";
    else if (m === "paid") body = VP.paidCard();
    return `<div class="glass card vp-choice"><h2>${typeof ic === "function" ? ic("cn_earn") : ""} Visitors</h2>
      <div class="chips" role="group" aria-label="What a visit costs">${VP.CHOICES.map(chip).join("")}</div>
      <small class="ho-note">${esc(why)}${known ? "" : " · «Visitors get paid» needs a newer BYTE node on this device"}</small></div>${body}`;
  },
  async off() { if (VP.info && VP.info.amount > 0) { const r = await meshRaw("/visitpay/set", { amount: 0 }); if (r && !r.error) VP.info = r; } },
  async choose(k) {
    VP.mode = k; VP.err = ""; VP.draftA = VP.draftB = undefined;
    if (k === "free") {
      await VP.off();
      if (typeof HO !== "undefined" && HO.setPrice) await HO.setPrice(0); else toast("Your pages are free for visitors");
    } else if (k === "pay") {
      await VP.off();
      if (typeof CNX !== "undefined" && CNX.hostOf(S.mesh) <= 0 && HO.setPrice) await HO.setPrice(100);   // 1:1 as the start
    }
    draw(true);
  },
  async save() {
    const a = VP.toUnits(($("#vp-amount") || {}).value), b = VP.toUnits(($("#vp-budget") || {}).value);
    VP.err = "";
    if (!(a > 0)) VP.err = "Enter how much one visit earns";
    else if (VP.info && a < VP.info.min) VP.err = `The smallest amount is ${VP.num(VP.info.min)} BYTE`;
    else if (!(b >= a)) VP.err = "The budget must cover at least one visit";
    if (VP.err) { const e = $("#vp-err"); if (e) e.textContent = VP.err; return; }
    VP.busy = true;
    const r = await meshRaw("/visitpay/set", { amount: a, budget: b }).catch(() => null);
    VP.busy = false;
    if (!r) { VP.err = "Not saved · the BYTE node on this device did not answer, try again"; }
    else if (r.error) { VP.err = r.error; }
    else {
      VP.info = r; VP.draftA = VP.draftB = undefined;
      // visitors get paid and pay nothing per byte: the page price goes to free
      if (typeof CNX !== "undefined" && CNX.hostOf(S.mesh) > 0 && CNX.hostKnown(S.mesh)) { const m = await MeshNode.settings(CNX.hostBody(0)); if (m && m.name) S.mesh = m; }
      toast(`Visitors get ${VP.num(a)} BYTE for a visit · up to ${VP.num(b)} BYTE in total`);
    }
    draw(true);
  },
  bind() {
    document.querySelectorAll("[data-vp-mode]").forEach((b) => (b.onclick = () => VP.choose(b.dataset.vpMode)));
    const s = $("#vp-save"); if (s) s.onclick = () => VP.save();
    const upd = () => {
      VP.draftA = ($("#vp-amount") || {}).value; VP.draftB = ($("#vp-budget") || {}).value;
      const l = $("#vp-line"); if (l) l.textContent = VP.paidLine(VP.toUnits(VP.draftA), VP.toUnits(VP.draftB));
    };
    ["#vp-amount", "#vp-budget"].forEach((id) => { const i = $(id); if (i) i.oninput = upd; });
  },

  // ---- Browser: the line above a site that pays, and the claim once it is shown
  bannerText(c) {
    if (!c || !c.pays) return "";
    // asked a minute ago or more (an earlier visit today): the reward came with that visit
    if (c.state === "asked" && !(c.t && Date.now() / 1000 - c.t > 60)) return `${c.amount_text} BYTE for this visit are on their way to you`;
    if (c.state === "again" || c.state === "asked") return "You got the visit reward of this site today · again tomorrow";
    return c.text || `This site pays you ${c.amount_text} BYTE for visiting`;
  },
  showBanner(t) {
    const box = $("#page-frame"); if (!box || !box.parentNode) return;
    let b = $("#vp-banner");
    if (!t) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "vp-banner"; b.className = "glass shield-status vp-banner"; box.parentNode.insertBefore(b, box); }
    b.textContent = t;
  },
  async before(o) {
    if (!o || !o.id) return null;
    let c = null;
    try { c = await meshRaw("/visitpay/check", { sid: o.id }, true); } catch (e) { c = null; }
    if (!c || c.error) return null;
    VP.banner[o.id] = c;
    VP.showBanner(VP.bannerText(c));
    return c;
  },
  async after(o, c) {
    if (!o || !c || !c.pays || c.state === "asked" || c.state === "again") return;
    if (!document.querySelector("#site-frame") || (SITE.cur && SITE.cur.id !== o.id)) return;   // gone or another site
    let r = null;
    const relays = typeof SITE !== "undefined" && SITE.relays ? SITE.relays[o.id] : undefined;   // the Relays choice of this site's pages
    try { r = await meshRaw("/visitpay/claim", relays === undefined ? { sid: o.id } : { sid: o.id, relays }); } catch (e) { r = null; }
    if (!r || r.error) return;
    const n = Object.assign({}, c, { state: r.state, text: r.text });
    VP.banner[o.id] = n;
    // refused (no visit ticket: the page came from a copy, not from the owner) or own: the promise line goes
    if (SITE.cur && SITE.cur.id === o.id) VP.showBanner(r.state === "asked" || r.state === "again" ? VP.bannerText(n) : r.state === "failed" ? c.text : "");
    if (r.state === "asked") toast(`${c.amount_text} BYTE for visiting are on their way to you`);
  },
};
window.VP = VP;

if (typeof HO !== "undefined" && HO.payHtml) {
  const orig = HO.payHtml.bind(HO);
  HO.payHtml = () => VP.html(orig);
}
if (typeof AFTER !== "undefined") {
  const a = AFTER.hosting;
  AFTER.hosting = () => {
    if (a) a();
    VP.bind();
    if (!VP.info && !VP._loading) { VP._loading = true; VP.load().then(() => { VP._loading = false; if (S.page === "hosting") draw(true); }); }
  };
}
if (typeof SITE !== "undefined" && SITE.mount) {
  const mount = SITE.mount.bind(SITE);
  SITE.mount = async function () {
    const o = (S.opt || {}).site, fr = $("#site-frame");
    const fresh = o && fr && fr.dataset.key !== o.id + "/" + o.path;
    const known = o && VP.banner[o.id];
    if (known) VP.showBanner(VP.bannerText(known));
    const c = fresh && !known ? await VP.before(o) : known || null;   // the line stands before the site loads
    await mount();
    if (fresh) {
      const box = $("#page-frame");
      // shown: not «Nobody in reach has this site», not the price question or «Waiting for more relays» of the paid way
      const frame = $("#site-frame");
      if (box && !box.querySelector(".empty") && !box.querySelector("#site-ask") && !(frame && frame.hidden)) VP.after(o, c);
    }
  };
}
