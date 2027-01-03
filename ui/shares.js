// BYTE app · Shares: the node's content store behind Publish (web sites, ui/hosting.js) and the detail page of one
// publication (a hit in Browse, finder.js): play, get, share with a person, republish, report. Everything goes through
// the mesh node (/mesh/shares/..., docs/SHARES.md in byte-mesh). The older pages «Published» (list) and «Publish on BYTE»
// (files with a price to view, private link) left the bundle with task 909d (23.12.2026): the maintainer chose Hosting
// (a web site under a name) instead of file publishing (11.12.2026 20:21), and no entry led to them any more.
// Runs after app.js (uses $, ic, esc, I, PAGES, AFTER, S, TITLES, go, draw, toast, meshRaw).
"use strict";

// The words live here and nowhere else (the owner's decision 10.12. 21:51: «Publish» = put own content into the BYTE network, «Republish» = keep a copy of what somebody else published, «Share» = send content to a person, «Relay» = carry network traffic as a node).
const SHW = {
  unlock: "Unlock", unit: "BYTE", share: "Publish", shares: "Published", forward: "Share", forwarded: "Shared", report: "Report", save: "Republish", download: "Download",
};

Object.assign(I, {
  sh_shares: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M12 8.5v7M8.5 12h7"/>',
  sh_audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  sh_video: '<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>',
  sh_file: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14 3.5V8h4"/>',
  sh_text: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M9 12h6M9 15.5h6M9 9h2"/>',
  sh_folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  sh_play: '<path d="M8 5.5v13l11-6.5z"/>',
  sh_forward: '<path d="M14 5l6 6-6 6"/><path d="M20 11H9a5 5 0 0 0-5 5v2"/>',
  sh_flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>',
  sh_down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  sh_link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  sh_users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5"/><path d="M16.5 5.6a3.2 3.2 0 0 1 0 5.8M18 14.7c1.8.7 3 2.4 3.3 5.3"/>',
  sh_trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  sh_lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  sh_pause: '<path d="M8 5v14M16 5v14"/>',
});

