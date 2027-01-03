// BYTE app · Hosting and the site view of the Browser.
// Hosting: one web site (HTML, CSS, JS, pictures; a ZIP, a folder or loose files) packed into ONE public Publish with its
// own BYTE name (yourname.byte). No general file upload any more (owner 11.12. 20:21): only whole sites, at most SITE_MAX.
// Browser: a site is shown in a sandboxed iframe (srcdoc, opaque origin, no same-origin, no forms, no pop-ups) with a
// Content-Security-Policy that allows nothing from outside: every file of the site is put in as a data: address, links
// between its pages come back to the app as a message. On Android the site's own scripts stay off (the shell's Java bridge
// is visible in every frame there); on Windows, Linux and the iPhone they run, still without any network access.
// Runs after app.js, shares.js, finder.js and names.js (uses $, ic, esc, I, PAGES, AFTER, S, NAV, TITLES, draw, go,
// toast, meshRaw, SH, FD, BS, NM, Core, loadPage). Concept: docs/HOSTING.md.
"use strict";

Object.assign(I, {
  ho_host: '<rect x="4" y="4" width="16" height="6.5" rx="3"/><rect x="4" y="13.5" width="16" height="6.5" rx="3"/><path d="M7.5 7.25h.01M7.5 16.75h.01M11 7.25h5M11 16.75h5"/>',
  br_globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5S14.6 18.1 12 20.5M12 3.5C9.4 5.9 8.2 8.7 8.2 12s1.2 6.1 3.8 8.5"/>',
  ho_zip: '<path d="M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M11 4v2h1.5v2H11v2h1.5v2H11v3"/><rect x="10" y="15" width="3" height="3" rx="1"/>',
  ho_up: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/>',
  ho_open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  ho_build: '<path d="M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
});

const SITE_MAX = 25 * 1048576;          // per site, all files together (owner 11.12.: size rules later, a sensible limit now)
const SITE_FILES = 500;
const SITE_MIME = {
  html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json",
  txt: "text/plain", xml: "application/xml", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon", bmp: "image/bmp", woff: "font/woff",
  woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav",
  mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf", webmanifest: "application/manifest+json", map: "application/json",
};
const siteMime = (n) => SITE_MIME[(n.split(".").pop() || "").toLowerCase()] || "";

// ---- the package: what was picked, as a list of {name, blob} with paths relative to the site root
const PKG = {
  junk: (n) => /(^|\/)(__MACOSX|\.git)\//.test(n) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(n),
  clean(n) { n = String(n).replace(/\\/g, "/").replace(/^(\.\/|\/)+/, ""); return n.split("/").some((x) => x === ".." || x === "") ? "" : n; },
  async unzip(file) {
    if (file.size > SITE_MAX * 2) throw new Error(`The ZIP file is larger than ${SH.size(SITE_MAX * 2)}`);
    const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
    let e = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("This is not a ZIP file");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true), total = 0;
    const out = [];
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("The ZIP file is damaged");
      const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
      const fnl = dv.getUint16(p + 28, true), exl = dv.getUint16(p + 30, true), cml = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + fnl));
      p += 46 + fnl + exl + cml;
      if (name.endsWith("/") || PKG.junk(name)) continue;
      if (flags & 1) throw new Error("Encrypted ZIP files cannot be hosted");
      total += usize;
      if (total > SITE_MAX) throw new Error(`A site can be at most ${SH.size(SITE_MAX)}`);
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const raw = buf.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw;
      else if (method === 8) {
        if (!window.DecompressionStream) throw new Error("This device cannot unpack ZIP files; choose the folder instead");
        data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      } else throw new Error("This ZIP packing method is not supported");
      out.push({ name, blob: new Blob([data]) });
    }
    return out;
  },
  // ZIP, folder or loose files -> the site (root with index.html), with title, text and picture for ByteSearch
  async make(list) {
    let files = [];
    for (const f of list) {
      if (/\.zip$/i.test(f.name) && list.length === 1) files = files.concat(await PKG.unzip(f));
      else files.push({ name: f.webkitRelativePath || f.name, blob: f });
    }
    files = files.map((f) => ({ name: PKG.clean(f.name), blob: f.blob })).filter((f) => f.name && !PKG.junk(f.name));
    // one folder around everything (my-site/index.html): the folder is the site
    const top = (n) => (n.includes("/") ? n.split("/")[0] : "");
    while (files.length && !files.some((f) => f.name.toLowerCase() === "index.html") && top(files[0].name) && files.every((f) => top(f.name) === top(files[0].name)))
      files = files.map((f) => ({ name: f.name.slice(top(f.name).length + 1), blob: f.blob }));
    const html = files.filter((f) => /\.html?$/i.test(f.name));
    if (!files.some((f) => f.name.toLowerCase() === "index.html") && html.length === 1 && !html[0].name.includes("/")) html[0].name = "index.html";
    const odd = files.filter((f) => !siteMime(f.name)).map((f) => f.name);
    const size = files.reduce((a, f) => a + f.blob.size, 0);
    const pkg = { files, size, title: "", text: "", icon: null, err: "" };
    if (!files.length) pkg.err = "Nothing to host in there";
    else if (!files.some((f) => f.name.toLowerCase() === "index.html")) pkg.err = "A site needs an index.html (the start page)";
    else if (odd.length) pkg.err = `Not part of a web site: ${odd.slice(0, 3).join(", ")}${odd.length > 3 ? " …" : ""}`;
    else if (files.length > SITE_FILES) pkg.err = `A site can have at most ${SITE_FILES} files`;
    else if (size > SITE_MAX) pkg.err = `A site can be at most ${SH.size(SITE_MAX)} (this one is ${SH.size(size)})`;
    if (pkg.err) return pkg;
    files.forEach((f) => (f.type = siteMime(f.name)));
    try {
      const idx = files.find((f) => f.name.toLowerCase() === "index.html");
      const d = new DOMParser().parseFromString(await idx.blob.text(), "text/html");
      pkg.title = ((d.querySelector("title") || {}).textContent || "").trim().slice(0, 120);
      const desc = d.querySelector('meta[name="description"]');
      d.querySelectorAll("script,style,noscript").forEach((x) => x.remove());
      pkg.text = ((desc && desc.getAttribute("content")) || (d.body ? d.body.textContent : "") || "").replace(/\s+/g, " ").trim().slice(0, 240);
    } catch (e) { /* title and text stay empty */ }
    const pic = files.find((f) => /(^|\/)(favicon|icon|logo)[^/]*\.(png|jpe?g|webp|gif)$/i.test(f.name)) || files.find((f) => /\.(png|jpe?g|webp)$/i.test(f.name) && f.blob.size < 3e6);
    if (pic) { try { const u = await SH.makeIcon(pic.blob); if (u) pkg.icon = SH.b64(u); } catch (e) { /* no picture */ } }
    return pkg;
  },
};

