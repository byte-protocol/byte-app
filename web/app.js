/* BYTE web app for the iPhone (Safari, "Add to Home Screen"), docs/WEB-APP.md.
   The key is made here (WebCrypto Ed25519) and kept in IndexedDB; the gateway only ever sees the public key and
   signatures. Every call is signed: X-Byte-Id + X-Byte-Sig over "BYTE-web|" + path + "|" + body (byte-mesh/mesh/webgate.py).
   Receipts are signed here as well, in the same form as the nodes (byte-mesh/mesh/balance.py). */
"use strict";

const API = "api";               // same origin: the gateway sits behind the web server under /api
const POLL_MS = 4000;
const PKCS8_PREFIX = "302e020100300506032b657004220420";   // Ed25519 private key = this + 32-byte seed
const enc = new TextEncoder();
const $ = (id) => document.getElementById(id);

const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - s.length % 4) % 4)), (c) => c.charCodeAt(0));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Same bytes as Python json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)
function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
}

// ---------- key store (IndexedDB) ----------
const db = new Promise((ok, bad) => {
  const r = indexedDB.open("byte-web", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("profiles", { keyPath: "id" });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => bad(r.error);
});
async function store(mode, f) {
  const d = await db;
  return new Promise((ok, bad) => {
    const t = d.transaction("profiles", mode), r = f(t.objectStore("profiles"));
    t.oncomplete = () => ok(r && r.result);
    t.onerror = () => bad(t.error);
  });
}
const allProfiles = () => store("readonly", (s) => s.getAll());
const saveProfile = (p) => store("readwrite", (s) => s.put(p));
const deleteProfile = (id) => store("readwrite", (s) => s.delete(id));

// ---------- keys ----------
// Native Ed25519 in WebCrypto where the browser has it (Safari 17+), otherwise ed25519.js (same signatures)
async function keyFromSeed(seed) {
  try {
    const key = await crypto.subtle.importKey("pkcs8", unhex(PKCS8_PREFIX + hex(seed)), { name: "Ed25519" }, true, ["sign"]);
    const jwk = await crypto.subtle.exportKey("jwk", key);
    return { key: { native: key }, id: hex(b64u(jwk.x)) };
  } catch {
    return { key: { seed }, id: hex(await Ed25519.publicKey(seed)) };
  }
}
const newSeed = async () => crypto.getRandomValues(new Uint8Array(32));
async function sign(bytes) {
  return hex(S.key.native ? await crypto.subtle.sign({ name: "Ed25519" }, S.key.native, bytes) : await Ed25519.sign(S.key.seed, bytes));
}
async function backupCode(seed) {
  const check = hex(await crypto.subtle.digest("SHA-256", seed)).slice(0, 6);
  return "byte1-" + hex(seed).match(/.{8}/g).join("-") + "-" + check;
}
async function seedFromCode(text) {
  const h = String(text).toLowerCase().replace(/^byte1/, "").replace(/[^0-9a-f]/g, "");
  if (h.length !== 70) throw new Error("This is not a BYTE backup code");
  const seed = unhex(h.slice(0, 64));
  if (hex(await crypto.subtle.digest("SHA-256", seed)).slice(0, 6) !== h.slice(64)) throw new Error("A character of the code is wrong");
  return seed;
}

// ---------- state ----------
const S = { profile: null, key: null, id: null, state: null, peer: null, sendTo: null, allowed: localStorage.getItem("byte-internet") !== "off",
            net: "searching", screen: "wallet", timer: null };

async function call(path, data = {}) {
  if (!S.allowed) throw new Error("Internet is off for BYTE (Connect)");
  const body = JSON.stringify(Object.assign({}, data, { t: Date.now(), n: hex(crypto.getRandomValues(new Uint8Array(8))) }));
  const sig = await sign(enc.encode("BYTE-web|/api/" + path + "|" + body));
  const r = await fetch(`${API}/${path}`, { method: "POST", body, headers: { "Content-Type": "application/json", "X-Byte-Id": S.id, "X-Byte-Sig": sig } });
  const j = await r.json().catch(() => ({ error: "No answer from the gateway" }));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}

async function refresh(path = "state", data) {
  if (!S.key) return;
  if (!S.allowed) { setNet("off"); return; }
  if (!S.state) setNet("searching");
  try {
    S.state = await call(path, data);
    setNet(S.state.gateway && S.state.gateway.online ? "on" : "gateway");
    render();
  } catch (e) {
    setNet("error", e.message);
  }
}

// ---------- profiles ----------
async function useProfile(p) {
  const { key, id } = await keyFromSeed(new Uint8Array(p.seed));
  Object.assign(S, { profile: p, key, id, state: null, peer: null, sendTo: null });
  localStorage.setItem("byte-active", id);
  document.body.classList.remove("no-profile");
  go("wallet");
  await refresh("hello", { name: p.name });
}

async function createProfile(seed, suggested) {
  const name = await ask("Your name", "Others see this name with «web». Use any name, not your real one if you prefer.", suggested || "");
  if (name === null) return;
  const { id } = await keyFromSeed(seed);
  const p = { id, name: name.trim().slice(0, 32) || "web", seed: Array.from(seed), created: Date.now(), backedUp: false };
  await saveProfile(p);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await useProfile(p);
}

// ---------- screens ----------
function go(name) {
  S.screen = name;
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === "s-" + name));
  document.querySelectorAll("#bar button").forEach((b) => b.classList.toggle("on", b.dataset.go === name ||
    (b.dataset.go === "wallet" && (name === "send" || name === "receive"))));
  window.scrollTo(0, 0);
  render();
}