const SH = {
  data: null, cur: null, fileIdx: 0, busy: "", media: null, sheet: "", reportReason: "",
  timer: null, PART: 768 * 1024, PIECE: 1024 * 1024,
  kindIcon: (k) => ({ audio: "sh_audio", video: "sh_video", image: "image", text: "sh_text" }[k] || "sh_file"),
  size(n) { return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + " kB" : n < 1073741824 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB" : (n / 1073741824).toFixed(1) + " GB"; },
  // an older publication may carry a price to view (units, 1 BYTE = 100): shown as it is, new sites have none
  fmtPrice: (u) => fmtAmount(u),
  tag: (v) => (v.price ? `<span class="sh-price${v.locked ? "" : " open"}" title="Price to view">${v.locked ? ic("sh_lock") : ic("check")}${SH.fmtPrice(v.price)} ${SHW.unit}</span>` : ""),
  visIcon: (v) => ({ paid: "sh_lock", public: "mesh", contacts: "sh_users", private: "sh_link" }[v] || "mesh"),
  visName: (v) => ({ paid: "Price to view", public: "Public", contacts: "Contacts only", private: "Private link" }[v] || v),
  visText: (v) => ({ public: "Everyone in the network can find it", contacts: "Sealed; only people you share it with can open it", private: "Sealed; only someone with the link can open it" }[v] || ""),
  async api(path, data) {
    const r = await meshRaw("/shares" + path, data);
    if (r && r.error) throw new Error(r.error);
    return r;
  },
  async load() {
    try { SH.data = (await SH.api("")) || SH.data || { mine: [], saved: [], feed: [], inbox: [], offline: true }; } catch (e) { SH.data = SH.data || { mine: [], saved: [], feed: [], inbox: [], offline: true }; }
    if (SH.cur) { try { SH.cur = await SH.api("/" + SH.cur.id); } catch (e) { /* keep */ } }
    SH.poll();
  },
  // a soft redraw leaves alone blocks that hold the focus (the button that was just tapped): let go of it first
  redraw(force) { const a = document.activeElement; if (a && a !== document.body && a.blur && (force || !/^(INPUT|TEXTAREA)$/.test(a.tagName))) a.blur(); draw(true); },
  all() { const d = SH.data || {}; return [].concat(d.mine || [], d.saved || [], d.feed || []); },
  // keep refreshing while something downloads
  poll() {
    clearTimeout(SH.timer);
    const busy = SH.all().some((v) => v.downloading && !v.complete) || (SH.cur && SH.cur.downloading && !SH.cur.complete);
    if (busy && S.page === "sharedetail") SH.timer = setTimeout(async () => { await SH.load(); if (S.page === "sharedetail") SH.redraw(); }, 1500);
  },
  icon(v, cls = "") {
    if (v.icon) {
      const mime = v.icon.startsWith("iVBOR") ? "image/png" : "image/webp";
      return `<div class="tile sh-icon ${cls}"><img src="data:${mime};base64,${v.icon}" alt="" width="32" height="32"></div>`;
    }
    const k = (v.files && v.files[0]) ? v.files[0].kind : "file";
    return `<div class="tile sh-icon ${cls}" data-letter="1">${ic(SH.kindIcon(k))}</div>`;
  },
  hint(t) { return `<div class="empty">${t}</div>`; },
  // ---- player: native streaming where the node is reachable, otherwise piece by piece through the app
  async readPiece(id, fi, a, b) {
    const r = await SH.api("/read", { id, file: fi, start: a, end: b });
    const bin = atob(r.data); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  },
  async fileBlob(v, f, onProgress) {
    const parts = [];
    for (let a = 0; a < f.size; a += SH.PIECE) {
      parts.push(await SH.readPiece(v.id, f.i, a, Math.min(f.size, a + SH.PIECE)));
      if (onProgress) onProgress(Math.min(1, (a + SH.PIECE) / f.size));
    }
    return new Blob(parts, { type: f.mime || "application/octet-stream" });
  },
  async play(id, fi) {
    const v = SH.cur; if (!v || v.id !== id) return;
    const f = v.files[fi]; const box = $("#sh-player"); if (!f || !box) return;
    SH.fileIdx = fi; SH.stopMedia();
    const prog = (p) => { const b = $("#sh-prog"); if (b) b.style.width = Math.round(p * 100) + "%"; };
    box.innerHTML = `<div class="sh-loading"><div class="sh-bar"><i id="sh-prog"></i></div><small>Getting ${esc(f.name)} …</small></div>`;
    try {
      if (f.kind === "audio" && window.MediaSource && MediaSource.isTypeSupported(f.mime || "audio/mpeg") && /mpeg/.test(f.mime)) {
        // MP3 can be played while it arrives: the first piece starts the sound
        const ms = new MediaSource(); const a = document.createElement("audio"); a.controls = true; a.preload = "auto";
        a.src = URL.createObjectURL(ms); box.innerHTML = ""; box.appendChild(a); SH.media = a; a.dataset.share = id;
        await new Promise((ok) => ms.addEventListener("sourceopen", ok, { once: true }));
        const sb = ms.addSourceBuffer(f.mime);
        let started = false;
        for (let o = 0; o < f.size; o += SH.PIECE) {
          const u = await SH.readPiece(id, fi, o, Math.min(f.size, o + SH.PIECE));
          if (SH.media !== a) return;
          await new Promise((ok, no) => { sb.addEventListener("updateend", ok, { once: true }); sb.addEventListener("error", no, { once: true }); sb.appendBuffer(u); });
          if (!started) { started = true; a.play().catch(() => {}); }
        }
        if (ms.readyState === "open") ms.endOfStream();
        return;
      }
      const blob = await SH.fileBlob(v, f, prog);
      const url = URL.createObjectURL(blob); SH.url = url;
      if (f.kind === "audio" || f.kind === "video") {
        const e = document.createElement(f.kind); e.controls = true; e.playsInline = true; e.src = url; box.innerHTML = ""; box.appendChild(e); SH.media = e; e.dataset.share = id;
        e.play().catch(() => {});
      } else if (f.kind === "image") { box.innerHTML = `<img class="sh-image" alt="">`; box.firstChild.src = url; }
      else if (f.kind === "text" && f.size < 400000) { const t = await blob.text(); box.innerHTML = `<pre class="sh-text"></pre>`; box.firstChild.textContent = t; }
      else box.innerHTML = `<div class="empty">No preview for this kind of file.<small>Use ${SHW.download.toLowerCase()} to open it with another app.</small></div>`;
    } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message || "Could not load")}<small>Nobody in reach has it right now.</small></div>`; }
  },
  stopMedia() { if (SH.media) { try { SH.media.pause(); } catch (e) { /* gone */ } } SH.media = null; if (SH.url) { URL.revokeObjectURL(SH.url); SH.url = null; } },
  async toDevice(v, f) {
    toast(`${SHW.download}: ${f.name} …`);
    try {
      const blob = await SH.fileBlob(v, f);
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = f.name.split("/").pop(); document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    } catch (e) { toast(errText(e, "Download failed")); }
  },
  // ---- helpers of Publish (ui/hosting.js, ui/programs.js upload through SH.api)
  async makeIcon(file) {
    const img = await createImageBitmap(file); const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d"); const s = Math.min(img.width, img.height);
    x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 32, 32);
    const blob = (t, q) => new Promise((ok) => c.toBlob(ok, t, q));
    for (const [t, q] of [["image/png"], ["image/webp", .8], ["image/webp", .6], ["image/webp", .4], ["image/webp", .2]]) {
      const b = await blob(t, q); if (b && b.size <= 1000 && b.type === t) return new Uint8Array(await b.arrayBuffer());
    }
    return null;
  },
  b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); },
  fileB64(blob) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); }); },
  recipients() {
    const t = (S.mesh && S.mesh.targets && S.mesh.targets.recipients) || [];
    return t.map((x) => ({ node: x.node, name: x.name }));
  },
  async forward(to) {
    const v = SH.cur; if (!v) return;
    try { await SH.api("/forward", { id: v.id, to }); toast(`${SHW.forwarded}`); SH.sheet = ""; await SH.load(); SH.redraw(); }
    catch (e) { toast(errText(e, "Could not share")); }
  },
  async report() {
    const v = SH.cur; if (!v) return;
    try { await SH.api("/report", { id: v.id, reason: SH.reportReason || "other" }); toast("Reported and hidden on this device"); SH.sheet = ""; SH.cur = null; await SH.load(); go("mesh", { noHistory: true }); }
    catch (e) { toast(errText(e, "Could not report")); }
  },
  async open(id) {
    try { SH.cur = await SH.api("/" + id); } catch (e) { return toast(errText(e, "That did not work")); }
    SH.fileIdx = 0; SH.sheet = ""; SH.stopMedia(); go("sharedetail");
  },
};

// The page title of a publication is its title (no navigation button of its own)
Object.assign(TITLES, { sharedetail: "" });
{ const h = header; header = function () { h(); if (S.page === "sharedetail") { const t = $("#header h1"); if (t) t.textContent = SH.cur ? SH.cur.title : ""; } }; }

PAGES.sharedetail = () => {
  const v = SH.cur;
  if (!v) return `<div class="glass card">${SH.hint("This is not available.")}</div>`;
  const mine = v.state === "own", kept = v.state === "own" || v.state === "saved";
  const f = (v.files || [])[SH.fileIdx];
  const pct = v.total ? Math.round(100 * v.have / v.total) : 0;
  const act = (id, icon, label, on = true) => `<div class="action ${on ? "" : "off"}"><button class="round ${id === "sh-save" ? "" : "glassy"}" id="${id}" aria-label="${label}">${ic(icon)}</button>${label}</div>`;
  return `<div class="glass card sh-head">${SH.icon(v, "big")}<div class="t"><b>${esc(v.title || "Untitled")}</b><small>${esc(v.text || "")}</small>
    <div class="sh-chips"><span class="state valid">${ic(SH.visIcon(v.vis))}${SH.visName(v.vis)}</span><span class="state not">${SH.size(v.size || 0)}</span>${v.price ? `<span class="state ${v.locked ? "cheque" : "valid"}">${ic(v.locked ? "sh_lock" : "check")}${SH.fmtPrice(v.price)} ${SHW.unit}${mine ? " to view" : v.locked ? "" : " · unlocked"}</span>` : ""}${kept && v.complete ? `<span class="state valid">${ic("check")}on this device</span>` : v.downloading ? `<span class="state cheque">${ic("load")}loading ${pct} %</span>` : ""}</div></div></div>
  ${v.locked && !mine ? `<div class="glass card sh-lockedcard"><div class="sh-lockrow">${ic("sh_lock")}<div><b>This costs ${SH.fmtPrice(v.price)} ${SHW.unit} to view</b><small>You pay the publisher once; afterwards it is yours to open on this profile for good. ${SHW.save} keeps the locked copy so others can get it from you; you cannot open it without paying.</small></div></div>
    <button class="chip sh-send" id="sh-unlock" ${SH.busy === "unlock" ? "disabled" : ""}>${SH.busy === "unlock" ? "Paying …" : `${SHW.unlock} for ${SH.fmtPrice(v.price)} ${SHW.unit}`}</button>
    <div class="subline">After you have paid you can copy the content, like any file you got.</div></div>` : `<div class="glass card sh-playercard"><div id="sh-player">${f ? `<div class="sh-ready"><button class="round large" id="sh-playbtn" aria-label="Play">${ic(f.kind === "image" || f.kind === "text" || f.kind === "file" ? "sh_file" : "sh_play")}</button><small>${esc(f.name)}</small></div>` : SH.hint("Getting the list of files …")}</div></div>`}
  ${(v.files || []).length > 1 ? `<div class="glass card"><h2>${v.files.length} files</h2>${v.files.map((x) => `<button class="row sh-file ${x.i === SH.fileIdx ? "cur" : ""}" data-sh-file="${x.i}"><div class="tile quiet">${ic(SH.kindIcon(x.kind))}</div><div class="t"><b>${esc(x.name)}</b><small>${SH.size(x.size)}</small></div></button>`).join("")}</div>` : ""}
  <div class="actions sh-actions">
    ${kept && !v.locked ? act("sh-dl", "sh_down", SHW.download) : kept ? "" : act("sh-save", "fd_repub", SHW.save)}
    ${act("sh-fw", "sh_forward", SHW.forward)}
    ${act("sh-copy", "sh_link", "Link")}
    ${mine ? act("sh-del", "sh_trash", "Delete") : act("sh-rep", "sh_flag", SHW.report)}
  </div>
  ${SH.sheet === "forward" ? `<div class="glass card sh-sheet"><h2>${SHW.forward} to</h2>${SH.recipients().length ? SH.recipients().map((r) => `<button class="row" data-sh-to="${esc(r.node)}"><div class="tile">${ic("person")}</div><div class="t"><b>${esc(r.name)}</b></div>${ic("sh_forward")}</button>`).join("") : SH.hint("Nobody in reach right now.<small>Use the link instead.</small>")}</div>` : ""}
  ${SH.sheet === "report" ? `<div class="glass card sh-sheet"><h2>Why do you report it?</h2><div class="chips">${["Not theirs", "Illegal", "Harmful", "Spam"].map((x) => `<button class="chip ${SH.reportReason === x ? "on" : ""}" data-sh-why="${x}">${x}</button>`).join("")}</div><button class="chip sh-send" id="sh-rep-go">${SHW.report} and hide</button></div>` : ""}
  ${SH.sheet === "link" ? `<div class="glass card sh-sheet"><h2>Link</h2><input class="input-field" id="sh-linkout" type="text" readonly value="${esc(v.link)}"><div class="subline">${v.price ? "Anybody can see the card; opening the content needs a payment." : v.vis === "public" ? "Anybody with the link can open it." : "Keep it private: this link contains the key."}</div></div>` : ""}
  <div class="glass card sh-note"><small>Only publish content that is yours or that you may publish. Anybody can report it.${v.state === "own" && v.folder ? ` Your original files are in <b>${esc(v.folder)}</b>.` : ""}</small></div>`;
};
AFTER.sharedetail = () => {
  const v = SH.cur; if (!v) return;
  const f = (v.files || [])[SH.fileIdx];
  const pb = $("#sh-playbtn"); if (pb) pb.onclick = () => SH.play(v.id, SH.fileIdx);
  document.querySelectorAll("[data-sh-file]").forEach((b) => (b.onclick = () => { SH.fileIdx = +b.dataset.shFile; SH.stopMedia(); SH.redraw(); }));
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  on("#sh-save", async () => { try { SH.cur = await SH.api("/save", { id: v.id }); await SH.load(); toast("Republished"); SH.redraw(); } catch (e) { toast(errText(e, "Could not republish")); } });
  on("#sh-dl", () => f && SH.toDevice(v, f));
  on("#sh-unlock", async () => {
    if (SH.busy) return;
    SH.busy = "unlock"; SH.redraw();
    try { SH.cur = await SH.api("/unlock", { id: v.id }); await SH.load(); toast("Unlocked"); }
    catch (e) { toast(errText(e, "Could not unlock")); }
    SH.busy = ""; SH.redraw();
  });
  on("#sh-fw", () => { SH.sheet = SH.sheet === "forward" ? "" : "forward"; SH.redraw(); });
  on("#sh-copy", async () => { SH.sheet = SH.sheet === "link" ? "" : "link"; try { await navigator.clipboard.writeText(v.link); toast("Link copied"); } catch (e) { /* shown in the field */ } SH.redraw(); });
  on("#sh-rep", () => { SH.sheet = SH.sheet === "report" ? "" : "report"; SH.redraw(); });
  on("#sh-del", async () => { try { await SH.api("/delete", { id: v.id }); SH.cur = null; await SH.load(); go("mesh", { noHistory: true }); } catch (e) { toast(errText(e, "That did not work")); } });
  document.querySelectorAll("[data-sh-to]").forEach((b) => (b.onclick = () => SH.forward([b.dataset.shTo])));
  document.querySelectorAll("[data-sh-why]").forEach((b) => (b.onclick = () => { SH.reportReason = b.dataset.shWhy; SH.redraw(); }));
  on("#sh-rep-go", () => SH.report());
  // a card from the network has no file list yet: ask for it, then redraw
  if (!(v.files || []).length && !SH.resolving) { SH.resolving = true; SH.api("/" + v.id).then((x) => { SH.cur = x; SH.resolving = false; if (S.page === "sharedetail") SH.redraw(); }).catch(() => (SH.resolving = false)); }
  SH.poll();
};

// Stop the sound when leaving the page
{ const g = go; go = function (page, opt) { if (S.page === "sharedetail" && page !== "sharedetail") SH.stopMedia(); return g(page, opt); }; }
window.SH = SH; window.SHW = SHW;
