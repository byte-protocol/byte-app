// BYTE · Settings › Apps: the apps that use this device's core (byte-mesh mesh/apps.py, docs/CORE-API.md; plan step C3).
// An app asks to be paired (POST /api/apps/pair), the owner sees its name and the rights it wants in words and allows or
// declines it with one tap; allowed apps stand below with what they may and what they spent today, one tap withdraws.
// Only the owner's interface (the Core Wallet, or the app that holds the owner's token on the desktop) sees this list:
// an app paired over the core API gets 403 here and never shows the group (APPS.owner()).
// Since 0.98 the standard BYTE app carries the node itself (owner 22.12.2026 15:21: one app, nothing to pair); this list
// is for foreign apps that dock on the core API. A build without a node (BYTE_FLAVOR=app) is such an app: CoreLink.java
// pairs it with the core next to it; until the owner allowed it, Home shows one card that says what to do (FLV.coreLinkCard).
// Withdrawing asks once more and says in plain words what happens and how the app comes back (it asks again, you allow it).
"use strict";

Object.assign(I, {
  apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M8 7l.8 12h6.4L16 7"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>',
});
Object.assign(TITLES, { set_apps: "Apps" });

const APPS = {
  z: null,            // {apps, pending, kinds} of GET /api/apps
  denied: false,      // 403: this interface is an app itself, not the owner
  seen: new Set(),    // pending ids already announced with a toast
  busy: false,
  sure: null,         // id of the app whose «Withdraw?» question is open
  owner() { return !this.denied; },
  // The link of this app to the core (Android reference app, CoreLink.java); {state: "owner"} everywhere else
  link() { try { return window.BYTEHost && window.BYTEHost.coreLink ? JSON.parse(window.BYTEHost.coreLink()) : { state: "owner" }; } catch (e) { return { state: "owner" }; } },
  line() {
    const z = this.z;
    if (!z) return "Apps that use this device's core";
    const p = (z.pending || []).length, a = (z.apps || []).length;
    if (p) return `${p === 1 ? "One app asks" : p + " apps ask"} to be allowed${a ? ` · ${a} allowed` : ""}`;
    return a ? `${a} allowed` : "No app yet · the core API is open to all";
  },
  async load() {
    if (this.busy || this.denied) return;
    this.busy = true;
    try {
      const r = await meshRaw("/apps");
      if (r && r.error && /owner/.test(r.error)) { this.denied = true; return; }   // an app on the core, not the owner
      if (!r || r.error || !Array.isArray(r.apps)) return;
      this.z = r;
      for (const p of r.pending || []) if (!this.seen.has(p.id)) { this.seen.add(p.id); if (typeof toast === "function" && S.page !== "set_apps") toast(`App «${p.name}» asks to be allowed · Settings › Apps`); }
    } catch (e) { /* no node: the card says so */ } finally { this.busy = false; }
  },
  async act(path, body) {
    const r = await meshRaw("/apps/" + path, body);
    if (r && r.error) { toast(r.error); return; }
    if (r && Array.isArray(r.apps)) this.z = r;
    draw();
  },
  // ---- the card ----
  rights(r) { return `<ul class="ap-rights">${FLV.rightsWords(r).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`; },
  card() {
    const z = this.z;
    if (!S.mesh && !z) return Hub.card(`<h2>Apps</h2><div class="empty">No node is running<small>Apps pair with the core as soon as it runs.</small></div>`);
    if (!z) return Hub.card(`<h2>Apps</h2><div class="empty">Loading …</div>`);
    const pend = (z.pending || []).map((p) => `<div class="row ap-row ap-pending" data-ap-id="${esc(p.id)}"><div class="tile">${ic("apps")}</div><div class="t"><b>${esc(p.name)}</b><small>asks for:</small>${this.rights(p.rights)}</div>
      <div class="ap-acts"><button class="round glassy small-round ap-ok" data-ap-ok="${esc(p.id)}" aria-label="Allow ${esc(p.name)}">${ic("check")}</button><button class="round glassy small-round ap-no" data-ap-no="${esc(p.id)}" aria-label="Decline ${esc(p.name)}">${ic("close")}</button></div></div>`).join("");
    const apps = (z.apps || []).map((a) => `<div class="row ap-row" data-ap-id="${esc(a.id)}"><div class="tile ${a.collected ? "" : "quiet"}">${ic("apps")}</div><div class="t"><b>${esc(a.name)}</b><small>${esc(FLV.rightsLine(a.rights))}${a.rights && a.rights.pay && a.rights.pay.on ? ` · spent today ${esc(FLV.amount(a.spent_today || 0))}` : ""}${a.collected ? "" : " · not connected yet"}</small></div>
      <button class="round glassy small-round ap-x" data-ap-revoke="${esc(a.id)}" aria-label="Withdraw ${esc(a.name)}">${ic("trash")}</button></div>${this.sure === a.id ? `<div class="row ap-sure-row"><div class="t"><b>Withdraw «${esc(a.name)}»?</b><small>${esc(FLV.withdrawWords(a.name))}</small><div class="ap-acts" style="margin-top:8px;gap:8px"><button class="chip on" data-ap-sure-yes="${esc(a.id)}">Withdraw</button><button class="chip" data-ap-sure-no="1">Keep</button></div></div></div>` : ""}`).join("");
    const empty = !pend && !apps ? `<div class="empty">No app uses this core yet<small>Any app may ask: it gets its own key and only the rights you allow here. Your own key never leaves the core.</small></div>` : "";
    const how = Hub.expert() ? `<div class="row"><div class="tile quiet">${ic("lock")}</div><div class="t"><b>How an app connects</b><small>It asks the core on this device (127.0.0.1:8480, byte-core API v1, docs/CORE-API.md), you allow it here once. It never sees your key and never more than it asked for.</small></div></div>` : "";
    return Hub.card(`<h2>Apps</h2>${pend}${apps}${empty}${how}`);
  },
  bind() {
    document.querySelectorAll("[data-ap-ok]").forEach((b) => (b.onclick = () => this.act("approve", { id: b.dataset.apOk })));
    document.querySelectorAll("[data-ap-no]").forEach((b) => (b.onclick = () => this.act("decline", { id: b.dataset.apNo })));
    // withdraw = a question in plain words first (what happens, how the app comes back), never a bare second tap
    document.querySelectorAll("[data-ap-revoke]").forEach((b) => (b.onclick = () => { this.sure = this.sure === b.dataset.apRevoke ? null : b.dataset.apRevoke; draw(); }));
    document.querySelectorAll("[data-ap-sure-yes]").forEach((b) => (b.onclick = () => { const id = b.dataset.apSureYes; this.sure = null; this.act("revoke", { id }).then(() => toast("Withdrawn · the app can ask again, you allow it here")); }));
    document.querySelectorAll("[data-ap-sure-no]").forEach((b) => (b.onclick = () => { this.sure = null; draw(); }));
    // first look once (a redraw calls bind again: never a loop); later looks come from the interval below
    if (!this.z && !this.tried) { this.tried = true; this.load().then(() => { if (this.z && /^set_apps$|^settings$/.test(S.page)) draw(); }); }
  },
  // ---- the reference app on Android until the core allowed it (FLV.coreLinkCard) ----
  linkCard() {
    const c = FLV.coreLinkCard(this.link());
    if (!c) return "";
    return `<div class="glass card hm-card ap-link"><div class="row"><div class="tile">${ic(c.icon)}</div><div class="t"><b>${esc(c.title)}</b><small>${esc(c.small)}</small></div>${c.action ? `<button class="chip on" id="ap-link-act">${esc(c.action)}</button>` : ""}</div></div>`;
  },
  bindLink() {
    const b = $("#ap-link-act"); if (!b) return;
    b.onclick = () => { try { const l = this.link(); if (l.state === "pending") window.BYTEHost.openCore(); else window.BYTEHost.coreAskAgain(); } catch (e) { /* no shell */ } };
  },
};
window.APPS = APPS;

Hub.add("apps", 10, () => APPS.card(), () => APPS.bind());
// the owner's pending requests are announced and the overview line stays fresh: a look every 4 s while Settings is open
setInterval(() => { if (S.mesh && (Hub.isSettings() || S.page === "home") && APPS.owner()) APPS.load().then(() => { if (S.page === "set_apps") draw(true); }); }, 4000);

// Home of the reference app (Android): the card that says «allow this app in BYTE Core» until it is linked
{
  const home = PAGES.home, after = AFTER.home;
  if (home) {
    PAGES.home = (...a) => APPS.linkCard() + home(...a);
    AFTER.home = (...a) => { after && after(...a); APPS.bindLink(); };
  }
}
