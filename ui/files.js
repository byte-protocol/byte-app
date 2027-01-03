// BYTE app · Files in the chat: nobody sends a file, the contact gets it (owner 12.12.2026 08:36).
// «Share file» in a conversation gives the file to this device's node and shares it with exactly this contact
// (byte-mesh mesh/filegrant.py, docs/FILES.md): the node signs a card bound to the contact and hands only the card over.
// The contact sees a card (icon, name, size) and taps Get: the file comes from the owner's device over the normal BYTE
// channel (privacy slider, relays paid by the one who gets it, in BYTE), continues after a break, and if the owner is
// offline the card says so and loads by itself once the owner is back. The owner can stop sharing at any time.
// Runs after app.js (uses $, ic, I, esc, PAGES, AFTER, S, draw, toast, fmtBytes, meshRaw).
"use strict";

Object.assign(I, {
  fl_share: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M12 17.5v-6"/><path d="m9.5 14 2.5-2.5 2.5 2.5"/>',
  fl_file: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/>',
  fl_doc: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M9 12.5h6M9 15.5h6"/>',
  fl_video: '<rect x="3.5" y="6" width="12.5" height="12" rx="2.5"/><path d="m16 10.5 4.5-2.5v8l-4.5-2.5"/>',
  fl_audio: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  fl_zip: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M12 3.5v3M12 8.5v2M12 12.5v2"/><rect x="10.5" y="14.5" width="3" height="3" rx="1"/>',
  fl_get: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
  fl_stop: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 8.5l7 7"/>',
});

