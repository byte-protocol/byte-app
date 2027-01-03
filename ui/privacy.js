// BYTE app · Relays (privacy), Settings > Privacy. ONE setting for everything: chat, calls, browser, files, payments,
// internet (owner 11.12.2026 23:52-23:55, 12.12. 07:22 slider 0-5, 14.12.2026 18:19 default 3 = anonymous).
// Three plain choices with a colour, the recommended one marked: red 0 «Direct» (the other side sees your address),
// yellow 1-2 «Hidden» (a relay in between), green 3+ «Anonymous» (onion-encrypted); a slider 0-5 underneath for the exact
// number; speed, cost and the expert speed filter are folded away. The node does the choice (byte-mesh mesh/privacy.py,
// docs/PRIVACY.md): GET /privacy, POST /privacy {relays, min_mbit, max_mbit, prefer}.
// Default 3: an installation that never chose (nothing stored, nothing in the node config) runs with 3; who chose keeps it.
// Fewer relays reachable than set (a small offline network): never a silent block. The node says what IS possible
// (privacy.fallback "too_few", possible {relays, level}) and PV.ask shows ONE short sheet: «Continue with X relays» (the
// request goes once more with relays=X, the setting stays) or «Wait». Every connection and payment shows its level as
// a small coloured dot (PV.dot / PV.dotN / PV.dotOf) in the send sheet, under chat bubbles, in the browser line, on calls.
// 22.12.2026 (the owner, HARD): relays at random from the whole network, each device at most once per chain; the level and
// its colour come ONLY from the number of relays, the same for everyone; nothing about owners anywhere in the app.
"use strict";

