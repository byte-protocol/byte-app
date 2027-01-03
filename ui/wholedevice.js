// BYTE app · «Internet over BYTE / Whole device over BYTE» (owner 11.12.): get internet from a BYTE gateway, per device,
// default OFF (position «Internet only in BYTE»). Lives on Home since 0.51 (card «Internet over BYTE» next to «Relay for
// others», owner 15.12.); 14.12.-0.49 it was in Settings > Connection, card «Internet over BYTE» (owner 14.12.
// 16:25: this is RECEIVING internet, not sharing, so it never sits on Earn under «Share your connection»; connect.js
// settingsHtml draws the card and calls WD.slot()). Before: Home (12.12. 00:26), then Earn under BYTE + Internet (12.12. 10:08).
//   - THE one slider «Off / BYTE app only / Whole device» (owner 12.12. 00:26), with the line what acts now and WHY;
//     a tap on the line opens a sheet: Automatic (whole device only over a fast way), details, errors;
//   - while the whole device runs over BYTE: a strip under the header on every page «Whole device over BYTE» with gateway, way,
//     speed, price, cost, bytes and a big «Switch off» (POST mode app), switchable off at any moment;
//   - right after switching on: «Keep? Switches back in N s» with «Keep» (POST confirm), like a display-resolution dialog.
// Node (byte-mesh mesh/whole_device.py WholeDevice.state(), docs/WHOLE-DEVICE.md): GET /whole_device -> {supported, installed,
// use, mode app|whole|auto, effective none|app|whole, why, on, phase, confirm_left_s, gateway, route, way, kbit, price_per_byte,
// since_s, bytes_up, bytes_down, cost, streams, failed, error, reason, adapter}; POST {use} | {mode} | {confirm: true}.
// An older node without the endpoint: nothing is shown. Renders itself (own poll, own DOM outside the page's cards, patched with
// morph), connect.js only calls WD.slot() in its Settings card. Runs after connect.js (uses $, ic, esc, fmt, fmtBytes, toast,
// meshRaw, morph, S, E, CNX).
"use strict";
{
  const POS = [
    { id: "app", label: "BYTE app only", short: "BYTE app only", hint: "Only the BYTE app gets internet from a gateway, the rest of the device uses its own" },   // the same words as the Home card slider (three names for one position before, task 4c8f)
    { id: "whole", label: "Whole device", short: "Whole device", hint: "All apps of this device go online through a BYTE gateway" },
    { id: "auto", label: "Automatic", short: "Automatic", hint: "Fast way (hotspot, Wi-Fi): the whole device · slow way (sound, phone, SMS, weak Bluetooth): only in BYTE" },
  ];
  const SLIDER = [{ id: "off", label: "Off" }, { id: "app", label: "BYTE app only" }, { id: "whole", label: "Whole device" }];
  const cap = (t) => { t = String(t || "").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };
  const kb = (k) => (!k ? "" : k >= 1000 ? `${(k / 1000).toFixed(k >= 10000 ? 0 : 1)} Mbit/s` : `${Math.round(k)} kbit/s`);
  const bytes = (b) => (typeof fmtBytes === "function" ? fmtBytes(Number(b) || 0) : `${Math.round(Number(b) || 0)} B`);
  const coin = () => (typeof E !== "undefined" && E && E.name) || "BYTE";
  const num = (n) => (typeof fmtByte === "function" ? fmtByte(n) : String(n));   // BYTE floats from the node (rate per byte, cost so far)
  const wayName = (k) => (typeof CNX !== "undefined" && CNX.WAY_TITLE && CNX.WAY_TITLE[k]) || k;
  const dur = (s) => (s == null ? "" : s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);

  const WD = window.WD = {
    z: null, at: 0, last: 0, busy: false, open: false, wait: null,

    // ---- pure: what to show ------------------------------------------------------------------------------------------------
    // A node answer is a state only with the boolean «supported» (an older node answers {error: unknown} or nothing)
    valid(r) { return !!(r && typeof r === "object" && typeof r.supported === "boolean"); },
    left() {   // seconds left to confirm, counted down locally between two polls
      const z = this.z;
      if (!z || z.confirm_left_s == null) return null;
      return Math.max(0, Math.round(z.confirm_left_s - (Date.now() - this.at) / 1000));
    },
    acting() { const z = this.z; return !!(z && (z.on || z.phase === "starting" || z.phase === "stopping")); },
    nowLabel(z) {
      if (!z.use) return "Off";
      if (z.effective === "whole") return z.phase === "starting" ? "Whole device · starting" : z.phase === "stopping" ? "Whole device · stopping" : "Whole device";
      return z.effective === "app" ? "BYTE app only" : "Off";
    },
    price(p) { return p == null ? "" : Number(p) === 0 ? "free" : `${num(p)} ${coin()} per byte`; },
    way(z) {   // «Phone B · Wi-Fi» or «PC → Phone B · Bluetooth + Wi-Fi»
      const r = (z.route || []).filter(Boolean), k = [...new Set((z.way || []).filter(Boolean).map(wayName))];
      return [r.join(" → "), k.join(" + ")].filter(Boolean).join(" · ");
    },
    facts(z) {   // one short line for the strip: gateway · way · speed · price · bytes
      const k = [...new Set((z.way || []).filter(Boolean).map(wayName))].join(" + ");
      const pr = z.price_per_byte == null ? "" : Number(z.price_per_byte) === 0 ? "free" : `${num(z.price_per_byte)} ${coin()}/byte · paid ${num(z.cost || 0)}`;
      return [z.gateway ? `via ${z.gateway}` : "", pr, kb(z.kbit), k, bytes((z.bytes_up || 0) + (z.bytes_down || 0))].filter(Boolean).join(" · ");
    },

    // ---- HTML --------------------------------------------------------------------------------------------------------------
    // The card «Internet over BYTE» on Home (0.51, owner 15.12.: on Home next to «Relay for others», one switch, one
    // sentence; before: a three-way slider in Settings > Connection). Switch = use internet over BYTE or not; while on, two
    // chips choose for whom: only the BYTE app, or the whole device (Automatic stays a detail in the sheet). A tap on the
    // text opens the sheet (acting now, why, gateway, cost, switch off).
    slot() {
      const z = this.z;
      if (!z) return "";
      const pos = this.pos(z), auto = z.use && z.mode === "auto";
      const st = !z.use ? "off" : z.effective === "whole" ? (z.confirm_left_s != null || z.phase === "starting" ? "wait" : "on") : "on";
      const dis = (id) => this.busy || (id === "whole" && (!z.supported || !z.installed));
      // one plain sentence; the node's own «why» stays in the sheet
      const line = z.error ? `Problem: ${cap(z.error)}` : !z.use ? "Go online through another BYTE device · websites see the gateway, never you"
        : z.effective === "whole" ? `All apps go online through BYTE${z.gateway ? ` · via ${z.gateway}` : ""}`
        : pos === "whole" ? "Only the BYTE app for now · tap for why" : `On${z.gateway ? ` · via ${z.gateway}` : ""} · websites see the gateway, never you`;
      const seg = SLIDER.filter((p) => p.id !== "off").map((p) => `<button class="${pos === p.id ? "on" : ""}" data-wd-pos="${p.id}" role="radio" aria-checked="${pos === p.id}" ${dis(p.id) ? "disabled" : ""}>${ic(p.id === "app" ? "br_globe" : "laptop")}<span>${esc(p.label)}</span>${p.id === "whole" && auto ? "<i>auto</i>" : ""}</button>`).join("");
      return `<div class="glass hm-card hm-inet s-${st}" id="wd-slot">
        <button class="hm-open" data-wd-open aria-label="${esc(`Internet over BYTE: ${line} · details`)}"><span class="hm-ball">${ic("mesh")}</span>
          <span class="t"><b>Internet over BYTE</b><small>${esc(line)}</small></span>${ic("arrow")}</button>
        <button class="switch ${z.use ? "on" : ""}" id="wd-use" role="switch" aria-checked="${!!z.use}" aria-label="Internet over BYTE" ${this.busy ? "disabled" : ""}></button>
        ${z.use ? `<div class="hm-choice" role="radiogroup" aria-label="Internet over BYTE for">${seg}</div>` : ""}</div>`;
    },
    // Slider position from the node state: use=false -> off, mode app -> app, whole/auto -> whole
    pos(z) { return !z.use ? "off" : z.mode === "app" ? "app" : "whole"; },
    // The strip under the header while the whole device runs over BYTE (every page)
    strip() {
      const z = this.z;
      if (!z || !this.acting()) return "";
      const left = this.left(), busy = this.busy ? "disabled" : "";
      const off = `<button class="wd-off" data-wd-off ${busy}>Switch off</button>`;
      if (left != null && z.on) {
        return `<div class="wd-strip confirm" role="alertdialog" aria-label="Keep the whole device over BYTE?">
          <span class="wd-st" data-wd-open><b>Keep? <span class="wd-long">Switches </span>back in <em class="wd-left">${left}</em> s</b><small>Whole device over BYTE${z.gateway ? ` · via ${esc(z.gateway)}` : ""}</small></span>
          <button class="wd-keep" data-wd-keep ${busy}>Keep</button>${off}</div>`;
      }
      const phase = z.phase === "starting" ? "Switching the whole device over BYTE …" : z.phase === "stopping" ? "Switching back to its own internet …" : this.facts(z);
      return `<div class="wd-strip ${z.phase === "on" || z.phase === "off" ? "" : "wait"}" role="status">
        <span class="wd-st" data-wd-open><b>${ic("mesh")}Whole device over BYTE</b><small>${esc(phase)}</small></span>${off}</div>`;
    },
    sheet() {
      const z = this.z;
      if (!z || !this.open) return "";
      const dis = (p) => (!z.supported || (!z.installed && p.id !== "app") || this.busy);
      const auto = z.use && z.mode === "auto", canAuto = z.use && z.mode !== "app" && z.supported && z.installed;
      const autoRow = canAuto ? `<div class="cn-sw-row s-${auto ? "on" : "off"}"><span><b>Automatic</b><small>${esc(POS[2].hint)}</small></span>${Hub.sw("wd-auto", auto, "Automatic")}</div>` : "";
      const now = `<div class="wd-now s-${!z.use ? "off" : z.effective}"><small>Acting now</small><b>${esc(this.nowLabel(z))}</b><span>${esc(cap(z.why))}</span></div>`;
      const route = this.routeHtml();
      const notes = [];
      if (!z.supported) notes.push(`<p class="wd-note">This device cannot route all its apps over BYTE · only the BYTE app can use a gateway</p>`);
      else if (!z.installed) notes.push(`<p class="wd-note">«Whole device» needs a one-time network adapter setup on this device (BYTE installer, with administrator rights). Until then internet over BYTE stays in the BYTE app.</p>`);
      if (z.error) notes.push(`<p class="wd-note bad">Problem: ${esc(cap(z.error))}</p>`);
      if (z.reason && !z.on) notes.push(`<p class="wd-note">Last switched off: ${esc(z.reason)}</p>`);
      const row = (k, v) => (v ? `<div><small>${k}</small><b>${esc(v)}</b></div>` : "");
      const facts = z.on ? `<h4>Whole device over BYTE</h4><div class="wd-facts">${row("Gateway", z.gateway || "")}${row("Way", this.way(z))}${row("Speed", kb(z.kbit))}
          ${row("Price", this.price(z.price_per_byte))}${row("Cost so far", `${num(z.cost || 0)} ${coin()}`)}${row("Data", `↑ ${bytes(z.bytes_up)} · ↓ ${bytes(z.bytes_down)}`)}
          ${row("Connections", `${z.streams || 0}${z.failed ? ` · ${z.failed} failed` : ""}`)}${row("On for", dur(z.since_s))}${row("Adapter", z.adapter || "")}</div>
          <div class="wd-acts">${this.left() != null ? `<button class="wd-keep" data-wd-keep>Keep</button>` : ""}<button class="wd-off" data-wd-off>Switch off</button></div>` : "";
      return `<div class="cn-sheet-back wd-back" data-wd-close></div><div class="glass cn-sheet wd-sheet" role="dialog" aria-label="Internet over BYTE">
        <div class="cn-sheet-head"><b>${ic("mesh")}Internet over BYTE</b><button class="cn-x" data-wd-close aria-label="Close">×</button></div>
        <div class="cn-sheet-body">
          ${now}${autoRow}${route}${notes.join("")}${facts}</div></div>`;
    },
    // Fastest or cheapest route for the OWN surfing (node settings profile, route_selection.PROFILES; CN.setProfile saves it).
    // Here since 0.114 (owner 25.12.2026 13:28: it stood in the Gateway-fee sheet under «Relay for others», «you mix two
    // things, my way to the internet does not belong there»): the own internet lives in «Internet over BYTE».
    routeHtml() {
      const prof = typeof S !== "undefined" && S.settings && S.settings.profile === "fast" ? "fast" : "cheapest";
      return `<h4>Your way to the internet</h4><div class="cn-bands" role="radiogroup" aria-label="Route">${[["fast", "Fastest", "Shortest time"], ["cheapest", "Cheapest", "Lowest price"]].map(([id, l, h]) =>
        `<button class="chip ${prof === id ? "on" : ""}" data-wd-prof="${id}" role="radio" aria-checked="${prof === id}"><b>${l}</b><small>${h}</small></button>`).join("")}</div>`;
    },

    // ---- DOM: patch only this block (no redraw of the page) ------------------------------------------------------------
    put(host, html) {
      if (!host) return;
      const fresh = document.createElement("div"); fresh.innerHTML = html;
      if (typeof morph === "function" && host.firstElementChild && fresh.firstElementChild) {
        const a = [...host.children], b = [...fresh.children];
        if (a.length === b.length && a.every((x, i) => x.tagName === b[i].tagName)) { a.forEach((x, i) => morph(x, b[i])); return; }
      }
      if (host.innerHTML !== fresh.innerHTML) host.innerHTML = html;
    },
    paint() {
      const slot = document.getElementById("wd-slot");
      if (slot) {
        const html = this.slot();
        if (!html) slot.remove();
        else { const t = document.createElement("div"); t.innerHTML = html; if (typeof morph === "function") morph(slot, t.firstElementChild); else slot.replaceWith(t.firstElementChild); }
      } else {   // the page was drawn before the first answer: add the row to the Settings card (connect.js draws it from then on)
        const bar = document.querySelector(".cn-wdbox"), html = this.slot();
        if (bar && html) bar.innerHTML = html;   // the placeholder card «not available» goes
      }
      let st = document.getElementById("wd-stripbox");
      if (!st) {
        const head = document.getElementById("header");
        if (head && head.parentNode) { st = document.createElement("div"); st.id = "wd-stripbox"; head.parentNode.insertBefore(st, head.nextSibling); }
      }
      this.put(st, this.strip());
      let sh = document.getElementById("wd-sheetbox");
      if (!sh) { sh = document.createElement("div"); sh.id = "wd-sheetbox"; document.body.appendChild(sh); }
      this.put(sh, this.sheet());
    },

    // ---- node --------------------------------------------------------------------------------------------------------------
    take(r) {
      if (this.valid(r)) { this.z = r; this.at = Date.now(); }
      // An older node (or none): show nothing. While the whole device acts, a missed answer keeps the strip with «Switch off».
      else if (!this.acting()) this.z = null;
      this.paint();
    },
    async load() {
      if (this.wait) return this.wait;
      this.wait = (async () => {
        let r = null;
        try { r = typeof meshRaw === "function" ? await meshRaw("/whole_device") : null; } catch (e) { r = null; }
        this.last = Date.now(); this.wait = null;
        this.take(r);
      })();
      return this.wait;
    },
    async post(d, done) {
      if (this.busy) return;
      this.busy = true; this.paint();
      let r = null;
      try { r = await meshRaw("/whole_device", d); } catch (e) { r = null; }
      this.busy = false;
      if (this.valid(r)) this.take(r);
      else {
        toast(r && r.error ? `Internet over BYTE: ${cap(r.error)}` : "Internet over BYTE: the node did not answer");
        await this.load();
        return;
      }
      if (done) toast(done);
    },
    setUse(on) { return this.post({ use: !!on }, on ? null : "Internet over BYTE is off · this device uses only its own internet"); },
    setMode(m) {
      const z = this.z || {};
      if (z.mode === m && z.use) return;
      return this.post(z.use ? { mode: m } : { use: true, mode: m });
    },
    setPos(p) {   // the slider: Off = no internet over BYTE at all; BYTE app only; Whole device (keeps Automatic if it was on)
      const z = this.z || {};
      if (p === this.pos(z)) return;
      if (p === "off") return this.setUse(false);
      return this.post({ use: true, mode: p === "app" ? "app" : (z.mode === "auto" ? "auto" : "whole") });
    },
    off() { return this.post({ mode: "app" }, "Switched off · the device uses its own internet again"); },
    keep() { return this.post({ confirm: true }, "Kept · the whole device stays over BYTE"); },
  };

  // One click handler for the whole block (survives every redraw of the page)
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("[data-wd-open],[data-wd-close],[data-wd-off],[data-wd-keep],[data-wd-mode],[data-wd-pos],[data-wd-prof],#wd-use,#wd-use2,#wd-auto");
    if (!t || t.disabled) return;
    e.preventDefault(); e.stopPropagation();
    if (t.hasAttribute("data-wd-prof")) { const p = typeof CN !== "undefined" && CN.setProfile ? CN.setProfile(t.dataset.wdProf) : null; return p && p.then ? p.then(() => WD.paint()) : WD.paint(); }
    if (t.hasAttribute("data-wd-off")) return WD.off();
    if (t.hasAttribute("data-wd-keep")) return WD.keep();
    if (t.hasAttribute("data-wd-pos")) return WD.setPos(t.dataset.wdPos);
    if (t.id === "wd-auto") return WD.setMode(WD.z && WD.z.mode === "auto" ? "whole" : "auto");
    if (t.hasAttribute("data-wd-mode")) return WD.setMode(t.dataset.wdMode);
    if (t.id === "wd-use" || t.id === "wd-use2") return WD.setUse(!(WD.z && WD.z.use));
    if (t.hasAttribute("data-wd-open")) { WD.open = true; return WD.paint(); }
    if (t.hasAttribute("data-wd-close")) { WD.open = false; return WD.paint(); }
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && WD.open) { WD.open = false; WD.paint(); } });

  // Poll: every 1.5 s while the whole device acts (countdown, strip) or the sheet is open, every 3 s on Settings > Connection
  // (the slider), else every 15 s (Automatic may switch)
  window.addEventListener("DOMContentLoaded", () => {
    WD.load();
    setInterval(() => {
      if (document.visibilityState === "hidden") return;
      const home = typeof S !== "undefined" && S.page === "home";   // the card sits on Home since 0.51
      const every = WD.acting() || WD.open ? 1500 : home ? 3000 : 15000;   // Settings at rest: every 3 s, countdown/strip still 1.5 s
      if (Date.now() - WD.last >= every) WD.load();
      else if (WD.left() != null) WD.paint();   // the countdown runs smoothly between two polls
    }, 500);
  });
}
