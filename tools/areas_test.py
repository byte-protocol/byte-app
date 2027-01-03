"""0.51 new build (task 61d8): the five areas and the new Home / Relay / Ways to connect against a REAL shell + node (UI test bed:
assistant state/tmp/ux9158 env.py + proxy.py). Clicks every new switch once and back, so the node ends as it started.
Usage: python areas_test.py [URL] [phone]"""
import sys
from playwright.sync_api import sync_playwright
URL = next((a for a in sys.argv[1:] if a.startswith("http")), "http://127.0.0.1:48498/")
phone = "phone" in sys.argv[1:]
bad = 0
def ok(cond, what):
    global bad
    print(("OK   " if cond else "FAIL ") + what); bad += not cond

with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1200, "height": 800}, is_mobile=phone, has_touch=phone)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);const s=JSON.parse(localStorage.getItem('byte.settings')||'{}');s.setUp=true;localStorage.setItem('byte.settings',JSON.stringify(s));localStorage.setItem('byte.cn.relayAsked','1')}")
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(3000)
    nav = pg.evaluate("[...document.querySelectorAll('#nav button')].map(b=>b.dataset.go)")
    ok(nav == ["home", "contacts", "mesh", "start", "settings"], f"five areas in the bar: {nav}")
    ok(pg.locator("#cn-go").count() == 1 and pg.locator(".hm-relay #cn-earn-sw").count() == 1, "Home: circle + card Relay for others")
    ok(pg.locator("#wd-slot, .hm-wdbox .hm-card").count() >= 1, "Home: card Internet over BYTE")
    # Relay for others: switch off and on again, the node follows
    st = lambda: pg.evaluate("CNX.bridge(CN.relay(), CNX.share(S.mesh), CN.relaying())")
    before = st()
    pg.click(".hm-relay #cn-earn-sw"); pg.wait_for_timeout(2500)
    mid = st()
    pg.click(".hm-relay #cn-earn-sw"); pg.wait_for_timeout(2500)
    ok(mid != before and (mid == "off") == (before != "off"), f"Relay switch on Home: {before} -> {mid} -> {st()}")
    ok(st() == before or (before != "off" and st() != "off"), "Relay switch back as before")
    # Internet over BYTE: switch off and on again (BYTE app only, never the whole device here)
    if pg.locator("#wd-use").count():
        u0 = pg.evaluate("!!(WD.z&&WD.z.use)")
        pg.click("#wd-use"); pg.wait_for_timeout(2500); u1 = pg.evaluate("!!(WD.z&&WD.z.use)")
        pg.click("#wd-use"); pg.wait_for_timeout(2500); u2 = pg.evaluate("!!(WD.z&&WD.z.use)")
        ok(u1 != u0 and u2 == u0, f"Internet over BYTE switch: {u0} -> {u1} -> {u2}")
        if u2: ok(pg.locator('.hm-choice [data-wd-pos="app"]').count() == 1, "while on: choice BYTE app only / Whole device")
    # Relay page from its card, Home stays lit in the bar
    pg.click(".hm-relay .hm-open"); pg.wait_for_timeout(1200)
    ok(pg.evaluate("S.page") == "relay", "card opens the Relay page")
    ok(pg.evaluate("document.querySelector('#nav button.active')?.dataset.go") == "home", "Relay page: Home lit in the bar")
    if st() != "off":
        ok(pg.locator("[data-cn-wage='main'] .cn-wage-range").count() == 1 and pg.locator("[data-cn-bridge]").count() == 2, "Relay page: wage slider + BYTE only / BYTE + Internet")   # the control is data-cn-wage since 0.70 (#cn-wage was stale, task 909d)
        ok(pg.locator("[data-hm-relay]").count() == 0 and pg.locator("[data-cn-expert]").count() == 1, "Relay page: «Over every way», switches per way only after Choose")
        pg.click("[data-cn-expert]"); pg.wait_for_timeout(1200)
        sw = pg.locator('[data-hm-relay="wifi"]')
        if sw.count():
            w0 = sw.get_attribute("aria-checked")
            sw.click(); pg.wait_for_timeout(2500); w1 = pg.locator('[data-hm-relay="wifi"]').get_attribute("aria-checked")
            pg.locator('[data-hm-relay="wifi"]').click(); pg.wait_for_timeout(2500); w2 = pg.locator('[data-hm-relay="wifi"]').get_attribute("aria-checked")
            ok(w1 != w0 and w2 == w0, f"Relay over Wi-Fi: {w0} -> {w1} -> {w2}")
        pg.click("[data-cn-expert]"); pg.wait_for_timeout(800)   # back to the plain view
    # Settings › Ways to connect: one switch per way, Cable off/on
    pg.evaluate("go('set_connection')"); pg.wait_for_timeout(1500)
    ok(pg.locator(".hm-way").count() >= 2 and pg.locator("[data-cn-share]").count() == 0, "Ways to connect: one switch per way, no Relay column")
    ok(pg.locator('[data-hm-row="wifi"] .switch').count() == 0 and pg.locator('[data-hm-row="wifi"] .hm-auto').count() == 1, "Wi-Fi: no switch, «Automatic» (owner 12:00)")
    hs = pg.locator('[data-hm-row="hotspot"]')
    if hs.count(): ok("own hotspot" in (hs.locator(".switch").get_attribute("aria-label") or "") or "hotspot" in hs.inner_text().lower(), "Hotspot: one switch «open your own hotspot» (not clicked here: PC hotspot stays as it is)")
    lan = pg.locator('.hm-way [data-way="lan"]')
    if lan.count():
        a0 = "on" in (lan.get_attribute("class") or "")
        lan.click(); pg.wait_for_timeout(2500); a1 = "on" in (pg.locator('.hm-way [data-way="lan"]').get_attribute("class") or "")
        pg.locator('.hm-way [data-way="lan"]').click(); pg.wait_for_timeout(2500); a2 = "on" in (pg.locator('.hm-way [data-way="lan"]').get_attribute("class") or "")
        ok(a1 != a0 and a2 == a0, f"Use Cable: {a0} -> {a1} -> {a2}")
    # Browse › Publish (the old Host tab)
    pg.evaluate("go('mesh',{noHistory:true})"); pg.wait_for_timeout(1500)
    pg.click("#fd-mine"); pg.wait_for_timeout(1200)
    ok(pg.evaluate("S.page") == "hosting" and pg.evaluate("document.querySelector('#nav button.active')?.dataset.go") == "mesh", "Browse › Publish opens hosting, Browse lit")
    ok(pg.evaluate("TITLES.hosting") == "Publish", "title Publish")
    # Browse (owner 15.12. 12:36): one field, no ByteSearch/Internet switch, only BYTE pages, a quiet internet link
    pg.evaluate("go('mesh',{noHistory:true})"); pg.wait_for_timeout(1500)
    ok(pg.locator("[data-scope]").count() == 0 and pg.locator("#fd-q").count() == 1, "Browse: one field, no scope buttons")
    ok(pg.evaluate("FD.isAddress('@anna') && FD.isAddress('anna.byte') && FD.isAddress('example.org') && !FD.isAddress('wiki')"), "@name, name.byte, address; words search")
    ok(pg.evaluate("FD.isByte({source:'share'}) && FD.isByte({source:'page',url:'https://x.byte/'}) && !FD.isByte({source:'page',url:'https://wikipedia.org/'})"), "ByteSearch keeps only BYTE pages")
    pg.fill("#fd-q", "wiki"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1500)
    ok(pg.locator("#fd-web").count() == 1 and not pg.evaluate("(FD.res&&FD.res.hits||[]).some(h=>!FD.isByte(h))"), "results only BYTE, link «Search the internet» under them")
    ok(not errs, f"no page errors {errs[:3]}")
    b.close()
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
