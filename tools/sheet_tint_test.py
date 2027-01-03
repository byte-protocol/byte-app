"""No gradient of one colour in the stylesheets (task 4cd4, 31.12.2026).

    python tools/sheet_tint_test.py [UI_DIR]

The Explorer's «Latest» card (and every sheet of the rule `.glass.sb-card, … .glass.xp-card, …` in ui/style.css) was tinted
with `linear-gradient(rgba(255,255,255,.1), rgba(255,255,255,.1))` over the ground: a two-stop gradient of the SAME colour,
i.e. a translucent layer. WebKitGTK 2.52 on the laptop (Skia) painted that layer again on every repaint of the card without
clearing the old one, so the card, redrawn every 5 s by the explorer, gathered white stripes until it was white after an
hour (owner 31.12.2026 21:57 «Im Explorer gibt es komischerweise Linien»). The tint is a mixed opaque colour now. This test
reads every stylesheet under ui/ and fails on a linear- or radial-gradient whose colour stops are all the same colour, and on
the old rule's text. Exit 0 green, 1 a same-colour gradient is back.
"""
import pathlib
import re
import sys

UI = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / "ui"
COLOR = re.compile(r"(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|color-mix\((?:[^()]|\([^()]*\))*\)|var\(--[\w-]+\)|\b[a-zA-Z]+\b)")


def gradients(css):
    """every linear-/radial-gradient(...) in a CSS text, with its line number"""
    for m in re.finditer(r"(?:linear|radial)-gradient\(", css):
        i, d = m.end(), 1
        while i < len(css) and d:
            d += css[i] == "("
            d -= css[i] == ")"
            i += 1
        yield css.count("\n", 0, m.start()) + 1, css[m.start():i]


def stops(g):
    """the colour of every stop (without angle, position and the `in srgb` part)"""
    inner = g[g.index("(") + 1:-1]
    parts, d, cur = [], 0, ""
    for ch in inner:
        d += ch == "("
        d -= ch == ")"
        if ch == "," and d == 0:
            parts.append(cur.strip()); cur = ""
        else:
            cur += ch
    parts.append(cur.strip())
    out = []
    for p in parts:
        if re.match(r"^(to |-?[\d.]+(deg|turn|rad)|circle|ellipse|closest|farthest|at |in )", p):
            continue
        p = re.sub(r"\s+-?[\d.]+(%|px|em)\s*$", "", p)   # a stop position
        out.append(p.replace(" ", "").lower())
    return out


bad = 0
for f in sorted(UI.rglob("*.css")):
    css = f.read_text(encoding="utf-8")
    for line, g in gradients(css):
        s = stops(g)
        if len(s) >= 2 and len(set(s)) == 1:
            print(f"FAIL {f.relative_to(UI)}:{line} gradient of one colour: {g[:90]}")
            bad += 1
print("OK  " if not bad else "FAIL", "same-colour gradients:", bad)
sys.exit(1 if bad else 0)
