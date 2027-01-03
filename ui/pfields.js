// BYTE app · Profile fields: sell your own data, or not (byte docs/PROFILE-FIELDS.md, byte-mesh mesh/profilefields.py,
// task 2b3b W3). Every field of the profile has one of four levels: Only me (the factory setting, never leaves the
// device) · Contacts (end to end, contacts and own devices only) · Everyone (free) · For BYTE (everyone sees the price,
// the value comes after a payment to the owner). Going more public shows the consent text once; the node keeps it.
// Pages: pfields (my fields, from My profile and Settings › Profile & names) and pfview (look up somebody's profile by
// @name or address, «Show for X»). Runs after contacts.js (uses FR.parse / FR.label) and history.js.
"use strict";

Object.assign(I, {
  pf_card: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2a3.4 3.4 0 0 1 6.4 0M14 10h4M14 13h3"/>',
});
TITLES.pfields = "Profile";
TITLES.pfview = "Look up a profile";

const PF = {
  s: null, err: "", edit: {}, consent: null, look: null, lookErr: "", busy: "", to: "",
  LEVELS: [["private", "Only me"], ["contacts", "Contacts"], ["free", "Everyone"], ["paid", "For BYTE"]],
  PARTS: { real: "Real name", country: "Country", city: "City", street: "Street and number", company: "Company", date: "Date of birth" },
  get per() { return (window.UNIT && window.UNIT.per) || 1; },
  presets() { return [1e3, 1e4, 1e5, 1e6].map((b) => String(b * this.per)); },
  amount(u) { return typeof FR !== "undefined" ? FR.label(u) : fmtAmount(u); },
  levelLine(f) {
    const p = this.amount(f.price);
    return { private: "Only you see this. It never leaves this device.",
      contacts: "Only your contacts see this, end-to-end encrypted.",
      free: "Anyone who looks up your @name or address sees this, free.",
      paid: `Anyone sees the price first and pays you ${p} to see it. The BYTE go to you.` }[f.who];
  },
  async load() {
    try { const r = await meshRaw("/profile_fields"); if (r && !r.error) { this.s = r; this.err = ""; } else this.err = (r && r.error) || "The node did not answer"; }
    catch (e) { this.err = "The node did not answer"; }
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (["pfields", "myprofile", "set_account"].includes(S.page) && !typing) draw(true);
    return this.s;
  },
  field(id) { return ((this.s || {}).fields || []).find((f) => f.id === id); },
  // one change to the node; «consent needed» opens the text first, then the same change goes again with consent
  async set(d, quiet) {
    try {
      const r = await meshRaw("/profile_fields/set", d);
      if (r && r.error === "consent needed") { this.consent = d; draw(true); return; }
      if (r && r.error) { toast(r.error); return; }
      if (r) { this.s = r; this.consent = null; if (!quiet) toast("Saved"); }
    } catch (e) { toast("The node did not answer"); }
    draw(true);
  },
  saveValue(id) {
    const f = this.field(id); if (!f) return;
    const value = {};
    f.parts.forEach((k) => { const i = document.querySelector(`[data-pf-in="${id}:${k}"]`); if (i) value[k] = i.value.trim(); });
    this.set({ field: id, value });
  },
  consentText(d) {
    const f = this.field(d.field) || {}, who = d.who || f.who, prec = d.precision || f.precision;
    const pw = (f.step_words || [])[(f.steps || []).indexOf(prec)] || "";
    const price = who === "paid" ? ` for ${this.amount(d.price || f.price)} a view` : "";
    return { title: "Before this goes public",
      body: `You are about to share <b>${esc(f.label)}</b>${pw ? ` (${esc(pw.toLowerCase())})` : ""} with <b>${who === "contacts" ? "your contacts" : "anyone"}</b>${price}.
        Whoever may see it can work out <b>who you are and where you are</b>, especially together with your other fields.
        What somebody fetched once can be <b>kept by them</b>: switching off stops new lookups, it does not delete copies.
        You do this <b>by your own choice and on your own responsibility</b>. Reselling what you share is forbidden by the
        BYTE terms of use; BYTE itself keeps nothing.` };
  },
  sheet() {
    const t = this.consentText(this.consent);
    return `<div class="lv-sheet" id="pf-sheet"><div class="glass card lv-consent" role="dialog" aria-label="${t.title}">
      <div class="row"><div class="tile">${ic("shield")}</div><div class="t"><b>${t.title}</b><small>Read once, then decide</small></div></div>
      <p>${t.body}</p>
      <div class="lv-btns"><button class="chip" id="pf-no">Not now</button><button class="chip on" id="pf-yes">${ic("check")}Share</button></div>
    </div></div>`;
  },
  card(f) {
    const open = !!this.edit[f.id];
    const shown = f.shown ? `Others see: ${esc(f.shown)}` : f.id === "picture" ? "Set your picture on My profile" : "Nothing filled in yet";
    const inputs = f.parts.map((k) => `<label class="pf-in"><small>${this.PARTS[k] || k}</small><input class="field" data-pf-in="${f.id}:${k}" ${k === "date" ? 'type="date"' : 'maxlength="120"'} value="${esc((f.value || {})[k] || "")}" autocomplete="off"></label>`).join("");
    const prec = f.steps.length > 1 ? `<div class="pf-sub"><small>How exact</small><div class="chips">${f.steps.map((s, i) => `<button class="chip ${f.precision === s ? "on" : ""}" data-pf-prec="${f.id}:${s}">${esc(f.step_words[i])}</button>`).join("")}</div></div>` : "";
    const price = f.who === "paid" ? `<div class="pf-sub"><small>Price of one look</small><div class="chips">${[...new Set([...this.presets(), String(f.price)])].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1)).map((u) => `<button class="chip ${String(f.price) === u ? "on" : ""}" data-pf-price="${f.id}:${u}">${this.amount(u)}</button>`).join("")}</div>
      <div class="row" style="gap:8px;margin-top:6px"><input class="field" data-pf-own="${f.id}" inputmode="decimal" autocomplete="off" placeholder="Other price, e.g. 5 kB" style="flex:1;min-width:0"><button class="chip on" data-pf-ownset="${f.id}">Set</button></div></div>` : "";
    return `<div class="glass card pf-field" data-pf-card="${f.id}">
      <div class="row"><div class="t"><b>${esc(f.label)}</b><small class="pf-shown ${f.who === "private" ? "" : "on"}">${f.who === "private" ? (f.shown ? "Nobody else sees this" : shown) : shown}</small></div>${f.parts.length ? `<button class="chip" data-pf-edit="${f.id}">${open ? "Close" : f.shown ? "Edit" : "Fill in"}</button>` : ""}</div>
      ${open ? `<div class="pf-edit">${inputs}<div style="margin-top:8px"><button class="chip on" data-pf-save="${f.id}">Save</button></div></div>` : ""}
      <div class="chips full pf-levels" role="group" aria-label="Who sees ${esc(f.label)}">${this.LEVELS.map(([k, n]) => `<button class="chip ${f.who === k ? "on" : ""}" data-pf-who="${f.id}:${k}">${n}</button>`).join("")}</div>
      <small class="pf-line">${esc(this.levelLine(f))}</small>
      ${f.who !== "private" ? prec : ""}${price}
    </div>`;
  },
  lookPage() {
    const l = this.look;
    let out = `<div class="glass card"><h2>Look up a profile</h2><small>Type an @name or a three-word address. Free fields show at once, the others show their price first.</small>
      <div class="row" style="gap:8px;margin-top:10px"><input id="pf-to" class="field" value="${esc(this.to)}" placeholder="@name" autocomplete="off" autocapitalize="off" style="flex:1;min-width:0"><button class="chip on" id="pf-go">${this.busy === "look" ? "Looking…" : "Look up"}</button></div>
      ${this.lookErr ? `<p class="pf-err">${esc(this.lookErr)}</p>` : ""}</div>`;
    if (!l) return out;
    const rows = l.fields.map((e) => {
      const has = e.value !== undefined && e.value !== "";
      const val = !has ? "" : e.id === "picture" ? `<img class="pf-pic" src="${esc(e.value)}" alt="Picture">` : `<div class="pf-val">${esc(e.value)}</div>`;
      const tag = e.who === "contacts" ? "for contacts" : e.who === "paid" ? (e.bought ? `bought for ${this.amount(e.paid)}` : `${this.amount(e.price)} to see`) : "free";
      const btn = e.who === "paid" && !has ? `<button class="chip on" data-pf-buy="${e.id}" data-price="${esc(String(e.price))}">${this.busy === e.id ? "Paying…" : `Show for ${this.amount(e.price)}`}</button>` : "";
      return `<div class="row pf-row"><div class="t"><b>${esc(e.label)}</b><small>${esc(e.precision || "")} · ${tag}</small>${val}</div>${btn}</div>`;
    }).join("");
    return out + `<div class="glass card pf-result"><h2>${ic("pf_card")} ${esc(l.name || "Profile")}</h2>${l.own ? "<small>This is your own profile, as others see it.</small>" : ""}
      ${rows || `<p class="lv-empty">This person shares nothing with you.</p>`}</div>`;
  },
  async doLook(to) {
    const i = $("#pf-to"); this.to = to || (i ? i.value.trim() : this.to);
    if (!this.to) return toast("Type an @name or an address");
    this.busy = "look"; this.lookErr = ""; draw(true);
    try {
      const r = await meshRaw("/profile_fields/look", { to: this.to });
      if (r && r.error) { this.look = null; this.lookErr = r.error; } else this.look = r;
    } catch (e) { this.lookErr = "The node did not answer"; }
    this.busy = ""; draw(true);
  },
  async buy(fid, price) {
    if (this.busy) return;
    this.busy = fid; draw(true);
    try {
      const r = await meshRaw("/profile_fields/buy", { to: this.look ? this.look.device : this.to, field: fid, price: Number(price) <= Number.MAX_SAFE_INTEGER ? Number(price) : price });
      if (r && r.error) toast(r.error);
      else if (r) {
        const e = this.look && this.look.fields.find((x) => x.id === fid);
        if (e) Object.assign(e, { value: r.value, bought: Date.now() / 1000, paid: r.paid });
        toast(`Paid ${this.amount(r.paid)} · kept on this device`);
      }
    } catch (e) { toast("The node did not answer"); }
    this.busy = ""; draw(true);
  },
};
window.PF = PF;

