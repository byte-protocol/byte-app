"""Devices sheet on Home (tap «Connected · N peers»): it must not flicker while the live round redraws every 3 s.
Before 12.12. draw(true) replaced the whole page card, so the open sheet re-mounted and replayed its slide-in at every
round (owner 12.12. 13:41, PC and phone). Checks at phone and desktop size over 10 redraw rounds with changing delays and
«last seen»: zero animationstart events inside the sheet, the same sheet node, the values live. Sound muted, pointer lock stubbed.
Usage: python tools/sheet_stable_test.py [OUT_DIR]   (frames per round in OUT_DIR when given)"""
import pathlib, re, sys
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "tools" / "connect_shots.py").read_text(encoding="utf-8")
stub = re.search(r'stub = """(.*?)"""', src, re.S).group(1)
SAMPLE = re.search(r'SAMPLE = """(.*?)\n}"""', src, re.S).group(1) + "\n}"
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
if out:
    out.mkdir(parents=True, exist_ok=True)
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for size, w, h in (("phone", 360, 740), ("desktop", 1280, 800)):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};"); c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto((root / "ui" / "index.html").as_uri()); pg.wait_for_timeout(1200)
        pg.evaluate(SAMPLE, "connected"); pg.wait_for_timeout(600)
        pg.click(".cn-state"); pg.wait_for_timeout(500)   # the Devices sheet
        pg.evaluate("""()=>{window.__anim=0;window.__sheet=document.querySelector('.cn-sheet');
          document.addEventListener('animationstart',e=>{if(e.target.closest&&e.target.closest('.cn-sheet,.cn-sheet-back'))window.__anim++;},true);}""")
        for i in range(10):   # 10 rounds like the live 3 s poll: delays and «last seen» change, then draw(true)
            pg.evaluate("""(i)=>{S.mesh.links.forEach((l,j)=>l.rtt_ms=50+((i*7+j*3)%40));S.mesh.gone.forEach(g=>g.ago=140+i*3);draw(true);}""", i)
            pg.wait_for_timeout(250)
            if out:
                pg.screenshot(path=str(out / f"{size}-round{i:02d}.png"))
        r = pg.evaluate("""()=>({anim:window.__anim,same:document.querySelector('.cn-sheet')===window.__sheet,open:!!document.querySelector('.cn-sheet'),
          text:document.querySelector('.cn-sheet').innerText})""")
        # since 15.12. (owner 01:24, no list of nearby people) the sheet names nobody: only the count of linked devices
        ok = r["anim"] == 0 and r["same"] and r["open"] and "nobody is listed by name" in r["text"] and not errs
        bad += not ok
        print("OK  " if ok else "FAIL", size, r, errs)
        c.close()
    b.close()
print("ALL OK" if not bad else f"{bad} FAILED")
sys.exit(1 if bad else 0)
