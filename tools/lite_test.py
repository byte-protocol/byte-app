"""Lite view (html.lite, LITE in ui/core.js): forced by ?lite, remembered in localStorage, on by itself after a slow repaint,
never on a fast device. Usage: python tools/lite_test.py   (runs against ../ui, sound muted, pointer lock stubbed)"""
import pathlib
import sys
from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
stub = "window.BYTEHost={call:()=>null,device:()=>'{}',fetch:()=>null,mesh:()=>null};"
SLOW = "document.addEventListener('click',()=>{const t=performance.now();while(performance.now()-t<3000);},false);"
bad = 0


def check(ok: bool, text: str) -> None:
    global bad
    bad += not ok
    print(("OK   " if ok else "FAIL ") + text)


def lite(pg) -> bool:
    return pg.evaluate("document.documentElement.classList.contains('lite')")


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])

    def page(query: str = "", slow: bool = False):
        c = b.new_context(viewport={"width": 800, "height": 360})
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        if slow:
            c.add_init_script(SLOW)        # a tap that keeps the page busy 3 s, like software painting on the Phone B
        pg = c.new_page()
        pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(ui.as_uri() + query)
        pg.wait_for_timeout(1500)
        return pg

    pg = page()
    pg.mouse.click(400, 180)
    pg.wait_for_timeout(500)
    pg.mouse.click(400, 180)
    pg.wait_for_timeout(500)
    check(not lite(pg), "fast device: full view after loading and two taps")
    check(pg.evaluate("localStorage.getItem('byte.lite')") is None, "fast device: nothing remembered")

    pg = page("?lite")
    check(lite(pg), "?lite forces the lite view")
    blur = pg.evaluate("getComputedStyle(document.querySelector('#background .veil') || document.body).display")
    check(blur == "none", f"lite view hides the blur veils (display {blur})")

    pg = page(slow=True)
    check(not lite(pg), "before the slow tap: full view")
    pg.mouse.click(400, 180)
    pg.wait_for_timeout(4000)
    check(lite(pg), "one tap with a 3 s repaint switches to the lite view")
    check(pg.evaluate("localStorage.getItem('byte.lite')") == "1", "lite view remembered (localStorage byte.lite)")
    pg.reload()
    pg.wait_for_timeout(800)
    check(lite(pg), "after a restart the lite view is on at once")
    b.close()

print("OK" if not bad else f"FAIL ({bad})")
sys.exit(1 if bad else 0)
