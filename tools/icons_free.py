"""Free-standing network logo (three connected dots, no circle/border, transparent) for all app icons.
Geometry 1:1 from byte/docs/ci/variants/b-network/logo/logomark.svg (coordinates of the arcs and dots)."""
import pathlib
from PIL import Image, ImageDraw

H = pathlib.Path(__file__).resolve().parent.parent
P = [(34, 46), (88, 42), (62, 88)]
C = [((34, 46), (60, 26), (88, 42)), ((88, 42), (90, 72), (62, 88)), ((62, 88), (34, 76), (34, 46))]
INDIGO, MINT = (91, 124, 250, 255), (79, 227, 176, 255)


def mark(n, fill=0.86, bg=None):
    S = 4; N = n * S
    # logomark (26..96 x 30..96) scaled to the target size
    x0, y0, x1, y1 = 26, 30, 96, 96
    k = N * fill / max(x1 - x0, y1 - y0)
    ox = (N - (x1 - x0) * k) / 2 - x0 * k; oy = (N - (y1 - y0) * k) / 2 - y0 * k
    t = lambda p: (p[0] * k + ox, p[1] * k + oy)
    im = Image.new("RGBA", (N, N), bg or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    w = 6.2 * k
    for a, b, c in C:
        pts = []
        for i in range(41):
            u = i / 40
            pts.append(t(((1 - u) ** 2 * a[0] + 2 * (1 - u) * u * b[0] + u * u * c[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * b[1] + u * u * c[1])))
        d.line(pts, fill=INDIGO, width=int(w), joint="curve")
        for q in (pts[0], pts[-1]):
            d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=INDIGO)
    for p, f in zip(P, (INDIGO, MINT, INDIGO)):
        x, y = t(p); r = 9.5 * k
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 255))
        r2 = 6.4 * k
        d.ellipse([x - r2, y - r2, x + r2, y + r2], fill=f)
    return im.resize((n, n), Image.LANCZOS)


def main():
    m = mark(1024)
    m.save(H / "ui/images/logomark-free.png")
    sizes = [16, 24, 32, 48, 64, 128, 256]
    mark(256).save(H / "platforms/desktop/res/byte.ico", sizes=[(s, s) for s in sizes])
    (H / "platforms/desktop/res/icon64.rgba").write_bytes(mark(64).tobytes())
    mark(1024).save(H / "platforms/macos/byte.icns")
    # Android: foreground of the adaptive icon (66 % safe zone) and launcher PNG
    mark(432, fill=0.5).save(H / "platforms/android/res/mipmap-xxhdpi/ic_byte_foreground.png")
    mark(192, fill=0.8).save(H / "platforms/android/res/mipmap-xxhdpi/ic_byte.png")
    # favicon as SVG with the same coordinates
    (H / "ui/images/logomark-free.svg").write_text(SVG, encoding="utf-8")


SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 24 78 78"><g fill="none" stroke="#5B7CFA" stroke-width="6.2" stroke-linecap="round">
<path d="M34 46 Q 60 26 88 42"/><path d="M88 42 Q 90 72 62 88"/><path d="M62 88 Q 34 76 34 46"/></g>
<circle cx="34" cy="46" r="9.5" fill="#fff"/><circle cx="88" cy="42" r="9.5" fill="#fff"/><circle cx="62" cy="88" r="9.5" fill="#fff"/>
<circle cx="34" cy="46" r="6.4" fill="#5B7CFA"/><circle cx="88" cy="42" r="6.4" fill="#4FE3B0"/><circle cx="62" cy="88" r="6.4" fill="#5B7CFA"/></svg>
'''
main()
