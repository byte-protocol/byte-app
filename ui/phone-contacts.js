// BYTE app · contacts through phone numbers: the service glue only (logic in numbers.js, description in docs/CONTACTS-PHONE.md).
// The page «From the phone book» (opt-in, read the phone book, invite by SMS) left the bundle with task 909d (23.12.2026):
// nothing led to it any more (its entry sat on the older chat page), its text still promised «three words or a QR code»,
// and the phone-book part never ran on a real phone (🔧 in CONTACTS-PHONE.md). What stays: the matching service, so a
// device that took part earlier still answers its contacts (NrApp.incoming is called from Chat.collect in app.js).
// Runs after app.js (uses S, Chat, save, now, toast, draw).
"use strict";

Object.assign(I, { book: '<path d="M6 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6z"/><path d="M9 4v16M13 9.5h2.5M13 13h2.5"/>' });

const NrApp = {
  d: null,
  start() {
    const stored = JSON.parse(localStorage.getItem("byte.numbers") || "null");
    this.d = new NrService({
      home: phoneHome(S.settings), name: this.deviceName(),
      nearby: async () => (await Chat.nearby()) || [],
      send: (to, m) => Chat.send(to, m),
      save: (z) => localStorage.setItem("byte.numbers", JSON.stringify(z)),
      createContact: (adr, name) => {
        const k = S.chats[adr] || (S.chats[adr] = { adr, name, node: "", chip: false, messages: [] });
        if (!k.name || k.name === "Unknown") k.name = name;
        k.last = now(); k.number = true; save();
        toast(`${name} is now connected`); if (S.page === "contacts") draw();
      },
      hit: () => {},
    }, stored);
  },
  deviceName() {
    try { if (window.BYTEHost && window.BYTEHost.chatState) { const n = JSON.parse(window.BYTEHost.chatState()).name; if (n) return n; } } catch (e) { /* continue */ }
    return (window.BYTE_SHELL && BYTE_SHELL.name) || "This device";
  },
  incoming(x) { return this.d.incoming(x); },
  dryRun: false,                                       // dry run (test): the SMS is checked but never sent
  sms(number, text, dryRun) {
    if (window.BYTEHost && window.BYTEHost.smsSend) return Promise.resolve(JSON.parse(window.BYTEHost.smsSend(number, text, !!dryRun || NrApp.dryRun)));
    return Promise.resolve({ ok: false, text: "This device cannot send SMS" });
  },
  settings() { const a = S.settings.calls || {}; return { mode: a.mode || "home", countries: a.countries || [] }; },
  hasBook() { return !!(window.BYTEHost && window.BYTEHost.phoneBook); },
};
NrApp.start();
window.NrApp = NrApp;
