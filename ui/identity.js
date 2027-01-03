// BYTE app · One identity (owner 16.12.2026): web-like paths under a name and the automatic short address.
//   name.byte/<folder>        another web site under the same name
//   name.byte/app/<program>   a program (sandbox, Host > Program)
//   name.byte/live/<channel>  a live channel (Host > Go live)
//   lime-river-fox.id.byte    the short address every identity has for free (from the account key, no purchase)
// Loaded after nick.js, live.js, programs.js, hosting.js and mychat.js: it only wraps NM.open (the browser), adds the
// «Paths» card to My names, the short address to My names and My profile, and one chat per person in the chat list.
// Node side: byte-mesh mesh/identity.py, mesh/idnode.py, /api/names/mount, /api/identity, /api/identity/mount.
(function () {
  Object.assign(I, {
    id_copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    id_close: '<path d="M7 7l10 10M17 7 7 17"/>',
  });
  const ID = (window.ID = { sheet: null, busy: false });
  const call = async (path, d) => { const r = await meshRaw(path, d); if (r && r.error) throw new Error(r.error); return r; };
  const label = (n) => String(n || "").replace(/^@/, "");
  const slug = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "site";
  ID.info = () => (window.NM && NM.info && NM.info.identity) || null;
  ID.copy = async (text) => { try { await navigator.clipboard.writeText(text); toast(`Copied: ${text}`); } catch (e) { toast(text); } };
  ID.share = async (addr) => {
    const text = `My BYTE address: ${addr}\nOpen BYTE and type it in Browse.`;
    if (window.BYTEHost && window.BYTEHost.share) return window.BYTEHost.share(text);
    if (navigator.share) { try { await navigator.share({ title: "BYTE", text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    ID.copy(addr);
  };

  // ---- where a path can be shown: own names (@word = word.byte, older domains) and the short address
  ID.places = () => {
    const out = [];
    const nk = (window.NK && NK.info) || {}, nm = (window.NM && NM.info) || {};
    (nk.nicks || []).filter((m) => m.status !== "free").forEach((m) => out.push({ key: m.name, host: label(m.name) + ".byte", entries: m.entries || {}, main: m.name === nk.nick }));
    (nm.mine || []).forEach((m) => { if (!out.some((x) => x.host === m.name + ".byte")) out.push({ key: m.name, host: m.name + ".byte", entries: m.entries || {} }); });
    const id = ID.info();
    if (id) out.push({ key: "", host: id.address, entries: id.entries || {}, short: true });
    return out;
  };
  // ---- what can be shown there: own sites (a Publish with an index.html), programs, live channels
  ID.things = () => {
    const out = [];
    (((window.SH && SH.data) || {}).mine || []).filter((v) => (v.files || []).some((f) => /(^|\/)index\.html$/i.test(f.name)))
      .forEach((v) => out.push({ kind: "content", value: v.id, title: v.title || "Site", icon: "ho_host", what: "Web site", key: slug(v.title) }));
    (window.PRG ? PRG.mine() : []).forEach((p) => out.push({ kind: "app", value: p.pid, title: p.title || p.name, icon: "pr_prog", what: "Program", key: "app/" + slug(p.name || p.title) }));
    ((((window.LIVE && LIVE.z) || {}).mine) || []).filter((c) => c.on).forEach((c) => out.push({ kind: "stream", value: (LIVE.z.node || "") + "/" + c.name, title: c.title || c.name, icon: "lv_live", what: "Live channel", key: "live/" + c.name, channel: c.name }));
    return out;
  };
  ID.label = (t) => {
    const things = ID.things(); const x = things.find((y) => y.kind === t.kind && (y.value === t.value || (t.kind === "stream" && t.value.endsWith("/" + y.channel))));
    if (x) return `${x.what} · ${x.title}`;
    return t.kind === "stream" ? "Live channel " + String(t.value).split("/").pop() : t.kind === "app" ? "Program" : t.kind === "content" ? "Web site" : t.kind;
  };
  ID.rows = () => {
    const rows = [];
    ID.places().forEach((p) => Object.keys(p.entries).filter((k) => k !== "").sort().forEach((k) => {
      const t = (p.entries[k] || [])[0]; if (!t) return;
      rows.push(`<div class="row id-path"><div class="tile quiet">${ic(t.kind === "stream" ? "lv_live" : t.kind === "app" ? "pr_prog" : "br_globe")}</div><div class="t"><b>${esc(p.host)}/${esc(k)}</b><small>${esc(ID.label(t))}</small></div>
        <button class="round glassy small-round" data-id-open="${esc(p.host + "/" + k)}" aria-label="Open ${esc(p.host)}/${esc(k)}">${ic("ho_open")}</button>
        <button class="round glassy small-round" data-id-off="${esc(p.key)}" data-id-key="${esc(k)}" aria-label="Take ${esc(k)} off">${ic("id_close")}</button></div>`);
    }));
    return rows.join("");
  };
  // the «Paths» card on My names: what is shown where, and «Add a path»
  ID.card = () => {
    if (!ID.info()) return "";
    const rows = ID.rows();
    return `<div class="glass card id-paths"><h2>${ic("br_globe")} Web paths</h2>
      ${rows || `<p class="subline">Like the web: <b>name.byte/shop</b> another site, <b>name.byte/app/…</b> a program, <b>name.byte/live/…</b> a live channel. Visitors type the address in Browse.</p>`}
      <div class="row" data-id-add="1"><div class="tile quiet">${ic("plus")}</div><div class="t"><b>Add a path</b><small>${ID.things().length ? "Pick a site, program or live channel" : "Publish a site, a program or go live first"}</small></div>${ic("arrow")}</div></div>`;
  };
  ID.shortCard = (where) => {
    const id = ID.info(); if (!id) return "";
    const own = ID.places().filter((p) => !p.short).length;
    return `<div class="glass card id-short"><div class="row"><div class="tile ${id.public ? "" : "quiet"}">${ic("at")}</div><div class="t"><b>${esc(id.address)}</b><small>${own ? "Your free short address, next to your name" : "Your free address · no name to buy"}${id.devices > 1 ? ` · ${id.devices} devices, one identity` : ""}${id.mix_up ? ` · two identities share these words, yours in full: ${esc(id.full)}` : ""}</small></div>
      <button class="round glassy small-round" data-id-copy="${esc(id.address)}" aria-label="Copy the short address">${ic("id_copy")}</button>
      <button class="round glassy small-round" data-id-share="${esc(id.address)}" aria-label="Share the short address">${ic("send")}</button></div>
      ${where === "profile" ? "" : `<small class="subline">Paths work here too: <b>${esc(id.address)}/live/gps</b>. Nothing is public until you add a path.</small>`}</div>`;
  };
  ID.bind = () => {
    document.querySelectorAll("[data-id-copy]").forEach((b) => (b.onclick = () => ID.copy(b.dataset.idCopy)));
    document.querySelectorAll("[data-id-share]").forEach((b) => (b.onclick = () => ID.share(b.dataset.idShare)));
    document.querySelectorAll("[data-id-open]").forEach((b) => (b.onclick = () => { if (window.FD) FD.openAddress(b.dataset.idOpen); }));
    document.querySelectorAll("[data-id-off]").forEach((b) => (b.onclick = () => ID.mount(b.dataset.idOff, b.dataset.idKey, null, null)));
    const add = document.querySelector("[data-id-add]"); if (add) add.onclick = () => ID.openSheet();
  };
  ID.mount = async (place, key, kind, value) => {
    if (ID.busy) return;
    ID.busy = true;
    try {
      if (place) await call("/names/mount", { name: place, key, kind, value });
      else await call("/identity/mount", { key, kind, value });
      toast(value ? `Shown at ${(ID.places().find((p) => p.key === place) || {}).host || "your address"}/${key}` : `${key} taken off`);
      ID.sheet = null; const s = $("#id-sheet"); if (s) s.remove();
      if (window.NK) NK.info = null; if (window.NM) NM.info = null;
      await Promise.all([window.NK ? NK.load() : null, window.NM ? NM.load() : null]);
      draw(true);
    } catch (e) { toast(errText(e, "Did not work")); }
    ID.busy = false;
  };

  // ---- the sheet: 1 where, 2 what, 3 (sites) the folder word, then Save
  ID.openSheet = () => { ID.sheet = { place: (ID.places().find((p) => p.main) || ID.places()[0] || {}).key ?? "", thing: null, folder: "" }; ID.paintSheet(); };
  ID.paintSheet = () => {
    let s = $("#id-sheet");
    if (!s) { s = document.createElement("div"); s.id = "id-sheet"; s.className = "pr-sheet"; document.body.appendChild(s); }
    const st = ID.sheet, places = ID.places(), things = ID.things();
    const place = places.find((p) => p.key === st.place) || places[0] || { host: "", entries: {} };
    const t = st.thing;
    const key = t ? (t.kind === "content" ? (st.folder || t.key) : t.key) : "";
    const taken = key && place.entries && place.entries[key];
    s.innerHTML = `<div class="glass card pr-sheet-in" role="dialog" aria-label="Add a path">
      <div class="pr-sheet-head"><div class="tile">${ic("br_globe")}</div><b>Add a path</b><button class="round glassy small-round" id="id-close" aria-label="Close">${ic("id_close")}</button></div>
      <div class="subline">Where</div><div class="chips">${places.map((p) => `<button class="chip ${p.key === place.key ? "on" : ""}" data-id-place="${esc(p.key)}">${esc(p.host)}</button>`).join("")}</div>
      <div class="subline">What</div>${things.length ? things.map((x, i) => `<div class="row ${t === x ? "on" : ""}" data-id-thing="${i}"><div class="tile ${t === x ? "" : "quiet"}">${ic(x.icon)}</div><div class="t"><b>${esc(x.title)}</b><small>${esc(x.what)} · ${esc(place.host)}/${esc(x.kind === "content" ? (st.folder || x.key) : x.key)}</small></div>${t === x ? ic("check") : ""}</div>`).join("")
      : `<p class="subline">Nothing to show yet: publish a web site (Host), install a program (Host > Program) or switch a live channel on (Host > Go live).</p>`}
      ${t && t.kind === "content" ? `<div class="subline">Folder</div><input id="id-folder" class="field" maxlength="24" placeholder="${esc(t.key)}" value="${esc(st.folder)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Folder name">` : ""}
      <div class="subline">${t ? `Visitors open <b>${esc(place.host)}/${esc(key)}</b>${taken ? " · replaces what is there now" : ""}` : "Pick what to show"}</div>
      <div class="lv-btns"><button class="chip" id="id-cancel">Not now</button><button class="chip on" id="id-save" ${t && key && !ID.busy ? "" : "disabled"}>${ic("check")}Show it</button></div></div>`;
    const close = () => { ID.sheet = null; s.remove(); };
    $("#id-close").onclick = close; $("#id-cancel").onclick = close;
    s.onclick = (e) => { if (e.target === s) close(); };
    s.querySelectorAll("[data-id-place]").forEach((b) => (b.onclick = () => { st.place = b.dataset.idPlace; ID.paintSheet(); }));
    s.querySelectorAll("[data-id-thing]").forEach((r) => (r.onclick = () => { st.thing = things[+r.dataset.idThing]; st.folder = ""; ID.paintSheet(); }));
    const f = $("#id-folder");
    if (f) { f.oninput = () => { const v = f.value.toLowerCase().replace(/[^a-z0-9-]/g, ""); if (v !== f.value) f.value = v; st.folder = v; const b = $("#id-save"); if (b) b.disabled = !(st.folder || t.key); }; }
    $("#id-save").onclick = () => { if (!t) return; ID.mount(place.key, t.kind === "content" ? (st.folder || t.key) : t.key, t.kind, t.value); };   // the folder as typed by now
  };

  // ---- My names: short address + Web paths; My profile: the short address
  if (window.NK) {
    const nickPage = PAGES.nick, nickAfter = AFTER.nick;
    PAGES.nick = function () { return nickPage.apply(this, arguments) + ID.shortCard("names") + ID.card(); };
    AFTER.nick = function () { nickAfter.apply(this, arguments); ID.bind(); if (window.NM && !NM.info) NM.load(); if (window.SH && !SH.data) SH.load(); if (window.PRG && !PRG.info) PRG.load && PRG.load(); if (window.LIVE && !LIVE.z) LIVE.load(); };
    PAGES.names = () => PAGES.nick();
    AFTER.names = () => AFTER.nick();
    const mp = PAGES.myprofile, mpA = AFTER.myprofile;
    PAGES.myprofile = function () { return mp.apply(this, arguments); };   // 0b7f: the short address sits on My names, not a second time here
    AFTER.myprofile = function () { mpA && mpA.apply(this, arguments); ID.bind(); if (window.NM && !NM.info) NM.load(); };
  }

  // ---- the browser: a resolved address opens a site, a program or a live channel, with the rest of the path
  if (window.NM) {
    const base = NM.open;
    NM.open = (r, target) => {
      const t = (r.targets || [])[0];
      if (r.short && !t) {
        $("#page-frame").innerHTML = `<div class="glass card"><div class="empty">${esc(r.name)}.byte<small>${esc(r.note || "Nobody shows anything at this short address yet")}</small></div></div>`;
        return true;
      }
      if (!t) return base(r, target);
      const dom = (r.sub ? r.sub + "." : "") + r.name + (r.mount ? "/" + r.mount : "");
      const path = r.path !== undefined ? r.path : "";
      if (t.kind === "stream" && window.LIVE) {
        const [node, channel] = String(t.value).split("/");
        LIVE.watch({ node, channel }, true);
        go("live");
        return true;
      }
      if (t.kind === "app" && window.PRG) { PRG.open(t.value, path, dom); return true; }
      if (t.kind === "content" && window.SITE) { SITE.open(t.value, path || "index.html", dom); return true; }
      return base(r, target);
    };
    // an address with a folder: https://shop.byte/blog/x.html (the domain carries the mount)
    const tg = SITE.target;
    SITE.target = (id, path, domain) => {
      if (!domain || !domain.includes("/")) return tg(id, path, domain);
      const [host, ...rest] = domain.split("/"); const p = path === "index.html" ? "" : path;
      return `https://${host}.byte/${rest.join("/")}${p ? "/" + p : ""}`;
    };
  }

  // ---- chat: one chat per person (whichever of its devices wrote), the node says which contact stands for a device
  if (window.MC && MC.sync) {
    const sync = MC.sync;
    MC.sync = function (list) {
      if (Array.isArray(list)) list = list.map((e) => (e && e.person && e.person !== e.peer_id && /^[0-9a-f]{64}$/.test(e.person) ? Object.assign({}, e, { peer_id: e.person, device: e.peer_id }) : e));
      return sync.call(this, list);
    };
  }
})();
