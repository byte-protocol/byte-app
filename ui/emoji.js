// BYTE app · emojis in the chat (task ad74, 1.1.2027): a smiley button in the message bar opens a glass panel with the
// emojis by group (recently used first), a tap puts the emoji at the cursor, a message of only emojis shows them large.
// Everything is offline: the emojis are the system's own emoji font (Noto Color Emoji on Android, Segoe UI Emoji on
// Windows), no web font, no picture set, nothing is fetched. The list stops at Emoji 12.0 (2019), the set of Android 10
// (phone A's WebView 81 and phone B's 97 both carry NotoColorEmoji.ttf, checked over adb 1.1.2027); an emoji the engine
// still cannot draw (a tofu box) is measured once on a canvas and left out of the panel. A message goes out as it always
// did (text in the node's end-to-end chat, UTF-8 in JSON): an emoji is two UTF-16 units in the field and one code point
// on the way; the node keeps 2000 code points (node.py send_chat), so the bar refuses a longer message with a word
// instead of cutting an emoji in half. Nothing here touches the node or any rule of the network.
// Runs after mychat.js (uses $, ic, I, esc, S, PAGES, AFTER, draw, toast, bubble if present).
"use strict";

const EM = {
  KEY: "byte.emoji.recent",
  MAX_RECENT: 32,
  MAX_CHARS: 2000,   // the node's limit per message (code points, node.py send_chat)
  BIG_MAX: 3,        // up to this many emojis alone: drawn large
  // The groups; the icon is the tab, the word its label (read by the screen reader and shown as a title)
  GROUPS: [
    { id: "smileys", icon: "em_smile", label: "Smileys", list:
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾" },
    { id: "people", icon: "em_hand", label: "People", list:
      "👋 🤚 🖐️ ✋ 🖖 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦵 🦶 👂 🦻 👃 🧠 🦷 🦴 👀 👁️ 👅 👄 💋 👶 🧒 👦 👧 🧑 👱 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🧏 🙇 🤦 🤷 👮 🕵️ 💂 👷 🤴 👸 👳 👲 🧕 🤵 👰 🤰 🤱 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 🧞 🧟 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 🕴️ 👯 🧖 🧗 🏇 ⛷️ 🏂 🏌️ 🏄 🚣 🏊 ⛹️ 🏋️ 🚴 🚵 🤸 🤼 🤽 🤾 🤹 🧘 🛀 🛌 👭 👫 👬 💏 💑 👪 🗣️ 👤 👥 👣" },
    { id: "hearts", icon: "em_heart", label: "Hearts", list:
      "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💌 💋 💍 💎 🌹 🥀 🌷 💐 🎁 🎀 🎉 🎊 🎈 🥂 🍾 ✨ ⭐ 🌟 💫 🔥 💯 👍 🙏 🤝 😘 🥰 😍" },
    { id: "nature", icon: "em_leaf", label: "Nature", list:
      "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🦟 🦗 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🦍 🦧 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🦮 🐈 🐓 🦃 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦦 🦥 🐁 🐀 🐿️ 🦔 🐾 🐉 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🎋 🍃 🍂 🍁 🍄 🐚 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌞 🌝 🌛 🌜 🌚 🌕 🌖 🌗 🌘 🌑 🌒 🌓 🌔 🌙 🌎 🌍 🌏 🪐 💫 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌪️ 🌈 ☀️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 ☔ ☂️ 🌊 🌫️" },
    { id: "food", icon: "em_cup", label: "Food", list:
      "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🌽 🥕 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🧆 🌮 🌯 🥗 🥘 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🦪 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 ☕ 🍵 🧃 🥤 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢 🧂" },
    { id: "activity", icon: "em_ball", label: "Activities", list:
      "⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛷 ⛸️ 🥌 🎿 ⛷️ 🏂 🪂 🏋️ 🤼 🤸 ⛹️ 🤺 🤾 🏌️ 🏇 🧘 🏄 🏊 🤽 🚣 🧗 🚵 🚴 🏆 🥇 🥈 🥉 🏅 🎖️ 🏵️ 🎗️ 🎫 🎟️ 🎪 🤹 🎭 🩰 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🎷 🎺 🎸 🪕 🎻 🎲 ♟️ 🎯 🎳 🎮 🎰 🧩 🎉 🎊 🎈 🎁" },
    { id: "travel", icon: "em_car", label: "Travel", list:
      "🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🚚 🚛 🚜 🦯 🦽 🦼 🛴 🚲 🛵 🏍️ 🛺 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄 🚅 🚈 🚂 🚆 🚇 🚊 🚉 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ ⛽ 🚧 🚦 🚥 🚏 🗺️ 🗿 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪 🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️ 🛤️ 🛣️ 🗾 🎑 🏞️ 🌅 🌄 🌠 🎇 🎆 🌇 🌆 🏙️ 🌃 🌌 🌉 🌁" },
    { id: "objects", icon: "em_bulb", label: "Objects", list:
      "⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 🖲️ 🕹️ 🗜️ 💽 💾 💿 📀 📼 📷 📸 📹 🎥 📽️ 🎞️ 📞 ☎️ 📟 📠 📺 📻 🎙️ 🎚️ 🎛️ 🧭 ⏱️ ⏲️ ⏰ 🕰️ ⌛ ⏳ 📡 🔋 🔌 💡 🔦 🕯️ 🪔 🧯 🛢️ 💸 💵 💴 💶 💷 💰 💳 💎 ⚖️ 🧰 🔧 🔨 ⚒️ 🛠️ ⛏️ 🔩 ⚙️ 🧱 ⛓️ 🧲 💣 🧨 🪓 🔪 🗡️ ⚔️ 🛡️ 🏺 🔮 📿 🧿 💈 ⚗️ 🔭 🔬 🩹 🩺 💊 💉 🩸 🧬 🦠 🧫 🧪 🌡️ 🧹 🧺 🧻 🚽 🚰 🚿 🛁 🧼 🪒 🧽 🧴 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🧸 🖼️ 🛍️ 🛒 🎁 🎈 🎏 🎀 🎎 🏮 🎐 🧧 ✉️ 📩 📨 📧 💌 📥 📤 📦 🏷️ 📪 📫 📬 📭 📮 📯 📜 📃 📄 📑 🧾 📊 📈 📉 🗒️ 🗓️ 📆 📅 🗑️ 📇 🗃️ 🗳️ 🗄️ 📋 📁 📂 🗂️ 🗞️ 📰 📓 📔 📒 📕 📗 📘 📙 📚 📖 🔖 🧷 🔗 📎 🖇️ 📐 📏 🧮 📌 📍 ✂️ 🖊️ 🖋️ ✒️ 🖌️ 🖍️ 📝 ✏️ 🔍 🔎 🔏 🔐 🔒 🔓" },
    { id: "symbols", icon: "em_star", label: "Symbols", list:
      "✅ ❌ ❓ ❗ ‼️ ⁉️ 💯 🔥 ✨ ⭐ 🌟 💫 💥 💢 💦 💨 💤 🎉 🎊 🏆 ⚡ ☀️ 🌈 ☔ ❄️ 🔔 🔕 🎵 🎶 ➕ ➖ ✖️ ➗ ♾️ 💲 💱 ™️ ©️ ®️ 〰️ ➰ ➿ 🔚 🔙 🔛 🔝 🔜 ✔️ ☑️ 🔘 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🟫 🔶 🔷 🔸 🔹 🔺 🔻 💠 🔲 🔳 🚫 ⛔ 📵 🔞 ☢️ ☣️ ⚠️ 🚸 ♻️ 🔱 📛 🔰 ⭕ 🆗 🆒 🆕 🆓 🆙 🆖 🆔 🅰️ 🅱️ 🆎 🅾️ 🆘 ℹ️ 🔤 🔡 🔠 🔣 🔢 #️⃣ *️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ 🔃 🔄 🔀 🔁 🔂 ▶️ ⏸️ ⏯️ ⏹️ ⏺️ ⏭️ ⏮️ ⏩ ⏪ ⏫ ⏬ ◀️ 🔼 🔽 🔊 🔉 🔈 🔇 📢 📣 ♠️ ♣️ ♥️ ♦️ 🃏 🎴 🀄 🕐 🕑 🕒 🕓 🕔 🕕 🕖 🕗 🕘 🕙 🕚 🕛 ♀️ ♂️ ⚕️ 🛐 ⚛️ ☮️ ☯️ ✝️ ☪️ 🕉️ ☸️ ✡️ 🔯 🕎 ☦️ ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ ⛎ 🆚 🈁 🈂️ 🈷️ 🈶 🈯 🉐 🈹 🈚 🈲 🉑 🈸 🈴 🈳 ㊗️ ㊙️ 🈺 🈵 💮 🔆 🔅 🚾 🛂 🛃 🛄 🛅 🚹 🚺 🚼 🚻 🚮 🎦 📶 🏧 🔣" },
  ],
  open: false, group: "", _ok: null,
  // The emojis of one group as a list (the text above is one string so the file stays readable); doubles go out
  list(id) {
    const g = this.GROUPS.find((x) => x.id === id);
    if (!g) return [];
    if (!g._list) { const seen = new Set(); g._list = g.list.split(/\s+/).filter((e) => e && !seen.has(e) && seen.add(e)); }
    return g._list;
  },
  // Recently used (this device only, localStorage): the last one first, at most MAX_RECENT
  recent() { try { const a = JSON.parse(localStorage.getItem(this.KEY) || "[]"); return Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, this.MAX_RECENT) : []; } catch (e) { return []; } },
  remember(ch) {
    const a = [ch, ...this.recent().filter((x) => x !== ch)].slice(0, this.MAX_RECENT);
    try { localStorage.setItem(this.KEY, JSON.stringify(a)); } catch (e) { /* private mode */ }
    return a;
  },
  // Pure text helpers (tested in tools/emoji_test.js)
  chars(text) { return Array.from(String(text || "")).length; },   // code points, as the node counts (never UTF-16 units)
  tooLong(text) { return this.chars(text) > this.MAX_CHARS; },
  // Only emojis (up to BIG_MAX, with spaces): the bubble shows them large. The engine's Unicode tables decide; an engine
  // without property escapes (none of the owner's) answers «no» and the text stays its normal size
  onlyEmoji(text) {
    const t = String(text || "").trim();
    if (!t) return false;
    try {
      const re = new RegExp("^(?:\\p{Extended_Pictographic}|\\p{Emoji_Presentation}|[\\u200d\\ufe0f\\u20e3]|\\p{Emoji_Modifier}|[0-9#*]\\ufe0f?\\u20e3|\\s)+$", "u");
      if (!re.test(t)) return false;
      const n = (t.match(/\p{Extended_Pictographic}|\p{Emoji_Presentation}|[0-9#*]️?⃣/gu) || []).length;
      return n > 0 && n <= this.BIG_MAX;
    } catch (e) { return false; }
  },
  // Put `ch` where the cursor is (or replace the selection), cursor after it: the text as the field would have typed it
  insertAt(value, ch, start, end) {
    const v = String(value || ""), s = Math.max(0, Math.min(start == null ? v.length : start, v.length)), e = Math.max(s, Math.min(end == null ? s : end, v.length));
    return { value: v.slice(0, s) + ch + v.slice(e), caret: s + ch.length };
  },
  // Can this engine draw the emoji? Measured once per emoji on a canvas against a code point no font has (a tofu box
  // looks the same for every missing glyph). No canvas = everything counts as drawable
  supports(ch) {
    if (typeof document === "undefined") return true;
    if (!this._ok) {
      this._ok = new Map();
      try {
        const c = document.createElement("canvas"); c.width = 32; c.height = 32;
        const x = c.getContext("2d", { willReadFrequently: true }) || c.getContext("2d");
        if (!x) { this._canvas = null; } else {
          this._canvas = { c, x };
          this._tofu = this._pixels("🿿");   // U+1FFFF: a noncharacter, drawn as the missing-glyph box
        }
      } catch (e) { this._canvas = null; }
    }
    if (!this._canvas) return true;
    if (this._ok.has(ch)) return this._ok.get(ch);
    let ok = true;
    try {
      const px = this._pixels(ch);
      ok = px !== "" && px !== this._tofu;
      // a sequence the font does not know falls apart into two glyphs: wider than one emoji
      if (ok && ch.length > 2 && this._width(ch) > this._width("😀") * 1.6) ok = false;
    } catch (e) { ok = true; }
    this._ok.set(ch, ok);
    return ok;
  },
  _pixels(ch) {
    const { c, x } = this._canvas;
    x.clearRect(0, 0, c.width, c.height); x.font = "24px sans-serif"; x.textBaseline = "top"; x.fillStyle = "#000"; x.fillText(ch, 2, 2);
    const d = x.getImageData(0, 0, c.width, c.height).data; let s = "", any = false;
    for (let i = 3; i < d.length; i += 4) { if (d[i]) any = true; s += d[i] > 40 ? "1" : "0"; }
    return any ? s : "";
  },
  _width(ch) { const { x } = this._canvas; x.font = "24px sans-serif"; return x.measureText(ch).width; },
  // ---- the panel ----
  groupsHtml() {
    const rec = this.recent();
    const tabs = (rec.length ? [{ id: "recent", icon: "em_clock", label: "Recently used" }] : []).concat(this.GROUPS);
    return tabs.map((g) => `<button class="em-tab ${this.group === g.id ? "on" : ""}" data-em-group="${g.id}" aria-label="${g.label}" title="${g.label}" aria-pressed="${this.group === g.id}">${ic(g.icon)}</button>`).join("");
  },
  gridHtml() {
    const list = (this.group === "recent" ? this.recent() : this.list(this.group)).filter((e) => this.supports(e));
    if (!list.length) return `<div class="em-none">Nothing here yet</div>`;
    return list.map((e) => `<button class="em-ch" data-em="${esc(e)}" aria-label="${esc(e)}">${esc(e)}</button>`).join("");
  },
  html() {
    return `<div class="glass em-panel" id="em-panel" role="dialog" aria-label="Emojis">
      <div class="em-tabs">${this.groupsHtml()}</div>
      <div class="em-grid" id="em-grid">${this.gridHtml()}</div></div>`;
  },
  panel() { return typeof document !== "undefined" ? document.getElementById("em-panel") : null; },
  field() { return $("#c-text"); },
  bar() { const f = this.field(); return f ? f.closest(".wa-input") || f.parentElement : null; },
  toggle() { if (this.open) this.close(); else this.show(); },
  show() {
    if (!this.field()) return;
    if (!this.group || (this.group === "recent" && !this.recent().length)) this.group = this.recent().length ? "recent" : this.GROUPS[0].id;
    this.open = true;
    let p = this.panel();
    if (!p) { const t = document.createElement("div"); t.innerHTML = this.html(); p = t.firstElementChild; document.body.appendChild(p); }
    else p.outerHTML = this.html(), p = this.panel();
    this.place(); this.bind();
    const b = $("#c-emoji"); if (b) { b.setAttribute("aria-expanded", "true"); b.classList.add("on"); }
  },
  close() {
    this.open = false;
    const p = this.panel(); if (p) p.remove();
    const b = $("#c-emoji"); if (b) { b.setAttribute("aria-expanded", "false"); b.classList.remove("on"); }
  },
  // Above the message bar, as wide as the bar, never taller than the room above it (the keyboard of a phone lifts the
  // bar: the Android frame resizes the page, so a resize places the panel again)
  place() {
    const p = this.panel(), bar = this.bar();
    if (!p) return;
    if (!bar || !this.open) return this.close();
    // never over the contact's head (desktop: a short conversation sits high up in its pane)
    const conv = bar.closest(".wa-conv"), head = conv && conv.querySelector(".wa-head");
    const top = head ? head.getBoundingClientRect().bottom + 6 : 70;
    const r = bar.getBoundingClientRect(), h = Math.max(120, Math.min(300, r.top - 8 - top));
    p.style.left = `${Math.round(r.left)}px`; p.style.width = `${Math.round(r.width)}px`;
    p.style.bottom = `${Math.round(innerHeight - r.top + 8)}px`; p.style.height = `${Math.round(h)}px`;
  },
  // Where the cursor is: read from the field while it has the focus, else the place noted at its last input / tap / blur
  // (a tapped emoji button takes the focus, and an unfocused field reports 0 on Chromium)
  caret: null,
  noteCaret(f) { if (f && document.activeElement === f) this.caret = { v: f.value, s: f.selectionStart, e: f.selectionEnd }; },
  caretOf(f) {
    if (document.activeElement === f) return [f.selectionStart, f.selectionEnd];
    if (this.caret && this.caret.v === f.value) return [this.caret.s, this.caret.e];
    return [f.value.length, f.value.length];
  },
  pick(ch) {
    const f = this.field(); if (!f) return;
    const [s0, e0] = this.caretOf(f);
    const { value, caret } = this.insertAt(f.value, ch, s0, e0);
    f.value = value;
    try { f.setSelectionRange(caret, caret); } catch (e) { /* a field type without a selection */ }
    this.caret = { v: value, s: caret, e: caret };
    f.dispatchEvent(new Event("input", { bubbles: true }));
    this.remember(ch);
    // a keyboard (mouse and keys) keeps typing in the field; a touch screen keeps the panel on top instead of the keyboard
    if (!(typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches)) f.focus();
    if (this.group === "recent") { const g = $("#em-grid"); if (g) { g.innerHTML = this.gridHtml(); this.bind(); } }
    else { const t = $("#em-panel .em-tabs"); if (t && !t.querySelector('[data-em-group="recent"]')) { t.innerHTML = this.groupsHtml(); this.bind(); } }
  },
  bind() {
    const p = this.panel(); if (!p) return;
    p.querySelectorAll("[data-em-group]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); this.group = b.dataset.emGroup; const g = $("#em-grid"); if (g) { g.innerHTML = this.gridHtml(); g.scrollTop = 0; } p.querySelector(".em-tabs").innerHTML = this.groupsHtml(); this.bind(); }));
    p.querySelectorAll("[data-em]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); this.pick(b.dataset.em); }));
    p.onmousedown = (e) => { if (!e.target.closest(".em-ch, .em-tab")) e.preventDefault(); };   // the field keeps its focus while the panel is scrolled
  },
};
if (typeof window !== "undefined") window.EM = EM;

// ---- wiring into the conversation ----
if (typeof PAGES !== "undefined" && typeof document !== "undefined") {
  Object.assign(I, {
    em_smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.6 14.2a4.2 4.2 0 0 0 6.8 0"/><path d="M9.3 9.6h.01M14.7 9.6h.01"/>',
    em_clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    em_hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6"/><path d="M14 10.5v-4a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.6a6 6 0 0 1-5.1-2.9l-2-3.3a1.5 1.5 0 0 1 2.4-1.7L8 14"/>',
    em_heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    em_leaf: '<path d="M5 19C5 10 11 5 20 4c-1 9-6 15-15 15z"/><path d="M5 19l8-8"/>',
    em_cup: '<path d="M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 4v1.5M11 3v2.5"/>',
    em_ball: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/><path d="M6 6c3.5 3.3 3.5 8.7 0 12M18 6c-3.5 3.3-3.5 8.7 0 12"/>',
    em_car: '<path d="M4 15v-3l2.2-5A1.5 1.5 0 0 1 7.6 6h8.8a1.5 1.5 0 0 1 1.4 1l2.2 5v3"/><path d="M4 15h16v2H4z"/><circle cx="7.5" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/>',
    em_bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5a6 6 0 1 1 7 0c-.8.6-1.3 1.3-1.5 2.5h-4c-.2-1.2-.7-1.9-1.5-2.5z"/>',
    em_star: '<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.5-4.8-2.6L7.2 19l1-5.5-4-3.8L9.6 9z"/>',
  });
  const page = PAGES.conversation, after = AFTER.conversation;
  // the smiley button before the field; the field may hold twice the node's code points in UTF-16 (an emoji is two)
  PAGES.conversation = (...a) => page(...a)
    .replace('<input id="c-text"', `<button class="round glassy em-btn" id="c-emoji" aria-label="Emoji" title="Emoji" aria-expanded="${EM.open ? "true" : "false"}">${ic("em_smile")}</button><input id="c-text" maxlength="${EM.MAX_CHARS * 2}"`);
  AFTER.conversation = (...a) => {
    if (after) after(...a);
    const b = $("#c-emoji"), go = $("#c-go"), f = $("#c-text");
    if (b) b.onclick = (e) => { e.preventDefault(); EM.toggle(); };
    if (f) { EM.caret = null; ["input", "keyup", "click", "select", "blur"].forEach((ev) => f.addEventListener(ev, () => EM.noteCaret(f))); }
    if (go && f) {   // the earlier handlers send; this one refuses a message the node would cut
      const orig = go.onclick;
      go.onclick = (e) => {
        if (EM.tooLong(f.value)) { if (e) e.preventDefault(); return toast(`Message too long: ${EM.MAX_CHARS} characters at most`); }
        return orig ? orig.call(go, e) : undefined;
      };
    }
    if (EM.open) EM.place();
  };
  // a message of only emojis (up to three) shows them large; everything else is the bubble as before
  if (typeof bubble === "function") {
    const b0 = bubble;
    bubble = (m) => {
      const h = b0(m);
      if (!m || !m.text || m.image || m.amount || !EM.onlyEmoji(m.text)) return h;
      const t = esc(m.text), i = h.indexOf(">" + t + "<");
      return i < 0 ? h : h.slice(0, i + 1) + `<span class="em-big">${t}</span>` + h.slice(i + 1 + t.length);
    };
  }
  // every redraw: the panel follows the bar or goes when the conversation is gone; closed by a tap outside or Escape
  if (typeof draw === "function") { const d0 = draw; draw = (...a) => { const r = d0(...a); if (EM.open) EM.place(); return r; }; }
  addEventListener("resize", () => { if (EM.open) EM.place(); });
  document.addEventListener("pointerdown", (e) => { if (EM.open && !e.target.closest("#em-panel, #c-emoji")) EM.close(); }, true);
  document.addEventListener("keydown", (e) => { if (EM.open && (e.key === "Escape" || e.keyCode === 27)) EM.close(); });
}

if (typeof module !== "undefined") module.exports = { EM };
