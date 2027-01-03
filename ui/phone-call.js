// BYTE app · way «Phone call» under «Connect to devices» (owner 12.12. 00:18): connect to one device over an ordinary
// voice call; the call carries BYTE data as tones, like the way Sound, only inside a phone call. An equal way: it carries
// everything (chat, pages, search, relayed data, internet through a gateway), just slowly (a few hundred bit/s).
// The node does the work (byte-mesh mesh/phone/way.py, docs/PHONE_CALL.md, /api/phone*): number book per contact (only on
// this device), dialing, the modem and the BYTE link over the call. This file is the round button's state, the sheet (switch,
// pick a contact or type a number, Call to connect, status, hang up) and, where the app itself has to move the audio
// (Android without root: the phone's own dialer on speaker), the PCM pump microphone -> node -> loudspeaker.
// Runs after connect.js, call.js and contacts.js (uses $, ic, esc, S, draw, toast, meshRaw, hostKind, Hub, CN, CT, Ways, phoneAllowed).
// The pure parts (PCX) have no DOM and are tested with node: node tools/phone_call_test.js
"use strict";

const PCX = {
  // The round button under «Connect to devices»: z = the node's /api/phone answer (null: node without the way -> no button)
  tile(z) {
    if (!z || !z.way) return null;
    const w = z.way, c = z.call || {};
    let state, line;
    if (!w.present) { state = "na"; line = w.line || "No phone line on this device"; }
    else if (!w.allowed) { state = "off"; line = "Off · tap to let BYTE use phone calls"; }
    else if (c.state === "linked") { state = "on"; line = c.line || "Connected over the phone call"; }
    else if (["dialing", "ringing", "active"].includes(c.state)) { state = "wait"; line = c.line || "In the call …"; }
    else if (c.state === "failed") { state = "warn"; line = c.line || "Call failed"; }
    else { state = "wait"; line = "On · tap to call a contact or a number"; }
    return { id: "call", label: "Phone call", icon: "call", group: "direct", ids: ["call"], state, line, allowed: !!w.allowed, phone: true };
  },
  // Contacts to pick from: every contact of the node, with its saved number when there is one (numbers never leave the device)
  picks(contacts, numbers) {
    const n = numbers || {};
    return (contacts || []).filter((c) => c && c.id).map((c) => ({ id: c.id, name: c.name || "Contact", number: n[c.id] || "", online: !!c.online }))
      .sort((a, b) => (b.number ? 1 : 0) - (a.number ? 1 : 0) || a.name.localeCompare(b.name));
  },
  // Is a call running (something to hang up)?
  running(z) { const s = z && z.call && z.call.state; return ["dialing", "ringing", "active", "linked"].includes(s || ""); },
  // Short facts under the call: rate and bytes
  facts(c) {
    if (!c || !["active", "linked"].includes(c.state)) return "";
    const b = (c.bytes_in || 0) + (c.bytes_out || 0);
    return `${c.bps ? `${c.bps} bit/s · ` : ""}${b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} kB`} so far`;
  },
  // 8 kHz s16le from 48 kHz float samples (average of 6), and back (hold 6): the modem runs at 8 kHz
  down(x) { const n = Math.floor(x.length / 6), o = new Int16Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 6; k++) s += x[i * 6 + k]; o[i] = Math.max(-32768, Math.min(32767, Math.round(s / 6 * 32767))); } return o; },
  up(pcm) { const o = new Float32Array(pcm.length * 6); for (let i = 0; i < pcm.length; i++) { const v = pcm[i] / 32768; for (let k = 0; k < 6; k++) o[i * 6 + k] = v; } return o; },
};

if (typeof module !== "undefined") module.exports = { PCX };

if (typeof window !== "undefined" && typeof PAGES !== "undefined") {
  const PC = {
    z: null, draft: { to: null, number: "" }, busy: false, tick: 0, reported: false, pump: null,
    async load() {
      try { const r = await meshRaw("/phone"); if (r && r.way) this.z = r; } catch (e) { /* node away */ }
      return this.z;
    },
    async post(path, body) {
      try {
        const r = await meshRaw("/phone/" + path, body || {});
        if (r && r.error) { toast(r.error); return null; }
        if (r && r.way) this.z = r;
        return r;
      } catch (e) { toast("The BYTE node did not answer"); return null; }
    },
    tile() { return PCX.tile(this.z); },
    async toggle() {
      const on = !(this.z && this.z.way && this.z.way.allowed);
      // Android lists «call» among the device routes: its switch there asks the rights (phone calls, microphone) once
      const p = typeof Ways !== "undefined" && Ways.z && (Ways.z.paths || []).find((x) => x.id === "call");
      if (p && typeof Ways.toggle === "function") { try { await Ways.toggle("call", on); } catch (e) { /* rights asked later */ } }
      await this.post("on", { on }); draw(true);
    },
    // Android lists the way «call» among the device's routes (Connection.java): tell the node once that a phone line is here
    report() {
      if (this.reported || !this.z) return;
      const p = typeof Ways !== "undefined" && Ways.z && (Ways.z.paths || []).find((x) => x.id === "call");
      if (p && p.present) { this.reported = true; this.post("report", { present: true, state: "ready" }); }
    },
    picks() { const s = typeof CT !== "undefined" && CT.s; return PCX.picks(s && s.contacts, this.z && this.z.numbers); },
    pick(id) { this.draft.to = this.draft.to === id ? null : id; const p = this.picks().find((x) => x.id === this.draft.to); this.draft.number = p && p.number ? p.number : ""; draw(true); },
    async saveNumber() {
      const n = (this.draft.number || "").trim();
      if (!this.draft.to || !n) return;
      if (typeof syncPhoneHome === "function") await syncPhoneHome();
      if (await this.post("number", { to: this.draft.to, number: n })) toast("Number saved on this device only");
      draw(true);
    },
    async dial() {
      if (this.busy) return;
      const to = this.draft.to, typed = (this.draft.number || "").trim();
      const num = typed || (to && this.z && this.z.numbers ? this.z.numbers[to] : "");
      if (!num) return toast(to ? "Type the number of this contact once" : "Pick a contact or type a number");
      // the app's cost guard (phone.js): only the home country and the ticked countries, never premium numbers
      if (typeof phoneAllowed === "function") {
        const t = phoneAllowed(num, typeof callSettings === "function" ? callSettings() : null, phoneHome(S.settings));
        if (!t.ok) return toast(t.reason);
      }
      if (typeof syncPhoneHome === "function") await syncPhoneHome();
      this.busy = true; draw(true);
      try {
        if (to && typed && this.z.numbers && this.z.numbers[to] !== typed) await this.post("number", { to, number: typed });
        const r = await this.post("dial", to ? { to } : { number: num });
        if (r && r.app_dial) await this.appDial(r.app_dial);
      } finally { this.busy = false; draw(true); }
    },
    // The app has to place the call itself (no modem in the node's hands): Android = the phone's dialer on speaker
    async appDial(number) {
      if (hostKind() === "android" && window.BYTEHost && window.BYTEHost.phoneCall) {
        let j = {};
        try { j = JSON.parse(window.BYTEHost.phoneCall(number) || "{}"); } catch (e) { j = {}; }
        if (!j.ok) { toast(j.text || "Could not place the call"); await this.post("hangup"); return; }
        this.waitSince = Date.now();   // the call is up when Android says so (phoneState), then the audio starts
        return;
      }
      toast(`Call ${number} on your phone next to this device, then tap «The call is up»`);
    },
    // The call is up (the other side answered, or I answered an incoming call): start the modem on the line
    async lineOn(side) {
      const r = await this.post("line", { on: true, side });
      if (r) await this.startPump();
      draw(true);
    },
    async hangup() {
      this.stopPump();
      if (hostKind() === "android" && window.BYTEHost && window.BYTEHost.phoneHangup) { try { window.BYTEHost.phoneHangup(); } catch (e) { /* no telecom */ } }
      await this.post("hangup");
      draw(true);
    },
    // ---- PCM pump (app line): microphone -> 8 kHz -> node, node -> loudspeaker. Nothing here runs unless a call is up.
    async startPump() {
      if (this.pump) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: 48000 } });
        const ctx = new AudioContext({ sampleRate: 48000 }), src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1);
        const p = { stream, ctx, parts: [], at: ctx.currentTime, timer: 0 };
        proc.onaudioprocess = (e) => { p.parts.push(PCX.down(e.inputBuffer.getChannelData(0))); };
        src.connect(proc); proc.connect(ctx.destination);
        p.timer = setInterval(() => this.pumpRound(p), 400);
        this.pump = p;
      } catch (e) { toast("Microphone needed to send tones into the call"); }
    },
    async pumpRound(p) {
      if (p.busy) return; p.busy = true;
      try {
        const parts = p.parts.splice(0), n = parts.reduce((a, x) => a + x.length, 0), all = new Int16Array(n);
        let o = 0; for (const x of parts) { all.set(x, o); o += x.length; }
        const b64 = btoa(String.fromCharCode(...new Uint8Array(all.buffer)));
        const r = await meshRaw("/phone/pcm", { pcm: b64 }).catch(() => null);
        if (r && r.pcm) {
          const raw = atob(r.pcm), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
          const x = PCX.up(new Int16Array(u.buffer, 0, Math.floor(u.length / 2)));
          const buf = p.ctx.createBuffer(1, x.length, 48000); buf.copyToChannel(x, 0);
          const s = p.ctx.createBufferSource(); s.buffer = buf; s.connect(p.ctx.destination);
          p.at = Math.max(p.at, p.ctx.currentTime); s.start(p.at); p.at += x.length / 48000;
        }
      } finally { p.busy = false; }
    },
    stopPump() {
      const p = this.pump; if (!p) return; this.pump = null;
      clearInterval(p.timer);
      try { p.stream.getTracks().forEach((t) => t.stop()); p.ctx.close(); } catch (e) { /* gone */ }
    },
    // ---- the sheet over the Connect page (connect.js opens it on a tap of the Phone call button)
    sheet() {
      const z = this.z, t = this.tile();
      if (!z || !t) return { title: `${ic("call")}Phone call`, body: `<p class="cn-facts">This device's BYTE node does not know the phone call way yet (update it).</p>` };
      const w = z.way, c = z.call || {}, on = !!w.allowed, run = PCX.running(z);
      const sw = `<div class="cn-sw-row s-${t.state}"><i class="cn-pdot"></i><span><b>Use phone calls for BYTE</b><small>${esc(t.line)}</small></span>${w.present ? Hub.sw("pc-sw", on, "Use phone calls for BYTE") : ""}</div>`;
      const facts = `<p class="cn-facts">A normal voice call to another BYTE device carries BYTE data as tones: slow (a few hundred bit/s), but it carries everything. It costs what a call costs; the phone company sees the call, never the content.</p>`;
      if (!w.present) return { title: `${ic("call")}Phone call`, body: sw + facts };
      let body = sw + facts;
      if (run) {
        body += `<div class="pc-call s-${t.state}"><i class="cn-pdot"></i><span><b>${esc(c.line || "In the call …")}</b><small>${esc(PCX.facts(c) || (c.role === "answerer" ? "Incoming call" : "Outgoing call"))}</small></span></div>
          <div class="cn-sheet-acts">${z.app_dials && c.state === "dialing" ? `<button class="chip on" data-pc-lineon="caller">${ic("call")} The call is up</button>` : ""}<button class="chip" data-pc-hangup>Hang up</button></div>`;
      } else if (on) {
        const picks = this.picks(), to = this.draft.to;
        const chips = picks.length ? picks.map((p) => `<button class="chip pc-pick ${p.id === to ? "on" : ""}" data-pc-pick="${esc(p.id)}" aria-pressed="${p.id === to}"><b>${esc(p.name)}</b><small>${esc(p.number || "no number yet")}</small></button>`).join("")
          : `<small class="pc-none">No contacts yet · type a number below</small>`;
        const sel = picks.find((p) => p.id === to);
        body += `<h4 class="cn-h4">Who to call</h4><div class="cn-bands pc-picks">${chips}</div>
          <label class="cn-field"><small>${sel ? `Number of ${esc(sel.name)}` : "Phone number"}</small><input type="tel" id="pc-number" value="${esc(this.draft.number || "")}" placeholder="+ country code and number" autocomplete="off" inputmode="tel" aria-label="Phone number"></label>
          <div class="cn-sheet-acts"><button class="chip on" data-pc-dial ${this.busy ? "disabled" : ""}>${ic("call")} ${this.busy ? "Calling …" : "Call to connect"}</button>
            ${sel && (this.draft.number || "").trim() && sel.number !== (this.draft.number || "").trim() ? `<button class="chip" data-pc-save>Save number</button>` : ""}
            ${z.app_dials ? `<button class="chip" data-pc-lineon="answer" title="The other side called this phone and you answered: start BYTE over the call">I answered a call</button>` : ""}</div>
          ${c.state === "ended" || c.state === "failed" ? `<p class="cn-facts">${esc(c.line || "")}</p>` : ""}`;
      }
      return { title: `${ic("call")}Phone call`, body };
    },
    bind() {
      const sw = $("#pc-sw"); if (sw) sw.onclick = () => PC.toggle();
      document.querySelectorAll("[data-pc-pick]").forEach((b) => (b.onclick = () => PC.pick(b.dataset.pcPick)));
      const nr = $("#pc-number"); if (nr) nr.oninput = () => { PC.draft.number = nr.value; const sv = $("[data-pc-save]"); if (!sv && PC.draft.to) draw(true); };
      const d = $("[data-pc-dial]"); if (d) d.onclick = () => PC.dial();
      const s = $("[data-pc-save]"); if (s) s.onclick = () => PC.saveNumber();
      const h = $("[data-pc-hangup]"); if (h) h.onclick = () => PC.hangup();
      document.querySelectorAll("[data-pc-lineon]").forEach((b) => (b.onclick = () => PC.lineOn(b.dataset.pcLineon)));
    },
  };
  window.PhoneCall = PC;
  window.addEventListener("DOMContentLoaded", () => {
    PC.load();
    setInterval(async () => {
      PC.tick++;
      const open = typeof CN !== "undefined" && CN.sheet && CN.sheet.kind === "call";
      const run = PCX.running(PC.z);
      if (S.page !== "home" && S.page !== "relay" && !run) return;   // Home or the tab Earn (its Phone call card)
      if (!(open || run || PC.tick % 3 === 0)) return;   // idle: every 9 s, open sheet or running call: every 3 s
      const before = JSON.stringify(PC.z);
      await PC.load();
      PC.report();
      // Android: the dialer placed the call; once Android says it is up, the audio starts by itself
      if (PC.waitSince && PC.z && PC.z.call && PC.z.call.state === "dialing" && window.BYTEHost && window.BYTEHost.phoneState) {
        let st = {}; try { st = JSON.parse(window.BYTEHost.phoneState() || "{}"); } catch (e) { st = {}; }
        if (st.state === "active") { PC.waitSince = 0; PC.lineOn("caller"); }
        else if (st.state === "idle" && Date.now() - PC.waitSince > 8000) { PC.waitSince = 0; PC.hangup(); }
      }
      if (run && PC.z && !PCX.running(PC.z)) PC.stopPump();   // the node ended the call: stop moving audio
      const typing = document.activeElement && document.activeElement.id === "pc-number";
      if (JSON.stringify(PC.z) !== before && !typing && (open || S.page === "home")) draw(true);
    }, 3000);
  });
}
