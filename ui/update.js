// Updates: one line (0.168, task 8e40; owner 31.12.2026 16:38: «either the app can install an update or it cannot, as
// simple as that»). Settings > Updates and the card at the top of a page say ONE of two things: «New version 0.168
// available» with a plain «Install», or «You are up to date (0.167)». The open update model (0.59, byte-mesh
// docs/UPDATE.md, docs/UPDATE-OPEN.md) stays underneath, the node decides: `plain` = the version comes from a publisher this
// device trusts (the build's start list, an own device, anybody followed) and nobody known got a different file; signature,
// size and SHA-256 are checked by the node (Android: once more by UpdateInstaller). Strangers' versions, the warning before
// «Install anyway», whom you follow, rebuilt-by notes, «install by itself», free copies, the GitHub source and the build id
// sit under «Advanced». Nothing installs without the user's tap (or the user's own switch under Advanced).
// The desktop shell swaps the program once the node staged it (platforms/desktop/src/updater.rs); Android hands the checked
// APK to the package installer (BYTEHost.installUpdate, UpdateInstaller.java).
// 0.181 (task de75, owner 31.12.2026 22:00; replaces the channels Stable/Test of 0.170): ONE switch under Advanced > Sources,
// «Receive beta versions». Off = finished releases only; on = beta versions (GitHub pre-releases, manifest field `channel:
// beta`) come at once. Both on the one main network. The node filters (`beta`, `beta_newer`, per version `beta` / `allowed`);
// a beta version with the switch off sits under Other versions with a soft note, never on the main line.
const vname = (code, name) => name || (code == null ? "" : `${Math.floor(code / 1000)}.${code % 1000}`);
// Build id of this app «Version 0.6 · build <byte-app>/<byte-mesh> · <date>» (window.BYTE_BUILD from build.js); the node's own
// build (/mesh/update "build") is added when it differs.
const buildLine = (s) => {
  const a = window.BYTE_BUILD, n = s && s.build;
  if (!a && !n) return "";
  const t = a ? a.text : n.text;
  return n && a && (n.app !== a.app || n.mesh !== a.mesh) ? `${t} · node ${n.app}/${n.mesh} · ${n.date}` : t;
};
// Where the file comes from, without the network name of anybody (own device / contact from MY contact book / nothing)
const peerFrom = (p) => p.via === "own" ? " from one of your devices" : p.via === "contact" && p.name ? ` from your contact ${p.name}` : "";
// What a version's check says, one line (Advanced; names only for own devices and contacts, strangers as a count)
const trustLine = (v) => {
  const named = (v.same_named || []).join(", "), n = v.same_known_n || 0;
  if (v.state === "recommended") return `Rebuilt with the same files by ${n} you follow${named ? " (" + named + ")" : ""}`;
  if (v.state === "check") return "From a publisher you trust · not rebuilt by a second builder yet";
  if (v.state === "different") return `Somebody you know got a DIFFERENT file${(v.different_named || []).length ? " (" + v.different_named.join(", ") + ")" : ""}`;
  return "Not checked: a publisher you do not follow";
};
const GIFTS = [["everyone", "Everyone nearby"], ["contacts", "Contacts"], ["own", "My devices"], ["off", "Nobody"]];
// Small stroke icons only this card needs (same look as app.js I: 24-box, stroke currentColor)
const UPI = { x: '<path d="M6 6l12 12M18 6L6 18"/>', down: '<path d="M6 9l6 6 6-6"/>', refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  get: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>' };
const uic = (n) => `<svg class="i" viewBox="0 0 24 24">${UPI[n] || I[n] || ""}</svg>`;
// Round icon button (glass): the label is read by screen readers and shown as a tooltip, the screen shows only the icon
const ib = (attr, icon, label, cls = "") => `<button class="up-ib${cls ? " " + cls : ""}" ${attr} aria-label="${esc(label)}" title="${esc(label)}">${uic(icon)}</button>`;
// the first 8 hex of a publisher's or builder's key, as the node prints it (f6c6ab12…)
const keyShort = (id) => (id ? `${String(id).slice(0, 8)}…` : "");
// plain = the node's word (0.168); an older node without it: trusted publisher, nobody known found a different file
const plainOf = (x) => (x && x.plain != null ? !!x.plain : !!x && (x.state === "recommended" || x.state === "check" || x.trust === "recommended" || x.trust === "check"));
const needsWarning = (v) => !plainOf(v);
const warnText = (st) => st === "different" ? "Somebody you know built this version and got a DIFFERENT file. It may not be the code it claims to be."
  : "Nobody you trust published or rebuilt this version. It could contain anything, also code that takes your BYTE.";
// a beta version while this device does not receive beta versions (node: beta true, allowed false)
const betaOnly = (v) => !!(v && v.beta && v.allowed === false);
const BETA_TEXT = "This is a beta version (pre-release). Switch on «Receive beta versions» under Sources to get beta versions by themselves, or install this one now.";
// Google's «App scan recommended» (Play Protect asks it for every app file it has not seen yet, so with every new version
// installed outside the Play Store; task 6c93, owner 31.12.2026 19:15): one calm sentence under Advanced, Android only, plus
// the SHA-256 of the certificate this APK is signed with (from the shell, BYTEHost.signingSha256) in groups of eight to
// compare with the publisher's release notes (byte-mesh docs/START-HERE.md names the first publisher's value).
const fpGroups = (fp) => String(fp || "").toLowerCase().replace(/[^0-9a-f]/g, "").replace(/(.{8})(?=.)/g, "$1 ");
const androidNote = () => {
  if (hostKind() !== "android") return "";
  let fp = ""; try { fp = window.BYTEHost.signingSha256 ? window.BYTEHost.signingSha256() : ""; } catch (e) { fp = ""; }
  const cert = fp ? ` This app is signed with the certificate SHA-256 <code class="up-fp">${esc(fpGroups(fp))}</code>; the publisher's release notes name the value to compare.` : "";
  return `<h3>Installing on Android</h3><div class="row"><div class="tile quiet">${ic("shield")}</div><div class="t"><b>Google may ask «App scan recommended»</b><small>Normal for an app outside the Play Store: Google has not seen the new version's file yet. «Scan app» is safe; Google then knows the version and asks others less often.${cert}</small></div></div>`;
};
const betaNote = (s) => (s.beta
  ? "On: beta versions (pre-releases) come as soon as they are out, on the same network as everybody. Switched off again, the next stable version replaces the beta version: Android never goes back to an older version; your wallet stays."
    + (s.github && s.github.on ? "" : " Beta versions come from your devices over BYTE; switch GitHub on to take them from the release list too.")
  : "Off: finished releases only. A beta version is listed under Other versions, nothing installs from it by itself.");
const UP = {
  s: null, host: null, later: null, tried: {}, busy: false, doneShown: false, warn: null, open: false, result: "",
  async poll() {
    try { this.s = await meshRaw("/update"); } catch (e) { this.s = null; }
    if (hostKind() === "shell") { try { this.host = await (await fetch("/host/update", { cache: "no-store", headers: { "Content-Type": "application/json" } })).json(); } catch (e) { this.host = null; } }
    this.justUpdated();
    this.auto();
    this.paint();
    if (S.page === "set_updates" && this.s && !$("#up-card")) draw();   // the card appears when the first answer arrives
    if (this.s && this.s.available && this.s.peer && this.s.peer.size && !this.s.downloaded && !this.s.staged) { clearTimeout(this.fast); this.fast = setTimeout(() => this.poll(), 3000); }   // loading: live progress
  },
  // After an update a banner says it once: the version the page saw last is kept in the settings; a higher one from the
  // node means «Updated to version 0.x».
  justUpdated() {
    const s = this.s; if (!s || !s.app) return;
    const seen = S.settings.updateSeen;
    if (seen && s.app > seen && !this.doneShown) { this.doneShown = true; this.banner(`Updated to version ${vname(s.app, s.app_name)}`); }
    if (seen !== s.app) { S.settings.updateSeen = s.app; save(); }
  },
  banner(text, ms = 8000) {
    let b = $("#up-done");
    if (!b) { b = document.createElement("div"); b.id = "up-done"; document.body.appendChild(b); }
    b.innerHTML = `<span>${ic("mesh")}</span><b>${esc(text)}</b><button class="up-x" aria-label="Close">&times;</button>`;
    b.querySelector(".up-x").onclick = () => b.remove();
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.remove(), ms);
  },
  // Android: a checked APK the user decided for (its tap, or its own switch) goes to the installer once
  auto() {
    const s = this.s;
    if (!s || !s.platform) return;
    if (hostKind() === "android" && s.downloaded && s.available && s.may_install && window.BYTEHost && window.BYTEHost.installUpdate && this.tried[s.target] !== 1) {
      this.tried[s.target] = 1;
      try { window.BYTEHost.installUpdate(); } catch (e) { /* the page keeps its notice */ }
    }
  },
  // Android with the file loaded: every tap on Install hands the APK to the installer again (the first try may have ended
  // in Android's «Install unknown apps» setting, or the owner tapped Cancel); a grey button left the phone stuck (task cb9a)
  handTap() { const s = this.s; return !!(s && hostKind() === "android" && s.downloaded && window.BYTEHost && window.BYTEHost.installUpdate); },
  // The newer version is offered on the main line: the node's target with a plain «Install»
  offer() { const s = this.s; return !!(s && s.available && plainOf(s)); },
  // What is happening with the newer version, in plain words (under the title of the main line and the top card)
  progress() {
    const s = this.s; if (!s || !s.available) return "";
    const kind = hostKind(), v = vname(s.latest, s.latest_name);
    if (s.peer && s.peer.size && !s.downloaded) return `Loading over BYTE${peerFrom(s.peer)} · ${Math.round(100 * s.peer.got / s.peer.size)} %`;
    if (s.file === false) return `Version ${v} has no file for this device yet.`;
    if (!s.downloaded) return s.may_install ? "Loading over BYTE …" : "Free from a device next to you, checked before it installs.";
    if (kind === "shell" && s.staged && this.host && !this.host.installed) return "Ready, but this copy is not installed in the fixed place (work build): install it with the installer.";
    if (s.staged) return "Installing now. BYTE restarts.";
    if (s.may_install) return kind === "android" ? "Checked. Android asks once, one tap." : "Checked and installing now.";
    return kind === "browser" ? "Loaded and checked. Open the BYTE app on this device to install it." : "Loaded and checked. Install it when you like.";
  },
  // The main line: «New version 0.168 available» or «You are up to date (0.167)»
  title() {
    const s = this.s; if (!s) return "Updates";
    return this.offer() ? `New version ${vname(s.latest, s.latest_name)} available` : `You are up to date (${vname(s.app, s.app_name)})`;
  },
  sub() {
    const s = this.s; if (!s) return "";
    if (this.offer()) { const r = this.result && !s.staged ? ` · ${this.result}` : ""; return this.progress() + this.errLine(true) + r; }
    const bits = [this.lastCheck()];
    // a version this device will not offer by itself: a stranger's, or one somebody known found different (Advanced says why)
    if (s.available && !plainOf(s)) bits.push(`version ${vname(s.latest, s.latest_name)} is ${s.trust === "different" ? "disputed" : "not checked"} · see Advanced`);
    else if (s.beta_newer) bits.push(`beta version ${vname(s.beta_newer.latest, s.beta_newer.name)} is out · «Receive beta versions» under Advanced`);
    else if (s.newer && !s.newer.followed) bits.push(`version ${vname(s.newer.latest, s.newer.name)} from a publisher you do not follow · see Advanced`);
    else if (s.up_to_date === false) bits.push("no release heard of yet; this device compares itself with the BYTE devices next to it");
    return bits.join(" · ");
  },
  // The node's error line with its amounts in the app's units: «costs about 11667623.02 BYTE» became «costs about 11.67 MB»
  nice(t) { return String(t || "").replace(/(\d[\d,']*\.\d{2}) BYTE/g, (m, n) => (typeof fmtAmount === "function" ? fmtAmount(toUnits(n)) : m)); },
  // the node's note; the «no release known yet» text of a quiet device is no error for the main line (Advanced shows it)
  errLine(main) { const s = this.s; if (!s || !s.error) return ""; if (main && /^no release known yet/.test(s.error)) return ""; return " · " + this.nice(s.error); },
  others() { return ((this.s && this.s.versions) || []).filter((v) => !v.target || !plainOf(v)); },
  // The button of the main line
  mainBtn() {
    const s = this.s;
    if (!this.offer()) return ib('id="up-check"', "refresh", "Check now");
    if (s.file === false) return ib('id="up-check"', "refresh", "Check now");
    const wait = s.may_install && !this.handTap();
    return `<button class="chip on" id="up-go2"${wait || this.busy ? " disabled" : ""}>${wait ? (s.downloaded ? "Installing …" : "Loading …") : "Install"}</button>`;
  },
  // Settings > Updates: one glass card. Line 1 = the one thing that matters; line 2 = «Advanced» (folded).
  card() {
    const s = this.s;
    // no answer from the node yet: say so and offer the check, instead of «Nothing to set here yet.» on Settings › Updates
    // with no way on (task 0f63, 1.1.2027)
    if (!s) return `<div class="glass card hub-card up-card" id="up-card"><h2>Updates</h2><div class="row up-sum up-main"><div class="tile quiet">${ic("mesh")}</div><div class="t"><b id="up-title">Cannot check for updates right now</b><small id="up-note">The BYTE node on this device is not answering yet. It starts with the app; give it a moment.</small></div><div class="up-acts">${ib('id="up-check"', "refresh", "Check now")}</div></div></div>`;
    const red = s.available && s.trust === "different";
    const row1 = `<div class="row up-sum up-main"><div class="tile ${this.offer() ? "" : "quiet"}">${ic("mesh")}</div><div class="t"><b id="up-title">${esc(this.title())}</b><small id="up-note"${red ? ' class="up-bad"' : ""}>${esc(this.sub())}</small></div>`
      + `<div class="up-acts">${this.mainBtn()}</div></div>`;
    const row2 = `<div class="row up-sum" id="up-more-t"><div class="tile quiet">${ic("shield")}</div><div class="t"><b>Advanced</b><small>Whom you trust for updates, other versions, beta versions, GitHub, install by itself, build</small></div>`
      + `<div class="up-acts">${ib('id="up-toggle"', "down", this.open ? "Hide" : "Show", this.open ? "open" : "")}</div></div>`;
    if (!this.open) return `<div class="glass card hub-card up-card" id="up-card"><h2>Updates</h2>${row1}${row2}</div>`;
    const fl = s.follow || [], n = fl.length, muted = s.muted || [];
    const sw = `<div class="row"><div class="t"><b>Install new versions by itself</b><small>Only versions from publishers you trust, checked by the node. Off: every version waits for your tap.</small></div>${Hub.sw("up-auto", s.auto === "trusted" || s.auto === "recommended", "Install new versions by itself")}</div>`;
    // Whom this device trusts: the build's list (first publisher) and own additions; a shipped key switched off can come back
    const follow = fl.map((f) => `<div class="row"><div class="tile quiet">${ic("person")}</div><div class="t"><b>${esc(f.label)}</b><small>Publisher or builder you trust · key <code>${esc(keyShort(f.id))}</code></small></div>${ib(`data-unfollow="${esc(f.id)}"`, "x", "Unfollow")}</div>`).join("")
      || `<div class="row"><div class="t"><small>Nobody: every version is «not checked», you pick each one by hand after a warning.</small></div></div>`;
    const back = (s.start || []).filter((x) => muted.includes(x.id)).map((x) => `<div class="row"><div class="tile quiet">${ic("person")}</div><div class="t"><b>${esc(x.label)}</b><small>Came with this build · switched off by you · key <code>${esc(keyShort(x.id))}</code></small></div>${ib(`data-follow="${esc(x.id)}"`, "plus", "Trust again")}</div>`).join("");
    const retired = (s.retired || []).map((r) => `<div class="row up-retired"><div class="tile quiet">${ic("shield")}</div><div class="t"><b>${esc(r.label)} retired</b><small>Key ${esc(keyShort(r.id))} signs no more versions${r.note ? ` · «${esc(r.note)}»` : ""}${r.successor ? ` · it names ${esc(r.successor_label || keyShort(r.successor))} as successor` : ""}. Nothing follows by itself.</small></div>${r.successor && !r.successor_followed ? ib(`data-follow="${esc(r.successor)}"`, "plus", "Follow the successor") : ""}</div>`).join("");
    const nobody = n ? `<div class="row"><div class="t"><small>Or trust nobody and pick every version yourself.</small></div><button class="chip sm" id="up-nobody">Follow nobody</button></div>` : "";
    const sug = (s.suggested || []).map((b) => `<div class="row"><div class="tile quiet">${ic("check")}</div><div class="t"><b>${esc(b.label)}</b><small>Built the version you run, same files${b.reviewed ? " · also read the changes" : ""}</small></div>${ib(`data-follow="${esc(b.id)}"`, "plus", "Follow")}</div>`).join("");
    const other = this.others().map((v) => {
      const bad = v.state === "other" || v.state === "different", to = betaOnly(v) && !needsWarning(v);
      const w = this.warn === v.id ? `<div class="row up-warn"><div class="t"><b>${to ? "Beta version" : "Not checked"}</b><small>${esc(to ? BETA_TEXT : warnText(v.state) + " Install only if you know who made it.")}</small></div><div class="up-acts"><button class="chip sm" data-really="${esc(v.id)}">Install anyway</button><button class="chip sm" data-cancel="1">Cancel</button></div></div>` : "";
      const line = to ? "Beta version · only with «Receive beta versions» on (Sources below)" : trustLine(v) + (v.beta ? " · beta version" : "");
      return `<div class="row"><div class="tile quiet">${ic("mesh")}</div><div class="t"><b>${esc(v.name)} by ${esc(v.publisher_label)}</b><small${bad ? ' class="up-bad"' : ""}>${esc(line)}</small></div><div class="up-acts">${v.followed ? "" : ib(`data-follow="${esc(v.publisher)}"`, "plus", "Follow")}${ib(`data-pick="${esc(v.id)}"`, "get", "Install…")}</div></div>${w}`;
    }).join("");
    const g = s.github || {};
    const gl = g.error ? `Last try: ${g.error}` : g.release ? `Last release seen: ${g.release}` : g.on ? "Asked at the next check" : "Off";
    const github = `<div class="row"><div class="t"><b>Also check GitHub releases</b><small>${esc(g.repo || "")} · the public release list, no account. GitHub sees this device's address; BYTE stays the way without it. ${esc(gl)}</small></div>${Hub.sw("up-github", !!g.on, "Also check GitHub releases")}</div>`;
    const beta = `<div class="row"><div class="t"><b>Receive beta versions</b><small>${esc(betaNote(s))}</small></div>${Hub.sw("up-beta", !!s.beta, "Receive beta versions")}</div>`;
    const gifts = GIFTS.map(([k, t]) => `<button class="chip sm${s.gift === k ? " on" : ""}" data-gift="${k}">${t}</button>`).join("");
    const more = `<div class="up-more" id="up-more">${sw}`
      + `<h3>Whom you trust for updates</h3>${follow}${back}${retired}${nobody}`
      + (sug ? `<h3>Rebuilt the version you run</h3>${sug}` : "")
      + (other ? `<h3>Other versions in your network</h3>${other}` : "")
      + `<h3>Sources</h3><div class="row"><div class="t"><b>BYTE</b><small>Always: a newer version comes from a device next to you, free, or over relays at the price per byte. The signature and the file's hash are checked before anything is offered.</small></div></div>${github}${beta}`
      + androidNote()
      + `<h3>Give copies for free</h3><div class="row"><div class="t"><small>Devices next to yours load the versions you hold from you, free. Over relays the normal price per byte. Your own devices always.</small></div><div class="up-seg">${gifts}</div></div>`
      + `<div class="row up-foot"><div class="t"><small id="up-last">${esc(this.lastCheck())}${esc(this.errLine(false))}</small><small id="up-build">${esc(buildLine(s))}</small></div></div></div>`;
    return `<div class="glass card hub-card up-card" id="up-card"><h2>Updates</h2>${row1}${row2}${more}</div>`;
  },
  // One listener on the card (event delegation): the soft redraw (app.js morph) reuses buttons by position and keeps their
  // old onclick properties (task 85ad); reading the DOM at click time has no stale state. No stopPropagation.
  bind() {
    const card = $("#up-card"); if (!card) return;
    const post = async (what, body) => { try { await meshRaw("/update/" + what, body); } catch (e) { toast(errText(e)); } await this.poll(); draw(); };
    card.onclick = (ev) => {
      const el = ev.target.closest ? ev.target.closest("button, #up-more-t") : null;
      if (!el || !card.contains(el)) return;
      const d = el.dataset || {}, id = el.id;
      if (id === "up-toggle" || id === "up-more-t") { this.open = !this.open; draw(); return; }
      if (id === "up-auto") { post("auto", { mode: this.s && this.s.auto !== "off" ? "off" : "trusted" }); return; }
      if (id === "up-github") { post("github", { on: !(this.s && this.s.github && this.s.github.on) }); return; }
      if (id === "up-check") { el.disabled = true; this.check().then(() => { el.disabled = false; draw(); }); return; }
      if (id === "up-go2") { this.later = null; this.update(); return; }
      if (id === "up-nobody") { post("nobody", {}); return; }
      if (d.gift) { post("gift", { gift: d.gift }); return; }
      if (id === "up-beta") { post("beta", { on: !(this.s && this.s.beta) }); return; }
      if (d.unfollow) { post("follow", { id: d.unfollow, on: false }); return; }
      if (d.follow) { post("follow", { id: d.follow, on: true }); return; }
      if (d.pick) {
        const v = this.others().find((o) => o.id === d.pick);
        if (v && (needsWarning(v) || betaOnly(v))) { this.warn = v.id; draw(); return; }   // strangers, disputed and beta versions while beta is off: the note first
        this.update(d.pick); return;
      }
      if (d.really) { this.warn = null; this.update(d.really); return; }
      if (d.cancel) { this.warn = null; draw(); }
    };
  },
  async check() { try { await meshRaw("/update/check", {}); S.settings.updateChecked = Date.now(); save(); } catch (e) { /* the note shows the error */ } await this.poll(); },
  // one fixed English form like History («23 Dec 2026, 12:00»), not the system locale (T20)
  lastCheck() { const t = S.settings.updateChecked; return t ? "Last check: " + new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "Checks by itself; tap the arrow to check now"; },
  // «Install» = the user's decision for this version: the node records it (loads the file if needed, stages a desktop
  // bundle, the shell swaps it); Android hands a checked APK to the installer at once, else as soon as it is loaded (auto()).
  async update(vid) {
    const s = this.s; if (!s || this.busy) return;
    this.busy = true;
    const hand = this.handTap() && (!vid || vid === s.target);   // Android, file loaded: this tap hands over itself, once
    if (hand) this.tried[s.target] = 1;   // so the automatic hand-over (auto(), during check()) stays quiet
    try {
      try { await meshRaw("/update/install", vid ? { version: vid } : {}); } catch (e) { toast(errText(e)); }
      if (hostKind() === "shell") { try { await fetch("/host/update/auto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: true }) }); } catch (e) { /* the host asks again at the next start */ } }
      await this.check();
      if (hand) { this.result = ""; try { window.BYTEHost.installUpdate(); } catch (e) { /* the page keeps its notice */ } }
      else this.auto();
    } finally { this.busy = false; this.paint(); if (S.page === "set_updates") draw(); }
  },
  paint() {
    const l = $("#up-last"); if (l) l.textContent = this.lastCheck() + this.errLine(false);
    const bl = $("#up-build"); if (bl) bl.textContent = buildLine(this.s);
    const t = $("#up-title"); if (t && this.s) t.textContent = this.title();
    const n = $("#up-note"); if (n && this.s) n.textContent = this.sub();
    const s = this.s, need = this.offer() && !s.staged && this.later !== (s.target || 0) && S.page !== "set_updates";   // the Updates page has the line itself
    // A newer trusted version: one card at the top of the screen, the page under it stays usable (task 909d, G6). It says
    // what it is and what happens; «Install» is the tap, «Later» hides it. A stranger's version never comes up here.
    let o = $("#up-banner");
    const old = $("#up-screen"); if (old) old.remove();   // the window of older builds, if a page still has one
    if (!need) { if (o) o.remove(); return; }
    if (!o) { o = document.createElement("div"); o.id = "up-banner"; document.body.appendChild(o); }
    const me = esc(vname(s.app, s.app_name)), nv = esc(vname(s.latest, s.latest_name));
    const tap = this.handTap(), wait = s.may_install && !tap, go = wait ? (s.downloaded ? "Installing …" : "Loading …") : "Install";
    const html = `<div class="glass card up-box" role="status"><div class="up-bhead"><span class="tile">${ic("mesh")}</span><div class="t"><b>New version ${nv} available</b><small>You have ${me} · installs only on your tap</small><small id="up-state">${esc(this.progress())}${esc(this.errLine(true))}</small></div></div>
      <div class="up-bacts"><button class="chip on up-go" id="up-go"${this.busy || wait ? " disabled" : ""}>${go}</button><button class="chip up-skip" id="up-skip">Later</button></div></div>`;
    if (o.dataset.h !== html) { o.dataset.h = html; o.innerHTML = html; }
    $("#up-go").onclick = () => this.update(s.target);
    $("#up-skip").onclick = () => { this.later = s.target || 0; this.paint(); };
  },
};
// Result of the Android installer (UpdateInstaller.java -> window.updateResult): a toast, and the line under the version keeps
// it («Allow BYTE to install updates …», «Install failed: …») until the next try; a failed try frees the automatic hand-over
window.updateResult = (msg) => {
  try { toast(msg); } catch (e) { /* no toast element yet */ }
  UP.result = /^Updated/.test(String(msg)) ? "" : String(msg);
  if (!/^Updated/.test(String(msg))) UP.tried = {};
  UP.paint();
  if (S.page === "set_updates") draw();
};
Hub.add("updates", 10, () => UP.card(), () => UP.bind());   // Settings > Updates (settings-hub.js)
setTimeout(() => UP.poll(), 1500);
setInterval(() => UP.poll(), 15000);