const FL = {
  list: [], timer: 0, peer: "", sheet: null,
  EXPIRY: [["never", "Until I stop"], ["hour", "1 hour"], ["day", "1 day"], ["week", "1 week"]],
  icon(mime, name) {
    const m = mime || "", n = (name || "").toLowerCase();
    if (/^image\//.test(m) || /\.(jpe?g|png|gif|webp|heic)$/.test(n)) return "image";
    if (/^video\//.test(m) || /\.(mp4|mov|mkv|webm|avi)$/.test(n)) return "fl_video";
    if (/^audio\//.test(m) || /\.(mp3|m4a|wav|ogg|flac)$/.test(n)) return "fl_audio";
    if (/zip|compressed|tar|7z|rar/.test(m) || /\.(zip|7z|rar|tar|gz)$/.test(n)) return "fl_zip";
    if (/pdf|text|word|document|sheet|presentation/.test(m) || /\.(pdf|txt|docx?|xlsx?|pptx?|md|odt)$/.test(n)) return "fl_doc";
    return "fl_file";
  },
  peerOf(k) { return (k && (k.node || (/^[0-9a-f]{64}$/.test(k.adr || "") ? k.adr : ""))) || ""; },
  async load() {
    let r = null;
    try { r = await meshRaw("/files"); } catch (e) { /* node not reachable */ }
    if (r && Array.isArray(r.files)) this.list = r.files;
    if (S.page === "conversation") this.paint();
  },
  mine() { return this.list.filter((c) => c.peer === this.peer); },
  // the cards are drawn into their own box below the messages: polling never touches the text field
  paint() { const box = $("#fl-cards"); if (box) { box.innerHTML = this.mine().map((c) => this.card(c)).join(""); this.bind(box); } },
  expiryText(c) {
    if (!c.exp) return "until stopped";
    const s = c.exp - Date.now() / 1000;
    return s <= 0 ? "expired" : s < 5400 ? "for " + Math.max(1, Math.round(s / 60)) + " min" : s < 72000 ? "for " + Math.round(s / 3600) + " h" : s < 129600 ? "for 1 day" : "for " + Math.round(s / 86400) + " days";
  },
  card(c) {
    const who = esc(c.peer_name || "this contact");
    const head = `<div class="row fl-head"><span class="fl-icon round glassy">${ic(this.icon(c.mime, c.name))}</span><div class="t"><b>${esc(c.name)}</b><small>${fmtBytes(c.size)} · ${c.mine ? "only " + who + " can get it, " + this.expiryText(c) : "from " + who}</small></div></div>`;
    let line = "", btn = "";
    if (c.mine) {
      const st = { revoked: [ic("fl_stop"), "You stopped sharing it", "not"], expired: [ic("clock"), "Expired, nobody can get it", "not"],
        fetched: [ic("check"), who + " got it", "valid"] }[c.state]
        || (c.card === "delivered" ? [ic("check"), who + " can get it now", "valid"] : [ic("clock"), "The card waits until " + who + " is online", "cheque"]);
      line = `<span class="state ${st[2]}">${st[0]}${st[1]}</span>`;
      if (c.state !== "revoked" && c.state !== "expired") btn = `<button class="chip" data-fl-stop="${esc(c.gid)}">${ic("fl_stop")}Stop sharing</button>`;
    } else if (c.state === "done") {
      line = `<span class="state valid">${ic("check")}On this device</span>${c.cost ? `<small class="fl-cost">Relays ${fmtByte(c.cost)}</small>` : ""}`;
      btn = `<button class="chip on" data-fl-save="${esc(c.gid)}">${ic("fl_get")}Save</button>`;
    } else if (c.state === "loading" || (c.state === "queued" && c.owner_online)) {
      line = `<div class="fl-bar"><i style="width:${c.pct}%"></i></div><small class="fl-cost">${typeof PV !== "undefined" ? PV.dotN(PV.cfg().relays) : ""}Loading ${c.pct} %${c.cost ? " · relays " + fmtByte(c.cost) + " " + E.name : ""}</small>`;
    } else if (c.state === "queued") {
      line = `<span class="state cheque">${ic("clock")}Waiting until ${who} is online</span><small class="fl-cost">${c.pct ? c.pct + " % here, the rest" : "It"} loads by itself once ${who} is back</small>`;
      btn = `<button class="chip" data-fl-remove="${esc(c.gid)}">${ic("close")}Cancel</button>`;
    } else if (c.state === "revoked") {
      line = `<span class="state not">${ic("fl_stop")}No longer shared</span>`;
      btn = `<button class="chip" data-fl-remove="${esc(c.gid)}">${ic("close")}Remove</button>`;
    } else if (c.state === "expired") {
      line = `<span class="state not">${ic("clock")}Expired</span>`;
      btn = `<button class="chip" data-fl-remove="${esc(c.gid)}">${ic("close")}Remove</button>`;
    } else {   // offered
      line = c.owner_online ? `<span class="state valid">${ic("lock")}Only you can get it</span>`
        : `<span class="state cheque">${ic("clock")}${who} is offline</span><small class="fl-cost">Tap Get: it loads by itself once ${who} is online</small>`;
      btn = `<button class="chip on" data-fl-get="${esc(c.gid)}">${ic("fl_get")}Get</button>`;
    }
    return `<div class="glass card fl-card ${c.mine ? "fl-mine" : ""}" data-fl="${esc(c.gid)}">${head}<div class="fl-foot"><div class="fl-line">${line}</div>${btn}</div></div>`;
  },
  bind(box) {
    box.querySelectorAll("[data-fl-get]").forEach((b) => (b.onclick = () => this.act("pull", b.dataset.flGet)));
    box.querySelectorAll("[data-fl-stop]").forEach((b) => (b.onclick = () => this.act("revoke", b.dataset.flStop, "Stopped sharing")));
    box.querySelectorAll("[data-fl-remove]").forEach((b) => (b.onclick = () => this.act("remove", b.dataset.flRemove)));
    box.querySelectorAll("[data-fl-save]").forEach((b) => (b.onclick = () => this.save(b.dataset.flSave)));
  },
  async act(what, gid, ok) {
    const r = await meshRaw("/files/" + what, { gid });
    if (!r || r.error) toast((r && r.error) || "The node did not answer"); else if (ok) toast(ok);
    this.load();
  },
  async save(gid) {
    const c = this.list.find((x) => x.gid === gid); if (!c) return;
    toast("Saving " + c.name + " …");
    try {
      const parts = []; let off = 0, size = 1;
      while (off < size) {
        const r = await meshRaw("/files/data", { gid, off });
        if (!r || r.error) throw new Error((r && r.error) || "The node did not answer");
        const bin = atob(r.data), u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        parts.push(u); off += u.length; size = r.size; if (!u.length) break;
      }
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(parts, { type: c.mime || "application/octet-stream" }));
      a.download = c.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    } catch (e) { toast(errText(e, "Saving did not work")); }
  },
  // ---- sharing: pick a file, choose how long, Share
  pick(k) {
    const peer = this.peerOf(k);
    if (!peer) return toast("Add this person as a contact to share files");
    const inp = $("#c-file"); if (!inp) return;
    inp.onchange = (e) => { const f = e.target.files[0]; inp.value = ""; if (f) { this.sheet = { f, peer, name: S.opt.name || "this contact", expiry: "never", pct: -1 }; this.drawSheet(); } };
    inp.click();
  },
  drawSheet() {
    let el = $("#fl-sheet");
    if (!this.sheet) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "fl-sheet"; el.className = "fl-sheet-wrap"; document.body.appendChild(el); }
    const s = this.sheet, busy = s.pct >= 0;
    el.innerHTML = `<div class="glass card fl-sheet"><div class="row fl-head"><span class="fl-icon round glassy">${ic(this.icon(s.f.type, s.f.name))}</span><div class="t"><b>${esc(s.f.name)}</b><small>${fmtBytes(s.f.size)}</small></div></div>
      <p class="fl-who">${ic("lock")}<span>Only <b>${esc(s.name)}</b> can get it, from this device, while it is online. Nothing is sent before ${esc(s.name)} taps Get.</span></p>
      <h2>Available</h2><div class="chips">${this.EXPIRY.map(([v, t]) => `<button class="chip ${s.expiry === v ? "on" : ""}" data-fl-exp="${v}" ${busy ? "disabled" : ""}>${t}</button>`).join("")}</div>
      ${busy ? `<div class="fl-bar" style="margin-top:14px"><i style="width:${s.pct}%"></i></div>` : ""}
      <div class="fl-sheet-go"><button class="chip" id="fl-cancel" ${busy ? "disabled" : ""}>Cancel</button><button class="chip on" id="fl-go" ${busy ? "disabled" : ""}>${ic("fl_share")}Share</button></div></div>`;
    el.querySelectorAll("[data-fl-exp]").forEach((b) => (b.onclick = () => { s.expiry = b.dataset.flExp; this.drawSheet(); }));
    el.querySelector("#fl-cancel").onclick = () => { this.sheet = null; this.drawSheet(); };
    el.querySelector("#fl-go").onclick = () => this.share();
  },
  async share() {
    const s = this.sheet; if (!s) return;
    s.pct = 0; this.drawSheet();
    try {
      const b = await meshRaw("/files/begin", { to: s.peer, name: s.f.name, size: s.f.size, mime: s.f.type || "", expiry: s.expiry });
      if (!b || b.error) throw new Error((b && b.error) || "The node did not answer");
      const step = Math.min(b.piece || 1048576, 1048576);
      for (let off = 0; off < s.f.size; off += step) {
        const buf = new Uint8Array(await s.f.slice(off, off + step).arrayBuffer());
        let bin = ""; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
        const r = await meshRaw("/files/put", { up: b.up, data: btoa(bin) });
        if (!r || r.error) throw new Error((r && r.error) || "The node did not answer");
        s.pct = Math.round(100 * (off + buf.length) / s.f.size); this.drawSheet();
      }
      const c = await meshRaw("/files/finish", { up: b.up });
      if (!c || c.error) throw new Error((c && c.error) || "The node did not answer");
      toast("Shared with " + s.name);
    } catch (e) { toast(errText(e, "Sharing did not work")); }
    this.sheet = null; this.drawSheet(); this.load();
  },
};
window.FL = FL;

{
  const page = PAGES.conversation, after = AFTER.conversation;
  PAGES.conversation = (...a) => {
    FL.peer = FL.peerOf(S.chats[S.opt.adr]);
    return page(...a).replace(/(<\/div>)(\s*<div class="glass" style="position:fixed)/, '<div id="fl-cards">' + FL.mine().map((c) => FL.card(c)).join("") + "</div>$1$2");
  };
  AFTER.conversation = (...a) => {
    if (after) after(...a);
    const box = $("#fl-cards"); if (box) FL.bind(box);
    FL.load();
    if (!FL.timer) FL.timer = setInterval(() => { if (S.page === "conversation") FL.load(); else { clearInterval(FL.timer); FL.timer = 0; FL.sheet = null; FL.drawSheet(); } }, 2000);
  };
}