// ---- Hosting page
const HO = {
  pkg: null, name: "", check: null, busy: false, pct: 0, err: "", timer: 0,
  // ONE name (owner 15.12.2026): the site address is the own name @word as word.byte, chosen from the own names (the main
  // name first), never typed and never bought a second time here. Older domains (word.byte bought before) stay choosable.
  // Each: {word, rec (the record name: "@word" or the domain), entries, main}
  mine() {
    const nk = (window.NK && NK.info) || {}, nm = (window.NM && NM.info) || {};
    const live = (m) => m.status !== "grace" || m.days_left > -30;
    const out = (nk.nicks || []).filter(live).map((m) => ({ word: m.name.slice(1), rec: m.name, entries: m.entries, main: m.name === nk.nick }));
    (nm.mine || []).filter(live).forEach((m) => { if (!out.some((x) => x.word === m.name)) out.push({ word: m.name, rec: m.name, entries: m.entries }); });
    return out;
  },
  // own published sites (Publishes with an index.html) and the name pointing to each
  sites() {
    const names = HO.mine();
    return ((SH.data || {}).mine || []).filter((v) => (v.files || []).some((f) => /(^|\/)index\.html$/i.test(f.name))).map((v) => {
      const n = names.find((m) => ((m.entries || {})[""] || []).some((t) => t.kind === "content" && t.value === v.id));
      return { v, name: n ? n.word : "" };
    });
  },
  checkName() {
    const m = HO.mine();
    if (!m.some((x) => x.word === HO.name)) HO.name = (m.find((x) => x.main) || m[0] || { word: "" }).word;
    HO.check = HO.name ? { ok: true, mine: true, name: HO.name } : null;
    HO.paint();
  },
  nameLine() {
    if (!HO.mine().length) return "First choose your name: it is your contact address and your site address";
    return HO.name ? `${ic("check")}<span>Your site opens at <b>${esc(HO.name)}.byte</b> · the same name as <b>@${esc(HO.name)}</b> for contacts</span>` : "Choose one of your names";
  },
  ready() { return HO.pkg && !HO.pkg.err && HO.check && HO.check.ok && !HO.busy; },
  pkgHtml() {
    const p = HO.pkg;
    if (!p) return `<b>Your web site</b><small>${Core.hostKind() === "android" ? "A ZIP or its files" : "A ZIP, a folder or its files"} with index.html · up to ${SH.size(SITE_MAX)}</small>`;
    if (p.busy) return `<b>Reading …</b>`;
    if (p.err) return `<b class="ho-bad">${esc(p.err)}</b><small>Choose again</small>`;
    return `<b>${esc(p.title || "index.html")}</b><small>${p.files.length} file${p.files.length === 1 ? "" : "s"} · ${SH.size(p.size)}</small>`;
  },
  paint() {
    const a = $("#ho-pkg"); if (a) a.innerHTML = HO.pkgHtml();
    const l = $("#ho-line"); if (l) l.innerHTML = HO.nameLine();
    const b = $("#ho-go"); if (b) b.disabled = !HO.ready();
    const e = $("#ho-err"); if (e) e.textContent = HO.err;
    const c = $("#ho-pkgcard"); if (c) c.classList.toggle("ok", !!(HO.pkg && !HO.pkg.err && !HO.pkg.busy));
  },
  async pick(list) {
    if (!list || !list.length) return;
    HO.pkg = { busy: true }; HO.err = ""; HO.paint();
    try { HO.pkg = await PKG.make([...list]); } catch (e) { HO.pkg = { err: errText(e, "Could not read it") }; }
    HO.paint();
  },
  async publish() {
    if (!HO.ready()) return;
    const p = HO.pkg, name = HO.check.name;
    HO.busy = true; HO.err = ""; HO.pct = 0; HO.paint(); HO.bar();
    const call = async (path, d) => { const r = await meshRaw(path, d); if (!r) throw new Error("The node on this device is not reachable"); if (r.error) throw new Error(r.error); return r; };
    // every step through call: SH.api gives null when the node does not answer (Android), and «const { upload } = null» put
    // «Cannot destructure property 'upload' …» in front of the user (task 0f63, 1.1.2027)
    const sh = (path, d) => call("/shares" + path, d);
    try {
      const { upload } = await sh("/upload/begin", { vis: "public", price: 0 });
      let done = 0;
      for (const f of p.files) {
        await sh("/upload/file", { upload, name: f.name, mime: f.type });
        for (let o = 0; o < f.blob.size; o += SH.PART) {
          const part = f.blob.slice(o, o + SH.PART);
          await sh("/upload/part", { upload, data: await SH.fileB64(part) });
          done += part.size; HO.pct = Math.round(100 * done / (p.size || 1)); HO.bar();
        }
        if (!f.blob.size) await sh("/upload/part", { upload, data: "" });
      }
      const v = await sh("/upload/finish", { upload, title: p.title || name + ".byte", text: [name + ".byte", p.text].filter(Boolean).join(" · "),
        icon: p.icon, topics: ["site", "site:" + name], rights: true });
      const old = HO.sites().find((s) => s.name === name && s.v.id !== v.id);
      await call("/names/site", { name: (HO.mine().find((m) => m.word === name) || { rec: name }).rec, kind: "content", value: v.id });
      if (old) { try { await SH.api("/delete", { id: old.v.id }); } catch (e) { /* the old version stays, nothing breaks */ } }
      if (window.NM) await NM.load();
      if (window.NK) await NK.load();
      await SH.load();
      HO.pkg = null; HO.name = ""; HO.check = null; HO.busy = false;
      toast(`${name}.byte is online in the BYTE network`);
      SITE.open(v.id, "index.html", name);
    } catch (e) { HO.busy = false; HO.err = errText(e, "Hosting failed"); HO.paint(); HO.bar(); }
  },
  bar() { const b = $("#ho-bar"); if (b) { b.hidden = !HO.busy; const i = b.querySelector("i"); if (i) i.style.width = HO.pct + "%"; } },
  // What visitors pay per byte of the own pages (0.182, owner 1.1.2027 00:42): the wage field of the Relay page (ui/connect.js
  // CNX.wageHtml / CNX.hostBody), node POST /api/settings {host: {wage_bp, free}}; 1:1 by default, 0 = free, up to 200 %
  payHtml() {
    if (typeof CNX === "undefined") return "";
    const known = CNX.hostKnown(S.mesh);
    return `<div class="glass card ho-paycard"><h2>${ic("cn_earn")} Visitors pay</h2>
      ${CNX.wageHtml("host", CNX.hostOf(S.mesh), "Per byte of your pages", { host: true, disabled: !known, aria: "What visitors pay in percent of the bytes your pages send, two decimals" })}
      ${known ? "" : `<small class="ho-note">${S.mesh ? "Setting this needs a newer BYTE node on this device" : "Needs the BYTE node on this device"}</small>`}</div>`;
  },
  async setPrice(v) {
    if (!CNX.hostKnown(S.mesh)) return toast(S.mesh ? "Setting the price for visitors needs a newer BYTE node on this device" : "The price for visitors needs the BYTE node on this device");
    const w = CNX.wageRound(v);
    const m = await MeshNode.settings(CNX.hostBody(w));
    // no answer = nothing saved: say so instead of «Visitors pay …» (task 0f63)
    if (!m) return toast("Not saved · the BYTE node on this device did not answer, try again");
    if (m.name) S.mesh = m;
    toast(w <= 0 ? "Your pages are free for visitors" : `Visitors pay ${CNX.wageText(w)} of the bytes`);
  },
};
window.HO = HO; window.PKG = PKG;

