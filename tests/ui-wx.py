"""Wx & NOTAMs tab: loads the sample OFPs (kept out of the repo) and checks the cards and NOTAM counts."""
import glob, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright
D = os.environ.get("ORCA_OFP_DIR", "/mnt/user-data/uploads")
CASES = [("767 ETOPS", "*0b836ce5*", ["KIAD", "LEBL", "LEZG", "CYHZ", "LPLA"]), ("757 non-ETOPS", "*03f1f864*", ["KEWR", "KLAX"])]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = 0; ran = 0
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8812"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, g, airports in CASES:
            fs = glob.glob(os.path.join(D, g))
            if not fs: print("skip", name); continue
            ran += 1
            pg = b.new_context(viewport={"width": 400, "height": 900}, service_workers="block").new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto("http://localhost:8812/"); pg.wait_for_timeout(600)
            pg.set_input_files("input[type=file] >> nth=0", fs[0]); pg.wait_for_timeout(14000)
            pg.locator('.pkhd button').click()   # the Parse check page opens by itself on a new OFP; close it
            pg.click("#nav-nav"); pg.wait_for_timeout(500)
            pg.locator("#view-nav >> text=Wx & NOTAMs").first.click()
            pg.wait_for_function("() => { const s=document.querySelector('#view-nav').shadowRoot||document; const e=s.querySelector('#wxs'); return e && !e.innerText.includes('Reading the TAFs'); }", timeout=150000)
            t = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; return s.querySelector('#wxs').innerText; }")
            ok = not errs and all(re.search(r"(^|\n)%s" % a, t) for a in airports) and len(re.findall("TAF window:", t)) + len(re.findall("Weather is read only", t)) == len(airports) and "NOTAMs ·" in t
            sh = pg.evaluate("() => { const s=document.querySelector('#view-nav').shadowRoot||document; s.querySelector('#wxPlainBtn').click(); return s.querySelector('#wxs').innerText; }")
            ok = ok and "runway" in sh and "RWY " not in sh.split("NOTAMs")[1][:3000] and "Plain language" in pg.evaluate("() => (document.querySelector('#view-nav').shadowRoot||document).querySelector('#wxPlainBtn').innerText")
            pg.screenshot(path="/tmp/t/wxplain-%s.png" % name.split()[0])
            print(("ok   " if ok else "FAIL ") + name, errs[:1])
            if not ok: fails += 1; print(t[:600])
        b.close()
finally:
    srv.terminate()
print("%d sample(s) run, %d failure(s)" % (ran, fails)); sys.exit(1 if fails else 0)