const PV = {
  MAX: 5,          // 0-5 (owner 12.12. 07:22)
  DEFAULT: 3,      // owner 14.12. 18:19: anonymous from the factory (the node tells its own in GET /privacy `default`)
  ONLINE_MIN: 2,   // over the internet at least 2 relays, offline the slider as it is (byte-mesh privacy.ONLINE_MIN)
  // speed stops of the filter (Mbit/s); the last stop of the upper handle = open
  STOPS: [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000],
  z: null,
  busy: false,
  // owner 22.12.2026 17:49-17:59 (HARD): the level is ONLY the number of relays (0 red, 1-2 yellow, 3+ green), the same
  // for everyone; relays are drawn at random from the whole network, each device at most once per chain; the app knows
  // and shows nothing about owners (no «own device» level, no blue dot, no owner counts).
  LEVEL: {
    red: "Direct: peer sees your address",
    yellow: "Hidden from peer, relay knows both ends",
    green: "Anonymous (onion-encrypted)",
  },
  SHORT: { red: "Direct", yellow: "Hidden", green: "Anonymous" },
  RANDOM: "Relays are drawn at random from the whole network for every connection; each device at most once.",
  // the three choices of the card: colour, the number a tap sets, title, one plain sentence
  CHOICES: [
    ["red", 0, "Direct", "Fastest. The other side sees your address."],
    ["yellow", 1, "Hidden", "1–2 relays. The other side sees a relay, not you."],
    ["green", 3, "Anonymous", "3 or more relays, onion-encrypted. No single device knows both ends."],
  ],
  level(n) { return n <= 0 ? "red" : n < 3 ? "yellow" : "green"; },
  // the colour of a node level {color, relays?}: red/yellow/green as it says, anything else (an older node's «own») by the
  // number of relays, never by owner data
  colorOf(level, n) {
    const c = level && level.color;
    if (c === "red" || c === "yellow" || c === "green") return c;
    const k = n !== undefined && n !== null ? +n : level && level.relays !== undefined && level.relays !== null ? +level.relays : 0;
    return PV.level(k || 0);
  },
  dflt() { return PV.z && PV.z.default !== undefined && PV.z.default !== null ? +PV.z.default : PV.DEFAULT; },
  cfg() {
    const d = (PV.z && PV.z.settings) || S.settings.privacy || {};
    const n = d.relays === undefined || d.relays === null ? PV.dflt() : +d.relays;
    return { relays: Math.max(0, Math.min(PV.MAX, n)), min_mbit: +d.min_mbit || 0, max_mbit: d.max_mbit === undefined ? null : d.max_mbit, prefer: d.prefer || "fast" };
  },
  // ---- the small coloured dot every connection and payment shows ----
  dot(color, title) { const t = esc(title || PV.LEVEL[color] || ""); return `<i class="pv-dot pv-${color}" role="img" title="${t}" aria-label="${t}"></i>`; },
  dotN(n, extra) { const lv = PV.level(+n || 0); return PV.dot(lv, `${+n || 0} relay${+n === 1 ? "" : "s"} · ${PV.SHORT[lv]}${extra ? " · " + extra : ""}`); },
  // from the node's `privacy` of a route or a chat/pay result: the number of relays used, or the level's colour
  dotOf(pv) {
    if (!pv) return "";
    const used = pv.used !== undefined && pv.used !== null ? +pv.used : pv.level && pv.level.relays !== undefined && pv.level.relays !== null ? +pv.level.relays : null;
    if (used !== null) return PV.dotN(used);
    return pv.level ? PV.dot(PV.colorOf(pv.level), PV.SHORT[PV.colorOf(pv.level)]) : "";
  },
  stopOf(v, open) { if (v === null || v === undefined) return open ? PV.STOPS.length : 0; let i = 0; PV.STOPS.forEach((s, k) => { if (s <= v) i = k; }); return i; },
  mbitText: (v) => (v === null ? "open" : v >= 1000 ? (v / 1000) + " Gbit/s" : v + " Mbit/s"),
  // relays (from the node's preview) whose measured speed is inside the filter
  matching(c) {
    const sp = (PV.z && PV.z.preview && PV.z.preview.speeds) || [];
    const all = (PV.z && PV.z.preview && PV.z.preview.eligible_all);
    if (!PV.z) return null;
    const known = sp.filter((v) => v >= c.min_mbit && (c.max_mbit === null || v <= c.max_mbit)).length;
    const unknown = c.min_mbit > 0 ? 0 : Math.max(0, (all === undefined ? sp.length : all) - sp.length);
    return known + unknown;
  },
  ms: (v) => (v === null || v === undefined ? "–" : v < 1000 ? Math.round(v) + " ms" : (v / 1000).toFixed(1) + " s"),
  fee(n) {
    const p = PV.z && PV.z.preview;
    const rate = p ? p.relay_rate : 100;
    if (!n) return "No relay fee.";
    if (!rate) return `${n} relay${n > 1 ? "s" : ""}, all free right now.`;
    const each = typeof PRICE !== "undefined" ? PRICE.wageLabel(rate) : "1:1";
    // money in byte units like every amount (0.65; it read «7,575 BYTE» next to «2.5 kB» of data, task 4c8f, P18): the rate is
    // units per byte, a chat message of 2,500 bytes costs n relays x rate x 2,500 units, a payment about 1 B per relay
    const amt = (u) => (typeof fmtShort === "function" ? fmtShort(u) : `${u / 100} B`);
    const chat = amt(Math.round(n * rate * 2500));
    return `You pay each relay its fee on top (typically ${each}, i.e. ${amt(rate)} for every byte of data). A chat message (about 2.5 kB of data) costs about ${chat} more. A payment: about ${amt(100 * n)} for ${n} relay${n === 1 ? "" : "s"}.`;
  },
  speed(n) {
    const p = PV.z && PV.z.preview;
    const per = p ? p.per_relay_ms : 40;
    const st = p && p.steps && p.steps[n];
    const meas = st && st.measured_ms !== null && st.measured_ms !== undefined ? ` · measured ${PV.ms(st.measured_ms)} (${st.measured_n}×)` : "";
    return n ? `Every relay makes it slower: about +${PV.ms(per)} each, +${PV.ms(n * per)} in total${meas}.` : `Fastest: straight to the other device${meas}.`;
  },
  // the row of a choice: on = this is the current level
  choice([color, n, title, text], lv, rec) {
    return `<button class="pv-choice pv-${color} ${lv === color ? "on" : ""}" data-pv-set="${n}" role="radio" aria-checked="${lv === color}" aria-label="${title}: ${esc(text)}">
      ${PV.dot(color, title)}<span class="t"><b>${title}${rec ? `<em class="pv-rec">${ic("check", "i")}Recommended</em>` : ""}</b><small>${esc(text)}</small></span></button>`;
  },
  html() {
    const c = PV.cfg(), n = c.relays, lv = PV.level(n), dflt = PV.dflt();
    const lo = PV.stopOf(c.min_mbit, false), hi = PV.stopOf(c.max_mbit, true), top = PV.STOPS.length;
    const m = PV.matching(c);
    const few = m !== null && n > 0 && m < n;
    const seen = ((PV.z && PV.z.seen) || []).slice(-3).reverse();
    const pct = (i) => (i / top) * 100;
    return `<div class="glass card hub-card pv-card pv-${lv}" id="pv-card">
      <div class="pv-top"><div class="tile quiet">${ic("shield")}</div><div class="t"><h2>Relays</h2><p class="pv-what">Devices your data hops through · one setting for everything</p></div></div>
      <div class="pv-choices" role="radiogroup" aria-label="Relays">${PV.CHOICES.map((ch) => PV.choice(ch, lv, ch[1] === dflt)).join("")}</div>
      <div class="pv-head"><span class="pv-num" id="pv-num">${n}</span><span class="pv-unit">${n === 1 ? "relay" : "relays"}</span></div>
      <input type="range" class="pv-slider" id="pv-slider" min="0" max="${PV.MAX}" step="1" value="${n}" style="--p:${(n / PV.MAX) * 100}%" aria-label="Number of relays" aria-valuetext="${n} relays, ${PV.LEVEL[lv]}">
      <div class="pv-scale pv-pos"><span class="pv-r" style="left:0">0</span><span class="pv-y" style="left:${100 / PV.MAX}%">1</span><span class="pv-y" style="left:${200 / PV.MAX}%">2</span><span class="pv-g pv-mark" style="left:${(dflt * 100) / PV.MAX}%" id="pv-mark">${dflt}<small>${ic("check", "i")}</small></span><span style="left:100%">${PV.MAX}</span></div>
      <div class="pv-line pv-note"><small>${few ? `<b class="pv-warn">Right now only ${m} relay${m === 1 ? " is" : "s are"} in reach</b> · a connection asks you first` : `For chat, calls, browser, files, payments and internet · drawn at random, each device once`}</small></div>
      <details class="pv-more"><summary>${ic("clock", "i")}Speed and cost</summary>
        <div class="pv-line"><b>Speed</b><small id="pv-speed">${PV.speed(n)}</small></div>
        <div class="pv-line"><b>Cost</b><small id="pv-fee">${PV.fee(n)}</small></div>
        ${n === 0 ? `<div class="pv-line"><small>If a direct connection is not possible (NAT, out of range), BYTE uses one relay and shows yellow.</small></div>` : ""}
      </details>
    </div>
    <details class="glass card hub-card pv-card pv-more pv-expert" id="pv-filter"><summary>${ic("settings", "i")}Expert: relay speed filter</summary>
      <div class="pv-line"><small>Only relays with a measured speed in this range are used. Fast relays may cost more, so the upper end is open by default.</small></div>
      <div class="pv-range" style="--lo:${pct(lo)}%;--hi:${pct(hi)}%">
        <input type="range" id="pv-lo" min="0" max="${top}" step="1" value="${lo}" aria-label="Lowest relay speed" aria-valuetext="${PV.mbitText(PV.STOPS[lo])}">
        <input type="range" id="pv-hi" min="0" max="${top}" step="1" value="${hi}" aria-label="Highest relay speed" aria-valuetext="${hi >= top ? "open" : PV.mbitText(PV.STOPS[hi])}">
      </div>
      <div class="pv-scale"><span id="pv-lo-t">from ${PV.mbitText(PV.STOPS[lo])}</span><span id="pv-hi-t">${hi >= top ? "" : "up to "}${hi >= top ? "no upper limit" : PV.mbitText(PV.STOPS[hi])}</span></div>
      <div class="pv-line"><b id="pv-match" class="${few ? "pv-warn" : ""}">${m === null ? "No node running: the count shows when it runs." : `${m} relay${m === 1 ? "" : "s"} available right now.`}</b>
        ${few ? `<small class="pv-warn">Not enough for ${n} relays: a connection asks you to continue with ${m} or wait. Lower the number of relays or widen the filter to avoid the question.</small>` : ""}</div>
      <div class="row"><div class="t"><b>Prefer</b><small>Weighs the random choice a little</small></div><div class="chips">${[["fast", "Fast"], ["cheap", "Cheap"]].map(([k, t]) => `<button class="chip ${c.prefer === k ? "on" : ""}" data-pv-prefer="${k}">${t}</button>`).join("")}</div></div>
    </details>
    ${seen.length && (typeof Hub === "undefined" || Hub.expert()) ? `<div class="glass card hub-card pv-card"><h2>What others saw of incoming connections</h2>${seen.map((e) => `<div class="pv-line"><small>${esc(e.what || "")} from <b>${esc(e.sender_name || "unknown")}</b>: seen as ${e.direct ? "the sender itself" : `relay <b>${esc(e.hop_name)}</b>`}${e.ip ? ` · address ${esc(e.ip)}` : ""} · ${esc(e.kind || "")}</small></div>`).join("")}</div>` : ""}`;
  },
  async load() {
    if (typeof meshRaw !== "function") return;
    try { const z = await meshRaw("/privacy"); if (z && z.settings) { PV.z = z; PV.redraw(); } } catch (e) { /* no node */ }
  },
  async save(d) {
    S.settings.privacy = Object.assign(PV.cfg(), d); save();
    if (typeof meshRaw !== "function") return PV.redraw();
    try { const z = await meshRaw("/privacy", d); if (z && z.settings) PV.z = z; else if (PV.z) PV.z.settings = S.settings.privacy; } catch (e) { /* kept locally */ }
    PV.redraw();
  },
  redraw() {
    const w = $("#pv-wrap"); if (!w || PV.busy) return;
    const open = [...w.querySelectorAll("details")].map((d) => d.open);
    w.innerHTML = PV.html();
    [...w.querySelectorAll("details")].forEach((d, i) => { if (open[i]) d.open = true; });
    PV.bind();
  },
  // live while dragging: number, colour, texts, the choice rows
  live(n) {
    const lv = PV.level(n), card = $("#pv-card"), s = $("#pv-slider");
    $("#pv-num").textContent = n; $("#pv-num").nextElementSibling.textContent = n === 1 ? "relay" : "relays";
    card.className = card.className.replace(/pv-(red|yellow|green)/g, "") + " pv-" + lv;
    const b = $("#pv-badge"); if (b) { b.className = "pv-badge pv-" + lv; b.innerHTML = `<i></i>${PV.LEVEL[lv]}`; }
    if (s) { s.value = n; s.style.setProperty("--p", (n / PV.MAX) * 100 + "%"); s.setAttribute("aria-valuetext", `${n} relays, ${PV.LEVEL[lv]}`); }
    document.querySelectorAll(".pv-choice").forEach((x) => { const on = x.classList.contains("pv-" + lv); x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
    const sp = $("#pv-speed"), fe = $("#pv-fee"); if (sp) sp.textContent = PV.speed(n); if (fe) fe.textContent = PV.fee(n);
  },
  bind() {
    const s = $("#pv-slider");
    if (s) {
      s.oninput = () => { PV.live(+s.value); PV.busy = true; };
      s.onchange = () => { PV.busy = false; PV.save({ relays: +s.value }); };
    }
    document.querySelectorAll("[data-pv-set]").forEach((b) => (b.onclick = () => { const n = +b.dataset.pvSet; PV.live(n); PV.busy = false; PV.save({ relays: n }); }));
    const lo = $("#pv-lo"), hi = $("#pv-hi"), top = PV.STOPS.length;
    if (lo && hi) {
      const show = () => {
        if (+lo.value > +hi.value) { if (document.activeElement === lo) hi.value = lo.value; else lo.value = hi.value; }
        lo.parentNode.style.setProperty("--lo", (+lo.value / top) * 100 + "%"); lo.parentNode.style.setProperty("--hi", (+hi.value / top) * 100 + "%");
        $("#pv-lo-t").textContent = "from " + PV.mbitText(PV.STOPS[Math.min(+lo.value, top - 1)]);
        $("#pv-hi-t").textContent = (+hi.value >= top ? "no upper limit" : "up to " + PV.mbitText(PV.STOPS[+hi.value]));
        PV.busy = true;
      };
      const done = () => { PV.busy = false; PV.save({ min_mbit: PV.STOPS[Math.min(+lo.value, top - 1)], max_mbit: +hi.value >= top ? null : PV.STOPS[+hi.value] }); };
      lo.oninput = show; hi.oninput = show; lo.onchange = done; hi.onchange = done;
    }
    document.querySelectorAll("[data-pv-prefer]").forEach((b) => (b.onclick = () => PV.save({ prefer: b.dataset.pvPrefer })));
  },

  // ---- Fewer relays reachable than set: ONE short sheet, the user decides (owner 14.12. 18:19) ----
  // pv = the node's `privacy` of a failed route/chat/pay: {fallback: "too_few", options: [{relays, level}, ...] best
  // first, possible (= the best), short, set}. EVERY reachable number is its own choice with its colour («2 relays»,
  // «1 relay», «Direct»), then «Wait». Resolves with the number to continue with, or null for «Wait». One sheet at a time.
  options(pv) {
    const list = pv && Array.isArray(pv.options) && pv.options.length ? pv.options : pv && pv.possible ? [pv.possible] : [];
    return list.map((o) => ({ relays: +o.relays, color: PV.colorOf(o.level, +o.relays) }));
  },
  optLabel(o) { return o.relays ? `${o.relays} relay${o.relays === 1 ? "" : "s"} · ${PV.SHORT[o.color]}` : "Direct · no relay"; },
  ask(pv, what) {
    return new Promise((done) => {
      const old = $("#pv-sheet"); if (old) old.remove();
      const opts = PV.options(pv), set = pv && pv.set !== undefined ? pv.set : PV.cfg().relays;
      const best = opts[0] || null, color = best ? best.color : "red";   // colour = the number of relays, nothing else
      const text = (pv && pv.short) || (best ? `Only ${best.relays} of ${set} relays reachable right now.` : "No route right now.");
      // why (node 0.103; since 0.128 every relaying device counts): the network has fewer relaying devices than relays set, not a bad moment
      const why = (pv && pv.why) ? `<small class="pv-why">${esc(pv.why)}</small>` : "";
      const el = document.createElement("div"); el.id = "pv-sheet"; el.className = "pv-sheet";
      el.innerHTML = `<div class="glass card pv-ask" role="dialog" aria-label="Relays">
        <div class="pv-ask-head">${PV.dot(color)}<div class="t"><b>${esc(text)}</b>${why}<small>${what ? esc(what) + " · " : ""}${opts.length ? (what === "Page" ? "Fewer relays = less anonymous, for this page and the links you follow from it. Your setting stays." : "Fewer relays = less anonymous, only for this one. Your setting stays.") : "Nothing reaches this device right now: wait."}</small></div></div>
        <div class="pv-ask-acts pv-ask-list">${opts.map((o, i) => `<button class="chip ${i === 0 ? "on" : ""}" data-pv-go="${o.relays}" ${i === 0 ? 'id="pv-go"' : ""}>${PV.dot(o.color)}${o.relays ? `Use ${o.relays} relay${o.relays === 1 ? "" : "s"} now` : "Go direct now"}</button>`).join("")}<button class="chip" id="pv-wait">${ic("clock", "i")}Wait</button></div></div>`;
      const end = (v) => { el.remove(); document.removeEventListener("keydown", esc_, true); done(v); };
      const esc_ = (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } };
      el.onclick = (e) => { if (e.target === el) end(null); };
      document.body.appendChild(el);
      el.querySelectorAll("[data-pv-go]").forEach((b) => (b.onclick = () => end(+b.dataset.pvGo)));
      $("#pv-wait").onclick = () => end(null);
      document.addEventListener("keydown", esc_, true);
    });
  },
  tooFew(pv) { return !!(pv && pv.fallback === "too_few"); },
  // «Only 2 of 3 relays reachable» in the words of someone who never heard of relays (owner 1.1.2027 15:00, task c716: the PC
  // counted 8 devices in BYTE and the send sheet said «only 2 relays»). The number is not a count of devices: it is the
  // longest chain of relaying devices (each one verified, each one linked to the next) that reaches the recipient right now;
  // `eligible` = how many devices could relay at all. Returns { title, why } for the send sheet.
  fewText(pv, who) {
    const opts = PV.options(pv), n = opts.length ? opts[0].relays : 0, set = pv && pv.set !== undefined ? +pv.set : 3;
    const name = who || "the recipient", el = pv && +pv.eligible > 0 ? +pv.eligible : 0;
    const rel = (k) => `${k} relay${k === 1 ? "" : "s"}`;
    if (!opts.length) return { title: `No way to ${name} right now`, why: `Nothing is sent until ${name} is in reach.` };
    const title = n ? `${n} of ${set} relays possible right now` : `No relay possible right now, only direct`;
    const can = el ? `${el} device${el === 1 ? " is" : "s are"} able to relay, but only ${n} of them are linked one after the other up to ${name}`
      : `only ${n} relaying device${n === 1 ? " is" : "s are"} linked one after the other up to ${name}`;
    return { title, why: `Relays are devices your payment hides behind, one after the other (you set ${rel(set)}). Right now ${can}. Fewer relays = less hidden, only for this payment.` };
  },
};
window.PV = PV;

if (typeof Hub !== "undefined") {
  Hub.add("privacy", 1, () => `<div id="pv-wrap">${PV.html()}</div>`, () => { PV.bind(); PV.load(); });
  // the overview line of the Privacy group names the relays first: the node's real value, «…» until it answered (the
  // laptop runs 0 relays, the line said «Anonymous · 3 relays (recommended)» from the default before the load; task 909d, G2)
  const g = typeof hubGroup === "function" && hubGroup("privacy");
  if (g) { const old = g[3]; g[3] = () => {
    if (!PV.z && S.mesh) { PV.load(); return "Relays · …"; }   // a node runs but has not answered yet: no made-up number
    const n = PV.cfg().relays, lv = PV.level(n);
    return `${PV.SHORT[lv]} · ${n} relay${n === 1 ? "" : "s"}${n === PV.dflt() ? " (recommended)" : ""}` + (S.settings.anonymous ? " · Anonymous mode on" : "");
  }; g.old = old; }
  // the answer of the node arrived while the overview is open: the line follows
  const redrawOld = PV.redraw;
  PV.redraw = function () { redrawOld.apply(this, arguments); if (S.page === "settings" && typeof draw === "function") draw(true); };
}
