"""Clear flight plan must empty the Flight tile (flight number, route, times, ETE, early/late)."""
import glob, os, subprocess, sys, time
from playwright.sync_api import sync_playwright
D = os.environ.get("ORCA_OFP_DIR", "/mnt/user-data/uploads")
fs = glob.glob(os.path.join(D, "*03f1f864*"))
if not fs: print("skip ui-clear (no sample OFP)"); sys.exit(0)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8815"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
fail = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_context(viewport={"width": 400, "height": 900}, service_workers="block").new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: d.accept())
        pg.goto("http://localhost:8815/"); pg.wait_for_timeout(600)
        pg.set_input_files("input[type=file] >> nth=0", fs[0]); pg.wait_for_timeout(14000)
        pg.locator('.pkhd button').click()   # the Parse check page opens by itself on a new OFP; close it
        pg.click("#nav-pre"); pg.wait_for_timeout(800)
        before = pg.inner_text(".ftile")
        pg.click("#idxBtn"); pg.click("#idxClr"); pg.wait_for_timeout(300)
        hb = pg.locator("#clrHold").bounding_box(); cx, cy = hb["x"] + hb["width"] / 2, hb["y"] + hb["height"] / 2
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.wait_for_timeout(500); pg.mouse.up(); pg.wait_for_timeout(300)
        short_ok = "2191" in pg.inner_text(".ftile") and pg.locator("#clrov").is_visible()   # a short press must not clear
        print(("ok   " if short_ok else "FAIL ") + "short press does not clear")
        if not short_ok: fail = 1
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.wait_for_timeout(1900); pg.mouse.up(); pg.wait_for_timeout(1200)
        after = pg.inner_text(".ftile")
        ub = pg.locator("#undobar").is_visible()
        print(("ok   " if ub else "FAIL ") + "undo bar shown after clear")
        if not ub: fail = 1
        ok = ("2191" in before) and not any(x in after for x in ["2191", "KEWR", "KLAX", "RELEASE", "early", "late", "On time", ":"]) and not errs
        print(("ok   " if ok else "FAIL ") + "clear flight plan empties the Flight tile", errs[:1])
        if not ok: fail = 1; print("BEFORE:", before.replace("\n", " | ")); print("AFTER:", after.replace("\n", " | "))
        pg.click("#undoBtn"); pg.wait_for_timeout(2500)
        try: pg.locator('.pkhd button').click(timeout=3000)
        except Exception: pass
        pg.click("#nav-pre"); pg.wait_for_timeout(800)
        back = "2191" in pg.inner_text(".ftile")
        print(("ok   " if back else "FAIL ") + "undo restores the flight plan")
        if not back: fail = 1
        b.close()
finally:
    srv.terminate()
sys.exit(fail)
