"""Orb logo (as in the app, ui/images/logomark-network.svg) as window/program icon: ico, icon64.rgba, icns, Android."""
import pathlib
from PIL import Image, ImageDraw, ImageChops

H = pathlib.Path(__file__).resolve().parent.parent
C = [((34, 46), (60, 26), (88, 42)), ((88, 42), (90, 72), (62, 88)), ((62, 88), (34, 76), (34, 46))]
P = [(34, 46), (88, 42), (62, 88)]
ALPHA = (0.9, 0.65, 0.45); WIDTH = (4.5, 4, 3.5)


def orb(n, fill=0.98):
    S = 4; N = n * S
    k = N * fill / 100.0          # orb r=50 -> diameter 100
    ox = N / 2 - 60 * k; oy = N / 2 - 60 * k
    t = lambda p: (p[0] * k + ox, p[1] * k + oy)
    # diagonal gradient #4A63E8 -> #4FE3B0
    g = Image.linear_gradient("L").rotate(45, expand=False).resize((N, N))
    a = Image.new("RGBA", (N, N), (0x4A, 0x63, 0xE8, 255)); b = Image.new("RGBA", (N, N), (0x4F, 0xE3, 0xB0, 255))
    body = Image.composite(b, a, g)
    ly = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    for (p0, c1, p2), al, w in zip(C, ALPHA, WIDTH):
        pts = []
        for i in range(41):
            u = i / 40
            pts.append(t(((1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * c1[0] + u * u * p2[0], (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * c1[1] + u * u * p2[1])))
        d = ImageDraw.Draw(ly); wd = w * k
        d.line(pts, fill=(255, 255, 255, int(255 * al)), width=int(wd), joint="curve")
        for q in (pts[0], pts[-1]):
            d.ellipse([q[0] - wd / 2, q[1] - wd / 2, q[0] + wd / 2, q[1] + wd / 2], fill=(255, 255, 255, int(255 * al)))
    d = ImageDraw.Draw(ly)
    for p, f in zip(P, ((91, 124, 250, 255), (79, 227, 176, 255), (91, 124, 250, 255))):
        x, y = t(p)
        d.ellipse([x - 8 * k, y - 8 * k, x + 8 * k, y + 8 * k], fill=(255, 255, 255, 255))
        d.ellipse([x - 3.2 * k, y - 3.2 * k, x + 3.2 * k, y + 3.2 * k], fill=f)
    body.alpha_composite(ly)
    # highlight at the top left
    gl = Image.new("RGBA", (N, N), (0, 0, 0, 0)); gd = ImageDraw.Draw(gl)
    cx, cy = t((60 - 50 + 0.32 * 100, 60 - 50 + 0.18 * 100))
    R = 0.75 * 100 * k
    for i in range(40, 0, -1):
        r = R * i / 40; u = i / 40
        al = 0.55 * (1 - u / 0.55) + 0.08 * (u / 0.55) if u < 0.55 else 0.08 * (1 - u) / 0.45
        gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, int(255 * max(al, 0))))
    body.alpha_composite(gl)
    mask = Image.new("L", (N, N), 0)
    cx0, cy0 = t((60, 60)); r0 = 50 * k
    ImageDraw.Draw(mask).ellipse([cx0 - r0, cy0 - r0, cx0 + r0, cy0 + r0], fill=255)
    body.putalpha(ImageChops.multiply(body.getchannel("A"), mask))
    return body.resize((n, n), Image.LANCZOS)


def main():
    orb(1024).save(H / "ui/images/app-orb-free.png")
    sizes = [16, 24, 32, 48, 64, 128, 256]
    # small sizes are rendered individually (the orb fills almost the whole square), not scaled down from 256
    imgs = [orb(s) for s in sizes]
    imgs[-1].save(H / "platforms/desktop/res/byte.ico", sizes=[(s, s) for s in sizes], append_images=imgs[:-1])
    (H / "platforms/desktop/res/icon64.rgba").write_bytes(orb(64).tobytes())
    orb(1024).save(H / "platforms/macos/byte.icns")
    orb(432, fill=0.6).save(H / "platforms/android/res/mipmap-xxhdpi/ic_byte_foreground.png")
    orb(192, fill=0.9).save(H / "platforms/android/res/mipmap-xxhdpi/ic_byte.png")


main()