PAGES.pfields = () => {
  const s = PF.s;
  if (!s) return `<div class="glass card"><div class="empty">${esc(PF.err || "Loading your profile…")}</div></div>`;
  const risk = s.risk || {};
  return `<div class="pf">
  <div class="glass card pf-top"><h2>${ic("pf_card")} Your profile, field by field</h2>
    <small>Everything is private until you choose otherwise. Pick who sees each field, or ask BYTE for it.</small>
    <div class="pf-risk ${esc(risk.level || "none")}">${ic("shield", "i")} <span>${esc(risk.text || "")}</span></div>
    <div class="row pf-earned"><div class="t"><b>Earned from profile views</b><small>${fmtAmount(s.earned || 0)} · ${s.views || 0} view${s.views === 1 ? "" : "s"}</small></div></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="chip" data-push="pfview">${ic("su_lens", "i")} Look up a profile</button>${s.fields.some((f) => f.who !== "private") ? `<button class="chip" id="pf-panic">Make everything private</button>` : ""}</div></div>
  ${s.fields.map((f) => PF.card(f)).join("")}
  <small class="pf-foot">Live location, battery and camera are set on the Live page. Nothing is kept anywhere but on this device; lookups come while it is on.</small>
  ${PF.consent ? PF.sheet() : ""}</div>`;
};
AFTER.pfields = () => {
  if (!PF.s && !PF.err) PF.load();
  const all = (sel, f) => document.querySelectorAll(sel).forEach((b) => (b.onclick = () => f(b)));
  all("[data-pf-who]", (b) => { const [id, who] = b.dataset.pfWho.split(":"); PF.set({ field: id, who }, true); });
  all("[data-pf-prec]", (b) => { const [id, precision] = b.dataset.pfPrec.split(":"); PF.set({ field: id, precision }, true); });
  all("[data-pf-price]", (b) => { const [id, u] = b.dataset.pfPrice.split(":"); PF.set({ field: id, price: Number(u) <= Number.MAX_SAFE_INTEGER ? Number(u) : u }, true); });
  all("[data-pf-ownset]", (b) => {
    const id = b.dataset.pfOwnset, i = document.querySelector(`[data-pf-own="${id}"]`), u = typeof FR !== "undefined" ? FR.parse(i && i.value) : null;
    if (!u || u === "0") return toast("A price like 5 kB, 2500 or 1 MB");
    PF.set({ field: id, price: BigInt(u) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(u) : u });
  });
  all("[data-pf-edit]", (b) => { PF.edit[b.dataset.pfEdit] = !PF.edit[b.dataset.pfEdit]; draw(true); });
  all("[data-pf-save]", (b) => { PF.saveValue(b.dataset.pfSave); PF.edit[b.dataset.pfSave] = false; });
  const panic = $("#pf-panic");
  if (panic) panic.onclick = async () => { try { const r = await meshRaw("/profile_fields/private", {}); if (r && !r.error) { PF.s = r; toast("Every field is private now"); } else toast((r && r.error) || "Did not work"); } catch (e) { toast("The node did not answer"); } draw(true); };
  const no = $("#pf-no"), yes = $("#pf-yes");
  if (no) no.onclick = () => { PF.consent = null; draw(true); };
  if (yes) yes.onclick = () => PF.set(Object.assign({}, PF.consent, { consent: true }));
};
PAGES.pfview = () => PF.lookPage();
AFTER.pfview = () => {
  const go_ = $("#pf-go"), i = $("#pf-to");
  if (go_) go_.onclick = () => PF.doLook();
  if (i) i.onkeydown = (e) => { if (e.key === "Enter") PF.doLook(); };
  document.querySelectorAll("[data-pf-buy]").forEach((b) => (b.onclick = () => PF.buy(b.dataset.pfBuy, b.dataset.price)));
  const o = S.opt || {};
  if (o.to && o.to !== PF.to) { PF.look = null; PF.doLook(o.to); }   // opened for somebody (a contact's page, a link)
};

