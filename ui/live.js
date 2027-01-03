// BYTE app · Live: every source of this device becomes a named live channel others fetch and pay for per byte
// (owner 14.12.2026 18:24; byte-mesh mesh/livestream.py, docs/LIVE.md). Sources today: Location (GPS), Battery, Motion
// (acceleration + rotation), Camera (pictures as a video stream) and, on a PC, the Screen. Every channel: one switch, who may
// watch (Anyone / Contacts only), one wage slider (0 Free · 100 % = 1:1 · up to 500 %). Location and Camera are «Contacts only»
// from the factory and ask once with a plain warning before they go on. Watching: pick a channel of another device, see the
// values or the picture live, the line (kbit/s, relays) and what it costs. Pictures adapt to the slowest viewer's line
// (`demand_kbit` from the node); a line too slow for pictures is said plainly, nothing crashes.
// Runs after app.js, hosting.js (uses $, ic, I, esc, fmt, fmtBytes, E, PAGES, AFTER, TITLES, NAV_SUB, S, draw, go, toast, meshRaw).
"use strict";

Object.assign(I, {
  lv_live: '<circle cx="12" cy="12" r="2.5"/><path d="M8.5 15.5a5 5 0 0 1 0-7"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M5.5 18.5a9 9 0 0 1 0-13"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  lv_pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/>',
  lv_battery: '<rect x="3.5" y="7.5" width="15" height="9" rx="2"/><path d="M20.5 10.5v3"/><path d="M6.5 10.5v3M9.5 10.5v3"/>',
  lv_motion: '<path d="M4 15.5c2.5 0 2.5-7 5-7s2.5 7 5 7 2.5-7 5-7"/><path d="M4 19.5h16"/>',
  lv_cam: '<rect x="3.5" y="6" width="12.5" height="12" rx="2.5"/><path d="m16 10.5 4.5-2.5v8l-4.5-2.5"/>',
  lv_screen: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 19.5h6M12 16v3.5"/>',
  lv_eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
});

