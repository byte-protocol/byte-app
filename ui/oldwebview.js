// BYTE app · one look on every engine (task a256, 31.12.2026: «the design looks different on every phone, partly warped»).
// The owner's phones run three Chromium generations: the phone B W-V730 an Android 10 WebView 81 (no flex gap, no
// aspect-ratio, no inset, no color-mix), the phone C a MIUI WebView 97 (no color-mix), the Motorola and the PC current ones.
// oldwebview.css (task faa8) covered Home and Connect by hand; the Wallet circle was still an oval on the phone B, the words
// of Send / Receive / History glued to their circles, «Issuance 268.8 EBFees 0 B» ran together, and every colour written
// with color-mix() fell back to whatever the engine had (translucent cards, the bottom bar see-through on the phone C).
// This file measures the engine once and fills the gaps for ALL pages, so the stylesheets stay written for a current
// browser:
//  1. color-mix(in srgb, A P%, B) and inset: the stylesheets are fetched as text, every color-mix is computed here in sRGB
//     (custom properties resolved at the root, so the light/dark design is honoured and re-done when it changes) and
//     inset: X is written as top/right/bottom/left; the patched copies are appended in the original order after the
//     originals, so every rule keeps its place in the cascade.
//  2. gap in flex rows and columns: the engine parses gap (it is the grid shorthand) but flexbox ignores it; the computed
//     gap becomes a margin between the children (mutation observer, only where no margin was set already).
//  3. aspect-ratio: the rules that use it are read from the same CSS text; matching elements get their height from their
//     width (resize observer).
//  4. a <button> as a grid (task 5ba4): Chromium 81 ignores display: grid on a button, the symbol sat at the left edge of every
//     round button; such buttons become flex boxes with centred children (the same picture on a current engine).
// The engine's slowness itself (shadows, the page fade, transitions: four tab switches cost the phone B's main thread 2.5 s,
// in the lite view 1.1 s) is not this file's work: core.js switches the lite view on for an old engine (root .oldengine).
// A current engine loads this file and does nothing. Nothing here touches the node or any rule of the network.
(function () {
  "use strict";
  var root = document.documentElement;
  var sup = function (p, v) { try { return !!(window.CSS && CSS.supports && CSS.supports(p, v)); } catch (e) { return false; } };
  var NEED = {
    colormix: !sup("color", "color-mix(in srgb, red 50%, blue)"),
    inset: !sup("inset", "0"),
    aspect: !sup("aspect-ratio", "1"),
    flexgap: root.classList.contains("no-flexgap"),   // measured in index.html (a flex column with row-gap)
    gridbutton: root.classList.contains("no-gridbutton")   // measured in index.html (a <button> as a grid keeps the old layout, task 5ba4)
  };
  // ?oldwebview=colormix,inset,aspect,flexgap (or =all) forces the shims on a current engine: the PC test renders the
  // pages the way the old phones see them (tools/oldwebview_test.py), the look must be the same
  var force = /[?&]oldwebview=([^&#]*)/.exec(location.search || "");
  if (force) { var want = decodeURIComponent(force[1]).split(","); for (var k in NEED) if (want.indexOf("all") >= 0 || want.indexOf(k) >= 0) NEED[k] = true; if (NEED.flexgap) root.classList.add("no-flexgap"); if (NEED.aspect) root.classList.add("no-aspect"); if (NEED.gridbutton) root.classList.add("no-gridbutton"); }   // .oldengine (lite view, focus frame) stays index.html's measured mark: the test compares layout, not shadows
  if (NEED.colormix) root.classList.add("no-colormix");
  if (NEED.inset) root.classList.add("no-inset");
  if (!NEED.colormix && !NEED.inset && !NEED.aspect && !NEED.flexgap && !NEED.gridbutton) return;
  var SVG_NS = "http://www.w3.org/2000/svg";

  // ---------- colours ----------
  var NAMED = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 1], black: [0, 0, 0, 1], red: [255, 0, 0, 1], blue: [0, 0, 255, 1] };
  function parseColor(txt, depth) {
    txt = String(txt || "").trim();
    depth = depth || 0;
    if (depth > 8) return null;
    var m;
    if (NAMED[txt.toLowerCase()]) return NAMED[txt.toLowerCase()].slice();
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(txt))) {
      var h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split("").map(function (c) { return c + c; }).join("");
      if (h.length !== 6 && h.length !== 8) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    if ((m = /^rgba?\(([^)]*)\)$/i.exec(txt))) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
      if (p.length < 3) return null;
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    if ((m = /^var\((--[\w-]+)(?:\s*,\s*([^)]*))?\)$/.exec(txt))) {
      var v = getComputedStyle(root).getPropertyValue(m[1]).trim();
      return parseColor(v || m[2] || "", depth + 1);
    }
    if (/^color-mix\(/i.test(txt)) return mixText(txt, depth + 1);
    return null;
  }
  // split a function's arguments at the top-level commas
  function splitArgs(s) {
    var out = [], d = 0, cur = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === "(") d++;
      if (ch === ")") d--;
      if (ch === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function part(s) {   // "A 72%" -> [A, .72] ; "A" -> [A, null]
    var m = /^(.*?)\s+(-?[\d.]+)%$/.exec(s.trim());
    return m ? [m[1].trim(), parseFloat(m[2]) / 100] : [s.trim(), null];
  }
  function mixText(txt, depth) {
    var inner = txt.replace(/^color-mix\(/i, "").replace(/\)$/, "");
    var args = splitArgs(inner);
    if (args.length !== 3 || !/^in\s+srgb/i.test(args[0])) return null;
    var a = part(args[1]), b = part(args[2]);
    var ca = parseColor(a[0], depth), cb = parseColor(b[0], depth);
    if (!ca || !cb) return null;
    var pa = a[1], pb = b[1];
    if (pa === null && pb === null) { pa = pb = 0.5; } else if (pa === null) pa = 1 - pb; else if (pb === null) pb = 1 - pa;
    var sum = pa + pb;
    if (sum <= 0) return null;
    pa /= sum; pb /= sum;
    var alpha = ca[3] * pa + cb[3] * pb;
    if (alpha <= 0) return [0, 0, 0, 0];
    var c = [0, 1, 2].map(function (i) { return (ca[i] * ca[3] * pa + cb[i] * cb[3] * pb) / alpha; });
    c.push(alpha * sum);   // the alpha multiplier of a sum below 100 %
    return c;
  }
  function rgba(c) {
    var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]), a = Math.max(0, Math.min(1, c[3]));
    return a >= 1 ? "rgb(" + r + ", " + g + ", " + b + ")" : "rgba(" + r + ", " + g + ", " + b + ", " + (Math.round(a * 1000) / 1000) + ")";
  }
  // every color-mix(...) in a CSS text, innermost first, computed to rgb()/rgba(); a mix that cannot be read stays as is
  function patchColorMix(css) {
    var guard = 0;
    while (guard++ < 400) {
      var i = css.search(/color-mix\(/i);
      if (i < 0) break;
      var d = 0, j = i;
      for (; j < css.length; j++) {
        if (css[j] === "(") d++;
        else if (css[j] === ")") { d--; if (d === 0) break; }
      }
      var expr = css.slice(i, j + 1);
      // the condition of an @supports block stays as written (it asks the engine, a computed colour would answer for it)
      var head = css.lastIndexOf("@supports", i), inPrelude = head >= 0 && css.slice(head, i).indexOf("{") < 0;
      var c = inPrelude ? null : mixText(expr, 0);
      if (!c && !inPrelude) (window.__owMixFail = window.__owMixFail || []).push(expr);   // what the test prints
      css = css.slice(0, i) + (c ? rgba(c) : expr.replace(/color-mix/i, "colormix")) + css.slice(j + 1);
    }
    return css.replace(/colormix\(/g, "color-mix(");
  }
  function patchInset(css) {
    return css.replace(/(^|[;{\s])inset\s*:\s*([^;}]+)/g, function (m, pre, v) {
      var p = v.trim().split(/\s+/), t = p[0], r = p[1] || t, b = p[2] || t, l = p[3] || r;
      return pre + "top:" + t + ";right:" + r + ";bottom:" + b + ";left:" + l;
    });
  }

  // ---------- the stylesheets as text ----------
  var sheets = Array.prototype.slice.call(document.querySelectorAll('link[rel="stylesheet"][href]'));
  var texts = null, patched = [], aspectRules = [];
  function fetchAll(done) {
    if (texts) return done();
    var out = new Array(sheets.length), left = sheets.length;
    if (!left) { texts = []; return done(); }
    sheets.forEach(function (link, k) {
      var x = new XMLHttpRequest();
      x.open("GET", link.href, true);
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        out[k] = x.status === 200 || x.status === 0 ? x.responseText : "";
        if (--left === 0) { texts = out; done(); }
      };
      try { x.send(); } catch (e) { out[k] = ""; if (--left === 0) { texts = out; done(); } }
    });
  }
  function applyPatched() {
    patched.forEach(function (el) { el.parentNode && el.parentNode.removeChild(el); });
    patched = [];
    if (!NEED.colormix && !NEED.inset) return;
    texts.forEach(function (css, k) {
      if (!css) return;
      var t = css.replace(/\/\*[\s\S]*?\*\//g, "");   // the comments name the functions too; the copy needs none
      if (NEED.colormix) t = patchColorMix(t);
      if (NEED.inset) t = patchInset(t);
      if (t === css) return;
      var el = document.createElement("style");
      el.setAttribute("data-oldwebview", sheets[k].getAttribute("href") || String(k));
      el.textContent = t;
      document.head.appendChild(el);
      patched.push(el);
    });
  }
  function readAspectRules() {
    aspectRules = [];
    texts.forEach(function (css) {
      var re = /([^{}]+)\{([^{}]*aspect-ratio\s*:\s*([\d.]+)(?:\s*\/\s*([\d.]+))?[^{}]*)\}/g, m;
      while ((m = re.exec(css))) {
        var sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), ratio = parseFloat(m[3]) / (m[4] ? parseFloat(m[4]) : 1);
        if (sel && ratio > 0 && !/^@/.test(sel)) aspectRules.push({ sel: sel.replace(/^[^{]*\}\s*/, ""), ratio: ratio });
      }
    });
  }

  // ---------- flex gap as margins ----------
  var pending = false;
  function gapOne(el, cs) {
    if (cs.display !== "flex" && cs.display !== "inline-flex") return;
    var cg, rg;
    if (el.dataset.owCg !== undefined) { cg = parseFloat(el.dataset.owCg) || 0; rg = parseFloat(el.dataset.owRg) || 0; }
    else {
      cg = cs.columnGap === "normal" ? 0 : parseFloat(cs.columnGap) || 0;
      rg = cs.rowGap === "normal" ? 0 : parseFloat(cs.rowGap) || 0;
      if (!cg && !rg) return;
      // the gap is remembered and switched off on the element: an engine that does know flex gap (the PC test forcing
      // this shim) must not add it to the margins; an engine without it loses nothing
      el.dataset.owCg = String(cg); el.dataset.owRg = String(rg);
      el.style.columnGap = "0px"; el.style.rowGap = "0px";
    }
    if (!cg && !rg) return;
    var column = /column/.test(cs.flexDirection), wrap = cs.flexWrap === "wrap" || cs.flexWrap === "wrap-reverse";
    // a child with display:contents is no box: its own first box takes the margin (Home's Internet card sits in such a box)
    var box = function (c) { var k = c; while (k && getComputedStyle(k).display === "contents") k = Array.prototype.filter.call(k.children, function (x) { return getComputedStyle(x).display !== "none"; })[0]; return k; };
    var kids = Array.prototype.filter.call(el.children, function (c) { var cs2 = getComputedStyle(c); return cs2.display !== "none" && cs2.position !== "absolute" && cs2.position !== "fixed"; }).map(box).filter(Boolean);
    // a child's own margin stays and the gap comes on top (a flex gap adds to margins); a margin of «auto» (an arrow pushed
    // to the right) is left alone: it already takes the free space
    var put = function (c, side, g) {
      var key = "owM" + side;
      if (c.dataset[key] === undefined) {
        var had = parseFloat(getComputedStyle(c)[side]) || 0;
        if (had > 0) {
          var keep = c.style[side];
          c.style[side] = "auto";
          var asAuto = parseFloat(getComputedStyle(c)[side]) || 0;
          c.style[side] = keep;
          if (Math.abs(asAuto - had) < 0.5) { c.dataset[key] = "auto"; return; }
        }
        c.dataset[key] = String(had);
      }
      if (c.dataset[key] === "auto") return;
      c.style[side] = (parseFloat(c.dataset[key]) + g) + "px";
    };
    kids.forEach(function (c, i) {
      if (wrap) {
        if (cg) put(c, "marginRight", cg);
        if (rg) put(c, "marginBottom", rg);
      } else if (i > 0) {
        if (column) { if (rg) put(c, "marginTop", rg); } else if (cg) put(c, "marginLeft", cg);
      }
    });
    if (wrap && !el.dataset.owWrap) { el.dataset.owWrap = "1"; if (cg) el.style.marginRight = ((parseFloat(getComputedStyle(el).marginRight) || 0) - cg) + "px"; if (rg) el.style.marginBottom = ((parseFloat(getComputedStyle(el).marginBottom) || 0) - rg) + "px"; }
  }
  // ---------- a <button> as a grid ----------
  // Chromium 81 keeps a button's legacy layout whatever display: grid says: its one child (the symbol) sat at the left edge
  // of every round button. Flex is honoured on a button there, and for centred children it is the same picture.
  // oldwebview.css already covers the known ones (bottom bar, .round) before the first paint; this catches the rest.
  function gridButtonOne(el, cs) {
    if (el.dataset.owGb !== undefined || (cs.display !== "grid" && cs.display !== "inline-grid")) return;
    el.dataset.owGb = "1";
    var ji = cs.justifyItems, ai = cs.alignItems;
    el.style.display = cs.display === "grid" ? "flex" : "inline-flex";
    el.style.justifyContent = !ji || ji === "center" || ji === "normal" || ji === "stretch" || ji === "legacy" ? "center" : ji;
    el.style.alignItems = !ai || ai === "center" || ai === "normal" || ai === "stretch" ? "center" : ai;
  }
  function gapAll() {
    pending = false;
    var all = document.body ? document.body.querySelectorAll("*") : [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.namespaceURI === SVG_NS) continue;   // paths and circles are no flex containers: a third of a page's elements, skipped before any style read
      var cs = getComputedStyle(el);
      if (NEED.gridbutton && el.tagName === "BUTTON") gridButtonOne(el, cs);
      if (NEED.flexgap) gapOne(el, cs);
    }
  }

  // ---------- aspect-ratio as a height ----------
  var ro = window.ResizeObserver ? new ResizeObserver(function (entries) { entries.forEach(function (e) { sizeOne(e.target); }); }) : null;
  function sizeOne(el) {
    var r = parseFloat(el.dataset.owRatio);
    if (!r) return;
    var w = el.clientWidth || el.getBoundingClientRect().width;
    if (w) el.style.height = Math.round(w / r) + "px";
  }
  function aspectAll() {
    aspectRules.forEach(function (rule) {
      var els;
      try { els = document.querySelectorAll(rule.sel); } catch (e) { return; }
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.dataset.owRatio) continue;
        el.dataset.owRatio = String(rule.ratio);
        sizeOne(el);
        if (ro) ro.observe(el);
      }
    });
  }

  function layoutSoon() {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || setTimeout)(function () { if (NEED.flexgap || NEED.gridbutton) gapAll(); if (NEED.aspect) aspectAll(); pending = false; });
  }

  fetchAll(function () {
    applyPatched();
    if (NEED.aspect) readAspectRules();
    var go = function () {
      layoutSoon();
      if (window.MutationObserver) new MutationObserver(layoutSoon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
      window.addEventListener("resize", layoutSoon);
    };
    if (document.body) go(); else document.addEventListener("DOMContentLoaded", go);
    // the light / dark design changes the root's variables: the colours are computed again
    if (NEED.colormix) {
      if (window.MutationObserver) new MutationObserver(applyPatched).observe(root, { attributes: true, attributeFilter: ["data-design", "class"] });
      try { window.matchMedia("(prefers-color-scheme: light)").addListener(applyPatched); } catch (e) { /* no media listener */ }
    }
  });
})();