TITLES.hosting = "Publish";   // opens from Browse since 0.51 (no tab of its own)
PAGES.hosting = () => {
  const sites = HO.sites();
  const folder = Core.hostKind() !== "android";
  const step = (icon, label) => `<div class="ho-step"><span class="round glassy">${ic(icon)}</span><b>${label}</b></div>`;
  return `<div class="ho">
  <div class="glass card ho-how">
    <div class="ho-steps">${step("ho_build", "Build it")}<i>${ic("arrow")}</i>${step("ho_up", "Drop it in")}<i>${ic("arrow")}</i>${step("br_globe", `${esc(HO.name || "yourname")}<span class="ho-tld">.byte</span>`)}</div>
    <small>No web host, no server, no domain</small>
  </div>
  <div class="glass card ho-pkgcard ${HO.pkg && !HO.pkg.err && !HO.pkg.busy ? "ok" : ""}" id="ho-pkgcard">
    <div class="ho-picks">
      <label class="round glassy ho-pick" aria-label="Choose a ZIP">${ic("ho_zip")}<input type="file" id="ho-zip" accept=".zip,application/zip" hidden></label>
      ${folder ? `<label class="round glassy ho-pick" aria-label="Choose a folder">${ic("sh_folder")}<input type="file" id="ho-dir" webkitdirectory directory multiple hidden></label>` : ""}
      <label class="round glassy ho-pick" aria-label="Choose files">${ic("sh_file")}<input type="file" id="ho-files" multiple accept=".html,.htm,.css,.js,.mjs,.json,.svg,.png,.jpg,.jpeg,.gif,.webp,.avif,.ico,.woff,.woff2,.ttf,.otf,.mp3,.ogg,.wav,.mp4,.webm,.txt,.xml,.pdf" hidden></label>
    </div>
    <div class="ho-pkg" id="ho-pkg">${HO.pkgHtml()}</div>
  </div>
  <div class="glass card ho-namecard">
    <div class="ho-line" id="ho-line">${HO.nameLine()}</div>
    ${HO.mine().length ? `<div class="chips ho-mine">${HO.mine().map((m) => `<button class="chip ${HO.name === m.word ? "on" : ""}" data-ho-name="${esc(m.word)}">${ic("br_globe", "i")} ${esc(m.word)}.byte</button>`).join("")}</div>`
      : `<div class="center"><button class="chip on" id="ho-choose">${ic("at", "i")} Choose your name</button></div>`}
  </div>
  ${window.FD && FD.getFound ? `<div class="glass card hub-card"><div class="row" id="ho-found" style="cursor:pointer"><div class="tile quiet">${ic("fd_rocket")}</div><div class="t"><b>Get found</b><small>Submit your site to the search · it reads it at once</small></div>${ic("arrow")}</div></div>` : ""}
  <div class="center ho-gobox"><button class="round large" id="ho-go" aria-label="Host on BYTE" ${HO.ready() ? "" : "disabled"}>${ic("ho_up")}</button>
    <div class="sh-bar ho-bar" id="ho-bar" ${HO.busy ? "" : "hidden"}><i style="width:${HO.pct}%"></i></div>
    <small class="ho-note">Public in the BYTE network · only your own content</small><div class="ho-err" id="ho-err">${esc(HO.err)}</div></div>
  ${HO.payHtml()}
  ${sites.length ? `<div class="glass card ho-sites"><h2>${ic("ho_host")} My sites</h2>${sites.slice(0, 4).map((s) => `<button class="row" data-ho-open="${esc(s.v.id)}" data-ho-dom="${esc(s.name)}">${SH.icon(s.v)}<div class="t"><b>${esc(s.name ? s.name + ".byte" : s.v.title || "Site")}</b><small>${esc(s.v.title || "")} · ${SH.size(s.v.size || 0)}</small></div>${ic("ho_open")}</button>`).join("")}</div>` : ""}
  </div>`;
};
AFTER.hosting = () => {
  const pick = (id) => { const i = $(id); if (i) i.onchange = () => { HO.pick(i.files); }; };
  pick("#ho-zip"); pick("#ho-dir"); pick("#ho-files");
  document.querySelectorAll("[data-ho-name]").forEach((b) => (b.onclick = () => { HO.name = b.dataset.hoName; draw(true); HO.checkName(); }));
  const ch = $("#ho-choose"); if (ch) ch.onclick = () => { if (window.NK) { NK.back = "hosting"; NK.check = null; } go("nicknew"); };
  const gf = $("#ho-found"); if (gf) gf.onclick = () => FD.getFound();   // 0.117: Get found sits here, not on Browse (owner 25.12.2026 14:05)
  document.querySelectorAll("[data-ho-open]").forEach((b) => (b.onclick = () => SITE.open(b.dataset.hoOpen, "index.html", b.dataset.hoDom || null)));
  const g = $("#ho-go"); if (g) g.onclick = () => HO.publish();
  if (window.CN) CN.bindWage("host", null, (v) => HO.setPrice(v));   // what visitors pay (0.182)
  if (!SH.data) SH.load().then(() => { if (S.page === "hosting") draw(true); });
  if (window.NM && !NM.info) NM.load().then(() => { if (S.page === "hosting") draw(true); });
  if (window.NK && !NK.info) NK.load().then(() => { if (S.page === "hosting") { HO.check = null; draw(true); } });
  if (!HO.check || !HO.mine().some((x) => x.word === HO.name)) HO.checkName();
};