const LIVE = {
  z: null, timer: 0, err: "", open: {}, pub: {}, cap: {}, consent: null, lastAt: 0,
  SOURCES: [
    { id: "gps", title: "Location", kind: "sensor", icon: "lv_pin", private: true, line: "Where this device is, live",
      warn: "Live location: whoever may watch sees where this device is, right now and as long as it is on. What is fetched once can be kept by the viewer. Only your contacts can watch unless you change «Who». Your choice, your responsibility." },
    { id: "battery", title: "Battery", kind: "sensor", icon: "lv_battery", line: "Level and charging" },
    { id: "motion", title: "Motion", kind: "sensor", icon: "lv_motion", line: "Acceleration and rotation" },
    { id: "camera", title: "Camera", kind: "video", icon: "lv_cam", private: true, line: "Pictures, as a live stream",
      warn: "Live camera: whoever may watch sees what this camera sees, as long as it is on. A viewer can keep the pictures. Only your contacts can watch unless you change «Who»." },
    { id: "screen", title: "Screen", kind: "video", icon: "lv_screen", private: true, pc: true, line: "This screen, as a live stream",
      warn: "Live screen: whoever may watch sees everything on this screen, as long as it is on. A viewer can keep the pictures. Only your contacts can watch unless you change «Who»." },
  ],
  WAGE_MAX: 500,
  src(id) { return this.SOURCES.find((s) => s.id === id); },
  sources() { const pc = Core.hostKind() !== "android"; return this.SOURCES.filter((s) => !s.pc || pc); },
  mine(id) { return ((this.z || {}).mine || []).find((c) => c.name === id) || null; },
  on(id) { const c = this.mine(id); return !!(c && c.on); },

  async load() {
    try {
      const r = await meshRaw("/live");
      if (r && Array.isArray(r.mine)) { this.z = r; this.err = ""; this.resume(); }
      else if (!r) this.err = "No node on this device";
    } catch (e) { this.err = "No node on this device"; }
    if (S.page === "live") draw(true);
    return this.z;
  },
  // after a restart of the app the node still says «on»: the capture starts again by itself
  resume() {
    for (const c of this.z.mine) if (c.on && this.src(c.name) && !this.cap[c.name]) this.capture(c.name);
  },
  async set(id, d) {
    try {
      const r = await meshRaw("/live/channel", Object.assign({ channel: id }, d));
      if (r && r.error) { toast(r.error); return null; }
      return r;
    } catch (e) { toast("No node on this device"); return null; }
  },
  async toggle(id) {
    const s = this.src(id);
    if (this.on(id)) { this.stop(id); await this.set(id, { on: false }); return this.load(); }
    if (s.private && !this.consentGiven(id)) { this.consent = id; draw(true); return; }
    const r = await this.set(id, { on: true, kind: s.kind, title: s.title });
    if (r) { this.open[id] = true; this.capture(id); }
    this.load();
  },
  consentGiven(id) { try { return !!JSON.parse(localStorage.getItem("byte.live.consent") || "{}")[id]; } catch (e) { return false; } },
  async agree(id) {
    try { const d = JSON.parse(localStorage.getItem("byte.live.consent") || "{}"); d[id] = Date.now(); localStorage.setItem("byte.live.consent", JSON.stringify(d)); } catch (e) { /* display only */ }
    this.consent = null;
    const s = this.src(id);
    const r = await this.set(id, { on: true, kind: s.kind, title: s.title });
    if (r) { this.open[id] = true; this.capture(id); }
    this.load();
  },
  async wage(id, w) { await this.set(id, { wage: Math.max(0, Math.min(this.WAGE_MAX, Math.round(+w || 0))) }); this.load(); },
  async who(id, who) { await this.set(id, { who }); this.load(); },
  async watch(a, on) {
    try {
      const r = await meshRaw("/live/watch", { node: a.node, channel: a.channel, on });
      if (r && r.error) toast(r.error);
    } catch (e) { toast("No node on this device"); }
    this.load();
  },
  async publish(id, data, blob) {
    try {
      const r = await meshRaw("/live/publish", Object.assign({ channel: id }, data === undefined ? {} : { data }, blob ? { blob } : {}));
      if (r && !r.error) { this.pub[id] = { viewers: r.viewers || 0, demand: r.demand_kbit || null, t: Date.now() }; return r; }
      if (r && /off/.test(r.error || "")) this.stop(id);   // switched off elsewhere (another window): the capture stops too
    } catch (e) { /* node away: the next value tries again */ }
    return null;
  },

  // ---- sources ---------------------------------------------------------------------------------------------------
  capture(id) {
    if (this.cap[id]) return;
    const h = { stop() {} };
    this.cap[id] = h;
    try {
      if (id === "gps") this.capGps(h);
      else if (id === "battery") this.capBattery(h);
      else if (id === "motion") this.capMotion(h);
      else if (id === "camera" || id === "screen") this.capVideo(h, id);
    } catch (e) { h.note = String(e.message || e); }
  },
  stop(id) { const h = this.cap[id]; if (h) { try { h.stop(); } catch (e) { /* already gone */ } delete this.cap[id]; } },
  capGps(h) {
    if (!navigator.geolocation) { h.note = "No location on this device"; return; }
    let last = 0;
    const id = navigator.geolocation.watchPosition((p) => {
      if (Date.now() - last < 2000) return; last = Date.now();
      const c = p.coords;
      h.note = "";
      LIVE.publish("gps", { lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6), acc: Math.round(c.accuracy || 0),
        alt: c.altitude == null ? null : Math.round(c.altitude), speed: c.speed == null ? null : +c.speed.toFixed(1) });
    }, (e) => { h.note = e.code === 1 ? "Location permission denied: allow it in the system settings" : "Location: " + (e.message || "not available"); if (S.page === "live") draw(true); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    h.stop = () => navigator.geolocation.clearWatch(id);
  },
  capBattery(h) {
    if (!navigator.getBattery) { h.note = "No battery reading in this browser"; return; }
    let b = null, t = 0;
    const send = () => { if (b) LIVE.publish("battery", { level: Math.round(b.level * 100), charging: !!b.charging }); };
    navigator.getBattery().then((x) => { b = x; send(); t = setInterval(send, 10000); b.onlevelchange = send; b.onchargingchange = send; }).catch(() => { h.note = "No battery reading here"; });
    h.stop = () => { clearInterval(t); if (b) { b.onlevelchange = null; b.onchargingchange = null; } };
  },
  capMotion(h) {
    let acc = [0, 0, 0], rot = [0, 0, 0], n = 0, seen = false;
    const on = (e) => {
      const a = e.accelerationIncludingGravity || e.acceleration || {}, r = e.rotationRate || {};
      acc = [acc[0] + (a.x || 0), acc[1] + (a.y || 0), acc[2] + (a.z || 0)];
      rot = [rot[0] + (r.alpha || 0), rot[1] + (r.beta || 0), rot[2] + (r.gamma || 0)];
      n++; seen = true;
    };
    const ask = window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === "function" ? DeviceMotionEvent.requestPermission().catch(() => "denied") : Promise.resolve("granted");
    ask.then((st) => { if (st === "granted") window.addEventListener("devicemotion", on); else h.note = "Motion permission denied"; });
    const t = setInterval(() => {
      if (!n) { if (!seen) h.note = "No motion sensor here"; return; }
      h.note = "";
      LIVE.publish("motion", { ax: +(acc[0] / n).toFixed(2), ay: +(acc[1] / n).toFixed(2), az: +(acc[2] / n).toFixed(2),
        rx: +(rot[0] / n).toFixed(1), ry: +(rot[1] / n).toFixed(1), rz: +(rot[2] / n).toFixed(1), n });
      acc = [0, 0, 0]; rot = [0, 0, 0]; n = 0;
    }, 1000);
    h.stop = () => { clearInterval(t); window.removeEventListener("devicemotion", on); };
  },
  // Camera / screen: pictures as JPEG, size and rate follow the slowest viewer's line (demand_kbit from the node) in steps.
  LADDER: [[160, 0.4, 1], [240, 0.45, 2], [320, 0.5, 2], [480, 0.55, 3], [640, 0.6, 4], [800, 0.65, 5]],
  capVideo(h, id) {
    const md = navigator.mediaDevices;
    if (!md || (id === "screen" ? !md.getDisplayMedia : !md.getUserMedia)) { h.note = id === "screen" ? "Screen capture is not available here" : "No camera access in this app"; return; }
    const video = document.createElement("video"); video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9px;top:-9px";
    document.body.appendChild(video);
    const canvas = document.createElement("canvas");
    let stream = null, timer = 0, step = 2, lastBytes = 0, busy = false;
    h.step = () => step; h.lastBytes = () => lastBytes;
    const frame = () => {
      if (busy || !stream || video.readyState < 2 || !video.videoWidth) return;
      const [w, q] = LIVE.LADDER[step];
      const ratio = video.videoHeight / video.videoWidth || 0.75;
      canvas.width = w; canvas.height = Math.round(w * ratio);
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", q);
      lastBytes = Math.round((url.length - 23) * 0.75);
      busy = true;
      LIVE.publish(id, { w: canvas.width, h: canvas.height, bytes: lastBytes, step }, url).then(() => { busy = false; adapt(); });
    };
    const adapt = () => {
      const p = LIVE.pub[id] || {}, fps = LIVE.LADDER[step][2], need = lastBytes * 8 * fps / 1000;   // kbit/s this step needs
      if (p.demand) {
        if (need > p.demand * 0.7 && step > 0) step--;
        else if (need < p.demand * 0.3 && step < LIVE.LADDER.length - 1 && lastBytes) step++;
      } else if (!p.viewers && step > 2) step = 2;   // nobody watching: a small picture is enough
      const want = 1000 / LIVE.LADDER[step][2];
      if (timer && h.gap !== want) { clearInterval(timer); timer = setInterval(frame, want); h.gap = want; }
    };
    const got = (st) => {
      stream = st; video.srcObject = st; video.play().catch(() => {});
      h.gap = 500; timer = setInterval(frame, 500); h.note = "";
      st.getVideoTracks().forEach((t) => (t.onended = () => { LIVE.stop(id); LIVE.set(id, { on: false }).then(() => LIVE.load()); }));
      if (S.page === "live") draw(true);
    };
    const fail = (e) => { h.note = (e && e.name === "NotAllowedError") ? (id === "screen" ? "Screen capture was not allowed" : "Camera permission denied: allow it in the system settings") : (id === "screen" ? "Screen" : "Camera") + ": " + ((e && e.message) || "not available"); if (S.page === "live") draw(true); };
    (id === "screen" ? md.getDisplayMedia({ video: { frameRate: 5 }, audio: false })
      : md.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 10 } }, audio: false })).then(got, fail);
    h.stop = () => { clearInterval(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); video.remove(); };
  },

  // ---- texts -----------------------------------------------------------------------------------------------------
  rateText(rate) { const r = Math.round(+rate || 0); return r <= 0 ? "free" : r === 100 ? "1 " + E.name + " per byte" : (r / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + E.name + " per byte"; },
  wageText(w) { return w === 0 ? "Free" : w === 100 ? "1:1" : w + " %"; },
  value(kind, ch, d) {
    if (d === null || d === undefined) return "";
    if (typeof d !== "object") return esc(String(d));
    if ("lat" in d) return `${(+d.lat).toFixed(5)}, ${(+d.lon).toFixed(5)}${d.acc ? ` · ±${d.acc} m` : ""}${d.speed ? ` · ${d.speed} m/s` : ""}`;
    if ("level" in d) return `${d.level} %${d.charging ? " · charging" : ""}`;
    if ("ax" in d) return `a ${d.ax} / ${d.ay} / ${d.az} m/s² · turn ${d.rx} / ${d.ry} / ${d.rz} °/s`;
    if ("w" in d && "bytes" in d) return `${d.w}×${d.h} · ${fmtBytes(d.bytes)} per picture`;
    return esc(Object.entries(d).slice(0, 6).map(([k, v]) => `${k} ${typeof v === "number" ? +v.toFixed(2) : v}`).join(" · "));
  },
  mineLine(s, c) {
    const h = this.cap[s.id] || {}, p = this.pub[s.id] || {};
    if (!c || !c.on) return s.line;
    if (h.note) return h.note;
    const v = Math.max(c.viewers || 0, p.viewers || 0);
    const parts = [v ? `${v} watching` : "Live, nobody watching yet", c.bytes_served ? `${fmtBytes(c.bytes_served)} fetched` : "", c.earned ? `earned ${fmtByte(c.earned)}` : ""];
    if (s.kind === "video" && h.step !== undefined) parts.push(`${LIVE.LADDER[h.step()][0]} px · ${LIVE.LADDER[h.step()][2]}/s${p.demand ? ` · viewer line ${Math.round(p.demand)} kbit/s` : ""}`);
    return parts.filter(Boolean).join(" · ");
  },
  rowMine(s) {
    const c = this.mine(s.id), on = !!(c && c.on), open = on && this.open[s.id];
    const addr = c && c.address ? c.address : `${(S.mesh || {}).name || "this device"}/${s.id}`;
    return `<div class="lv-src ${on ? "on" : ""}" data-lv-src="${s.id}">
      <div class="row lv-row"><div class="tile ${on ? "" : "quiet"}">${ic(s.icon)}</div><div class="t"><b>${s.title}</b><small>${esc(this.mineLine(s, c))}</small></div>
        ${on ? `<button class="round glassy small-round lv-more ${open ? "on" : ""}" data-lv-open="${s.id}" aria-label="Settings of ${s.title}">${ic("settings")}</button>` : ""}
        <button class="switch ${on ? "on" : ""}" data-lv-toggle="${s.id}" aria-label="${s.title} live"></button></div>
      ${open ? `<div class="lv-opts">
        <div class="lv-addr">${ic("lv_live")}<span>${esc(addr)}</span></div>
        <div class="chips lv-who"><span class="lv-lbl">Who</span><button class="chip ${c.who === "anyone" ? "on" : ""}" data-lv-who="${s.id}" data-who="anyone">Anyone</button><button class="chip ${c.who === "contacts" ? "on" : ""}" data-lv-who="${s.id}" data-who="contacts">Contacts only</button></div>
        <label class="lv-wage"><span class="lv-lbl">Price <b>${this.wageText(c.wage)}</b></span>
          <input type="range" data-lv-wage="${s.id}" min="0" max="${this.WAGE_MAX}" step="1" value="${c.wage}" aria-label="Price in percent of the bytes a viewer fetches">
          <div class="cn-marks" aria-hidden="true"><span>0<br>Free</span><span>100 %<br>1:1</span><span>${this.WAGE_MAX} %</span></div></label>
        <small class="lv-fine">Viewers pay the relays on the way plus this. ${this.rateText(c.rate)}.</small>
      </div>` : ""}
    </div>`;
  },
  rowWatch(a, w) {
    const k = a.kind === "video" ? "lv_cam" : a.channel === "gps" ? "lv_pin" : a.channel === "battery" ? "lv_battery" : a.channel === "motion" ? "lv_motion" : "lv_live";
    const on = !!(w && w.on);
    let body = "";
    if (on && w) {
      const st = w.state === "live" ? "" : w.state === "refused" ? (w.note || "Refused") : (w.note || "Waiting for a route…");
      if (w.kind === "video" && w.frame_b64) body += `<div class="lv-pic"><img data-keep src="data:image/jpeg;base64,${w.frame_b64}" alt="Live picture of ${esc(a.title)}"></div>`;
      if (w.kind !== "video" && w.last) body += `<div class="lv-val number">${this.value(w.kind, a.channel, w.last.data)}</div>`;
      const line = [w.relays === null || w.relays === undefined ? "" : `${w.relays} relay${w.relays === 1 ? "" : "s"}`, w.kbit ? `${w.kbit} kbit/s` : "", w.rtt_ms ? `${w.rtt_ms} ms` : "",
        w.kind === "video" && w.fps ? `${w.fps}/s` : "", w.bytes ? fmtBytes(w.bytes) : "", `paid ${(+w.cost || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} ${E.name}`].filter(Boolean).join(" · ");
      body += `<small class="lv-line ${w.slow ? "warn" : ""}">${esc(st || line)}</small>`;
      if (w.slow && !st) body += `<small class="lv-line warn">${esc(w.note)}</small>`;
    }
    return `<div class="lv-watch ${on ? "on" : ""}">
      <div class="row lv-row"><div class="tile ${on ? "" : "quiet"}">${ic(k)}</div><div class="t"><b>${esc(a.title)}</b><small>${esc(a.owner)} · ${this.rateText(a.rate)}${a.who === "contacts" ? " · contacts only" : ""}</small></div>
        <button class="switch ${on ? "on" : ""}" data-lv-watch="${esc(a.key)}" aria-label="Watch ${esc(a.title)} of ${esc(a.owner)}"></button></div>
      ${body}
    </div>`;
  },
  sheet() {
    const s = this.src(this.consent);
    return `<div class="lv-sheet" id="lv-sheet"><div class="glass card lv-consent" role="dialog" aria-label="Before ${s.title} goes live">
      <div class="row"><div class="tile">${ic(s.icon)}</div><div class="t"><b>Before ${s.title} goes live</b><small>Read once, then decide</small></div></div>
      <p>${esc(s.warn)}</p>
      <div class="lv-btns"><button class="chip" id="lv-no">Not now</button><button class="chip on" id="lv-yes">${ic("check")}Switch on</button></div>
    </div></div>`;
  },
  hostCard() {
    const z = this.z || {}, on = (z.mine || []).filter((c) => c.on).length, w = (z.watching || []).filter((x) => x.on).length, av = (z.available || []).length;
    const small = on ? `${on} live channel${on === 1 ? "" : "s"} of yours` : w ? `Watching ${w}` : av ? `${av} live channel${av === 1 ? "" : "s"} in your network` : "Publish sensors or camera, earn per viewer";   // Publish = into the network (byte-begriffe), never «Share» here
    return `<button class="glass card row lv-hostcard" data-push="live"><div class="tile">${ic("lv_live")}</div><div class="t"><b>Go live</b><small>${esc(small)}</small></div>${ic("arrow")}</button>`;
  },
  tick() {
    if (S.page !== "live") { clearInterval(this.timer); this.timer = 0; return; }
    this.load();
  },
};
window.LIVE = LIVE;

