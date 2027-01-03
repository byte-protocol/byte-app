// BYTE app · Battery saver (task 5194, owner 24.12.2026 «my battery is always empty»).
// One decision, three modes (Settings › Appearance): Auto (the default: saving while Android's own battery saver is on, or
// below 20 % off the charger), On, Off. Saving = no endless animations (:root[data-saver]), the page asks the node three
// times less often, the node looks around less often (POST /api/power: beacons x3, scans x2, no sound search), Android
// scans Bluetooth LE in low-power mode and the Wi-Fi scan for BYTE hotspots runs every 30 s instead of 5. Nothing is
// switched off and nothing is removed: links, relaying, chat and payments go on. Pure functions (decide, reason) are
// tested in tools/power_test.js.
"use strict";

const Power = {
  LOW: 20,                       // percent: below this, off the charger, Auto saves
  EVERY_MS: 30000,               // how often the battery is read
  z: { level: null, charging: null, system: false },   // what the device says: percent, on the charger, Android's own saver
  saver: false,
  _t: 0,

  mode() { return S.settings.power || "auto"; },   // "auto" | "on" | "off"

  // The one rule. z.level in percent (0-100) or null, z.charging true/false/null, z.system = the platform's own saver.
  decide(mode, z) {
    if (mode === "on") return true;
    if (mode === "off") return false;
    if (z.system) return true;
    return z.level != null && z.charging === false && z.level <= Power.LOW;
  },

  // One line for the settings row
  reason(saver, mode, z) {
    const bat = z.level != null ? `${z.level} %${z.charging ? ", charging" : ""}` : "";
    if (mode === "off") return "Off. Everything runs at full pace." + (bat ? ` Battery ${bat}.` : "");
    if (mode === "on") return "On. Fewer scans, no moving things, the node looks around less often.";
    if (saver) return `Saving now (${z.system ? "the phone's battery saver is on" : `battery ${bat}`}): fewer scans, no moving things.`;
    return `Saves by itself below ${Power.LOW} % off the charger or with the phone's battery saver.` + (bat ? ` Battery ${bat}.` : "");
  },

  async read() {
    try {
      if (hostKind() === "android" && window.BYTEHost && typeof window.BYTEHost.power === "function") {
        const p = JSON.parse(window.BYTEHost.power());
        this.z = { level: typeof p.level === "number" ? p.level : null, charging: typeof p.charging === "boolean" ? p.charging : null, system: !!p.system };
      } else if (navigator.getBattery) {
        const b = await navigator.getBattery();
        this.z = { level: Math.round(b.level * 100), charging: !!b.charging, system: false };
        if (!this._bound) { this._bound = true; b.onlevelchange = () => this.refresh(); b.onchargingchange = () => this.refresh(); }
      }
    } catch (e) { /* no battery reading here (a PC): Auto never saves by itself */ }
  },

  async refresh() { await this.read(); this.apply(); },

  apply() {
    const s = this.decide(this.mode(), this.z);
    document.documentElement.dataset.saver = s ? "1" : "";
    const changed = s !== this.saver;
    this.saver = s;
    if (!changed && this._told) return;
    // the node learns it (and the battery reading) once it answers: at the app's start the node may still be coming up,
    // so a failed post is tried again at the next refresh (every 30 s) until one got through
    this._told = false;
    if (typeof meshRaw === "function") meshRaw("/power", { saver: s, charging: this.z.charging, level: this.z.level }).then(() => { this._told = true; }).catch(() => {});
    if (hostKind() === "android" && window.BYTEHost && typeof window.BYTEHost.setSaver === "function") { try { window.BYTEHost.setSaver(s); } catch (e) { /* older shell */ } }
    if (changed && typeof Hub !== "undefined" && typeof draw === "function" && Hub.isSettings()) draw(true);
  },

  // The pause between two refresh rounds of the page (app.js): 3 s awake, 10 s while nobody touches the phone (data-rest), 10 s saving
  interval(base) { return this.saver || document.documentElement.dataset.rest ? Math.max(base, 10000) : base; },

  setMode(m) { S.settings.power = m; save(); this.apply(); },

  start() {
    this.refresh();
    setInterval(() => this.refresh(), this.EVERY_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.refresh(); });
  },
};
window.Power = Power;

// Settings › Appearance: one row with three chips and one honest line
if (typeof Hub !== "undefined") {
  Hub.add("appearance", 12, () => {
    const m = Power.mode();
    const chips = [["auto", "Auto"], ["on", "On"], ["off", "Off"]].map(([k, n]) => `<button class="chip ${m === k ? "on" : ""}" data-power="${k}">${n}</button>`).join("");
    return Hub.card(`<div class="row hub-stack"><div class="t"><b>Battery saver</b><small id="pw-line">${esc(Power.reason(Power.saver, m, Power.z))}</small></div><div class="chips">${chips}</div></div>`);
  }, () => {
    document.querySelectorAll("[data-power]").forEach((b) => (b.onclick = () => { Power.setMode(b.dataset.power); draw(); }));
  });
}

if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => Power.start());
