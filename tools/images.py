"""Screenshots of all pages of the shared UI (headless, audio off), phone and desktop format.

python tools/images.py [--url URL] [--target docs/images] [--light]
Without --url, ui/index.html is loaded as a file (demo mode with sample values, ?demo).
"""
import argparse
import pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["setup", "start", "send", "receive", "chat", "contact", "history", "mesh", "share", "move", "settings"]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--url", default=(HERE / "ui" / "index.html").as_uri())
    a.add_argument("--target", default=str(HERE / "docs" / "images"))
    a.add_argument("--light", action="store_true")
    a.add_argument("--pages", default=",".join(PAGES))
    a.add_argument("--prefix", default="")
    o = a.parse_args()
    target = pathlib.Path(o.target); target.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        for fmt, vp, dpr in (("phone", {"width": 400, "height": 860}, 2), ("desktop", {"width": 1280, "height": 820}, 1)):
            for s in o.pages.split(","):
                if fmt == "desktop" and s not in ("start", "mesh", "chat"):
                    continue
                k = b.new_context(viewport=vp, device_scale_factor=dpr, color_scheme="light" if o.light else "dark")
                pg = k.new_page()
                pg.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
                if s != "setup":
                    pg.add_init_script("localStorage.setItem('byte.settings', JSON.stringify({setUp:true}))")
                errors = []
                pg.on("pageerror", lambda e: errors.append(str(e)))
                sep = "&" if "?" in o.url else "?"
                pg.goto(o.url + sep + "demo" + ("" if s == "setup" else f"&page={s}"))
                pg.wait_for_timeout(5500)
                if s == "send":
                    pg.click("[data-to]"); pg.wait_for_timeout(300); pg.click("[data-b='100']"); pg.wait_for_timeout(400)
                if s == "move":
                    pg.click("[data-b='100']"); pg.wait_for_timeout(300)
                path = target / f"{o.prefix}{fmt}-{s}{'-light' if o.light else ''}.png"
                pg.screenshot(path=str(path))
                print(path.name, "errors:" if errors else "ok", "; ".join(errors))
                k.close()
        b.close()


if __name__ == "__main__":
    main()
