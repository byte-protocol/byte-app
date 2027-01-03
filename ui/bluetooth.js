// BYTE app · Bluetooth route for chat and sending (Android: BLE, platforms/android/.../BleLink.java).
// Runs after app.js and connection.js. Bluetooth is NOT part of the first-start permissions: the permission is asked the first
// time Bluetooth is used (tap on "Allow Bluetooth" or on the Bluetooth chip in the settings), where it is needed.
"use strict";

const Bluetooth = {
  host() { return Core.hostKind() === "android" && window.BYTEHost && !!window.BYTEHost.bluetoothStart; },
  read() { try { return JSON.parse(window.BYTEHost.bluetoothState()); } catch (e) { return { state: "off", granted: false, enabled: false }; } },
  wanted() { const r = (S.settings && S.settings.routes) || {}; return (r.chat || []).includes("bluetooth") || (r.send || []).includes("bluetooth"); },
  start() { window.BYTEHost.bluetoothStart(); },
  // Card on the chat page: only when Bluetooth is a chosen route and not running yet
  card() {
    if (!this.host() || !this.wanted()) return "";
    const z = this.read();
    if (z.enabled && z.granted && z.state === "on") return "";
    const text = !z.enabled ? "Find people nearby without Wi-Fi or internet. Android will ask once to allow Bluetooth."
      : !z.granted ? "Bluetooth is not allowed yet. Android will ask again."
      : z.state === "off" ? "Bluetooth is switched off on this phone. Switch it on, then tap Try again."
      : z.state === "unsupported" ? "This phone has no Bluetooth Low Energy." : "Bluetooth is not running (" + z.state + ").";
    const button = z.state === "unsupported" ? "" : `<button class="chip on" data-bluetooth>${z.enabled ? "Try again" : "Allow Bluetooth"}</button>`;
    return `<div class="glass card"><div class="row"><div class="tile quiet">${ic("bluetooth")}</div><div class="t"><b>Bluetooth</b><small>${esc(text)}</small></div>${button}</div></div>`;
  },
  bind() { document.querySelectorAll("[data-bluetooth]").forEach((b) => (b.onclick = () => this.start())); },
};

if (Core.hostKind() === "android" || window.BYTEHost) {
  const chat = PAGES.chat, afterChat = AFTER.chat;
  PAGES.chat = (...a) => Bluetooth.card() + chat(...a);
  AFTER.chat = (...a) => { if (afterChat) afterChat(...a); Bluetooth.bind(); };
  window.__bluetoothReply = () => { if (S.page === "chat") draw(true); if (window.Connection) Connection.refresh(true); };
  // Switching the Bluetooth chip on in the settings is the first use as well
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-route$=':bluetooth']");
    if (b && Bluetooth.host()) setTimeout(() => { if (Bluetooth.wanted() && !Bluetooth.read().enabled) Bluetooth.start(); }, 0);
  });
}
