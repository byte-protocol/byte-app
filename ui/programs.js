// BYTE app · Programs: hosted server-side code (byte-mesh mesh/programs, docs/HOSTING.md «Programs»).
// Host has two ways, like the web has static sites and backends: a WEB SITE (hosting.js, files served as they are) and a
// PROGRAM (this file): a package (ZIP with program.json + a WebAssembly module + optional www/) that RUNS on this device,
// answers requests from the BYTE network (forms, APIs, dynamic pages), wakes up on a timer, reaches the internet only
// where the owner allows it and sends BYTE only within the owner's limits. The node keeps it in a sandbox; the app shows
// the rights in plain words before installing, and status, log, settings, start/stop afterwards.
// Browser: yourname.byte that points to a program opens like a site (same frame, same CSP); links and forms inside come
// back to the app as messages and are answered by the program. Runs after hosting.js and names.js.
"use strict";

Object.assign(I, {
  pr_prog: '<path d="M8 9 4.5 12 8 15M16 9l3.5 3L16 15M13.2 6.5l-2.4 11"/><rect x="2.5" y="3.5" width="19" height="17" rx="4"/>',
  pr_play: '<path d="M8 6.5v11l9-5.5z"/>',
  pr_stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  pr_log: '<path d="M6 5h12M6 9.5h12M6 14h8M6 18.5h5"/>',
  pr_cog: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
  pr_pkg: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
});

const PRG_MAX = 8 * 1048576;