// ---- the site view of the Browser
const SITE = {
  views: {}, data: {}, gen: 0, cur: null, known: {},
  // «Earn for every visit» (task 37d2, owner 1.1.2027 16:01): a site of another device comes over the paid way of the node
  // (/api/site/quote, /api/site/file = request kind `site`: the host earns its visitor price per byte, relays their wage),
  // with the same question as a page through an internet gateway (app.js loadPage: the price, the way, one button «Load»),
  // asked once per site while the app runs; price 0 = no question; own sites and own copies travel nothing and cost nothing.
  // Until 0.191 the browser read every site over the free Share flood, so the host never saw a BYTE.
  paid: {}, ok: {}, relays: {},
  js: () => Core.hostKind() !== "android",
  async quote(id, relays) { try { const r = await meshRaw("/site/quote", Object.assign({ id }, relays !== undefined && relays !== null ? { relays } : {})); return r && !r.error ? r : null; } catch (e) { return null; } },
  // fewer relays reachable than the Privacy setting asks for: the node says what is possible (privacy too_few) and the app
  // asks ONE short sheet «Continue with N relays» like before an internet page (PV.ask), never a dead error; the answer holds
  // for this site's pages (SITE.relays). null = the person waits: {q: null, waiting: true}
  async relaysFor(q, id) {
    if (!(q && !q.own && !q.node && typeof PV !== "undefined" && PV.tooFew(q.privacy) && q.privacy.possible)) return { q };
    const n = await PV.ask(q.privacy, "Site");
    if (n === null) return { q: null, waiting: true, privacy: q.privacy };
    SITE.relays[id] = n;
    return { q: await SITE.quote(id, n) };
  },
  async fetch(id, path) {
    const r = await meshRaw("/site/file", Object.assign({ id, path, node: (SITE.paid[id] || {}).node }, SITE.relays[id] !== undefined ? { relays: SITE.relays[id] } : {}));
    if (!r || r.error || !r.data) throw new Error((r && r.error) || "The BYTE node on this device did not answer");
    return r;
  },
  // the question before the first paid page of a site: like the gateway's «About N a page» card (one look, one button)
  askHtml(q, domain) {
    const who = [domain ? domain + ".byte" : "", q.host ? "hosted by " + q.host : "", q.size ? SH.size(q.size) + " of data" : "", q.relays ? `${q.relays} relay${q.relays === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
    return `<div class="empty pl-err pl-ask" id="site-ask">${ic("coin")}<b>About ${esc(fmtByte(q.cost))} for this site</b><small>${esc(who)}</small><div class="chips"><button class="chip on" id="yes-load">${ic("arrow")}Load</button></div></div>`;
  },
  target(id, path, domain) { const p = path === "index.html" ? "" : path; return domain ? `https://${domain}.byte/${p}` : `byte-share:${id}${p ? "/" + p : ""}`; },
  async view(id) {
    if (SITE.views[id]) return SITE.views[id];
    let v = null;
    try { v = await SH.api("/" + id); } catch (e) { v = null; }
    // not known here yet, or only its card from the feed (no file list; the Phone C showed «index.html is not part of this
    // site» for a site it had never fetched, task 909d): ask the neighbours for the whole view
    if (!v || !(v.files || []).length) v = await SH.api("/resolve", { id });
    return (SITE.views[id] = v);
  },
  file(v, path) {
    const l = v.files || [];
    // the site root: where the shortest index.html lies (older folder publications keep their folder: site/index.html)
    const root = ((l.map((f) => f.name).filter((n) => /(^|\/)index\.html$/i.test(n)).sort((a, b) => a.length - b.length)[0] || "index.html").slice(0, -10));
    const p = path.replace(/^\/+/, "");
    if (root && !p.startsWith(root)) return SITE.file(Object.assign({}, v, { files: l.filter((f) => f.name.startsWith(root)).map((f) => Object.assign({}, f, { name: f.name.slice(root.length), full: f.name })) }), p);
    const hit = (q) => l.find((f) => f.name === q) || l.find((f) => f.name.toLowerCase() === q.toLowerCase());
    return hit(p) || (!/\.[a-z0-9]+$/i.test(p) ? hit((p ? p.replace(/\/$/, "") + "/" : "") + "index.html") || hit(p + ".html") : null);
  },
  async bytes(id, f) {
    const k = id + "/" + f.i;
    if (SITE.data[k]) return SITE.data[k];
    if (SITE.paid[id]) {                                        // another device's site: over the paid way (the host earns its visitor price)
      const r = await SITE.fetch(id, f.full || f.name);
      const bin = atob(r.data), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const st = r.stat || {};
      if (S.opt && S.opt.site && S.opt.site.id === id) {
        S.opt.price = (Number(S.opt.price) || 0) + (Number(st.cost) || 0);
        S.opt.way = Object.assign({}, S.opt.way, { kind: "byte", host: SITE.paid[id].host, relays: SITE.paid[id].relays, paid: S.opt.price });
      }
      return (SITE.data[k] = u);
    }
    const u = new Uint8Array(f.size);
    for (let a = 0; a < f.size; a += SH.PIECE) u.set(await SH.readPiece(id, f.i, a, Math.min(f.size, a + SH.PIECE)), a);
    return (SITE.data[k] = u);
  },
  // a reference inside the site -> its path from the site root, or null (outside the site)
  resolve(ref, from) {
    if (!ref || /^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(ref.trim())) return null;
    try {
      const u = new URL(ref.trim(), "https://site.invalid/" + from);
      if (u.host !== "site.invalid") return null;
      let p = decodeURIComponent(u.pathname).replace(/^\/+/, "");
      if (!p || p.endsWith("/")) p += "index.html";
      return p;
    } catch (e) { return null; }
  },
  async dataUrl(v, path, depth) {
    const f = SITE.file(v, path); if (!f) return null;
    let u = await SITE.bytes(v.id, f);
    const mime = f.mime || siteMime(f.name) || "application/octet-stream";
    if (/css/.test(mime) && depth < 3) u = new TextEncoder().encode(await SITE.css(v, new TextDecoder().decode(u), f.name, depth + 1));
    return `data:${mime};base64,${SH.b64(u)}`;
  },
  async css(v, text, from, depth, lite) {
    const refs = [...new Set([...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map((m) => m[2]).concat([...text.matchAll(/@import\s+(['"])([^'"]+)\1/g)].map((m) => m[2])))];
    for (const r of refs) {
      if (/^data:/i.test(r.trim())) continue;                  // already put in (a stylesheet read before)
      const p = SITE.resolve(r, from);
      const d = p && !(lite && !/\.css$/i.test(p)) ? await SITE.dataUrl(v, p, depth || 1) : null;   // lite: pictures and fonts come later
      text = text.split(r).join(d || "about:invalid");
    }
    return text;
  },
  // stage: "text" (no styles, no pictures), "style" (styles without their pictures), "full" (everything) = progressive loading
  async page(id, path, stage) {
    stage = stage || "full";
    const lite = stage !== "full";
    const v = await SITE.view(id);
    const f = SITE.file(v, path);
    if (!f) throw new Error(`${path} is not part of this site`);
    if (!/html/.test(f.mime || siteMime(f.name))) return { html: null, file: f, v };
    const d = new DOMParser().parseFromString(new TextDecoder().decode(await SITE.bytes(id, f)), "text/html");
    const from = f.name, js = SITE.js();
    d.querySelectorAll("base,meta[http-equiv],iframe,frame,object,embed,portal,form[action]").forEach((x) => x.tagName === "FORM" ? x.removeAttribute("action") : x.remove());
    for (const l of [...d.querySelectorAll("link")]) {
      const p = /stylesheet/i.test(l.rel) ? SITE.resolve(l.getAttribute("href"), from) : null;
      const cf = p && SITE.file(v, p);
      if (cf && stage !== "text") { const s = d.createElement("style"); s.textContent = await SITE.css(v, new TextDecoder().decode(await SITE.bytes(id, cf)), cf.name, 1, lite); l.replaceWith(s); }
      else l.remove();
    }
    if (stage === "text") d.querySelectorAll("style,[style]").forEach((x) => x.tagName === "STYLE" ? x.remove() : x.removeAttribute("style"));
    for (const s of [...d.querySelectorAll("style")]) s.textContent = await SITE.css(v, s.textContent, from, 1, lite);
    for (const e of [...d.querySelectorAll("[style]")]) e.setAttribute("style", await SITE.css(v, e.getAttribute("style"), from, 1, lite));
    for (const s of [...d.querySelectorAll("script")]) {
      if (!js || lite) { s.remove(); continue; }                  // scripts only with the whole page
      if (s.hasAttribute("src")) { const p = SITE.resolve(s.getAttribute("src"), from); const u = p ? await SITE.dataUrl(v, p, 0) : null; if (u) s.setAttribute("src", u); else s.remove(); }
    }
    for (const [sel, at] of [["img", "src"], ["source", "src"], ["video", "src"], ["video", "poster"], ["audio", "src"], ["track", "src"], ["input", "src"], ["image", "href"], ["image", "xlink:href"]]) {
      for (const e of [...d.querySelectorAll(sel)]) {
        const r = e.getAttribute(at); if (r === null) continue;
        const p = SITE.resolve(r, from);
        if (lite && p) { const pf = SITE.file(v, p); e.setAttribute(at, SITE.placeholder(pf ? pf.size : 0)); continue; }   // a quiet box until the picture comes
        const u = p ? await SITE.dataUrl(v, p, 0) : null;
        if (u) e.setAttribute(at, u); else if (!/^data:/i.test(r)) e.removeAttribute(at);
      }
    }
    for (const e of [...d.querySelectorAll("[srcset]")]) {
      const best = e.getAttribute("srcset").split(",").map((x) => x.trim().split(/\s+/)[0]).filter(Boolean).pop();
      const p = best && SITE.resolve(best, from); const u = p && !lite ? await SITE.dataUrl(v, p, 0) : null;
      e.removeAttribute("srcset"); if (u && !e.getAttribute("src")) e.setAttribute("src", u);
    }
    // links: inside the site -> «p:path», BYTE or internet addresses -> «u:address»; the frame reports clicks, it never goes anywhere itself
    d.querySelectorAll("a[href], area[href]").forEach((a) => {
      const h = a.getAttribute("href").trim();
      if (h.startsWith("#")) return;
      const p = SITE.resolve(h, from);
      if (p) a.setAttribute("data-bn", "p:" + p);
      else if (/^(https?:\/\/|byte-share:|byte:(submit|add-search)$)/i.test(h)) a.setAttribute("data-bn", "u:" + h);   // byte: = a search's own buttons (0.55)
      a.setAttribute("href", "#");
      a.removeAttribute("target");
    });
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const csp = `default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline' data:; script-src ${js ? "'unsafe-inline' data:" : `'nonce-${nonce}'`}; connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'`;
    const meta = d.createElement("meta"); meta.setAttribute("http-equiv", "Content-Security-Policy"); meta.setAttribute("content", csp);
    const nav = d.createElement("script"); if (!js) nav.setAttribute("nonce", nonce);
    nav.textContent = `document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href],area[href]");if(!a)return;var b=a.getAttribute("data-bn"),h=a.getAttribute("href")||"";if(!b&&h.charAt(0)==="#"&&h.length>1)return;e.preventDefault();parent.postMessage({byteNav:b||("r:"+h)},"*");},true);document.addEventListener("submit",function(e){e.preventDefault();},true);`;
    const cs = d.createElement("meta"); cs.setAttribute("charset", "utf-8");
    d.head.prepend(cs, meta, nav);
    return { html: "<!doctype html>\n" + d.documentElement.outerHTML, file: f, v };
  },
  // a grey box with the picture's size in place of a picture that is not loaded yet (progressive loading)
  placeholder(size) {
    const t = size ? SH.size(size) : "";
    return "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#e6e8ec"/><text x="160" y="96" font-family="sans-serif" font-size="14" fill="#8a93a3" text-anchor="middle">picture ${t}</text></svg>`);
  },
  // progressive loading by the measured line (owner 11.12. 23:44/23:45): fast = the whole page at once; slow = text first,
  // then styles, then pictures; very slow = text and styles, pictures only on a tap. Speed in kB/s from the last site file.
  speed: 0, pics: false,
  mode() { const k = SITE.speed; return !k || k >= 100 ? "fast" : k >= 10 ? "slow" : "veryslow"; },
  async measure(id, f) {
    const k = id + "/" + f.i; if (SITE.data[k]) return;
    const t = performance.now(); await SITE.bytes(id, f);
    const ms = performance.now() - t; if (f.size >= 512) SITE.speed = f.size / Math.max(1, ms);   // bytes per ms = kB/s
  },
  progress(stage, o) {
    if (S.opt && S.opt.site === o) { S.opt.way = Object.assign({}, S.opt.way, { stage }); }
    const m = $(".fd-meta2"); if (!m || !window.FD) return;
    m.innerHTML = FD.wayHtml(S.opt || {});
    const b = $("#fd-pics"); if (b) b.onclick = () => { SITE.pics = o.id; const fr = $("#site-frame"); if (fr) fr.dataset.key = ""; SITE.mount(); };
  },
  // open a page of a site in the Browser (a new step in its history unless noHistory)
  open(id, path, domain, noHistory) {
    path = (path || "index.html").replace(/^\/+/, "") || "index.html";
    const target = SITE.target(id, path, domain);
    if (S.page !== "mesh") { S.back.push(S.page); S.page = "mesh"; }
    SITE.known[target] = { id, path, domain: domain || "" };
    if (!noHistory && window.FD) FD.push(target);
    S.opt = { target, site: { id, path, domain: domain || "" }, way: { kind: "byte" } };
    SITE.cur = S.opt.site;
    draw();
  },
  async mount() {
    const o = (S.opt || {}).site, fr = $("#site-frame"), box = $("#page-frame");
    if (!o || !fr || !box) return;
    const key = o.id + "/" + o.path;
    if (fr.dataset.key === key) return;
    fr.dataset.key = key; SITE.cur = o;
    const my = ++SITE.gen, t0 = Date.now();
    box.classList.add("site-loading");
    let loads = 0, armed = false;
    fr.onload = () => {
      if (!armed) return;                                      // the empty frame before the site
      if (++loads > 1 && SITE.js()) { fr.dataset.key = ""; SITE.mount(); return; }    // the site's script went somewhere itself: back to the site
      if (SITE.js()) return;
      try {                                                    // scripts off: the app reads the clicks (the frame itself runs nothing)
        const d = fr.contentDocument; if (!d) return;
        d.addEventListener("click", (e) => {
          const a = e.target && e.target.closest && e.target.closest("a[href],area[href]"); if (!a) return;
          const b = a.getAttribute("data-bn"), h = a.getAttribute("href") || "";
          if (!b && h.charAt(0) === "#" && h.length > 1) return;
          e.preventDefault(); SITE.nav(b || "r:" + h);
        }, true);
        d.addEventListener("submit", (e) => e.preventDefault(), true);
      } catch (e) { /* not readable: links stay still */ }
    };
    const show = (html) => { armed = true; loads = 0; fr.srcdoc = html; box.classList.remove("site-loading"); };
    try {
      const v0 = await SITE.view(o.id), f0 = SITE.file(v0, o.path);
      // own = this device (or its account) hosts the site: nothing travels, nothing to pay (owner 14.12. 16:27: «Garden World» costs 0)
      const own = v0.state === "own" || (!!v0.owner && !!(S.mesh && S.mesh.account) && v0.owner === S.mesh.account);
      if (S.opt && S.opt.site === o) S.opt.way = { kind: "byte", noJs: !SITE.js(), own, via: v0.via_bluetooth ? v0.via_bluetooth + " (Bluetooth)" : "" };
      if (!own) {                                                // somebody else's site: who hosts it, what a visit costs (task 37d2)
        let q = await SITE.quote(o.id, SITE.relays[o.id]);
        if (q && !q.own && !q.node && (q.hosts || []).length === 0) { await new Promise((r) => setTimeout(r, 1500)); q = await SITE.quote(o.id, SITE.relays[o.id]); }   // the host's offer may arrive a moment after its card
        if (my !== SITE.gen) return;
        const rf = await SITE.relaysFor(q, o.id);
        if (my !== SITE.gen) return;
        if (rf.waiting) {                                        // «Wait» in the relays sheet: the same card as for an internet page
          const pv = rf.privacy || {};
          box.classList.remove("site-loading");
          box.innerHTML = `<div class="empty">${PV.dot(PV.colorOf(pv.possible.level, pv.possible.relays))}Waiting for more relays<small>${esc(pv.short || "")} Open the site again later, or lower Relays in Settings › Privacy.</small></div>`;
          return;
        }
        q = rf.q;
        if (q && q.own) { /* a full copy is on this device: read here, nothing to pay */ }
        else if (q && q.node) {
          SITE.paid[o.id] = q;
          if (Number(q.cost) > 0 && !SITE.ok[o.id]) {           // a price: ask once per site, then load and pay (price 0: no question)
            box.classList.remove("site-loading"); fr.hidden = true;
            const old = box.querySelector("#site-ask"); if (old) old.remove();
            box.insertAdjacentHTML("afterbegin", SITE.askHtml(q, o.domain));
            const yes = box.querySelector("#yes-load");
            if (yes) yes.onclick = () => { SITE.ok[o.id] = true; const c = box.querySelector("#site-ask"); if (c) c.remove(); fr.hidden = false; fr.dataset.key = ""; SITE.mount(); };
            return;
          }
          if (S.opt && S.opt.site === o) { S.opt.way = Object.assign({}, S.opt.way, { host: q.host, relays: q.relays }); S.opt.price = 0; }
        } else delete SITE.paid[o.id];                           // no host in reach: the neighbours' copies, as before (free sites)
      }
      if (f0 && /html/.test(f0.mime || siteMime(f0.name))) { SITE.progress("loading text …", o); await SITE.measure(o.id, f0); }
      const mode = SITE.pics === o.id ? "fast" : SITE.mode();
      if (my !== SITE.gen) return;
      if (mode !== "fast" && f0 && /html/.test(f0.mime || siteMime(f0.name))) {
        show((await SITE.page(o.id, o.path, "text")).html); SITE.progress("text · loading styles …", o);
        const st = await SITE.page(o.id, o.path, "style"); if (my !== SITE.gen) return;
        show(st.html);
        if (mode === "veryslow") {                                   // pictures only on a tap
          if (S.opt && S.opt.site === o) S.opt.data = st.v.size || 0;
          SITE.progress("very slow line · pictures on a tap", o);
          Core.diag("page", { target: (S.opt || {}).target, site: o.domain || o.id, bytes: st.v.size || 0, stage: "text and styles, pictures on a tap", way: (S.opt || {}).way || null, ms: Date.now() - t0 });
          return;
        }
        SITE.progress("text and styles · loading pictures …", o);
      }
      const r = await SITE.page(o.id, o.path);
      if (my !== SITE.gen) return;
      if (r.html === null) {                                       // a picture, a text or a PDF of the site: as it is
        const u = await SITE.dataUrl(r.v, r.file.name, 0);
        armed = true; fr.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'"><body style="margin:0;display:grid;place-items:center;min-height:100vh">${/^image\//.test(r.file.mime) ? `<img style="max-width:100%" src="${u}">` : /^(audio|video)\//.test(r.file.mime) ? `<${r.file.kind === "audio" ? "audio" : "video"} controls src="${u}"></${r.file.kind === "audio" ? "audio" : "video"}>` : `<pre style="white-space:pre-wrap;padding:16px">${esc(new TextDecoder().decode(await SITE.bytes(r.v.id, r.file)).slice(0, 200000))}</pre>`}</body>`;
      } else show(r.html);
      if (S.opt && S.opt.site === o) { S.opt.data = r.v.size || 0; S.opt.way = Object.assign({}, S.opt.way, { kind: "byte", noJs: !SITE.js(), stage: "" }); }
      const m = $(".fd-meta2"); if (m && window.FD) m.innerHTML = FD.wayHtml(S.opt || {});
      Core.diag("page", { target: (S.opt || {}).target, site: o.domain || o.id, bytes: (r.v && r.v.size) || 0, stage: "full", way: (S.opt || {}).way || null, ms: Date.now() - t0 });
    } catch (e) {
      if (my !== SITE.gen) return;
      Core.diag("page", { target: (S.opt || {}).target, site: o.domain || o.id, error: String((e && e.message) || e), ms: Date.now() - t0, node: Core.nodeState() });
      box.innerHTML = `<div class="empty">${esc(e.message || "Not reachable")}<small>Nobody in reach has this site right now.</small></div>`;
    }
    box.classList.remove("site-loading");
  },
  reload() { const o = (S.opt || {}).site; if (!o) return; delete SITE.views[o.id]; Object.keys(SITE.data).forEach((k) => k.startsWith(o.id + "/") && delete SITE.data[k]); const fr = $("#site-frame"); if (fr) fr.dataset.key = ""; SITE.mount(); },
  nav(t) {
    const c = SITE.cur; if (!c || typeof t !== "string") return;
    if (t.startsWith("p:")) return SITE.open(c.id, t.slice(2), c.domain);
    if (t.startsWith("r:")) { const p = SITE.resolve(t.slice(2), c.path); if (p) return SITE.open(c.id, p, c.domain); t = "u:" + t.slice(2); }
    const u = t.slice(2).trim();
    const act = u.match(/^byte:(submit|add-search)$/i);   // on a search's site (bytesearch.byte): «Submit your site», «Use this search»
    if (act && window.FD) return FD.action(act[1].toLowerCase(), c.domain);
    if (/^(https?:\/\/|byte-share:)/i.test(u) && window.FD) FD.openAddress(u.replace(/^https?:\/\/(?=[^/]+\.byte(\/|$))/i, ""));
  },
};
window.SITE = SITE;
window.addEventListener("message", (e) => {
  const fr = $("#site-frame");
  if (!fr || e.source !== fr.contentWindow || !e.data || typeof e.data.byteNav !== "string") return;
  SITE.nav(e.data.byteNav.slice(0, 2000));
});

// Navigation: «Browser» (ByteSearch + the pages) and «Hosting» side by side (owner 11.12. 20:19)
{
  const m = NAV.findIndex(([id]) => id === "mesh");
  if (m >= 0) NAV[m] = ["mesh", "Browser", "br_globe"];
  if (!NAV.some(([id]) => id === "hosting")) NAV.splice(m + 1, 0, ["hosting", "Hosting", "ho_host"]);
  TITLES.mesh = "Browser";
}