const initial = (n) => esc((n || "?").trim().charAt(0).toUpperCase() || "?");
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const when = (m) => m.t ? new Date(m.t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : esc(m.time);   // the gateway runs on UTC

function setNet(state, why) {
  S.net = state;
  S.netWhy = why || "";
  const dot = document.querySelector("#net-chip .dot"), text = $("net-text");
  const g = S.state && S.state.gateway;
  const map = { on: ["green", `on BYTE · ${g ? g.nodes : 0} ${g && g.nodes === 1 ? "device" : "devices"}`], gateway: ["yellow", "Gateway alone"], searching: ["yellow", "Connecting…"],
                error: ["red", "offline"], off: ["", "Internet off"] };
  dot.className = "dot " + map[state][0];
  text.textContent = map[state][1];
  if (S.screen === "connect") renderConnect();
}

function render() {
  const st = S.state;
  if (S.profile) {
    $("me-name").textContent = S.profile.name;
    $("me-avatar").innerHTML = initial(S.profile.name);
    $("backup-card").hidden = !!S.profile.backedUp;
  }
  if (S.screen === "connect") renderConnect();
  if (S.screen === "profile") renderProfiles();
  if (!st) return;
  $("balance").textContent = fmt(st.balance);
  $("my-words").textContent = st.me.adr;
  $("my-check").textContent = "check " + st.me.check;
  const pays = st.chat.filter((m) => m.kind === "sent" || m.kind === "received").slice(-30).reverse();
  $("history").innerHTML = pays.length ? pays.map((m) => `<li><span class="avatar">${initial(m.peer)}</span>
      <div class="grow"><div class="t">${esc(m.peer)}</div><div class="soft small">${when(m)}</div></div>
      <span class="amt ${m.direction === "in" ? "in" : ""}">${m.direction === "in" ? "+" : "−"}${fmt(m.amount)}</span></li>`).join("")
    : `<li><span class="soft small">Nothing yet. Receive test balance from someone, or send.</span></li>`;
  renderChoices($("send-to"), S.sendTo, (id) => { S.sendTo = id; render(); });
  renderChoices($("chat-peers"), S.peer, (id) => { S.peer = id; render(); });
  renderThread();
}

function renderChoices(el, sel, pick) {
  const list = S.state.recipients;
  if (!list.length) { el.innerHTML = `<span class="soft small">Nobody on BYTE is reachable right now.</span>`; return; }
  el.innerHTML = list.map((r) => `<button class="choice ${r.kind === "web" ? "web" : ""} ${r.id === sel ? "sel" : ""}" data-id="${esc(r.id)}">
      <span class="avatar">${initial(r.name)}</span><span>${esc(r.name)}<br><span class="tag">${r.kind === "web" ? "web app" : "device"} · ${esc(r.adr)}</span></span></button>`).join("");
  el.querySelectorAll(".choice").forEach((b) => b.onclick = () => pick(b.dataset.id));
}

function renderThread() {
  const th = $("thread");
  if (!S.peer) return;
  const ms = S.state.chat.filter((m) => m.peer_id === S.peer);
  const atEnd = th.scrollTop + th.clientHeight >= th.scrollHeight - 30;
  th.innerHTML = ms.length ? ms.map((m) => `<div class="msg ${m.direction === "out" ? "out" : ""} ${m.kind ? "pay" : ""}">${esc(m.text)}
      <div class="meta">${when(m)}${m.direction === "out" ? " · " + esc(m.state) : ""}</div></div>`).join("")
    : `<p class="soft center small">No messages yet. Say hello.</p>`;
  if (atEnd) th.scrollTop = th.scrollHeight;
}

// The Connect page: same traffic light as the apps; in Safari only "Internet" exists
const WAYS = [
  ["net", "internet", "i-globe", "Internet", true],
  ["net", "cellular", "i-cell", "Mobile data", false, "Counts as Internet here"],
  ["direct", "wifi", "i-wifi", "Wi-Fi / LAN", false],
  ["direct", "hotspot", "i-hotspot", "Hotspot", false],
  ["direct", "bluetooth", "i-bt", "Bluetooth", false],
  ["direct", "sound", "i-sound", "Ultrasound", false],
  ["direct", "usb", "i-usb", "USB / ESP32", false],
  ["direct", "sms", "i-sms", "SMS / Phone", false],
];
function renderConnect() {
  const light = { on: ["green", "Connected"], gateway: ["yellow", "Gateway only"], searching: ["yellow", "Searching"], error: ["red", "No connection"], off: ["", "Off"] }[S.net];
  for (const grp of ["net", "direct"]) {
    $("ways-" + grp).innerHTML = WAYS.filter((w) => w[0] === grp).map(([, id, icon, title, avail, note]) => avail
      ? `<button class="way ${S.allowed ? "allowed" : ""} ${S.net === "on" ? "on" : ""}" data-way="${id}"><i class="sw"></i>
          <svg><use href="#${icon}"/></svg><b>${title}</b><span class="st"><i class="dot ${light[0]}"></i>${light[1]}</span></button>`
      : `<div class="way na"><svg><use href="#${icon}"/></svg><b>${title}</b><span class="st"><i class="dot"></i>${note || "Not available in Safari"}</span></div>`).join("");
  }
  const b = document.querySelector('[data-way="internet"]');
  if (b) b.onclick = () => {
    S.allowed = !S.allowed;
    localStorage.setItem("byte-internet", S.allowed ? "on" : "off");
    S.allowed ? refresh() : setNet("off");
    renderConnect();
  };
  const g = S.state && S.state.gateway;
  $("gw-detail").textContent = g ? `Gateway «${g.gateway}», ${g.nodes} devices and ${g.web_users} web users reachable. ` +
    `Network ${g.network_name || ""}. ${S.netWhy}` : S.netWhy;
}

function renderProfiles() {
  allProfiles().then((ps) => {
    $("profiles").innerHTML = ps.map((p) => `<li class="${p.id === S.id ? "sel" : ""}" data-id="${p.id}"><span class="avatar">${initial(p.name)}</span>
      <div class="grow"><div class="t">${esc(p.name)}</div><div class="soft small">${p.id === S.id ? "active" : "tap to use"}${p.backedUp ? " · backed up" : ""}</div></div></li>`).join("");
    $("profiles").querySelectorAll("li").forEach((li) => li.onclick = () => {
      const p = ps.find((x) => x.id === li.dataset.id);
      if (p && p.id !== S.id) useProfile(p);
    });
  });
  $("details").textContent = S.id ? `Key (public): ${S.id}\nKept in this browser only (IndexedDB). Test network: balances have no value.${S.version ? `\nBYTE version ${S.version}` : ""}` : "";
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  $("install-hint").innerHTML = standalone ? "BYTE runs from your Home Screen." : "In Safari: tap <b>Share</b>, then <b>Add to Home Screen</b>. BYTE then opens like an app.";
}

// ---------- small dialogs ----------
function ask(title, text, value, withInput = true) {
  return new Promise((ok) => {
    $("sheet-title").textContent = title;
    $("sheet-text").textContent = text;
    $("sheet-input").hidden = !withInput;
    $("sheet-input").value = value || "";
    $("sheet").hidden = false;
    if (withInput) setTimeout(() => $("sheet-input").focus(), 50);
    const done = (v) => { $("sheet").hidden = true; ok(v); };
    $("sheet-yes").onclick = () => done(withInput ? $("sheet-input").value : true);
    $("sheet-no").onclick = () => done(null);
  });
}
function toast(t) {
  $("toast").textContent = t;
  $("toast").hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($("toast").hidden = true), 2600);
}
async function copy(t) {
  try { await navigator.clipboard.writeText(t); toast("Copied"); } catch { toast("Copy did not work, select the text"); }
}