const PRG = {
  info: null, pkg: null, busy: false, pct: 0, err: "", grants: null, sheet: null, log: null, cur: null, loading: false,
  async load() {
    try { PRG.info = await meshRaw("/programs"); } catch (e) { PRG.info = null; }
    if (S.page === "hosting" && HO.kind === "program") draw(true);
  },
  mine() { return ((PRG.info || {}).mine || []); },
  engineOk() { return !!(PRG.info && PRG.info.engine && PRG.info.engine.available); },
  // where each program is reachable: «word/app/<prog>» (a path under an own name, owner 16.12.2026, 0.72) or «word» (an
  // older name whose site points to the program), from the names the app already has (HO.mine: own names and older domains)
  nameOf(pid) {
    for (const m of HO.mine() || []) {
      const ent = m.entries || {};
      const k = Object.keys(ent).find((x) => x.startsWith("app/") && (ent[x] || []).some((t) => t.kind === "app" && t.value === pid));
      if (k) return m.word + "/" + k;
      if ((ent[""] || []).some((t) => t.kind === "app" && t.value === pid)) return m.word;
    }
    return "";
  },
  // «word/app/x» -> «word.byte/app/x» (the address as typed in Browse)
  addr(dom) { const [host, ...rest] = String(dom || "").split("/"); return host + ".byte" + (rest.length ? "/" + rest.join("/") : ""); },
  // the path a package gets under the name: app/<label of its name> (the same label as Settings > Web paths, identity.js)
  key(pkg) {
    const m = (pkg && pkg.manifest) || {};
    return "app/" + (String(m.name || m.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "program");
  },
  // ONE name (owner 15.12.2026): the program hangs under an own name as a path, name.byte/app/<prog> (decision 16.12.2026,
  // 0.72); the name's own site stays. The name is chosen from the own names (the main name first), never typed or bought here.
  nameLine() {
    if (!HO.mine().length) return "First choose your name: your program opens under it, at yourname.byte/app/…";
    if (!HO.name) return "Choose one of your names";
    const k = PRG.pkg && PRG.pkg.manifest ? PRG.key(PRG.pkg) : "app/…";
    return `${ic("check")}<span>Opens at <b>${esc(HO.name)}.byte/${esc(k)}</b>, your site stays</span>`;   // one line also for long names (the Run button stays in view)
  },
  // ---- picking a package: the node inspects it (manifest, rights it asks for)
  async pick(list) {
    if (!list || !list.length) return;
    const f = list[0];
    PRG.pkg = { busy: true }; PRG.err = ""; PRG.grants = null; PRG.paint();
    try {
      if (f.size > PRG_MAX) throw new Error(`A program package can be at most ${SH.size(PRG_MAX)}`);
      const zip_b64 = await SH.fileB64(f);
      const r = await meshRaw("/programs/inspect", { zip_b64 });
      if (!r) throw new Error("The node on this device is not reachable");
      if (r.error) throw new Error(r.error);
      PRG.pkg = Object.assign({ zip_b64, size: f.size, file: f.name }, r);
      PRG.grants = JSON.parse(JSON.stringify(r.grants));
      if (!HO.check) HO.checkName();
    } catch (e) { PRG.pkg = { err: errText(e, "Could not read it") }; }
    PRG.paint();
  },
  ready() { return PRG.pkg && !PRG.pkg.err && !PRG.pkg.busy && HO.check && HO.check.ok && !PRG.busy && PRG.engineOk(); },
  pkgHtml() {
    const p = PRG.pkg;
    if (!p) return `<b>Your program package</b><small>A ZIP with program.json and the WebAssembly module · up to ${SH.size(PRG_MAX)}</small>`;
    if (p.busy) return `<b>Reading …</b>`;
    if (p.err) return `<b class="ho-bad">${esc(p.err)}</b><small>Choose again</small>`;
    const m = p.manifest;
    return `<b>${esc(m.title || m.name)} <span class="pr-ver">${esc(m.version || "")}</span></b><small>${esc(m.description || "")}</small><small>${SH.size(p.wasm_bytes)} of code · ${p.www} static file${p.www === 1 ? "" : "s"}${p.replaces ? " · replaces the installed version" : ""}</small>`;
  },
  // what the program may do: the lines the node makes, with the two switches the owner decides (pay, internet)
  grantsHtml() {
    const p = PRG.pkg, g = PRG.grants;
    if (!p || p.err || p.busy || !g) return "";
    const sw = (key, on, label) => `<label class="pr-grant"><span>${esc(label)}</span><input type="checkbox" data-pr-grant="${key}" ${on ? "checked" : ""}><i></i></label>`;
    const lines = [];
    if (p.manifest.wants && p.manifest.wants.pay) lines.push(sw("pay", g.pay.on, `May send up to ${fmt(g.pay.per_day)} per day from your balance (${fmt(g.pay.per_call)} per payment)`));
    else lines.push(`<div class="pr-grant quiet"><span>Cannot send ${E.name}</span>${ic("check")}</div>`);
    if (p.manifest.wants && p.manifest.wants.net) lines.push(sw("net", g.net.on, `May reach the internet, only: ${(g.net.hosts || []).join(", ")}`));
    else lines.push(`<div class="pr-grant quiet"><span>No internet access</span>${ic("check")}</div>`);
    lines.push(`<div class="pr-grant quiet"><span>Keeps up to ${Math.max(1, Math.round(g.store.bytes / 1048576))} MB of its own data; no files, no other programs; CPU ${g.cpu.ms_per_event / 1000} s and ${g.cpu.memory_mb} MB per event${g.tick_seconds ? ` · wakes up every ${g.tick_seconds} s` : ""}</span>${ic("check")}</div>`);
    return `<div class="glass card pr-grants"><h2>${ic("shield")} What it may do</h2>${lines.join("")}<small>Everything else is impossible for it: it runs in a sandbox on this device.</small></div>`;
  },
  paint() {
    const a = $("#pr-pkg"); if (a) a.innerHTML = PRG.pkgHtml();
    const g = $("#pr-grantbox"); if (g) g.innerHTML = PRG.grantsHtml();
    const b = $("#ho-go"); if (b) b.disabled = !PRG.ready();
    const e = $("#ho-err"); if (e) e.textContent = PRG.err;
    const c = $("#pr-pkgcard"); if (c) c.classList.toggle("ok", !!(PRG.pkg && !PRG.pkg.err && !PRG.pkg.busy));
    const l = $("#ho-line"); if (l) l.innerHTML = PRG.nameLine();
    document.querySelectorAll("[data-pr-grant]").forEach((i) => (i.onchange = () => { PRG.grants[i.dataset.prGrant].on = i.checked; }));
  },
  async install() {
    if (!PRG.ready()) return;
    const name = HO.check.name, rec = (HO.mine().find((m) => m.word === name) || { rec: name }).rec, key = PRG.key(PRG.pkg);
    PRG.busy = true; PRG.err = ""; PRG.paint();
    const call = async (path, d) => { const r = await meshRaw(path, d); if (!r) throw new Error("The node on this device is not reachable"); if (r.error) throw new Error(r.error); return r; };
    try {
      const s = await call("/programs/install", { zip_b64: PRG.pkg.zip_b64, grants: PRG.grants, start: true });
      // a path under the own name: name.byte/app/<prog>; the name's site, wallet and device stay (node: names_mount)
      await call("/names/mount", { name: rec, key, kind: "app", value: s.pid });
      if (window.NM) await NM.load();
      if (window.NK) await NK.load();
      await PRG.load();
      PRG.pkg = null; PRG.grants = null; HO.name = ""; HO.check = null; PRG.busy = false;
      toast(`${name}.byte/${key} is running on this device`);
      PRG.open(s.pid, "", name + "/" + key);
    } catch (e) { PRG.busy = false; PRG.err = errText(e, "Installing failed"); PRG.paint(); }
  },
  // ---- the list of my programs
  dot(s) { return `<i class="pr-dot ${s.status}" title="${esc(s.status)}"></i>`; },
  rowHtml(s) {
    const name = PRG.nameOf(s.pid);
    const c = s.counters || {};
    const sub = [s.status === "running" ? (s.status_text || "running") : s.status === "crashed" ? "stopped after errors" : "stopped",
      c.http ? `${c.http} request${c.http === 1 ? "" : "s"}` : "", c.paid ? `${fmt(c.paid)} paid` : ""].filter(Boolean).join(" · ");
    return `<div class="pr-row" data-pid="${esc(s.pid)}">
      <button class="row pr-main" data-pr-open="${esc(s.pid)}" data-pr-name="${esc(name)}">${PRG.dot(s)}<div class="t"><b>${esc(name ? PRG.addr(name) : s.title)}</b><small>${esc(s.title)} ${esc(s.version)} · ${esc(sub)}</small></div>${ic("ho_open")}</button>
      <div class="pr-acts">
        <button class="round glassy small" data-pr-toggle="${esc(s.pid)}" aria-label="${s.status === "running" ? "Stop" : "Start"}">${ic(s.status === "running" ? "pr_stop" : "pr_play")}</button>
        <button class="round glassy small" data-pr-log="${esc(s.pid)}" aria-label="Log">${ic("pr_log")}</button>
        <button class="round glassy small" data-pr-cog="${esc(s.pid)}" aria-label="Settings">${ic("pr_cog")}</button>
      </div></div>`;
  },
  pageHtml() {
    const engine = PRG.info ? PRG.info.engine : null;
    const step = (icon, label) => `<div class="ho-step"><span class="round glassy">${ic(icon)}</span><b>${label}</b></div>`;
    const mine = PRG.mine();
    return `
  <div class="glass card ho-how">
    <div class="ho-steps">${step("ho_build", "Write it in any language")}<i>${ic("arrow")}</i>${step("pr_pkg", "Drop the package in")}<i>${ic("arrow")}</i>${step("pr_prog", esc((HO.name || "yourname") + ".byte/app/…"))}</div>
    <small>Forms, APIs, bots: it runs on your device, in a sandbox, with only the rights you give</small>
  </div>
  ${PRG.info && !PRG.engineOk() ? `<div class="glass card"><div class="empty">This device cannot run programs yet<small>No program engine for this device yet. Hosting a web site works here too.</small></div></div>` : ""}
  <div class="glass card ho-pkgcard ${PRG.pkg && !PRG.pkg.err && !PRG.pkg.busy ? "ok" : ""}" id="pr-pkgcard">
    <div class="ho-picks"><label class="round glassy ho-pick" aria-label="Choose a program package">${ic("pr_pkg")}<input type="file" id="pr-zip" accept=".zip,application/zip" hidden></label></div>
    <div class="ho-pkg" id="pr-pkg">${PRG.pkgHtml()}</div>
  </div>
  <div id="pr-grantbox">${PRG.grantsHtml()}</div>
  <div class="glass card ho-namecard">
    <div class="ho-line" id="ho-line">${PRG.nameLine()}</div>
    ${HO.mine().length ? `<div class="chips ho-mine">${HO.mine().map((m) => `<button class="chip ${HO.name === m.word ? "on" : ""}" data-ho-name="${esc(m.word)}">${ic("br_globe", "i")} ${esc(m.word)}.byte</button>`).join("")}</div>`
      : `<div class="center"><button class="chip on" id="ho-choose">${ic("at", "i")} Choose your name</button></div>`}
  </div>
  <div class="center ho-gobox"><button class="round large" id="ho-go" aria-label="Run on BYTE" ${PRG.ready() ? "" : "disabled"}>${ic("pr_play")}</button>
    <small class="ho-note">Runs on this device · answers the BYTE network · ${engine && engine.name ? esc(engine.name) : "sandbox"}</small><div class="ho-err" id="ho-err">${esc(PRG.err)}</div></div>
  ${mine.length ? `<div class="glass card ho-sites pr-list"><h2>${ic("pr_prog")} My programs</h2>${mine.slice(0, 6).map(PRG.rowHtml).join("")}</div>` : ""}`;
  },
  after() {
    const i = $("#pr-zip"); if (i) i.onchange = () => PRG.pick(i.files);
    const g = $("#ho-go"); if (g) g.onclick = () => PRG.install();
    document.querySelectorAll("[data-pr-open]").forEach((b) => (b.onclick = () => PRG.open(b.dataset.prOpen, "", b.dataset.prName || "")));
    document.querySelectorAll("[data-pr-toggle]").forEach((b) => (b.onclick = async () => {
      const s = PRG.mine().find((x) => x.pid === b.dataset.prToggle); if (!s) return;
      const r = await meshRaw(s.status === "running" ? "/programs/stop" : "/programs/start", { pid: s.pid });
      if (r && r.error) toast(r.error); await PRG.load();
    }));
    document.querySelectorAll("[data-pr-log]").forEach((b) => (b.onclick = () => PRG.showLog(b.dataset.prLog)));
    document.querySelectorAll("[data-pr-cog]").forEach((b) => (b.onclick = () => PRG.showSettings(b.dataset.prCog)));
    PRG.paint();
    if (!PRG.info) PRG.load();
  },
  // ---- sheets: log and settings
  sheetBox() {
    let s = $("#pr-sheet");
    if (!s) { s = document.createElement("div"); s.id = "pr-sheet"; s.className = "pr-sheet"; document.body.appendChild(s); }
    return s;
  },
  closeSheet() { const s = $("#pr-sheet"); if (s) s.remove(); },
  async showLog(pid) {
    const s = PRG.mine().find((x) => x.pid === pid); if (!s) return;
    const r = await meshRaw(`/programs/${pid}/log?n=200`);
    const lines = (r && r.lines) || [];
    const b = PRG.sheetBox();
    b.innerHTML = `<div class="glass pr-sheet-in"><div class="pr-sheet-head">${PRG.dot(s)}<b>${esc(s.title)}</b><small>${esc(s.status_text || s.status)}</small><button class="round glassy small" id="pr-sheet-x" aria-label="Close">${ic("fd_x")}</button></div>
      <pre class="pr-log" id="pr-log">${lines.length ? lines.map(esc).join("\n") : "Nothing logged yet"}</pre>
      <div class="chips"><button class="chip" id="pr-log-refresh">Refresh</button>${s.config && s.config.test_mode ? `<button class="chip" id="pr-log-test">Simulate a transfer</button>` : ""}</div></div>`;
    $("#pr-sheet-x").onclick = PRG.closeSheet;
    $("#pr-log-refresh").onclick = () => PRG.showLog(pid);
    const t = $("#pr-log-test"); if (t) t.onclick = async () => {
      const from = "0x" + Array.from(crypto.getRandomValues(new Uint8Array(20))).map((x) => x.toString(16).padStart(2, "0")).join("");
      const r2 = await meshRaw("/programs/event", { pid, event: { kind: "test", from, value: "1000000" } });
      toast(r2 && r2.result ? (r2.result.unmatched ? "Simulated: a transfer from an unknown sender (no order) was kept as unmatched" : r2.result.paid ? `Simulated: ${fmt(r2.result.paid)} paid` : JSON.stringify(r2.result).slice(0, 120)) : (r2 && r2.error) || "No answer");
      PRG.showLog(pid);
    };
    const l = $("#pr-log"); if (l) l.scrollTop = l.scrollHeight;
  },
  async showSettings(pid) {
    const s = PRG.mine().find((x) => x.pid === pid); if (!s) return;
    const g = s.grants, schema = s.config_schema || [], cfg = s.config || {};
    const fields = schema.length ? schema.map((f) => `<label class="pr-field"><span>${esc(f.label || f.key)}</span>${f.type === "bool"
      ? `<input type="checkbox" data-pr-cfg="${esc(f.key)}" data-type="bool" ${cfg[f.key] ? "checked" : ""}>`
      : `<input type="${f.type === "number" ? "number" : "text"}" data-pr-cfg="${esc(f.key)}" data-type="${esc(f.type || "text")}" value="${esc(cfg[f.key] === undefined || cfg[f.key] === null ? "" : String(cfg[f.key]))}" autocomplete="off" spellcheck="false">`}${f.help ? `<small>${esc(f.help)}</small>` : ""}</label>`).join("")
      : `<textarea class="pr-json" data-pr-cfgjson="1" rows="6" spellcheck="false">${esc(JSON.stringify(cfg, null, 1))}</textarea>`;
    const b = PRG.sheetBox();
    b.innerHTML = `<div class="glass pr-sheet-in"><div class="pr-sheet-head">${PRG.dot(s)}<b>${esc(s.title)}</b><small>${esc(s.version)} · ${esc(PRG.nameOf(pid) ? PRG.addr(PRG.nameOf(pid)) : "no name")}</small><button class="round glassy small" id="pr-sheet-x" aria-label="Close">${ic("fd_x")}</button></div>
      <h2>Rights</h2>
      <label class="pr-grant"><span>May send ${E.name}: up to <input type="number" min="0" step="0.01" id="pr-pay-day" value="${fromUnits(g.pay.per_day)}"> per day, <input type="number" min="0" step="0.01" id="pr-pay-call" value="${fromUnits(g.pay.per_call)}"> per payment</span><input type="checkbox" id="pr-pay-on" ${g.pay.on ? "checked" : ""}><i></i></label>
      <label class="pr-grant"><span>May reach the internet, only these hosts: <input type="text" id="pr-net-hosts" value="${esc((g.net.hosts || []).join(", "))}" placeholder="rpc.example.org" spellcheck="false"></span><input type="checkbox" id="pr-net-on" ${g.net.on ? "checked" : ""}><i></i></label>
      <div class="pr-grant quiet"><span>Wakes up every <input type="number" min="0" id="pr-tick" value="${g.tick_seconds}"> s (0 = never) · CPU ${g.cpu.ms_per_event / 1000} s and ${g.cpu.memory_mb} MB per event · ${Math.max(1, Math.round(g.store.bytes / 1048576))} MB of data</span></div>
      <h2>Settings of the program</h2>${fields}
      <div class="pr-stats"><small>${(s.counters || {}).events || 0} events · ${(s.counters || {}).http || 0} requests · ${fmt((s.counters || {}).paid || 0)} paid · today ${fmt((s.today || {}).pay || 0)} · ${Math.round(((s.counters || {}).fuel || 0) / 1e6)} M instructions · ${s.memory_pages ? Math.round(s.memory_pages / 16) : 0} MB in use · ${s.last_error ? "last error: " + esc(s.last_error) : ""}</small></div>
      <div class="chips"><button class="chip on" id="pr-save">Save</button><button class="chip" id="pr-delete">Remove program</button></div></div>`;
    $("#pr-sheet-x").onclick = PRG.closeSheet;
    $("#pr-save").onclick = async () => {
      const grants = JSON.parse(JSON.stringify(g));
      grants.pay = { on: $("#pr-pay-on").checked, per_day: toUnits($("#pr-pay-day").value), per_call: toUnits($("#pr-pay-call").value) };   // typed in BYTE, the node takes units (1 BYTE = 100)
      if (isNaN(grants.pay.per_day) || isNaN(grants.pay.per_call)) return toast("Choose an amount first");   // «1e5», three decimals: never saved as 0 = no limit (task eedf)
      grants.net = { on: $("#pr-net-on").checked, hosts: $("#pr-net-hosts").value.split(/[,\s]+/).filter(Boolean), per_day: g.net.per_day };
      grants.tick_seconds = +$("#pr-tick").value || 0;
      let config = cfg;
      const tj = document.querySelector("[data-pr-cfgjson]");
      if (tj) { try { config = JSON.parse(tj.value); } catch (e) { return toast("Settings are not valid JSON"); } }
      else { config = Object.assign({}, cfg); document.querySelectorAll("[data-pr-cfg]").forEach((i) => { const k = i.dataset.prCfg; config[k] = i.dataset.type === "bool" ? i.checked : i.dataset.type === "number" ? (i.value === "" ? "" : +i.value) : i.value; }); }
      const r1 = await meshRaw("/programs/grants", { pid, grants }); if (r1 && r1.error) return toast(r1.error);
      const r2 = await meshRaw("/programs/config", { pid, config }); if (r2 && r2.error) return toast(r2.error);
      toast("Saved"); PRG.closeSheet(); PRG.load();
    };
    $("#pr-delete").onclick = async () => { const r = await meshRaw("/programs/delete", { pid }); if (r && r.error) return toast(r.error); toast("Program removed"); PRG.closeSheet(); PRG.load(); };
  },
  // ---- the Browser: a program answers like a web server; same frame and CSP as a hosted site (hosting.js SITE)
  open(pid, path, domain, method, body, noHistory) {
    path = String(path || "").replace(/^\/+/, "");
    const target = domain ? `https://${PRG.addr(domain)}/${path}` : `byte-app:${pid}/${path}`;   // domain may carry the path: word/app/x
    if (S.page !== "mesh") { S.back.push(S.page); S.page = "mesh"; }
    SITE.known[target] = { id: pid, path, domain: domain || "", app: true };
    if (!noHistory && window.FD && (method || "GET") === "GET") FD.push(target);
    S.opt = { target, site: { id: pid, path, domain: domain || "", app: true, method: method || "GET", body: body || "", seq: Date.now() }, way: { kind: "byte" } };
    SITE.cur = S.opt.site; PRG.cur = S.opt.site;
    draw();
  },
  async fetch(o, method, path, body) {
    const q = path.split("?");
    return meshRaw("/programs/fetch", { pid: o.id, method: method || "GET", path: q[0], query: q[1] || "", body: body || "",
      headers: body ? { "content-type": "application/x-www-form-urlencoded" } : {} });
  },
  async mount() {
    const o = (S.opt || {}).site, fr = $("#site-frame"), box = $("#page-frame");
    if (!o || !o.app || !fr || !box) return;
    const key = o.id + "/" + o.path + "/" + o.method + "/" + o.seq;
    if (fr.dataset.key === key) return;
    fr.dataset.key = key; SITE.cur = o; PRG.cur = o;
    const my = ++SITE.gen, t0 = Date.now();
    box.classList.add("site-loading");
    // scripts off (Android: the shell's bridge would be visible in the frame): the app itself reads clicks and form submits
    fr.onload = () => {
      if (SITE.js()) return;
      try {
        const d = fr.contentDocument; if (!d) return;
        // the sandbox has no allow-forms: the browser drops a submit before any event, so the app takes the submit button's
        // click (and Enter in a field) and sends the form to the program itself
        const send = (f) => {
          if (!f || !f.getAttribute) return;
          const s = []; try { new FormData(f).forEach((v, k) => { if (typeof v === "string") s.push(encodeURIComponent(k) + "=" + encodeURIComponent(v)); }); } catch (x) { /* nothing to send */ }
          PRG.form({ method: (f.getAttribute("method") || "get").toUpperCase(), path: f.getAttribute("data-bf") || "", body: s.join("&") });
        };
        d.addEventListener("click", (e) => {
          const a = e.target && e.target.closest && e.target.closest("a[href],area[href]");
          if (a) {
            const b = a.getAttribute("data-bn"), h = a.getAttribute("href") || "";
            if (!b && h.charAt(0) === "#" && h.length > 1) return;
            e.preventDefault(); SITE.nav(b || "r:" + h); return;
          }
          const btn = e.target && e.target.closest && e.target.closest("button,input[type=submit],input[type=image]");
          if (btn && btn.form && (btn.tagName !== "BUTTON" || !btn.getAttribute("type") || btn.getAttribute("type") === "submit")) { e.preventDefault(); send(btn.form); }
        }, true);
        d.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target && e.target.tagName === "INPUT" && e.target.form) { e.preventDefault(); send(e.target.form); } }, true);
        d.addEventListener("submit", (e) => { e.preventDefault(); send(e.target); }, true);
      } catch (e) { /* not readable: links and forms stay still */ }
    };
    try {
      const r = await PRG.fetch(o, o.method, o.path, o.body);
      if (my !== SITE.gen) return;
      if (!r) throw new Error("The node on this device is not reachable");
      if (r.error) throw new Error(r.error);
      const w = r.where || {};
      if (S.opt && S.opt.site === o) { S.opt.way = { kind: "byte", noJs: !SITE.js(), own: !!w.own, via: w.own ? "" : "a BYTE device" + (w.route ? ` · ${Math.max(0, w.route.length - 2)} relay${w.route.length === 3 ? "" : "s"}` : ""), cost: w.cost }; S.opt.data = w.bytes || (r.body || "").length; }
      const ct = String((r.headers || {})["content-type"] || "");
      let html;
      if (/html/.test(ct)) html = await PRG.page(o, r.body || "");
      else if (r.body_b64 && /^image\//.test(ct)) html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:"><body style="margin:0;display:grid;place-items:center;min-height:100vh"><img style="max-width:100%" src="data:${ct};base64,${r.body_b64}"></body>`;
      else html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><body style="margin:0;font:14px/1.5 ui-monospace,monospace;padding:16px;color:#222"><div style="color:#888;font-size:12px;margin-bottom:8px">${r.status} · ${esc(ct || "text")}</div><pre style="white-space:pre-wrap;margin:0">${esc(String(r.body || (r.body_b64 ? "(binary)" : "")).slice(0, 200000))}</pre></body>`;
      fr.srcdoc = html;
      const m = $(".fd-meta2"); if (m && window.FD) m.innerHTML = FD.wayHtml(S.opt || {});
      Core.diag("page", { target: (S.opt || {}).target, program: o.domain || o.id, status: r.status, bytes: (r.body || "").length, way: (S.opt || {}).way || null, ms: Date.now() - t0 });
    } catch (e) {
      if (my !== SITE.gen) return;
      box.innerHTML = `<div class="empty">${esc(e.message || "Not reachable")}<small>Nobody in reach runs this program right now.</small></div>`;
    }
    box.classList.remove("site-loading");
  },
  // the program's HTML into the safe frame: links come back as messages (like a site), FORMS too (the program answers them),
  // stylesheets and pictures of the package are fetched and put in as data: addresses
  async page(o, text) {
    const d = new DOMParser().parseFromString(text, "text/html");
    const js = SITE.js();
    d.querySelectorAll("base,meta[http-equiv],iframe,frame,object,embed,portal").forEach((x) => x.remove());
    const asset = async (ref) => {
      const p = SITE.resolve(ref, o.path); if (!p) return null;
      try { const r = await PRG.fetch(o, "GET", p); if (!r || r.error || r.status !== 200) return null; const ct = String((r.headers || {})["content-type"] || "application/octet-stream").split(";")[0];
        return `data:${ct};base64,${r.body_b64 || btoa(unescape(encodeURIComponent(r.body || "")))}`; } catch (e) { return null; }
    };
    for (const l of [...d.querySelectorAll("link")]) {
      const rel = (l.getAttribute("rel") || "").toLowerCase();
      if (/stylesheet/.test(rel)) { const u = await asset(l.getAttribute("href")); if (u) l.setAttribute("href", u); else l.remove(); }
      else if (/icon/.test(rel)) { const u = await asset(l.getAttribute("href")); if (u) l.setAttribute("href", u); else l.remove(); }
      else l.remove();
    }
    for (const im of [...d.querySelectorAll("img,source,video,audio")].slice(0, 40)) {
      const u = await asset(im.getAttribute("src")); if (u) im.setAttribute("src", u); else im.removeAttribute("src");
      im.removeAttribute("srcset");
    }
    d.querySelectorAll("script[src]").forEach((x) => x.remove());
    if (!js) d.querySelectorAll("script").forEach((x) => x.remove());
    d.querySelectorAll("a[href],area[href]").forEach((a) => {
      const h = (a.getAttribute("href") || "").trim();
      if (h.startsWith("#")) return;
      const p = SITE.resolve(h, o.path);
      if (p !== null) a.setAttribute("data-bn", "p:" + p);
      else if (/^(https?:\/\/|byte-share:)/i.test(h)) a.setAttribute("data-bn", "u:" + h);
      a.setAttribute("href", "#"); a.removeAttribute("target");
    });
    d.querySelectorAll("form").forEach((f) => { const act = f.getAttribute("action") || ""; const p = SITE.resolve(act || o.path, o.path); f.setAttribute("data-bf", p || o.path); f.removeAttribute("action"); f.removeAttribute("target"); });
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const csp = `default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline' data:; script-src ${js ? "'unsafe-inline' data:" : `'nonce-${nonce}'`}; connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'`;
    const meta = d.createElement("meta"); meta.setAttribute("http-equiv", "Content-Security-Policy"); meta.setAttribute("content", csp);
    const nav = d.createElement("script"); if (!js) nav.setAttribute("nonce", nonce);
    nav.textContent = `document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href],area[href]");if(!a)return;var b=a.getAttribute("data-bn"),h=a.getAttribute("href")||"";if(!b&&h.charAt(0)==="#"&&h.length>1)return;e.preventDefault();parent.postMessage({byteNav:b||("r:"+h)},"*");},true);`
      + `document.addEventListener("submit",function(e){e.preventDefault();var f=e.target;if(!f||!f.getAttribute)return;var s=[];try{new FormData(f).forEach(function(v,k){if(typeof v==="string")s.push(encodeURIComponent(k)+"="+encodeURIComponent(v));});}catch(x){}parent.postMessage({byteForm:{method:(f.getAttribute("method")||"get").toUpperCase(),path:f.getAttribute("data-bf")||"",body:s.join("&")}},"*");},true);`;
    const cs = d.createElement("meta"); cs.setAttribute("charset", "utf-8");
    d.head.prepend(cs, meta, nav);
    return "<!doctype html>\n" + d.documentElement.outerHTML;
  },
  form(f) {
    const c = PRG.cur; if (!c || !f || typeof f.path !== "string") return;
    const path = f.path.replace(/^\/+/, "");
    if (f.method === "POST") PRG.open(c.id, path, c.domain, "POST", String(f.body || "").slice(0, 100000));
    else PRG.open(c.id, path + (f.body ? "?" + String(f.body).slice(0, 4000) : ""), c.domain, "GET");
  },
};
window.PRG = PRG;

