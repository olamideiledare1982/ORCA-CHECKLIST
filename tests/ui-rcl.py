"""RCL window (Calc tab): window maths, WOM OEP rule on a real OFP, fix picker, collapsed tile."""
import glob, os, subprocess, sys, time
from playwright.sync_api import sync_playwright
D = os.environ.get("ORCA_OFP_DIR", "/mnt/user-data/uploads")
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8816"], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
fail = 0
def check(ok, name, extra=""):
    global fail
    print(("ok   " if ok else "FAIL ") + name, extra)
    if not ok: fail = 1
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_context(viewport={"width": 390, "height": 900}, service_workers="block").new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8816/"); pg.wait_for_timeout(800)
        C = lambda k, eta, now: pg.evaluate("([k,e,n])=>window.orcaRclCalc(k,e,n)", [k, eta, now])
        # ETO 1512Z = 912 min. Gander 90-60: 1342-1412
        r = C("gander", "1512", 13 * 60 + 4)
        check(r and r["state"] == "wait" and r["mins"] == 38 and r["early"] == 13 * 60 + 42 and r["late"] == 14 * 60 + 12, "Gander opens in 38 min at 1304Z", str(r))
        r = C("gander", "1512", 13 * 60 + 42); check(r["state"] == "open" and r["mins"] == 30, "Gander open at 1342Z (closes in 30)", str(r))
        r = C("gander", "1512", 14 * 60 + 12); check(r["state"] == "open" and r["mins"] == 0, "Gander still open at exactly 60 min")
        r = C("gander", "1512", 14 * 60 + 13); check(r["state"] == "closed" and r["mins"] == 1, "Gander closed at 59 min")
        r = C("shanwick", "0347", 2 * 60 + 17); check(r["state"] == "open", "Shanwick open at 90 min")
        r = C("shanwick", "0347", 3 * 60 + 18); check(r["state"] == "closed", "Shanwick closed inside 30 min")
        r = C("santamaria", "1512", 13 * 60); check(r["state"] == "open" and r["early"] is None, "Santa Maria has no earliest")
        r = C("santamaria", "1512", 14 * 60 + 33); check(r["state"] == "closed", "Santa Maria closed inside 40 min")
        r = C("gander", "0030", 23 * 60 + 10); check(r["state"] == "open" or r["state"] == "wait", "window works across midnight", str(r))
        check(C("reykjavik", "1512", 0) is None and C("nyeast", "1512", 0) is None, "Reykjavik and NY East: no RCL")
        check(C("gander", "15", 0) is None and C("gander", "2560", 0) is None, "bad times give no window")
        # a real eastbound OFP: UAL 36 (EWR-EDI). WOM rule: PIDSO
        fs = glob.glob(os.path.join(D, "*UAL_Flight_Briefing_UAL_36_17Dec26*")); w = glob.glob(os.path.join(D, "*4dceadb5-921*"))
        if fs:
            pg.set_input_files("input[type=file] >> nth=0", fs[0]); pg.wait_for_timeout(15000)
            try: pg.locator(".pkhd button").click(timeout=3000)
            except Exception: pass
            sg = pg.evaluate("(()=>{var s=window.NavLog.rclSuggest('gander');return s&&s.name})()")
            check(sg == "PIDSO", "Gander OEP on UAL 36 is PIDSO (last named fix before the first lat-long)", str(sg))
            fx = pg.evaluate("window.NavLog.rclFixes().filter(function(f){return f.ll}).map(function(f){return f.name})")
            check("6150N" in fx, "lat-long fixes are recognised", str(fx[:4]))
            pg.click("#nav-fuel"); pg.wait_for_timeout(500)
            au = pg.evaluate("(()=>{var a=window.NavLog.rclAuto();return a&&[a.auth,a.fix&&a.fix.name]})()")
            check(au == ["gander", "PIDSO"], "auto authority on UAL 36 is Gander / PIDSO", str(au))
            order = [x.lower() for x in pg.locator(".tgrid .ctile .tt").all_inner_texts()]; check(order.index("rcl window") < order.index("engine out") < order.index("bingo fuel"), "RCL window sits above Engine out and Bingo fuel", str(order))
            tile = pg.locator(".ctile", has_text="RCL window")
            tt = tile.inner_text().lower(); check("suggested" in tt and "pidso" in tt and "tap to confirm" in tt, "tile shows the suggestion before you confirm", tt.replace("\n", " | "))
            tile.click(); pg.wait_for_timeout(300)
            pg.locator(".rclbtn", has_text="Confirm").click(); pg.wait_for_timeout(300)
            check("suggested" not in tile.inner_text().lower(), "Confirm locks it in (no longer marked suggested)")
            shown = pg.locator(".rclres b").inner_text(); check(bool(shown) and shown != "--", "window shown from the Nav Log fix", shown)
            pg.locator(".rclbtn", has_text="Change").click(); pg.wait_for_timeout(300)
            names = pg.locator(".rclf b").all_inner_texts()
            check(names and names[0] == "PIDSO" and names[1] == "TEALS" and "6150N" not in names and len(names) < 12, "picker opens on a short list", str(names))
            pg.locator(".rclmore").click(); pg.wait_for_timeout(300)
            names2 = pg.locator(".rclf b").all_inner_texts(); check(len(names2) > len(names) and "6150N" in names2, "Show all lists every fix, lat-long last", str(len(names2)))
            pg.locator(".rclf", has_text="TEALS").click(); pg.wait_for_timeout(300)
            check("TEALS" in pg.locator(".ctile", has_text="RCL window").inner_text(), "picking another fix moves the tile to it")
            pg.locator(".rclc", has_text="Reykjavik").click(); pg.wait_for_timeout(200)
            check("no rcl" in pg.locator(".ctile", has_text="RCL window").inner_text().lower(), "Reykjavik shows no RCL")
        else: print("skip UAL 36 (sample not present)")
        for pat, want in [("*4dceadb5-921*", ["shanwick", "GAPLI"]), ("*e5c8275b-627*", ["santamaria", "IRKID"]), ("*abf4de4b-Gru*", ["nyeast", None]), ("*df720955-2380_2*", None)]:
            fl = glob.glob(os.path.join(D, pat))
            if not fl: continue
            pg.goto("http://localhost:8816/"); pg.wait_for_timeout(600)
            pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(600)
            pg.set_input_files("input[type=file] >> nth=0", fl[0]); pg.wait_for_timeout(15000)
            g = pg.evaluate("(()=>{var a=window.NavLog.rclAuto();return a&&[a.auth,a.fix&&a.fix.name]})()")
            check(g == want, "auto authority " + pat.strip("*"), str(g))
        check(not errs, "no page errors", str(errs[:1]))
        b.close()
finally:
    srv.terminate()
sys.exit(fail)