// ---------- actions ----------
async function send() {
  const out = $("send-result"), amount = parseInt($("send-amount").value, 10);
  out.className = "result";
  const r = S.state && S.state.recipients.find((x) => x.id === S.sendTo);
  if (!r) { out.textContent = "Pick who gets it."; out.className = "result bad"; return; }
  if (!(amount > 0)) { out.textContent = "Enter an amount."; out.className = "result bad"; return; }
  if (amount > S.state.balance) { out.textContent = "Balance too low."; out.className = "result bad"; return; }
  if (!(await ask(`Send ${fmt(amount)} BYTE to ${r.name}?`, "Test balance. Signed on this iPhone.", "", false))) return;
  $("btn-send").disabled = true;
  out.textContent = "Sending…";
  try {
    const q = { network: S.state.gateway.network, from: S.id, to: r.account, amount, counter: S.state.counter, reference: "", chip: null };
    q.sig = await sign(enc.encode("BYTE-receipt|" + canonical(q)));
    const res = await call("send", { receipt: q });
    if (res.accepted) {
      out.textContent = `Sent ✓ ${fmt(amount)} BYTE to ${r.name}`;
      out.className = "result ok";
      $("send-amount").value = "";
    } else {
      out.textContent = res.text || "Not accepted";
      out.className = "result bad";
    }
  } catch (e) {
    out.textContent = e.message;
    out.className = "result bad";
  }
  $("btn-send").disabled = false;
  refresh();
}

