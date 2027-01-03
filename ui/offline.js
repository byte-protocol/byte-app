// BYTE app · BYTE files, the way «USB stick» (task 2b3b W10): a message or a payment saved to ONE sealed file that travels on a USB
// stick or a memory card, no network at all. The node seals it (byte-mesh mesh/offline.py: POST /api/offline/pack and
// /api/offline/unpack, owner only); the app only saves and opens the file and says in plain words what happened.
// - Chat with a contact: the round file button in the head -> «Save a message to a file».
// - Send BYTE: «No network? Save to a file» under the confirm button (ui/sendbyte.js calls ByteFile.savePayment).
// - Settings › Ways to connect: «Open a BYTE file» (a file picker; a phone without one pastes the text instead).
// Android: the shell saves the file in Downloads (BYTEHost.saveFile, 0.197) and opens files with the system picker
// (LocationChrome.onShowFileChooser); older shells share it as text and take it back by pasting. Other transports (sound) carry the same bytes.
// Runs after mychat.js and sendbyte.js (uses $, ic, I, esc, S, toast, draw, meshRaw, hostKind, Hub, MC, WA, Core if present).
"use strict";

(function () {
  const root = typeof window !== "undefined" ? window : globalThis;
  if (typeof I !== "undefined") {
    if (!I.bf_file) I.bf_file = '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>';
    if (!I.bf_open) I.bf_open = '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/><path d="M12 17v-6M9.5 13.5 12 11l2.5 2.5"/>';
  }
  const PREFIX = "byte-file:";

  const BF = {
    PREFIX,
    // ---- pure helpers (tools/offline_test.js) ----
    b64(bytes) {
      let s = ""; const n = bytes.length;
      for (let i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, i + 0x8000));
      return typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64");
    },
    unb64(t) {
      const s = typeof atob === "function" ? atob(t) : Buffer.from(t, "base64").toString("binary");
      const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out;
    },
    // a file's bytes: BYTE1… (the real file) or the text form «byte-file:<base64>» someone shared -> base64 for the node, or null
    dataOf(bytes) {
      if (!bytes || bytes.length < 5) return null;
      const head = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
      if (head === "BYTE1") return this.b64(bytes);
      let t = ""; try { t = new TextDecoder().decode(bytes); } catch (e) { t = String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, 0, 400000)); }
      return this.dataOfText(t);
    },
    dataOfText(t) {
      const s = String(t || "").replace(/\s+/g, "");
      const i = s.toLowerCase().indexOf(PREFIX);
      const b = i >= 0 ? s.slice(i + PREFIX.length) : s;
      return /^QllURTE[A-Za-z0-9+/_-]*={0,2}$/.test(b) ? b : null;   // base64 of «BYTE1»
    },
    asText(data) { return PREFIX + data; },
    // what the owner reads after opening a file (the node's own line first)
    lineOf(r) {
      if (!r) return "The BYTE node of this device does not answer";
      if (r.error) return r.error;
      if (r.line) return r.line;
      if (r.duplicate) return "This BYTE file was opened here before: nothing changed";
      if (r.carried) return "This BYTE file is for another device: it is kept and passed on when that device is in reach";
      return r.kind === "payment" ? "Payment received" : "Message added to your chat";
    },
    savedLine(r, how) {
      const what = r.kind === "payment" ? "Payment" : "Message";
      return how === "share" ? `${what} for ${r.to} ready · choose where to keep the file, then copy it to a USB stick or memory card`
        : how === "downloads" ? `${what} for ${r.to} saved in Downloads as ${r.name} · copy it to a USB stick or memory card`
        : `${what} for ${r.to} saved as ${r.name} · copy it to a USB stick or memory card`;
    },
    android() { return typeof hostKind === "function" && hostKind() === "android"; },

    // ---- saving ----
    deliver(r) {
      if (this.android() && root.BYTEHost && root.BYTEHost.saveFile) {   // 0.197+: a real file in Downloads (MainActivity.saveFile)
        let why = "x"; try { why = root.BYTEHost.saveFile(r.name, r.data); } catch (e) { why = "x"; }
        if (why === "") return "downloads";
      }
      if (this.android() && root.BYTEHost && root.BYTEHost.share) { root.BYTEHost.share(this.asText(r.data)); return "share"; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([this.unb64(r.data)], { type: "application/octet-stream" }));
      a.download = r.name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return "download";
    },
    async pack(body) {
      let r = null;
      try { r = await meshRaw("/offline/pack", body); } catch (e) { r = null; }
      if (!r) { toast("The BYTE node of this device does not answer"); return null; }
      if (r.error || !r.data) { toast(r.error || "Could not save the file"); return null; }
      toast(this.savedLine(r, this.deliver(r)));
      return r;
    },
    async saveMessage(to, text) {
      const t = String(text || "").trim();
      if (!t) { toast("Write a message first"); return null; }
      const r = await this.pack({ kind: "message", to, text: t });
      // the bubble comes with the node's chat list (state «saved to a BYTE file», MC.sync): read it now
      if (r && typeof refresh === "function") refresh().catch(() => {});
      return r;
    },
    // from the Send BYTE sheet: the same confirmation as a send, then the file (the money leaves the balance now)
    async savePayment(w, amount, done) {
      if (!w || !w.node) return toast("This contact has no device address yet · nothing to send to");
      if (!amount || amount === "0") return toast("Choose an amount first");
      const fp = typeof Core !== "undefined" && Core.confirmFingerprint ? await Core.confirmFingerprint(`Save ${typeof fmt === "function" ? fmt(amount) : amount} for ${w.name} to a file`) : true;
      if (fp === false) return toast("Not confirmed");
      const r = await this.pack({ kind: "payment", to: w.node, amount: String(amount), gift: true });
      if (!r) return null;
      const k = w.adr || w.node;
      if (S.chats) {
        if (!S.chats[k]) S.chats[k] = { adr: k, name: w.name, node: w.node, chip: false, messages: [], last: Date.now() };
        S.chats[k].messages.push({ amount: String(amount), me: true, time: typeof now === "function" ? now() : Date.now(), delivered: false, state: "offline", rid: r.id, file: true });
        if (typeof save === "function") save();
      }
      if (done) done();
      if (typeof refresh === "function") refresh().catch(() => {});
      return r;
    },

    // ---- opening ----
    async unpack(data) {
      if (!data) { toast("This is not a BYTE file"); return null; }
      let r = null;
      try { r = await meshRaw("/offline/unpack", { data }); } catch (e) { r = null; }
      this.last = r; (this.results = this.results || []).push(r || { error: this.lineOf(r) }); toast(this.lineOf(r));
      if (r && !r.error && typeof refresh === "function") refresh().catch(() => {});
      if (r && !r.error && typeof draw === "function") draw(true);
      return r;
    },
    async openFiles(files) {
      this.results = [];
      for (const f of Array.from(files || [])) {
        const buf = new Uint8Array(await f.arrayBuffer());
        const d = this.dataOf(buf);
        if (!d) { toast(`${f.name}: this is not a BYTE file`); this.results.push({ error: `${f.name}: this is not a BYTE file` }); continue; }
        await this.unpack(d);
      }
    },
    last: null, results: [], paste: false,
    iconOf(r) { return !r || r.error ? "warn" : r.kind === "payment" ? (r.result && r.result.state === "secure" ? "shield" : "clock") : "check"; },

    // ---- the message sheet of a chat ----
    sheet(to, name) {
      this.close();
      const el = document.createElement("div"); el.id = "bf-sheet"; el.className = "sb-sheet";
      el.onclick = (e) => { if (e.target === el) this.close(); };
      const typed = ($("#c-text") || {}).value || "";
      el.innerHTML = `<div class="glass card sb-card" role="dialog" aria-label="Save a message to a file">
        <div class="sb-head"><span class="round glassy sb-to">${ic("bf_file")}</span><div class="t"><b>Save a message to a file</b><small>for ${esc(name || "this contact")}</small></div>
          <button class="round glassy small-round" id="bf-close" aria-label="Close">${ic("close")}</button></div>
        <div class="sb-body"><p class="bf-why">No network needed: put the file on a USB stick or memory card and give it to ${esc(name || "them")}. Only ${esc(name || "they")} can open it.</p>
          <textarea id="bf-text" rows="4" maxlength="2000" placeholder="Message" style="width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px;background:transparent;color:var(--text);border:1px solid var(--line, rgba(255,255,255,.18));font:inherit">${esc(typed)}</textarea>
          <div class="center" style="margin-top:12px"><button class="chip on" id="bf-go">${ic("bf_file", "i")} Save to a file</button></div></div></div>`;
      document.body.appendChild(el);
      document.querySelectorAll(".wa-input").forEach((x) => (x.style.visibility = "hidden"));   // the chat bar stays under the sheet
      $("#bf-close").onclick = () => this.close();
      $("#bf-go").onclick = async () => {
        const t = ($("#bf-text") || {}).value || "";
        const r = await this.saveMessage(to, t);
        if (r) { const c = $("#c-text"); if (c && c.value.trim() === t.trim()) c.value = ""; this.close(); if (typeof MC !== "undefined" && MC.paintMessages) MC.paintMessages(); }
      };
    },
    close() {
      const el = typeof document !== "undefined" && document.getElementById("bf-sheet"); if (!el) return;
      el.remove(); document.querySelectorAll(".wa-input").forEach((x) => (x.style.visibility = ""));
    },

    // ---- Settings › Ways to connect: «Open a BYTE file» ----
    card() {
      const done = (this.results || []).map((r) => `<div class="row bf-done"><div class="tile ${this.iconOf(r) === "clock" || this.iconOf(r) === "warn" ? "warn" : ""}">${ic(this.iconOf(r))}</div><div class="t"><b>${esc(this.lineOf(r))}</b></div></div>`).join("");
      return `<div class="glass card hub-card bf-card">
        <div class="row hub-row"><div class="tile quiet">${ic("bf_open")}</div><div class="t"><b>USB stick</b><small>Messages and payments on a stick or memory card, no network at all. Save one in a chat or on Send BYTE, open one here.</small></div></div>
        <div class="center" style="margin:8px 0 4px;gap:8px;display:flex;flex-wrap:wrap;justify-content:center">
          <label class="chip on" id="bf-pick">${ic("bf_open", "i")} Open a BYTE file<input type="file" id="bf-input" accept=".byte,application/octet-stream,text/plain" multiple hidden></label>
          <button class="chip" id="bf-paste-on">Paste instead</button></div>
        ${this.paste ? `<textarea id="bf-paste" rows="3" placeholder="Paste the text of a BYTE file (it starts with byte-file:)" style="width:100%;box-sizing:border-box;border-radius:16px;padding:10px 12px;background:transparent;color:var(--text);border:1px solid var(--line, rgba(255,255,255,.18));font:inherit"></textarea>
          <div class="center" style="margin-top:8px"><button class="chip on" id="bf-paste-go">Open</button></div>` : ""}
        ${done}</div>`;
    },
    bindCard() {
      const inp = $("#bf-input");
      if (inp) inp.onchange = async () => { const f = inp.files; await this.openFiles(f); inp.value = ""; };
      const p = $("#bf-paste-on"); if (p) p.onclick = () => { this.paste = !this.paste; draw(true); };
      const g = $("#bf-paste-go");
      if (g) g.onclick = async () => { const d = this.dataOfText(($("#bf-paste") || {}).value); if (!d) return toast("This is not a BYTE file"); this.paste = false; this.results = []; await this.unpack(d); };
    },
  };
  root.ByteFile = BF;

  if (typeof Hub !== "undefined" && Hub.add) Hub.add("connection", 90, () => BF.card(), () => BF.bindCard());

  // the chat head: one round button «Save to a file» next to Call and Send BYTE
  if (typeof WA !== "undefined" && WA.head) {
    const head0 = WA.head.bind(WA);
    WA.head = (adr, name) => {
      const h = head0(adr, name), mark = '<button class="round wa-ic" data-ct-open=';
      const i = h.lastIndexOf(mark);
      const b = `<button class="round wa-ic" data-bf-save="${esc(adr)}" data-bf-name="${esc(name || "")}" aria-label="Save to a file" title="Save to a file">${ic("bf_file")}</button>`;
      return i < 0 ? h : h.slice(0, i) + b + h.slice(i);
    };
    const bind = (root.waBind || (typeof waBind === "function" ? waBind : null));
    if (typeof AFTER !== "undefined") {
      for (const p of ["conversation", "contacts"]) {
        const a0 = AFTER[p];
        AFTER[p] = (...a) => {
          if (a0) a0(...a);
          document.querySelectorAll("[data-bf-save]").forEach((b) => (b.onclick = (e) => {
            e.preventDefault();
            const c = (typeof CT !== "undefined" && CT.find(b.dataset.bfSave)) || {};
            BF.sheet(b.dataset.bfSave, c.name || b.dataset.bfName || (S.chats[b.dataset.bfSave] || {}).name);
          }));
        };
      }
    }
    void bind;
  }
  // the line under an own bubble saved to a file
  if (typeof MC !== "undefined" && MC.line) {
    const line0 = MC.line.bind(MC);
    MC.line = (m) => (m.state === "saved to a BYTE file" ? `<span class="mc-st">${ic("bf_file", "i")}${esc("Saved to a file · it arrives when the file is opened")}</span>` : line0(m));
  }
  if (typeof document !== "undefined" && document.addEventListener)
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.getElementById("bf-sheet")) { e.stopPropagation(); BF.close(); } }, true);
})();

if (typeof module !== "undefined") module.exports = { ByteFile: (typeof window !== "undefined" ? window : globalThis).ByteFile };
