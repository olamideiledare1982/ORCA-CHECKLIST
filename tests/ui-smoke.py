"""UI smoke test: loads sample OFPs in headless Chromium at phone width and checks the Preflight / FMC LOAD panel.
Sample OFPs are NOT in the repo (they hold real flight data). Point ORCA_OFP_DIR at a folder with PDFs; samples that are missing are skipped.
Run: python3 tests/ui-smoke.py   (needs: pip install playwright; playwright install chromium)"""
import glob, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.environ.get('ORCA_OFP_DIR', '/mnt/user-data/uploads')
PORT = 8799
# name, file-name pattern, expects ETOPS page
SAMPLES = [('767 ETOPS', '*0b836ce5*', True), ('757 non-ETOPS', '*03f1f864*', False), ('redispatch', '*b891a10e*', True), ('PMD 757/767', '*7cb522a0*', None)]
BAD = re.compile(r'undefined|NaN|\[object')
fails, ran = [], 0

def check(ok, msg):
    if not ok: fails.append(msg)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(30):
        try: urllib.request.urlopen('http://localhost:%d/' % PORT); break
        except Exception: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, pat, etops in SAMPLES:
            hits = glob.glob(os.path.join(DIR, pat))
            if not hits: print('skip  %s (sample not found)' % name); continue
            ran += 1; n0 = len(fails)
            ctx = b.new_context(viewport={'width': 400, 'height': 1500}, service_workers='block'); pg = ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://localhost:%d/' % PORT); pg.wait_for_timeout(600)
            pg.set_input_files('input[type=file] >> nth=0', hits[0]); pg.wait_for_timeout(14000)
            check(pg.locator('.pkpage').is_visible(), name + ': Parse check page did not open on load'); check(pg.locator('.pkwrap').evaluate("e=>e.shadowRoot.querySelectorAll('.pvd').length") == 1, name + ': Parse check verdict missing')
            pg.locator('.pkhd button').click()   # the Parse check page opens by itself on a new OFP; close it
            pg.click('#nav-pre'); pg.wait_for_timeout(600)
            tile = pg.locator('#preBrief >> css=[data-tile=pinit]'); check(tile.count() == 1, name + ': FMC LOAD tile missing')
            if tile.count() == 1:
                tile.click(); pg.wait_for_timeout(300)
                pan = pg.locator('#preBrief >> css=[data-fmcpage]')
                check(pan.is_visible(), name + ': tapping the FMC LOAD tile did not open the FMC Load page')
                check([t.upper() for t in pg.locator('.preseg').first.locator('button[aria-pressed=true]').all_text_contents()] == ['FMC LOAD'], name + ': FMC Load tab not selected: %s' % pg.locator('.preseg').first.locator('button[aria-pressed=true]').all_text_contents())
                check(not pg.locator('#preBrief >> css=[data-tile=pinit]').is_visible(), name + ': Flight tiles still visible on the FMC Load page')
                txt = pan.inner_text()
                check(not BAD.search(txt), name + ': FMC LOAD shows undefined/NaN')
                # Filed route: collapsed by default, opens in the ROUTE step
                pan.locator('[data-fmtog=route]').click()   # FMC LOAD steps are one line each; tap to open
                if pan.locator('.fmroute').count():
                    check(pan.locator('.fmroute .route').is_hidden(), name + ': filed route should start collapsed')
                    pan.locator('.fmroute summary').click()
                    check(pan.locator('.fmroute .route').is_visible() and len(pan.locator('.fmroute .route').inner_text()) > 20, name + ': filed route did not open')
                    pan.locator('.fmroute summary').click()
                check(pan.locator('[data-fmstep].open').count() == 1, name + ': exactly one FMC LOAD step should be open')
                pan.locator('[data-fmtog=ident]').click()
                # Notes toggle hides the hint lines under the steps and remembers it
                check(pan.locator('.fmhint:visible').count() > 0, name + ': FMC LOAD notes should be on by default')
                pan.locator('[data-fmnotes]').click()
                check(pan.locator('.fmhint:visible').count() == 0, name + ': Notes off did not hide the step notes')
                pan.locator('[data-fmnotes]').click()
                check(pan.locator('.fmhint:visible').count() > 0, name + ': Notes on did not bring the step notes back')
                order = [s.get_attribute('data-fmstep') for s in pan.locator('[data-fmstep]').all()]
                want = ['ident', 'route', 'winds', 'steps', 'rwy', 'perf', 'tko', 'rings'] + (['cpd'] if etops else [])
                if etops is not None: check(order == want, '%s: step order %s, wanted %s' % (name, order, want))
                check(pan.locator('[data-fmtab], [data-fmfold]').count() == 0, name + ': old tabs or folds still present')
                has_cp = pan.locator('[data-fmstep=cpd]').count() == 1
                if etops is True: check(has_cp, name + ': CP DISPLAY missing on an ETOPS OFP')
                if etops is False: check(not has_cp, name + ': CP DISPLAY shown on a non-ETOPS OFP')
                # ZFW edit moves TOW and both TOGW lines by the same amount; reset restores them
                W_ = lambda: [float(x) for x in pan.locator('[data-fmw]').all_inner_texts() if x.strip()]
                w0 = W_()
                pan.locator('[data-piedit]').click()
                z = pan.locator('[data-pi=zfw]'); z0 = float(z.input_value()); z.fill('%.1f' % (z0 + 2)); z.dispatch_event('input')
                w1 = W_()
                check(len(w0) > 0 and all(abs((b1 - a1) - 2.0) < 0.11 for a1, b1 in zip(w0, w1)), '%s: ZFW +2.0 did not move weights by 2.0 (rounding to 0.1 allowed) (%s -> %s)' % (name, w0, w1))
                bx = pan.locator('[data-piall]').bounding_box(); pg.mouse.click(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); pg.wait_for_timeout(200)   # real mouse click at the button (Playwright's own click lands off target here)
                check(W_() == w0, '%s: reset did not restore weights %s vs %s' % (name, w0, W_()))
            pg.click('#nav-nav'); pg.wait_for_timeout(800)
            # HF chip above the next-waypoint card: opens the HF sheet; ORCA button goes to the checklist and Back returns to the Nav Log
            hfr = pg.locator('#view-nav >> css=#hfr'); check(hfr.count() == 1 and 'HF' in hfr.inner_text() and 'ORCA' in hfr.inner_text(), name + ': HF chip / ORCA button missing in the Nav Log')
            pg.locator('#view-nav >> css=[data-hfopen]').click(); pg.wait_for_timeout(250)
            check(pg.locator('.hfsh:visible').count() == 1 and 'HF FREQUENCIES' in pg.locator('.hfsh').inner_text().upper(), name + ': HF sheet did not open from the chip')
            pg.locator('.hfsh .btn:text("Close")').click(); pg.wait_for_timeout(200)
            check(pg.locator('.hfsh:visible').count() == 0, name + ': HF sheet did not close')
            pg.locator('#view-nav >> css=[data-orcago]').click(); pg.wait_for_timeout(300)
            check(pg.locator('#view-orca').is_visible() and pg.locator('.hfback:visible').count() == 1 and 'Nav Log' in pg.locator('.hfback').inner_text(), name + ': ORCA button did not open the checklist with a Back to Nav Log')
            pg.locator('.hfback').click(); pg.wait_for_timeout(300)
            check(pg.locator('#view-nav').is_visible() and not pg.locator('#view-orca').is_visible(), name + ': Back did not return to the Nav Log')
            # No fuel entered yet: the position report assumes planned fuel and labels it 'plan' (never '----' or a fake 'est')
            pg.locator('#view-nav >> text=Pass').first.click(); pg.wait_for_timeout(500)
            # first Pass (airborne) switches to the position report by itself and shrinks the flight log to one line
            check(pg.locator('#view-nav >> css=.rpt').count() == 1, name + ': passing the departure did not open the position report')
            check(pg.locator('#view-nav >> css=.mfh').count() == 0 and pg.locator('#view-nav >> css=button.mfc').count() == 1, name + ': flight log did not collapse to one line after takeoff')
            pg.locator('#view-nav >> css=button.mfc').click(); pg.wait_for_timeout(300)
            check(pg.locator('#view-nav >> css=.mfh').count() == 1, name + ': tapping the one-line flight log did not open it')
            pg.locator('#view-nav >> css=button.mfc').click(); pg.wait_for_timeout(300)
            rp = pg.locator('#view-nav >> css=.rpt')
            if rp.count():
                rt = rp.first.inner_text()
                lastrow = rp.first.locator('tr.rls').inner_text()
                check(re.search(r'\d+\.\d', lastrow) is not None and 'plan' in lastrow, name + ': LAST row has no fuel (should show plan): ' + lastrow.replace('\n', ' '))
                check('plan' in rt and re.search(r'\n\t\d+\.\d\nplan', rt) is not None, name + ': position report did not assume planned fuel with no fuel entered: ' + rt[:300].replace('\n', ' '))
            pg.locator('#view-nav >> text=WAYPOINTS').first.click(); pg.wait_for_timeout(300)
            if pg.locator('#view-nav >> text=Undo').count(): pg.locator('#view-nav >> text=Undo').first.click(); pg.wait_for_timeout(400)
            # Number pad: built in the page body (not inside the scrolling Nav Log, where iOS clips it) with every key on screen and on top
            pg.locator('#sAta').click(); pg.wait_for_timeout(300)
            kpi = pg.evaluate("() => { const k = [...document.querySelectorAll('.kpd')].filter(x => !x.hidden)[0]; if (!k) return null; const d = k.querySelector('.done').getBoundingClientRect(), z = k.querySelector('[data-kd=\"0\"]').getBoundingClientRect(); const top = document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2), topz = document.elementFromPoint(z.left + z.width / 2, z.top + z.height / 2); return { inBody: k.parentElement === document.body, doneBottom: d.bottom, h: innerHeight, doneTop: !!(top && top.closest('.kpd')), zeroTop: !!(topz && topz.closest('.kpd')) }; }")
            check(kpi is not None and kpi['inBody'] and kpi['doneBottom'] <= kpi['h'] and kpi['doneTop'] and kpi['zeroTop'], name + ': number pad not fully visible and on top: %s' % kpi)
            pg.locator('.kpd:visible [data-kx=done]').click(); pg.wait_for_timeout(200)
            # Nav Log: the full list is the default view; collapsing it gives the position report. Before takeoff LAST is empty and TO is the departure airport.
            card = pg.locator('#nxc'); pg.wait_for_timeout(200)
            check('POS REPORT' not in card.inner_text(), name + ': position report shown although the full list should be the default')
            pg.locator('[data-lcol]').click(); pg.wait_for_timeout(200)
            t0 = card.inner_text(); check('POS REPORT' in t0 and 'AIRBORNE' in t0.upper() and 'LAST' in t0 and 'DEST' in t0, name + ': position report not shown by default / wrong ground state: ' + t0[:100].replace('\n', ' | '))
            pg.locator('#sAta').evaluate("e=>e.value='0011'"); pg.locator('#nxc [data-passcard]').click(); pg.wait_for_timeout(300)
            pg.locator('#sAta').evaluate("e=>e.value='0014'"); pg.locator('#sFob').evaluate("e=>e.value='100.0'"); pg.locator('#nxc [data-passcard]').click(); pg.wait_for_timeout(300)
            rt = card.inner_text(); check('0014' in rt and '100.0' in rt and re.search(r'plan \d+\.\d \u00b7 [+\u2212]?\d+\.\d', rt) and 'ETA' in rt and 'WIND' not in rt and 'min' in rt and not BAD.search(rt), name + ': position report did not move on after Pass: ' + rt[:160].replace('\n', ' | '))
            pg.locator('#nxc [data-undo]').click(); pg.wait_for_timeout(200); pg.locator('#nxc [data-undo]').click(); pg.wait_for_timeout(200)
            check('AIRBORNE' in card.inner_text().upper(), name + ': Undo did not return to the ground state')
            # opening the list brings back the full Next waypoint card
            pg.locator('[data-lcol]').click(); pg.wait_for_timeout(200)
            check('POS REPORT' not in card.inner_text() and any(k in card.inner_text().upper() for k in ('NEXT WAYPOINT', 'DEPARTURE')), name + ': Next waypoint card not shown when the list is open')
            check(not errs, '%s: page errors %s' % (name, errs))
            print('%s  %s' % ('FAIL' if len(fails) > n0 else 'ok  ', name))
            ctx.close()
        b.close()
finally:
    srv.terminate()
if not ran: print('no sample OFPs found in %s: nothing was tested' % DIR); sys.exit(2)
for f in fails: print('  -', f)
print('%d sample(s) run, %d failure(s)' % (ran, len(fails))); sys.exit(1 if fails else 0)
