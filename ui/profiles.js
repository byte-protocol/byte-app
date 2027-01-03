// BYTE app · profiles, like browser profiles: every profile has its own wallet (one balance since 0.65) with its own address and
// own 12 words (Add profile shows them, asks for 3 of them back and opens the profile; or restores an account from 12 words),
// its own settings, sites, names, relay earnings, contacts and chats. Completely separate, separate keys.
// Round avatar with the name in the header, small menu with the profiles and "Add profile". A switch opens the whole app again
// in the other profile (the shell starts it, see platforms/desktop/src/profiles.rs). The wallet page always shows the purse and
// the account of the open profile. Logic of the shell: docs/PROFILES.md. Runs after app.js; only adds pages and wraps header/send/settings.
(function () {
  const ICONS = ["person", "star", "search", "coin", "lock", "shield", "bolt", "gift", "mesh", "share", "qr", "laptop", "phone", "key", "eye"];
  Object.entries({
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12.5 20 4M16 8l3 3"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z"/>',
    edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  }).forEach(([k, v]) => { if (!I[k]) I[k] = v; });
  TITLES.profile = "Profile"; TITLES.profileadd = "Add profile";

  const shell = () => hostKind() === "shell";
  const cur = () => (window.BYTE_SHELL || {}).profile || { id: "main", name: "Me", icon: "person" };
  const P = { list: [], active: cur().id, earnings: null, loaded: false };
  const short = (a) => (/^[0-9a-f]{64}$/.test(a || "") ? a.slice(0, 6) + "…" + a.slice(-4) : "");
  const icon = (n) => (ICONS.includes(n) ? n : "person");
  const post = async (path, body) => { try { const r = await fetch(path, { method: "POST", body: JSON.stringify(body || {}) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  window.Profiles = { active: () => Object.assign({}, cur()), list: () => P.list.map((p) => Object.assign({}, p)), isShell: () => shell(), open: (a) => openSheet(a) };

  async function load() {
    if (!shell()) return;
    const r = await post("/host/profiles");
    if (!r || !Array.isArray(r.list)) return;
    P.list = r.list; P.active = r.active; P.earnings = r.earnings; P.loaded = true;
    if (["settings", "profile", "start"].includes(S.page)) draw(true); else header();
  }

  // ---- account switcher: until 0.116 a pill in the head of every page; since 0.117 (no head on main pages, owner 25.12.2026
  // 14:04) one row in Settings under «Me» (settings-hub.js asks Profiles.rowHtml), the sheet is the same. The open profile
  // counts for the whole app.
  window.Profiles.rowHtml = () => {
    if (!shell()) return "";
    const a = cur(), mine = P.list.find((p) => p.id === a.id) || a, n = P.list.length;
    return `<div class="row hub-row" data-profile-sheet="1" style="cursor:pointer"><div class="tile quiet">${ic(icon(mine.icon))}</div><div class="t"><b>Profiles</b><small>${esc(mine.name)} is open${n > 1 ? ` · ${n} on this computer` : " · add another"}</small></div>${ic("arrow")}</div>`;
  };

  function openSheet(anchor) {
    closeSheet();
    load();
    const sheet = document.createElement("div");
    sheet.id = "profile-sheet"; sheet.className = "profile-sheet";
    const rows = (P.list.length ? P.list : [Object.assign({ active: true }, cur())]).map((p) =>
      `<div class="row profile-row ${p.active ? "current" : ""}" data-switch="${esc(p.id)}"><div class="tile ${p.active ? "" : "quiet"}">${ic(icon(p.icon))}</div>
      <div class="t"><b>${esc(p.name)}</b><small>${p.active ? "Open now" : "Tap to open"}${p.earnings ? " · relay earnings" : ""}</small></div>
      ${p.active ? `<span class="b">${ic("check")}</span>` : ""}
      <button class="round glassy small-round" data-edit="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${ic("edit")}</button></div>`).join("");
    sheet.innerHTML = `<div class="glass card profile-sheet-card" role="dialog" aria-label="Profiles"><h2>Profiles</h2>${rows}
      <div class="row profile-row" data-add><div class="tile quiet">${ic("plus")}</div><div class="t"><b>Add profile</b><small>New wallet with its own address and 12 words, or restore</small></div></div></div>`;
    sheet.onclick = (e) => { if (e.target === sheet) closeSheet(); };
    document.body.appendChild(sheet);
    const card = sheet.firstElementChild, r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    if (r && innerWidth >= 700) { sheet.classList.add("pop"); card.style.top = Math.round(r.bottom + 8) + "px"; card.style.right = Math.max(12, Math.round(innerWidth - r.right)) + "px"; }
    sheet.querySelectorAll("[data-switch]").forEach((x) => (x.onclick = (e) => {
      if (e.target.closest("[data-edit]")) return;
      closeSheet(); if (x.dataset.switch !== cur().id) switchTo(x.dataset.switch);
    }));
    sheet.querySelectorAll("[data-edit]").forEach((x) => (x.onclick = () => { closeSheet(); go("profile", { id: x.dataset.edit }); }));
    sheet.querySelector("[data-add]").onclick = () => { closeSheet(); go("profileadd"); };
  }
  const closeSheet = () => { const s = $("#profile-sheet"); if (s) s.remove(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

  // The shell opens the app again in the other profile; this page waits for it and loads itself anew.
  async function switchTo(id) {
    const p = P.list.find((x) => x.id === id) || { name: "profile", icon: "person" };
    const veil = document.createElement("div");
    veil.className = "profile-veil";
    veil.innerHTML = `<div class="glass card"><div class="round large glassy spin">${ic(icon(p.icon))}</div><h2>${esc(p.name)}</h2><small>Opening this profile …</small></div>`;
    document.body.appendChild(veil);
    const r = await post("/host/profile/switch", { id });
    if (!r || !r.ok) { veil.remove(); return toast("Could not open this profile"); }
    let down = false;
    for (let i = 0; i < 60; i++) {
      await new Promise((f) => setTimeout(f, 500));
      const l = await post("/host/profiles");
      if (!l) down = true;
      else if (l.active === id && (down || i > 8)) return location.reload();
    }
    veil.remove(); toast("The profile did not open");
  }

  // ---- page: a profile (name, icon, which profile gets the relay earnings, public addresses) ----
  PAGES.profile = () => {
    const o = S.opt || {}, p = P.list.find((x) => x.id === o.id);
    if (!p) { load(); return `<div class="glass card"><div class="empty">Profile not found</div></div>`; }
    const ic0 = o.icon || p.icon;
    return `<div class="glass card"><h2>Name</h2><input id="p-name" class="field" maxlength="24" value="${esc(o.name === undefined ? p.name : o.name)}" aria-label="Name"></div>
    <div class="glass card"><h2>Icon</h2><div class="who icon-grid">${ICONS.map((n) => `<button class="device ${ic0 === n ? "selected" : ""}" data-icon="${n}" aria-label="${n}"><span class="round glassy">${ic(n)}</span></button>`).join("")}</div></div>
    <div class="glass card"><h2>Relay earnings</h2>
      <div class="row" id="p-earn"><div class="tile ${p.earnings ? "" : "quiet"}">${ic(p.earnings ? "check" : "coin")}</div><div class="t"><b>${p.earnings ? "Earnings go to this profile" : "Earnings go to another profile"}</b><small>${p.earnings ? "This device relays while this profile is open" : "Tap to let this profile earn"}</small></div></div>
      <div class="empty"><small>One device is one node: it relays for the profile that earns, and rests while another profile is open.</small></div></div>
    <div class="glass card"><h2>Address</h2><div class="mono-address" id="p-account">${esc(p.account || "made when this profile is opened the first time")}</div>
      <div class="empty"><small>The public address only. The keys stay in the folder of this profile and are never shown.</small></div></div>
    <div class="center"><button class="round large" id="p-save" aria-label="Save">${ic("check")}</button></div>
    ${p.active ? "" : `<div class="center"><button class="chip on" id="p-open">${ic("arrow")} Open this profile</button></div>`}`;
  };
  AFTER.profile = () => {
    const o = S.opt, p = P.list.find((x) => x.id === o.id); if (!p) return;
    const name = $("#p-name"); name.oninput = () => (S.opt.name = name.value);
    document.querySelectorAll("[data-icon]").forEach((b) => (b.onclick = () => { S.opt.icon = b.dataset.icon; draw(); }));
    $("#p-save").onclick = async () => {
      const r = await post("/host/profile/update", { id: p.id, name: S.opt.name === undefined ? p.name : S.opt.name, icon: S.opt.icon || p.icon });
      if (!r || !r.ok) return toast((r && r.text) || "Could not save");
      toast("Saved"); await load(); goBack();
    };
    $("#p-earn").onclick = async () => {
      if (p.earnings) return;
      const r = await post("/host/profile/earnings", { id: p.id });
      if (!r || !r.ok) return toast("Could not change this");
      // a running node follows at once: relay only for the profile that earns
      if (p.active && window.MeshNode) await MeshNode.settings({ pause_relay: false });
      toast(p.active ? "This profile earns now" : `${p.name} earns the next time it is open`); load();
    };
    const open = $("#p-open"); if (open) open.onclick = () => switchTo(p.id);
  };

  // ---- page: add profile (owner 12.12.: every profile = own wallet, own address, own 12 words) ----
  // Steps in S.opt.step: choose (new or restore) -> name (optional, anonymous without) -> words (write down) -> confirm (tap 3
  // words, choice instead of typing) -> the profile is made and opened. "restore": type the 12 words, the account comes back.
  // The words live only in S.opt while the page is open (never in localStorage) and in the profile folder (shell, words.rs).
  const iconGrid = (sel) => `<div class="who icon-grid">${ICONS.map((n) => `<button class="device ${sel === n ? "selected" : ""}" data-icon="${n}" aria-label="${n}"><span class="round glassy">${ic(n)}</span></button>`).join("")}</div>`;
  const wordGrid = (w) => `<ol class="word-grid">${w.map((x, i) => `<li><small>${i + 1}</small>${esc(x)}</li>`).join("")}</ol>`;
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  PAGES.profileadd = () => {
    const o = S.opt || {}, step = o.step || "choose";
    if (step === "choose") return `<div class="glass card"><h2>New profile</h2>
      <div class="row" data-step="name"><div class="tile">${ic("plus")}</div><div class="t"><b>Create a new profile</b><small>New wallet, new address, new 12 words</small></div>${ic("arrow")}</div>
      <div class="row" data-step="restore"><div class="tile quiet">${ic("key")}</div><div class="t"><b>Restore with 12 words</b><small>Your wallet comes back with its address, balance and names</small></div>${ic("arrow")}</div></div>
      <div class="empty"><small>Every profile is separate: own wallet, own address, own names, settings and sites. Nothing is shared.</small></div>`;
    if (step === "name") return `<div class="glass card"><h2>Name <small class="quiet-label">optional</small></h2>
      <input id="a-name" class="field" maxlength="24" placeholder="Leave empty for an anonymous name" value="${esc(o.name || "")}" aria-label="Name" autocomplete="off">
      <small>Only you see it. Others see an anonymous name like BYTE-Fern4A unless you type one.</small></div>
      <div class="glass card"><h2>Icon</h2>${iconGrid(o.icon || "person")}</div>
      <div class="center"><button class="round large" id="a-next" aria-label="Continue">${ic("arrow")}</button></div>`;
    if (step === "words") return `<div class="glass card"><h2>Your 12 words</h2>
      ${o.words ? wordGrid(o.words) : `<div class="empty">Making new words …</div>`}
      <div class="note">${ic("lock")}<span><b>Write them on paper, in this order.</b> They are the key to this profile's account: with them it comes back on any device. Whoever has them owns the account. Never type them into a website or send them to anyone.</span></div></div>
      ${o.words ? `<div class="center"><button class="round large" id="a-wrote" aria-label="I wrote them down">${ic("check")}</button><p>I wrote them down</p></div>` : ""}`;
    if (step === "confirm") {
      const q = o.quiz[o.qi];
      return `<div class="glass card"><h2>Check your paper</h2><p class="quiz-ask">Which is word <b>#${q.pos + 1}</b>?</p>
        <div class="chips full quiz">${q.choices.map((c) => `<button class="chip" data-pick="${esc(c)}">${esc(c)}</button>`).join("")}</div>
        <div class="quiz-dots">${o.quiz.map((_, i) => `<span class="${i < o.qi ? "done" : i === o.qi ? "now" : ""}"></span>`).join("")}</div></div>
        <div class="center"><button class="chip" id="a-show">${ic("eye")} Show the words again</button></div>`;
    }
    if (step === "restore") return `<div class="glass card"><h2>Restore with 12 words</h2>
      <textarea id="r-words" class="field words-field" rows="3" placeholder="Type or paste your 12 words" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="12 words">${esc(o.text || "")}</textarea>
      <div class="row" id="r-state"><div class="tile quiet">${ic("key")}</div><div class="t"><b>0 of 12 words</b><small>Separate them with spaces</small></div></div></div>
      <div class="glass card"><h2>Name <small class="quiet-label">optional</small></h2><input id="a-name" class="field" maxlength="24" placeholder="Leave empty for an anonymous name" value="${esc(o.name || "")}" aria-label="Name" autocomplete="off"></div>
      <div class="center"><button class="round large" id="r-go" style="opacity:.45" aria-label="Restore">${ic("check")}</button></div>`;
    return "";
  };
  const step = (s, extra) => { Object.assign(S.opt, { step: s }, extra || {}); draw(); };
  // the open profile's choices go along, so a new profile does not ask the first-start questions again (welcome, calls, relay)
  function carryOver(id) {
    if (!window.ProfileStore) return;
    const st = Object.assign({}, S.settings || {});
    ProfileStore.set(id, "byte.settings", JSON.stringify({ setUp: true, calls: st.calls, home: st.home }));
    try { if (localStorage.getItem("byte.cn.relayAsked") === "1") ProfileStore.set(id, "byte.cn.relayAsked", "1"); } catch (e) { /* asked there once */ }
    ProfileStore.set(id, "byte.profile.fresh", "1");   // opens on the wallet with the new address
  }
  let busy = false;   // one tap makes one profile
  async function create(words) {
    const o = S.opt;
    if (busy) return; busy = true;
    const r = await post("/host/profile/add", { name: o.name || "", icon: o.icon || "person", words: words.join(" ") });
    busy = false;
    if (!r || !r.ok) return toast((r && r.text) || "Could not create the profile");
    S.opt = { step: "done" }; carryOver(r.id); await load();
    switchTo(r.id);
  }
  AFTER.profileadd = async () => {
    const o = S.opt;
    document.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => step(b.dataset.step)));
    const name = $("#a-name"); if (name) name.oninput = () => (o.name = name.value);
    document.querySelectorAll("[data-icon]").forEach((b) => (b.onclick = () => { o.icon = b.dataset.icon; draw(); }));
    const next = $("#a-next"); if (next) next.onclick = async () => {
      const r = await post("/host/profile/words/new");
      if (!r || !Array.isArray(r.words) || r.words.length !== 12) return toast("Could not make the words");
      step("words", { words: r.words });
    };
    const wrote = $("#a-wrote"); if (wrote) wrote.onclick = () => {
      const pos = shuffle([...Array(12).keys()]).slice(0, 3).sort((a, b) => a - b);
      const quiz = pos.map((p) => ({ pos: p, choices: shuffle([o.words[p], ...shuffle(o.words.filter((w) => w !== o.words[p])).slice(0, 5)]) }));
      step("confirm", { quiz, qi: 0 });
    };
    document.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = () => {
      const q = o.quiz[o.qi];
      if (b.dataset.pick !== o.words[q.pos]) { b.classList.add("wrong"); return toast(`Not word #${q.pos + 1}. Look at your paper`); }
      if (o.qi + 1 < o.quiz.length) return step("confirm", { qi: o.qi + 1 });
      create(o.words);
    }));
    const show = $("#a-show"); if (show) show.onclick = () => step("words");
    const ta = $("#r-words");
    if (ta) {
      const st = $("#r-state"), go_ = $("#r-go"); let ok = null, seq = 0;
      const paint = (good, title, sub) => { st.innerHTML = `<div class="tile ${good ? "" : "quiet"}">${ic(good ? "check" : "key")}</div><div class="t"><b>${esc(title)}</b><small>${esc(sub)}</small></div>`; go_.style.opacity = good ? 1 : .45; };
      const test = async () => {
        o.text = ta.value; const n = ta.value.toLowerCase().split(/[^a-z]+/).filter(Boolean).length; ok = null;
        if (n !== 12) return paint(false, `${n} of 12 words`, "Separate them with spaces");
        const my = ++seq, r = await post("/host/profile/words/check", { words: ta.value });
        if (my !== seq) return;
        if (!r || !r.ok) return paint(false, (r && r.text) || "Could not check the words", "Check the order and each word");
        if (r.exists) return paint(false, "This account is already here", `Profile ${r.exists}`);
        ok = r; paint(true, "12 words fit", "Account " + short(r.account));
      };
      ta.oninput = test; if (ta.value) test();
      go_.onclick = async () => {
        if (!ok) return toast("Type all 12 words first");
        if (busy) return; busy = true;
        const r = await post("/host/profile/add", { name: o.name || "", icon: o.icon || "key", words: ta.value });
        busy = false;
        if (!r || !r.ok) return toast((r && r.text) || "Could not restore");
        ta.value = ""; S.opt = { step: "done" }; carryOver(r.id); await load(); switchTo(r.id);
      };
    }
  };

  // ---- Backup (Settings): the 12 words of the open profile, hidden until tapped ----
  if (shell()) {
    PAGES.backup = () => {
      const o = S.opt || {};
      if (o.words === undefined) return `<div class="glass card"><div class="empty">Loading …</div></div>`;
      if (!o.words) return `<div class="glass card"><h2>Backup</h2><div class="row"><div class="tile quiet">${ic("lock")}</div><div class="t"><b>No 12 words for this profile</b><small>It was made before profiles had 12 words. Its account stays on this device. A new profile (Add profile) gets its own 12 words.</small></div></div></div>`;
      return `<div class="glass card"><h2>Your 12 words</h2>
        ${o.shown ? wordGrid(o.words) : `<button class="row words-hidden" id="b-show"><div class="tile">${ic("eye")}</div><div class="t"><b>Show the 12 words</b><small>Make sure nobody is watching your screen</small></div></button>`}
        <div class="note">${ic("lock")}<span>Write them on paper, in this order. With them this profile's account comes back on any device. Never type them into a website or send them to anyone.</span></div></div>`;
    };
    AFTER.backup = async () => {
      const o = S.opt;
      if (o.words === undefined) { const r = await post("/host/profile/words"); if (S.page !== "backup") return; o.words = r && Array.isArray(r.words) ? r.words : null; return draw(); }
      const b = $("#b-show"); if (b) b.onclick = () => { o.shown = true; draw(); };
    };
    PAGES.restore = () => `<div class="glass card"><div class="row" data-go-restore><div class="tile">${ic("key")}</div><div class="t"><b>Restore with 12 words</b><small>Comes back as its own profile, next to this one</small></div>${ic("arrow")}</div></div>`;
    AFTER.restore = () => { $("[data-go-restore]").onclick = () => go("profileadd", { step: "restore" }); };
  }

  // ---- Wallet: the address of the open profile's account under the two wallets (copy) ----
  const startOld = PAGES.start, afterStartOld = AFTER.start;
  PAGES.start = function () {
    const html = startOld.apply(this, arguments), me = P.list.find((p) => p.active);
    if (!shell() || !me) return html;
    const adr = me.account || "";
    return html.replace('<div class="actions">', `<div class="glass card account-address"><div class="row"><div class="tile">${ic("key")}</div>
      <div class="t"><b>Your address</b><small class="mono-address" title="${esc(adr)}">${adr ? esc(adr.slice(0, 10) + "…" + adr.slice(-8)) : "made when this profile starts"}</small></div>
      ${adr ? `<button class="round glassy small-round" id="adr-copy" aria-label="Copy address">${ic("copy")}</button>` : ""}</div></div><div class="actions">`);
  };
  AFTER.start = async function () {
    afterStartOld && afterStartOld.apply(this, arguments);
    const me = P.list.find((p) => p.active), c = $("#adr-copy");
    if (c && me) c.onclick = async () => { try { await navigator.clipboard.writeText(me.account); toast("Address copied"); } catch (e) { toast("Could not copy"); } };
    // no balance from the node here: a node-only device keeps its balance under this address and already shows it as the purse
  };
  if (shell()) {
    try { if (localStorage.getItem("byte.profile.fresh") === "1") { localStorage.removeItem("byte.profile.fresh"); setTimeout(() => { go("start", { noHistory: true }); toast("Profile ready · your new address is on the wallet"); }, 400); } } catch (e) { /* normal start */ }
  }

  // ---- Send: your other profiles are in the list, no address to type ----
  const nearbyOld = window.allNearby;
  window.allNearby = function () {
    const out = nearbyOld.apply(this, arguments);
    if (S.page !== "send") return out;
    P.list.forEach((p) => { if (!p.active && p.purse) out.push({ name: p.name, adr: p.purse, meshNode: p.purse, ownProfile: icon(p.icon) }); });
    return out;
  };

  load();
})();
