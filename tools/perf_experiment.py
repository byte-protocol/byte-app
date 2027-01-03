"""What costs the idle CPU? Samples the CPU of every process of the running desktop app (byte-app.exe and its WebView2
processes) over N seconds for: (1) the page as it is, (2) all CSS animations paused, (3) also every backdrop blur off.
The styles are injected over CDP and removed again at the end.  Usage: python tools/perf_experiment.py [--page home] [--seconds 15]"""
import subprocess, sys, time
from playwright.sync_api import sync_playwright

arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
page_id, seconds, cdp, port = arg("--page", "home"), int(arg("--seconds", "15")), arg("--cdp", "http://127.0.0.1:9230"), arg("--port", "48470")
PS = r"""$all=Get-CimInstance Win32_Process|Select ProcessId,ParentProcessId,Name; $root=(Get-Process byte-app)[0].Id; $ids=@($root); $c=$true
while($c){$c=$false; foreach($p in $all){ if($ids -contains $p.ParentProcessId -and -not ($ids -contains $p.ProcessId) -and $p.Name -match 'byte-app|msedgewebview2|pythonw'){ $ids+=$p.ProcessId; $c=$true } } }
$a=Get-Process -Id $ids -EA SilentlyContinue|Select Id,Name,@{n='c';e={$_.CPU}}; Start-Sleep -Seconds %d
$b=Get-Process -Id $ids -EA SilentlyContinue|Select Id,Name,@{n='c';e={$_.CPU}}; $t=0
foreach($p in $b){ $a0=($a|?{$_.Id -eq $p.Id}).c; $d=[math]::Round(($p.c-$a0)/%d*100,1); $t+=$d; "$($p.Name):$($p.Id)=$d" }; "TOTAL=$([math]::Round($t,1))" """


def sample(label):
    out = subprocess.check_output(["powershell", "-NoProfile", "-c", PS % (seconds, seconds)], text=True)
    parts = [x.strip() for x in out.split("\n") if "=" in x]
    print(f"{label:34s} {' '.join(parts)}")
    return parts


with sync_playwright() as p:
    b = p.chromium.connect_over_cdp(cdp)
    pg = next(x for c in b.contexts for x in c.pages if f"127.0.0.1:{port}" in x.url)
    was = pg.evaluate("S.page")
    pg.evaluate(f"go('{page_id}', {{noHistory: true}})"); pg.wait_for_timeout(1500)
    print(f"page {page_id}, {seconds} s per sample, CPU % of one core (document.hidden={pg.evaluate('document.hidden')})")
    sample("1 as is")
    pg.evaluate("""() => { const s = document.createElement('style'); s.id = '__exp'; s.textContent = '*,*::before,*::after{animation-play-state:paused!important}'; document.head.appendChild(s); }""")
    pg.wait_for_timeout(800)
    sample("2 animations paused")
    pg.evaluate("""() => { document.getElementById('__exp').textContent += '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'; }""")
    pg.wait_for_timeout(800)
    sample("3 animations paused + blur off")
    pg.evaluate("""() => { document.getElementById('__exp').textContent = '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'; }""")
    pg.wait_for_timeout(800)
    sample("4 blur off, animations on")
    pg.evaluate("""() => { document.getElementById('__exp').textContent = '#background .veil{display:none!important}'; }""")
    pg.wait_for_timeout(800)
    sample("5 background veils off only")
    pg.evaluate("""() => { const e = document.getElementById('__exp'); if (e) e.remove(); }""")
    pg.evaluate(f"S.back=[]; go('{was}', {{noHistory: true}})")
