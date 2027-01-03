// BYTE app · Nicknames «@hanspeter» (owner 12.12.2026): a free-chosen handle for a person, instead of the 64-character address.
// It rides on BYTE Names (byte-mesh mesh/names.py, own space "@label"). Price (owner 16.12.2026 15:33, task 003e): relay days by
// length (6+ letters a day, 4-5 a month, 1-3 a year) x the daily wage of a relay place, the node computes it, the fee goes into the
// next round's reward; a name is valid one year from its payment, Renew costs the price of that day; the free name never expires.
// ONE @name per device (owner 1.1.2027 16:38): choosing another one replaces it (the node gives the old one up, the free name
// can be taken back for nothing); web names (word.byte) have no limit and cost the same («Add a web name»).
// Here: the handle on the Wallet page and in My profile, «Choose a @name» (check, price, claim),
// «Find by @name» on Add contact (type «Hans-Peter», find one, Add or Send BYTE), the handle under a contact's name.
// Anonymous: any word, not a real name; the app shows that with a small mask icon and a few words, no explanation text.
// Loaded after contacts.js and sendbyte.js: it only wraps PAGES/AFTER of Wallet, Add contact, My profile and a contact's profile.
(function () {
  Object.assign(I, {
    at: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.6a2.2 2.2 0 0 0 4.4 0V12a8 8 0 1 0-3.2 6.4"/>',
    mask: '<path d="M4 7.5c3.5-1.6 12.5-1.6 16 0v4.3c0 4.2-3.6 7.2-8 7.2s-8-3-8-7.2z"/><path d="M7.5 12.2c1.1.9 2.3.9 3.4 0M13.1 12.2c1.1.9 2.3.9 3.4 0"/>',
  });
  Object.assign(TITLES, { nick: "My names", nicknew: "Choose a name", webnew: "Add a web name" });
  const NK = (window.NK = { info: null, check: null, busy: false, q: "", hits: null, searching: false });
  const call = async (path, d) => { const r = await meshRaw("/names" + path, d); if (r && r.error) throw new Error(r.error); return r; };
  const day = (t) => new Date(t * 1000).toLocaleDateString();
  const who = () => Object.assign({ name: "Me", kind: "device" }, window.Profiles ? Profiles.active() : {});
  const ownWallet = () => ["device", "imported"].includes(who().kind);
  const label = (n) => String(n || "").replace(/^@/, "");
  const HINT = `<span class="nk-anon" title="Any word, not your real name">${ic("mask", "i")} any word, not your real name</span>`;
  NK.load = async () => { try { NK.info = await call(""); } catch (e) { NK.info = null; } if (["nick", "names", "start", "hosting"].includes(S.page)) draw(true); };
  NK.mine = () => ((NK.info && NK.info.nicks) || []).filter((m) => m.status !== "free");

  // ---- ONE name for everything (owner 15.12.2026): @word is the contact address (friends send a request with it instead of
  // a QR code) and word.byte the address of the own web site. The node keeps the main name (set with «main»), the page shows
  // it big, its state in plain words, one sentence what it is for, and the actions Share / Web site / Renew. Names never
  // show in a nearby list (anonymity: only who knows the name can ask).
  const web = (n) => label(n) + ".byte";
  const until = (m) => new Date(m.expires * 1000).toLocaleDateString();
  NK.state = (m) => m.status === "grace" ? { icon: "clock", cls: "warn", text: "Expired · renew now to keep it" }
    : (m.owner_confirmed === false || (m.owner_confirmed === undefined && m.confirmed === false)) && (NK.info || {}).confirmers ? { icon: "clock", cls: "warn", text: "Not confirmed yet · works on devices that already heard it" }
    : { icon: "check", cls: "ok", text: `${(NK.info || {}).confirmers ? "Confirmed" : "Active"} · ${m.never_expires ? "never expires" : `valid until ${until(m)}`}` };   // no confirmers in the network yet: nothing to wait for
  // the price the node computed for today (units) and what it means: «what one relay place earns in ≈ 1 day» (byte-mesh
  // mesh/nameprice.py: 100,000 / 1,000,000 / 10,000,000 seconds of one place's wage for 6+ / 4-5 / 1-3 letters, owner
  // 1.1.2027 15:53). `known` false = no relay wage settled in this network yet (day 0): the node takes what one of the
  // verified relay places is expected to earn (the day's relay reward shared among them, `places`); without any place known
  // the whole day's reward counts as one place. The page says so instead of showing a bare number
  NK.priceText = (c) => `${fmtAmount(c.price_text || c.price)} · what one relay place earns in ${c.days_text || "≈ 1 day"}`;
  NK.priceNote = (c) => (c && c.known === false ? `<br><span class="nk-est">${ic("clock", "i")} ${c.places ? `No relay wage paid out in this network yet: this is what one of the ${c.places} verified relay places is expected to earn · the price follows the real wage once the first day is paid` : "No relay wage paid out in this network yet and no relay place known: the whole day's relay reward counts as one place until the first day is paid"}</span>` : "");
  // ---- free name (owner 15.12.2026 16:53): every wallet gets a random name for free; an own name costs a fee, and the fee
  // goes into the next round's reward (paid to the account nobody owns, the next round pays it out 20/80; owner 16.12.2026 15:07, task 0e32)
  NK.isFree = (m) => !!(m && NK.info && NK.info.free === m.name);
  NK.isFreeName = (n) => !!(n && NK.info && NK.info.free === n);
  NK.chosen = () => NK.mine().filter((m) => !NK.isFree(m));
  NK.renewText = (m) => (NK.isFree(m) ? "Never expires" : `Renew 1 year · ${fmtAmount(m.renew_price)}`);
  const POT = "is shared with everyone who runs BYTE in the next round, nobody keeps it";   // rule account without a key, not burned (15.12./16.12.); the words since task a9ed (ui/feeshare.js)
  NK.share = async (n) => {
    const text = `Add me on BYTE: ${n}\nOpen BYTE, tap Add contact and type ${n}.`;
    if (window.BYTEHost && window.BYTEHost.share) return window.BYTEHost.share(text);
    if (navigator.share) { try { await navigator.share({ title: "BYTE", text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); toast(`Copied: ${n}`); } catch (e) { toast(`Your name: ${n}`); }
  };
  NK.website = (n) => { if (window.HO) { HO.name = label(n); HO.free = false; HO.check = null; } go("hosting"); };
  NK.act = async (path, d, ok) => {          // one tap = one action: the buttons stay off until the node answered
    if (NK.busy) return;
    NK.busy = true; draw(true);
    try { const r = await call(path, d); toast(r && r.already ? "Already on its way · nothing charged twice" : ok); NK.info = null; await NK.load(); }
    catch (e) { toast(errText(e, "Did not work")); }
    NK.busy = false; draw(true);
  };

  // 0b7f: no name row in the Wallet any more (it was a third copy: My profile and My names keep it); the loader stays
  const afterStartOld = AFTER.start;
  AFTER.start = function () {
    afterStartOld && afterStartOld.apply(this, arguments);
    if (!NK.info) NK.load();
  };

  // ---- page: My names. The main name on top, the others below, older web names (domains) after them
  const action = (icon, text, attr, off) => `<button class="nk-act" ${attr} ${off ? "disabled" : ""}><span class="round glassy">${ic(icon)}</span><b>${text}</b></button>`;
  PAGES.nick = () => {
    const i = NK.info;
    if (!ownWallet()) return `<div class="glass card"><div class="empty">A name belongs to a wallet with a key<small>${esc(who().name)} is view only.</small></div></div>`;
    if (!i) return `<div class="glass card"><div class="empty">Loading …</div></div>`;
    const mine = NK.mine(), main = mine.find((m) => m.name === i.nick) || mine[0], rest = mine.filter((m) => m !== main);
    let top;
    if (main) {
      const st = NK.state(main);
      top = `<div class="glass card nk-main">
        <div class="nk-big"><div class="tile">${ic("at")}</div><div class="t"><h2>${esc(main.name)}</h2><small>${ic("br_globe", "i")} ${esc(web(main.name))}${main.site ? "" : " · no web site yet"}</small></div></div>
        <div class="nk-state ${st.cls}">${ic(st.icon, "i")} ${esc(st.text)}</div>
        <p class="nk-why">Friends add you with <b>${esc(main.name)}</b> instead of a QR code, and your web site opens at <b>${esc(web(main.name))}</b>.</p>
        <div class="nk-acts">${action("send", "Share", `data-nk-share="${esc(main.name)}"`)}${action("br_globe", main.site ? "Web site" : "Add web site", `data-nk-web="${esc(main.name)}"`)}${NK.isFree(main) ? action("edit", "Change name", `data-nk-new="1"`) : action("load", NK.renewText(main), `data-nk-renew="${esc(main.name)}"`, NK.busy)}</div>
        ${NK.isFree(main) ? "" : `<div class="subline">${HINT} · valid one year from the last payment, renew at the price of the day</div>`}</div>`;
    } else {
      top = `<div class="glass card nk-main"><div class="empty">${i.free ? `Your free name ${esc(i.free)} is on its way` : "No name yet"}<small>One name for everything: friends add you with @name, your web site opens at name.byte. ${HINT}</small></div></div>`;
    }
    const restRows = rest.map((m) => { const st = NK.state(m); return `<div class="row nk-other"><div class="tile quiet">${ic("at")}</div><div class="t"><b>${esc(m.name)}</b><small>${ic(st.icon, "i")} ${esc(st.text)} · ${esc(web(m.name))}</small>
      <div class="nk-btns"><button class="chip" data-nk-main="${esc(m.name)}" ${NK.busy ? "disabled" : ""}>${ic("star", "i")} Main name</button><button class="chip" data-nk-web="${esc(m.name)}">${ic("br_globe", "i")} Web site</button>${NK.isFree(m) ? "" : `<button class="chip" data-nk-renew="${esc(m.name)}" ${NK.busy ? "disabled" : ""}>${ic("load", "i")} ${NK.renewText(m)}</button>`}</div></div></div>`; }).join("");
    // web names (word.byte, owner 1.1.2027 16:38): any number next to the one @name, the same price; a tap opens the name
    const domains = (i.mine || []).map((m) => `<div class="row" data-nk-domain="${esc(m.name)}"><div class="tile quiet">${ic("br_globe")}</div><div class="t"><b>${esc(m.name)}.byte</b><small>Web name · ${m.status === "grace" ? "expired, renew now" : `${m.days_left} days left`}</small></div>${ic("arrow")}</div>`).join("");
    return top
      + (restRows ? `<div class="glass card"><h2>More names</h2>${restRows}</div>` : "")
      + (window.NM ? NM.pendingRows(i.pending || []) : "")
      + `<div class="glass card"><h2>Web names</h2>${domains}<div class="row" data-nk-webnew="1"><div class="tile quiet">${ic("plus")}</div><div class="t"><b>Add a web name</b><small>Any number of word.byte sites · same price as a @name · linked to ${main ? esc(main.name) : "your @name"}</small></div>${ic("arrow")}</div></div>`
      + `<div class="glass card"><div class="row" data-nk-new="1"><div class="tile quiet">${ic(main ? "edit" : "plus")}</div><div class="t"><b>${main ? "Change your name" : "Choose your own name"}</b><small>${main ? `One @name per device · a new one replaces ${esc(main.name)}` : "Pick a word"} · your fee is shared with everyone who runs BYTE</small></div>${ic("arrow")}</div></div>`;
  };
  AFTER.nick = () => {
    if (!NK.info) NK.load();
    document.querySelectorAll("[data-nk-new]").forEach((n) => (n.onclick = () => { NK.check = null; go("nicknew"); }));
    document.querySelectorAll("[data-nk-webnew]").forEach((n) => (n.onclick = () => { NK.webCheck = null; go("webnew"); }));
    document.querySelectorAll("[data-nk-share]").forEach((b) => (b.onclick = () => NK.share(b.dataset.nkShare)));
    document.querySelectorAll("[data-nk-web]").forEach((b) => (b.onclick = () => NK.website(b.dataset.nkWeb)));
    document.querySelectorAll("[data-nk-renew]").forEach((b) => (b.onclick = () => NK.act("/renew", { name: b.dataset.nkRenew }, `${b.dataset.nkRenew} renewed · valid one year from today`)));
    document.querySelectorAll("[data-nk-main]").forEach((b) => (b.onclick = () => NK.act("/main", { name: b.dataset.nkMain }, `${b.dataset.nkMain} is your main name`)));
    document.querySelectorAll("[data-nk-domain]").forEach((r) => (r.onclick = () => { if (window.NM) { NM.cur = r.dataset.nkDomain; NM.info = null; NM.load(); } go("namedetail"); }));
  };
  // «My names» (Settings > Me, older links) is the same page: one list of names, not two
  TITLES.names = "My names";
  PAGES.names = () => PAGES.nick();
  AFTER.names = () => AFTER.nick();

  // ---- page: choose a handle (the word is the only typing; suggestions are buttons). The price comes from the node: seconds
  // of wage by length x the wage of a relay place (shown as «≈ 1 day / ≈ 12 days / ≈ 4 months of relay earnings»), valid one year
  PAGES.nicknew = () => {
    const c = NK.check, i = NK.info || {};
    // a name the wallet cannot pay is said on the page, the button stays off (task 1fe5: before, the tap only got an error toast)
    const have = (S.state || {}).balance, short = !!(c && c.ok && c.price && have !== undefined && Number(c.price) > Number(have));   // floats are exact enough to compare
    const sug = c && !c.ok ? (c.suggestions || []).map((s) => `<button class="chip" data-nk-pick="${esc(s)}">${esc(s)}</button>`).join("") : "";
    return `<div class="glass card"><h2>Your name</h2>
      <div class="nk-input"><span class="nk-at">@</span><input id="nk-in" class="field" maxlength="32" placeholder="hanspeter" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Nickname" value="${esc(label((S.opt || {}).name || (c ? c.name : "")))}"></div>
      <div class="subline">${HINT}</div></div>
    <div class="glass card"><div class="subline">${c ? (c.ok ? `${ic("check", "i")} <b>${esc(c.name)}</b> and <b>${esc(web(c.name))}</b> are free` : esc(c.reason)) : "Letters a-z, digits and a hyphen, 1 to 32 characters · short names cost more"}</div>${sug ? `<div class="chips">${sug}</div>` : ""}
      <div class="subline">One name: friends add you with @name, your web site opens at name.byte.</div></div>
    <div class="glass card"><h2>Price</h2>
      <div class="subline">${c && c.ok ? (c.price ? `<b>${NK.priceText(c)}</b><br><span class="nk-share">${ic("mesh", "i")} ${FeeShare.BUY} · nobody keeps it</span><br>Valid one year, then renew at the price of that day${i.confirmers ? "<br>The confirmers seal it in a few minutes · «Not confirmed yet» until then" : ""}${NK.priceNote(c)}` : `${ic("gift", "i")} Your free name · costs nothing, never expires`) : `A name costs what one relay place earns: 6 letters and more ≈ 1 day, 4-5 letters ≈ 12 days, 1-3 letters ≈ 4 months · valid one year · the fee ${POT}`}${c && c.ok && c.replaces ? `<br>${ic("at", "i")} One @name per device: <b>${esc(c.replaces)}</b> is given up when <b>${esc(c.name)}</b> is confirmed${NK.isFreeName(c.replaces) ? " · you can take your free name back for nothing any time" : ""}` : ""}${short ? `<br><span class="nk-short">${ic("clock", "i")} You have ${fmtShort(have)} · not enough for this name yet</span>` : ""}</div></div>
    <div class="center"><button class="round large" id="nk-go" aria-label="Claim" ${c && c.ok && !short && !NK.busy ? "" : "disabled"}>${ic(NK.busy ? "load" : "check")}</button></div>`;
  };
  AFTER.nicknew = () => {
    if (!NK.info) NK.load();
    const inp = $("#nk-in"); let timer = null;
    const run = async (full) => {
      const v = (inp.value || "").trim();
      if (!v) { NK.check = null; return draw(true); }
      try { NK.check = await call("/check", { name: "@" + v }); } catch (e) { NK.check = { ok: false, name: "@" + v, reason: e.message }; }
      draw(full !== true);
    };
    if (inp) inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 350); };
    if ((S.opt || {}).name && !NK.check) run();
    document.querySelectorAll("[data-nk-pick]").forEach((b) => (b.onclick = () => { inp.value = label(b.dataset.nkPick); run(true); }));
    const go_ = $("#nk-go"); if (go_) go_.onclick = async () => {
      if (NK.busy) return;
      NK.busy = true; go_.disabled = true;
      try { const r = await call("/claim", { name: NK.check.name }); const nm = NK.check.name; toast(r && r.already ? `${nm} is already yours · nothing charged twice` : r && r.stage === "reserved" ? `${nm} is reserved · confirmed in a few minutes, the fee is charged then` : r && r.confirmed === false ? `${nm} is yours for now · not confirmed yet` : `${nm} is yours`); NK.check = null; NK.info = null; NK.busy = false; if (typeof CT !== "undefined") CT.load(); await NK.load(); if (NK.back === "hosting") { NK.back = ""; NK.website(nm); } else go("nick", { noHistory: true }); }
      catch (e) { NK.busy = false; toast(errText(e, "Could not claim")); draw(true); }
    };
  };

  // ---- page: add a web name (word.byte; owner 1.1.2027 16:38): any number next to the one @name, the same price by length,
  // valid one year, the site is set afterwards under Host. The node takes «word.byte» as a web name of its own (names_check domain).
  PAGES.webnew = () => {
    const c = NK.webCheck, i = NK.info || {};
    const have = (S.state || {}).balance, short = !!(c && c.ok && c.price && have !== undefined && Number(c.price) > Number(have));
    return `<div class="glass card"><h2>Web name</h2>
      <div class="nk-input"><input id="nk-web-in" class="field" maxlength="32" placeholder="shop" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Web name" value="${esc(c ? c.name : "")}"><span class="nk-at">.byte</span></div>
      <div class="subline">A web site address of its own · you can have any number of them next to your @name${i.nick ? ` <b>${esc(i.nick)}</b>` : ""}</div></div>
    <div class="glass card"><div class="subline">${c ? (c.ok ? `${ic("check", "i")} <b>${esc(c.name)}.byte</b> is free` : esc(c.reason)) : "Letters a-z, digits and a hyphen, 1 to 32 characters · short names cost more"}</div></div>
    <div class="glass card"><h2>Price</h2>
      <div class="subline">${c && c.ok ? `<b>${NK.priceText(c)}</b><br>Same price as a @name of that length · valid one year, then renew at the price of that day · ${ic("mesh", "i")} the fee ${POT}${NK.priceNote(c)}` : `A web name costs what one relay place earns: 6 letters and more ≈ 1 day, 4-5 letters ≈ 12 days, 1-3 letters ≈ 4 months · valid one year · the fee ${POT}`}${short ? `<br><span class="nk-short">${ic("clock", "i")} You have ${fmtShort(have)} · not enough for this name yet</span>` : ""}</div></div>
    <div class="center"><button class="round large" id="nk-web-go" aria-label="Claim" ${c && c.ok && !short && !NK.busy ? "" : "disabled"}>${ic(NK.busy ? "load" : "check")}</button></div>`;
  };
  AFTER.webnew = () => {
    if (!NK.info) NK.load();
    const inp = $("#nk-web-in"); let timer = null;
    const run = async (full) => {
      const v = label((inp.value || "").trim()).replace(/\.byte$/, "");
      if (!v) { NK.webCheck = null; return draw(true); }
      try { NK.webCheck = await call("/check", { name: v + ".byte" }); } catch (e) { NK.webCheck = { ok: false, name: v, reason: e.message }; }
      draw(full !== true);
    };
    if (inp) inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 350); };
    const go_ = $("#nk-web-go"); if (go_) go_.onclick = async () => {
      if (NK.busy) return;
      NK.busy = true; go_.disabled = true;
      try {
        const nm = NK.webCheck.name + ".byte";
        const r = await call("/claim", { name: nm });
        toast(r && r.already ? `${nm} is already yours · nothing charged twice` : r && r.stage === "reserved" ? `${nm} is reserved · confirmed in a few minutes, the fee is due then` : `${nm} is yours · set its site under Host`);
        NK.busy = false; NK.webCheck = null; NK.info = null; await NK.load(); go("nick");
      } catch (e) { NK.busy = false; toast(errText(e, "Could not claim")); draw(true); }
    };
  };

  // ---- Add contact: «Find by @name» on top (type Hans-Peter, find one, Add / Send BYTE); the code stays as the second way
  NK.search = async () => {
    const q = NK.q.trim();
    if (q.length < 2) { NK.hits = null; return draw(true); }
    NK.searching = true; draw(true);
    try { const r = await call("/search", { text: q }); NK.hits = r.hits || []; NK.hint = r.hint || ""; } catch (e) { NK.hits = []; NK.hint = ""; toast(errText(e, "Search failed")); }
    NK.searching = false; draw(true);
  };
  // «Send» to every @name found (owner 1.1.2027 15:43: BYTE go to a name without a contact, like a bank transfer to an
  // IBAN; the node takes payments from anyone it did not block). Add stays for people who are no contact yet (chat and
  // calls still need the contact). An own device says so first: it may stand in the contact book too (task 0b79).
  const hitRow = (h) => {
    const st = h.mine ? "That is you" : h.contact === "own" ? "Your own device" : h.contact === "accepted" ? "Already a contact" : h.contact === "pending_out" ? "Request sent · waiting" : h.contact === "pending_in" ? "Wants to be your contact" : h.contact === "blocked" ? "Blocked" : h.online.length ? "Online" : "Not in reach right now";
    const can = !h.mine && !["accepted", "pending_out", "own", "blocked"].includes(h.contact);
    const send = h.device && !h.mine && h.contact !== "blocked";
    return `<div class="row nk-hit">${(typeof CT !== "undefined" ? CT.avatar({ name: h.label }, 40) : "")}<div class="t"><b>${esc(h.name)}</b><small>${esc(st)} · wallet ${esc(String(h.wallet).slice(0, 6))}…</small></div>
      ${can ? `<button class="chip on" data-nk-add="${esc(h.name)}">Add</button>` : ""}${send ? `<button class="chip ${can ? "" : "on"}" data-nk-send="${esc(h.name)}" data-nk-node="${esc(h.device)}" aria-label="Send ${E.name} to ${esc(h.name)}">${ic("send", "i")} Send</button>` : ""}</div>`;
  };
  NK.hitRow = hitRow;
  // the buttons of the hit rows, on Add contact and on Send alike
  NK.wireHits = () => {
    // a request to a stranger costs the price that person set (contacts.js FR): the sheet shows it before anything is paid
    document.querySelectorAll("[data-nk-add]").forEach((x) => (x.onclick = async () => { if (window.FR) await FR.ask({ text: x.dataset.nkAdd }); else await CT.act("request", { text: x.dataset.nkAdd }); NK.search(); }));
    document.querySelectorAll("[data-nk-send]").forEach((x) => (x.onclick = () => window.SendByte && SendByte.open({ name: x.dataset.nkSend, node: x.dataset.nkNode })));
  };
  NK.hitsHtml = () => (NK.searching ? `<div class="empty">Searching …</div>` : NK.hits === null ? "" : NK.hits.length ? NK.hits.map(hitRow).join("") : NK.notFound());

  // ---- Send like Twint (owner 1.1.2027 15:43): the Receive page shows the own @name as a code, the sender scans it.
  // The code carries only the name (text byte://pay/@name), nothing else; a contact invitation is another code.
  NK.payCode = (nick) => `byte://pay/@${label(nick).toLowerCase()}`;
  NK.fromCode = (t) => { const m = /^byte:\/\/pay\/@?([a-z0-9-]{1,40})\s*$/i.exec(String(t || "").trim()) || /^@([a-z0-9-]{1,40})$/i.exec(String(t || "").trim()); return m ? "@" + m[1].toLowerCase() : null; };
  // the camera reads the code where the browser can (BarcodeDetector: Chrome and WebView 83 and newer); elsewhere a plain
  // sentence says to type the name. `onText` gets what the code says.
  NK.scan = async (onText) => {
    if (!("BarcodeDetector" in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast("Scanning is not available on this device · type the @name instead");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
    catch (e) { return toast("No camera · type the @name instead"); }
    const el = document.createElement("div"); el.id = "nk-scan"; el.className = "sb-sheet";
    el.innerHTML = `<div class="glass card sb-card" role="dialog" aria-label="Scan a code"><div class="sb-head"><span class="round glassy sb-to">${ic("qr")}</span><div class="t"><b>Scan a code</b><small>Hold the camera over the recipient's @name code (their Receive page)</small></div><button class="round glassy small-round" id="nk-scan-x" aria-label="Close">${ic("close")}</button></div><video id="nk-scan-v" playsinline muted style="width:100%;border-radius:18px;background:#000;margin-top:10px"></video></div>`;
    document.body.appendChild(el);
    const v = el.querySelector("video"); v.srcObject = stream; try { await v.play(); } catch (e) { /* the first frame comes anyway */ }
    let det; try { det = new BarcodeDetector({ formats: ["qr_code"] }); } catch (e) { det = new BarcodeDetector(); }
    let on = true;
    const stop = () => { on = false; stream.getTracks().forEach((t) => t.stop()); el.remove(); };
    el.querySelector("#nk-scan-x").onclick = stop; el.onclick = (e) => { if (e.target === el) stop(); };
    const tick = async () => {
      if (!on) return;
      try { const codes = await det.detect(v); if (codes && codes.length) { const t = codes[0].rawValue || ""; stop(); return onText(t); } } catch (e) { /* no frame yet */ }
      setTimeout(tick, 250);
    };
    tick();
  };
  // what a scanned code means on Send: a @name is looked up, a contact invitation is handed to Add contact
  NK.scanned = (t) => {
    const nick = NK.fromCode(t);
    if (nick) { NK.q = nick; const q = $("#nk-q"); if (q) q.value = nick; return NK.search(); }
    if (/^(byte-contact:|byte:\/\/add\/)/.test(String(t || "").trim())) { toast("That is a contact invitation, not a name: adding the contact"); return window.FR ? FR.ask({ text: String(t).trim() }) : CT.act("request", { text: String(t).trim() }); }
    toast("This code is no BYTE name");
  };
  // only the exact name finds a person (owner 15.12.2026 17:08): no suggestions, a clear sentence when nothing is found
  NK.notFound = () => NK.hint === "device"
    ? `<div class="empty">«${esc(NK.q.trim())}» is a device name, not a contact name<small>Devices (BYTE-Xxxx) cannot be found by their name. Ask your friend for the @name (My profile › name) or for an invitation.</small></div>`
    : NK.hint === "short" ? `<div class="empty">Too short<small>A name has at least 3 letters.</small></div>`
    : `<div class="empty">Not found: @${esc(label(NK.q.trim().toLowerCase().replace(/\s+/g, "")))}<small>Only the exact @name finds someone (spaces and capitals do not matter); device names like BYTE-Fern4A are no contact names. Check the spelling or ask for an invitation.</small></div>`;
  const addOld = PAGES.addcontact, addAfterOld = AFTER.addcontact;
  PAGES.addcontact = function () {
    const html = addOld.apply(this, arguments);
    if (!CT.s || CT.s.offline) return html;
    return `<div class="glass card nk-find"><h2>Find by @name</h2><div class="row" style="gap:8px"><input id="nk-q" placeholder="Hans-Peter or @hanspeter" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0" value="${esc(NK.q)}"><button class="chip on" data-nk-search>${ic("su_lens", "i")} Search</button></div>${NK.hitsHtml()}</div>` + html;
  };
  // the search field and its buttons (Add contact and Send share them)
  NK.wireSearch = () => {
    const q = $("#nk-q"); if (q) { q.oninput = () => { NK.q = q.value; }; q.onkeydown = (e) => { if (e.key === "Enter") NK.search(); }; }
    const b = document.querySelector("[data-nk-search]"); if (b) b.onclick = () => { NK.q = ($("#nk-q") || {}).value || ""; NK.search(); };
    const sc = document.querySelector("[data-nk-scan]"); if (sc) sc.onclick = () => NK.scan(NK.scanned);
    NK.wireHits();
  };
  AFTER.addcontact = function () {
    addAfterOld && addAfterOld.apply(this, arguments);
    NK.wireSearch();
  };

  // ---- a contact's profile and my profile: the handle under the name
  const cpOld = PAGES.cprofile;
  PAGES.cprofile = function () {
    const html = cpOld.apply(this, arguments);
    const c = CT.find((S.opt || {}).id);
    if (!c || !c.nick) return html;
    return html.replace(/(<h2 style="margin:10px 0 2px">[^<]*<\/h2>)/, `$1<small class="nk-handle">${ic("at", "i")} ${esc(c.nick)}</small>`);
  };
  const mpOld = PAGES.myprofile, mpAfterOld = AFTER.myprofile;
  PAGES.myprofile = function () {
    const html = mpOld.apply(this, arguments);
    if (!CT.s || CT.s.offline) return html;
    const n = (CT.s.profile || {}).nick || (NK.info && NK.info.nick) || "";
    return html + `<div class="glass card"><div class="row" data-nk-open="1"><div class="tile ${n ? "" : "quiet"}">${ic("at")}</div><div class="t"><b>${n ? esc(n) : "Choose a @name"}</b><small>${n ? "Friends find you by it" : "Friends find you by it instead of your address"} · ${HINT}</small></div>${ic("arrow")}</div></div>`;
  };
  AFTER.myprofile = function () {
    mpAfterOld && mpAfterOld.apply(this, arguments);
    const r = document.querySelector("[data-nk-open]"); if (r) r.onclick = () => go(((CT.s || {}).profile || {}).nick ? "nick" : "nicknew");
  };
  if (ownWallet()) NK.load();
  // My profile carries the account rows (Backup, Restore) since 0.24: Settings has one «Me», not a second «Profile & names» (task 9158).
  // The row «My names» of that group is left out here: the @name row right above it opens the same page (task 909d)
  if (typeof Hub !== "undefined") {
    const mp2 = PAGES.myprofile, mpA2 = AFTER.myprofile;
    // the rows say what the device has: 12 words per profile in the desktop shell, the node's 24 words elsewhere (settings-hub.js)
    const accountRows = (h) => h.replace(/<div class="row hub-row" data-go-names="1"[\s\S]*?(?=<div class="row hub-row" data-push="backup")/, "");
    PAGES.myprofile = function () { return mp2.apply(this, arguments) + Hub.list("account").map((x) => accountRows(x.html())).filter(Boolean).join(""); };
    AFTER.myprofile = function () { mpA2 && mpA2.apply(this, arguments); Hub.list("account").forEach((x) => x.bind && x.bind()); };
  }
})();