// ---- Host page: two ways, Web site | Program (segmented switch above the drop-in card)
HO.kind = HO.kind || "site";
{
  const basePage = PAGES.hosting, baseAfter = AFTER.hosting;
  const seg = () => `<div class="glass pr-seg" role="tablist"><button class="${HO.kind === "site" ? "on" : ""}" data-ho-kind="site" role="tab">${ic("ho_host")}Web site</button><button class="${HO.kind === "program" ? "on" : ""}" data-ho-kind="program" role="tab">${ic("pr_prog")}Program</button></div>`;
  PAGES.hosting = () => {
    if (HO.kind !== "program") { const h = basePage(); const i = h.indexOf('<div class="glass card ho-pkgcard'); return i < 0 ? h : h.slice(0, i) + seg() + h.slice(i); }
    const h = PRG.pageHtml(); const i = h.indexOf('<div class="glass card ho-pkgcard');
    return `<div class="ho">${i < 0 ? h : h.slice(0, i) + seg() + h.slice(i)}</div>`;
  };
  AFTER.hosting = () => {
    document.querySelectorAll("[data-ho-kind]").forEach((b) => (b.onclick = () => { HO.kind = b.dataset.hoKind; HO.err = ""; PRG.err = ""; draw(true); }));
    if (HO.kind !== "program") return baseAfter();
    document.querySelectorAll("[data-ho-name]").forEach((b) => (b.onclick = () => { HO.name = b.dataset.hoName; draw(true); HO.checkName(); }));
    const ch = $("#ho-choose"); if (ch) ch.onclick = () => { if (window.NK) { NK.back = "hosting"; NK.check = null; } go("nicknew"); };
    PRG.after();
    // the own names (@word from NK, older domains from NM) as on the web site side: without them Run stayed disabled (task 6246)
    if (window.NM && !NM.info) NM.load().then(() => { if (S.page === "hosting") { HO.check = null; draw(true); } });
    if (window.NK && !NK.info) NK.load().then(() => { if (S.page === "hosting") { HO.check = null; draw(true); } });
    if (!HO.check || !HO.mine().some((x) => x.word === HO.name)) HO.checkName();
  };
  // HO.paint (name line, go button) is called by HO.checkName: in program mode it must touch the program page
  const basePaint = HO.paint;
  HO.paint = () => { if (HO.kind === "program" && S.page === "hosting") return PRG.paint(); return basePaint(); };
  // the Browser frame: a program's page is mounted by PRG, a site's by SITE
  const baseMount = SITE.mount;
  SITE.mount = async () => { const o = (S.opt || {}).site; if (o && o.app) return PRG.mount(); return baseMount(); };
  const baseNav = SITE.nav;
  SITE.nav = (t) => {
    const c = SITE.cur;
    if (c && c.app && typeof t === "string") {
      if (t.startsWith("p:")) return PRG.open(c.id, t.slice(2), c.domain);
      if (t.startsWith("r:")) { const p = SITE.resolve(t.slice(2), c.path); if (p !== null) return PRG.open(c.id, p, c.domain); t = "u:" + t.slice(2); }
    }
    return baseNav(t);
  };
  const baseReload = SITE.reload;
  SITE.reload = () => { const o = (S.opt || {}).site; if (o && o.app) { o.seq = Date.now(); const fr = $("#site-frame"); if (fr) fr.dataset.key = ""; return PRG.mount(); } return baseReload(); };
  window.addEventListener("message", (e) => {
    const fr = $("#site-frame");
    if (!fr || e.source !== fr.contentWindow || !e.data || !e.data.byteForm) return;
    PRG.form(e.data.byteForm);
  });
  // names: yourname.byte that points to a program opens it; the name picker offers running programs
  if (window.NM) {
    const baseOpen = NM.open;
    NM.open = (r, target) => {
      const t = (r.targets || [])[0];
      if (t && t.kind === "app") {
        let path = ""; try { path = decodeURIComponent(new URL(/^[a-z]+:\/\//i.test(target) ? target : "https://" + target).pathname).replace(/^\/+/, ""); } catch (e) { /* start page */ }
        PRG.open(t.value, path, (r.sub ? r.sub + "." : "") + r.name);
        return true;
      }
      return baseOpen(r, target);
    };
    const baseTargets = NM.targets;
    NM.targets = async () => {
      const out = await baseTargets();
      if (!PRG.info) { try { PRG.info = await meshRaw("/programs"); } catch (e) { /* no node */ } }
      PRG.mine().forEach((s) => out.push({ label: s.title + " (program)", kind: "app", value: s.pid }));
      return out;
    };
  }
}
