"""TOLD card: Index entry prints a blank US Letter page (one page, 612 x 792 pt, no fill), the reference values are present, and the app is hidden in print."""
import os, subprocess, sys, time, tempfile
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = 0
def check(ok, name, extra=""):
    global fails
    print(("ok   " if ok else "FAIL ") + name, extra)
    if not ok: fails += 1
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8818"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_context(viewport={"width": 390, "height": 900}, service_workers="block").new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8818/"); pg.wait_for_timeout(600)
        pg.evaluate("window.__printed = 0; window.print = function(){ window.__printed++; }; 0")
        pg.click("#idxBtn"); pg.wait_for_timeout(200)
        check(pg.locator("#idxTold").count() == 1, "Index has Print TOLD card")
        pg.click("#idxTold"); pg.wait_for_timeout(400)
        check(pg.evaluate("window.__printed") == 1, "tapping it opens the print sheet once", str(pg.evaluate("window.__printed")))
        check(pg.evaluate("document.body.classList.contains('toldprint') && !!document.getElementById('toldprint')"), "card is in place for printing")
        pg.emulate_media(media="print")
        f = os.path.join(tempfile.mkdtemp(), "told.pdf"); pg.pdf(path=f, prefer_css_page_size=True, print_background=True)
        info = subprocess.run(["pdfinfo", f], capture_output=True, text=True).stdout
        check("Pages:           1" in info, "prints on one page", [l for l in info.split("\n") if "Pages" in l])
        check("612 x 792" in info, "US Letter", [l for l in info.split("\n") if "Page size" in l])
        t = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True).stdout
        for v in ["185.4", "211.7", "291.3", "330.0", "256.0", "273.5", "408.4", "451.0", "255.0", "273.0", "407.0", "450.0", "198.0", "224.0", "320.0", "350.0", "GANDER", "SHANWICK", "BODO", "90-60", "90-30", ".78/290", "(FOB-REMF)+ALT+RSV"]:
            check(t.count(v) >= 2, "reference value on both legs: " + v)
        check("Nav Log" not in t and "Preflight" not in t and "Index" not in t, "no app text on the printed page")
        check(t.count("FUEL") >= 2 and t.count("OCEANIC CLEARANCE") == 2, "two legs: FUEL and OCEANIC CLEARANCE blocks")
        for forb in ["UAL", "KEWR"]:
            check(forb not in t, "blank: no flight data " + forb)
        pg.emulate_media(media="screen"); pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); pg.wait_for_timeout(200)
        check(pg.evaluate("!document.body.classList.contains('toldprint') && !document.getElementById('toldprint')"), "cleans up after printing")
        check("told-card.js" in open(os.path.join(root, "sw.js")).read(), "cached for offline")
        check(not errs, "no page errors", str(errs[:1]))
        b.close()
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