async function sendChat(ev) {
  ev.preventDefault();
  const text = $("chat-text").value.trim();
  if (!text || !S.peer) { if (!S.peer) toast("Pick someone first"); return; }
  $("chat-text").value = "";
  try {
    const r = await call("chat", { to: S.peer, text });
    if (r.state === "outbox") toast("Not reachable now: it will be sent later");
  } catch (e) { toast(e.message); }
  refresh();
}

async function showBackup() {
  if (!S.profile) return;
  const code = await backupCode(new Uint8Array(S.profile.seed));
  $("backup-code").textContent = code;
  $("backup-code").hidden = $("btn-backup-copy").hidden = false;
  $("btn-backup-copy").onclick = async () => {
    await copy(code);
    S.profile.backedUp = true;
    await saveProfile(S.profile);
    render();
  };
}

// ---------- start ----------
async function start() {
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  $("btn-create").onclick = $("btn-new-profile").onclick = async () => createProfile(await newSeed());
  $("btn-restore").onclick = async () => {
    const t = await ask("Restore", "Paste your backup code (byte1-…).", "");
    if (t === null) return;
    try { await createProfile(await seedFromCode(t)); } catch (e) { toast(e.message); }
  };
  $("btn-send").onclick = send;
  $("send-quick").querySelectorAll("button").forEach((b) => b.onclick = () => ($("send-amount").value = b.textContent));
  $("chat-form").onsubmit = sendChat;
  $("btn-copy-adr").onclick = () => S.state && copy(`${S.state.me.adr} (${S.state.me.check})`);
  $("btn-backup").onclick = showBackup;
  $("btn-connect").onclick = () => { if (!S.allowed) { S.allowed = true; localStorage.setItem("byte-internet", "on"); } setNet("searching"); refresh(); };
  $("btn-delete").onclick = async () => {
    if (!(await ask("Remove this profile?", "Only with the backup code can you get it back. Balance stays in the network.", "", false))) return;
    await deleteProfile(S.id);
    location.reload();
  };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  // WebCrypto (SHA-512, random numbers) is needed in any case: https only
  try { await crypto.subtle.digest("SHA-512", new Uint8Array(1)); } catch {
    $("unsupported").hidden = false;
    $("unsupported").textContent = "This browser cannot make a BYTE key here. Open the page over https in Safari.";
    $("btn-create").disabled = $("btn-restore").disabled = true;
  }
  const ps = await allProfiles().catch(() => []);
  const last = ps.find((p) => p.id === localStorage.getItem("byte-active")) || ps[0];
  if (last) await useProfile(last);
  else { document.body.classList.add("no-profile"); document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === "s-welcome")); }
  // the one BYTE version ("0.5") comes from the gateway's node code (byte-mesh/mesh/update.py APP_VERSION_NAME)
  if (S.allowed) fetch(`${API}/info`).then((r) => r.json()).then((i) => { S.version = i.version; renderProfiles(); }).catch(() => {});
  S.timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
}
start();
