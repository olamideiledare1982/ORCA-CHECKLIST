"""Route Chart tab: loads sample OFPs (kept out of the repo), opens the chart, taps a CP and zooms."""
import glob, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright
D = os.environ.get("ORCA_OFP_DIR", "/mnt/user-data/uploads")
CASES = [("767 ETOPS 138", "*0b836ce5*", ["KIAD", "LEBL"], "138 minute ETOPS"), ("757 non-ETOPS", "*03f1f864*", ["KEWR", "KLAX"], None)]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = 0; ran = 0
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8814"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, g, airports, ring in CASES:
            fs = glob.glob(os.path.join(D, g))
            if not fs: print("skip", name); continue
            ran += 1
            pg = b.new_context(viewport={"width": 400, "height": 1000}, service_workers="block").new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto("http://localhost:8814/"); pg.wait_for_timeout(600)
            pg.set_input_files("input[type=file] >> nth=0", fs[0]); pg.wait_for_timeout(14000)
            pg.locator('.pkhd button').click()   # the Parse check page opens by itself on a new OFP; close it
            pg.click("#nav-nav"); pg.wait_for_timeout(500)
            pg.locator("#view-nav >> #tabs >> text=Route").first.click()
            pg.wait_for_function("() => { const s=document.querySelector('#view-nav').shadowRoot||document; return s.querySelector('.rc svg'); }")
            js = "(f) => { const s=document.querySelector('#view-nav').shadowRoot||document; return f(s); }"
            t = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; return s.querySelector('.rc').innerText; }")
            paths = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; const p=s.querySelector('.rc svg path'); return p ? p.getAttribute('d').length : 0; }")
            ok = not errs and all(a in t for a in airports) and paths > 1000 and "Dotted rings: 60 minutes" in t and "Reference aid only" in t
            ok = ok and ((ring in t) if ring else ("Dashed blue rings" not in t))
            # tap the first CP, if there is one, and check the dashed great circles and the info line
            has = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; return !!s.querySelector('.rc [data-cp]:not([data-cp=\"\"])'); }")
            if has:
                pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; s.querySelector('.rc').scrollIntoView({block:'center'}); }"); pg.wait_for_timeout(300)
                pt = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; const r=s.querySelector('.rc [data-cp]:not([data-cp=\"\"]) rect').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]; }")
                pg.mouse.click(pt[0], pt[1]); pg.wait_for_timeout(300)
                info = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; return s.querySelector('.rc-info').innerText; }")
                ok = ok and "Cross bone ends" in info and "nm" in info
            pg.screenshot(path="/tmp/t/chart-%s.png" % name.split()[0])
            print(("ok   " if ok else "FAIL ") + name, errs[:1])
            if not ok: fails += 1; print(t[:500])
        b.close()
finally:
    srv.terminate()
print("%d sample(s) run, %d failure(s)" % (ran, fails)); sys.exit(1 if fails else 0)