// the entry: a row on My profile (Settings › Profile & names shows the same group)
if (typeof Hub !== "undefined") {
  Hub.add("account", 5, () => (typeof FLV !== "undefined" && FLV.isCore() ? "" : Hub.card(Hub.row("pf_card", "Profile: who sees what",
    PF.s ? `${PF.s.fields.filter((f) => f.who !== "private").length || "No"} field${PF.s.fields.filter((f) => f.who !== "private").length === 1 ? "" : "s"} shared · earned ${fmtAmount(PF.s.earned || 0)}` : "Name, address, birthday: only me, contacts, everyone or for BYTE",
    `data-push="pfields" style="cursor:pointer"`))), () => { if (!PF.s) PF.load(); });
}
// a contact's page: «Profile» opens what this person shares with you (their fields for contacts, free and for BYTE)
if (typeof PAGES.cprofile === "function") {
  const cpOld = PAGES.cprofile, cpAfter = AFTER.cprofile;
  PAGES.cprofile = function () {
    const html = cpOld.apply(this, arguments), id = (S.opt || {}).id;
    return id ? html + `<div class="row" style="justify-content:center;margin-top:8px"><button class="chip" data-pf-of="${esc(id)}">${ic("pf_card", "i")} Profile</button></div>` : html;
  };
  AFTER.cprofile = function () {
    if (cpAfter) cpAfter.apply(this, arguments);
    document.querySelectorAll("[data-pf-of]").forEach((b) => (b.onclick = () => go("pfview", { to: b.dataset.pfOf })));
  };
}