TITLES.live = "Live";
NAV_SUB.live = "hosting";   // Live opens from the Host tab (publishing things), not a tab of its own
PAGES.live = () => {
  const z = LIVE.z, me = (S.mesh || {}).name || "this device";
  const mine = LIVE.sources().map((s) => LIVE.rowMine(s)).join("");
  const avail = z ? z.available : [], watching = z ? z.watching : [];
  const rows = avail.map((a) => LIVE.rowWatch(a, watching.find((w) => w.key === a.key)));
  // channels watched whose owner is out of reach right now stay in the list
  for (const w of watching) if (w.on && !avail.find((a) => a.key === w.key)) rows.push(LIVE.rowWatch({ key: w.key, node: w.node, channel: w.channel, title: w.title || w.channel, owner: w.owner, rate: w.rate || 0, kind: w.kind, who: "anyone" }, w));
  return `<div class="lv">
  <div class="glass card lv-how"><div class="ho-steps"><div class="ho-step"><span class="round glassy">${ic("lv_live")}</span><b>Switch a source on</b></div><i>${ic("arrow")}</i><div class="ho-step"><span class="round glassy">${ic("lv_eye")}</span><b>Others watch it</b></div><i>${ic("arrow")}</i><div class="ho-step"><span class="round glassy">${ic("start")}</span><b>You earn per byte</b></div></div>
    <small>No platform, no ad deals, no follower count · viewers fetch, you are paid for every byte</small></div>
  <div class="glass card lv-mine"><h2>${ic("lv_live")} Live from ${esc(me)}</h2>${LIVE.err ? `<p class="lv-empty">${esc(LIVE.err)}</p>` : ""}${mine}</div>
  <div class="glass card lv-list"><h2>${ic("lv_eye")} Watch</h2>${rows.length ? rows.join("") : `<p class="lv-empty">${z ? "No live channel in your network yet. When a connected device goes live, it shows up here." : "Looking for the node…"}</p>`}</div>
  ${LIVE.consent ? LIVE.sheet() : ""}
  </div>`;
};
AFTER.live = () => {
  document.querySelectorAll("[data-lv-toggle]").forEach((b) => (b.onclick = () => LIVE.toggle(b.dataset.lvToggle)));
  document.querySelectorAll("[data-lv-open]").forEach((b) => (b.onclick = () => { LIVE.open[b.dataset.lvOpen] = !LIVE.open[b.dataset.lvOpen]; draw(true); }));
  document.querySelectorAll("[data-lv-who]").forEach((b) => (b.onclick = () => LIVE.who(b.dataset.lvWho, b.dataset.who)));
  document.querySelectorAll("[data-lv-wage]").forEach((i) => { i.oninput = () => { const l = i.closest(".lv-wage").querySelector("b"); if (l) l.textContent = LIVE.wageText(+i.value); }; i.onchange = () => LIVE.wage(i.dataset.lvWage, +i.value); });
  document.querySelectorAll("[data-lv-watch]").forEach((b) => (b.onclick = () => { const a = ((LIVE.z || {}).available || []).find((x) => x.key === b.dataset.lvWatch) || ((LIVE.z || {}).watching || []).find((x) => x.key === b.dataset.lvWatch); if (a) LIVE.watch(a, !b.classList.contains("on")); }));
  const no = $("#lv-no"), yes = $("#lv-yes");
  if (no) no.onclick = () => { LIVE.consent = null; draw(true); };
  if (yes) yes.onclick = () => LIVE.agree(LIVE.consent);
  if (!LIVE.timer) { LIVE.load(); LIVE.timer = setInterval(() => LIVE.tick(), 1000); }
};

// The Host tab gets the «Go live» card on top (publishing: a site, a live channel)
(() => {
  const h = PAGES.hosting;
  if (typeof h === "function") PAGES.hosting = () => h().replace('<div class="ho">', '<div class="ho">' + LIVE.hostCard());
  // after the app started: resume captures the node still lists as «on» (sensor channels survive an app restart);
  // the node may still be starting (an update restarts app and node): ask again until it answers
  const boot = () => LIVE.load().then(() => { if (!LIVE.z) setTimeout(boot, 8000); });
  setTimeout(boot, 4000);
})();
