"""UI test for the Oceanic areas card (Preflight) and the HF Frequencies box (ORCA tab). Needs no OFP.
Run: python3 tests/ui-oceanic.py   (needs: pip install playwright; playwright install chromium)"""
import os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8798
BAD = re.compile(r'undefined|NaN|\[object')
fails = []
def check(ok, msg):
    if not ok: fails.append(msg)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(30):
        try: urllib.request.urlopen('http://localhost:%d/' % PORT); break
        except Exception: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 800}, service_workers='block'); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:%d/' % PORT); pg.wait_for_timeout(800)
        # Oceanic areas card: bottom of Preflight, collapsed, then opens with callsign + RCL timing
        pg.click('#nav-pre'); pg.wait_for_timeout(300)
        check(pg.locator('#view-pre .ocx:visible').count() == 0, 'Oceanic areas card should only show on the Differences view of Preflight')
        pg.locator('#view-pre .preseg >> text=Differences').click(); pg.wait_for_timeout(300)
        check(pg.evaluate("() => { const d = [...document.querySelectorAll('#view-pre .ct')].find(x => /Differences/.test(x.textContent)).closest('.wrap'), e = d.nextElementSibling, o = document.querySelector('#view-pre .ocx').closest('.wrap'); return e && e.classList.contains('etp') && e.nextElementSibling === o; }"), 'Differences view order should be: Differences card, ETOPS Rings card, Oceanic areas card')
        heads = pg.evaluate("() => { const w = [...document.querySelectorAll('#view-pre .ct')].find(x => /Differences/.test(x.textContent)).closest('.wrap'); return [...w.querySelectorAll('table')].slice(0, 7).map(t => t.querySelector('thead th').textContent.trim() || 'basics'); }")
        check(heads == ['basics', 'Max Limit', 'Run-ups', 'Anti-ice', 'Pitch (\u00b0)', 'Max holding (KIAS)', 'Flare height'], 'Differences sections out of phase-of-flight order: %s' % heads)
        head = pg.locator('#view-pre .ocx'); check(head.count() == 1, 'Oceanic areas card missing on the Differences view')
        body = pg.locator('#view-pre .ocx >> xpath=following-sibling::div[contains(@class,"body")]')
        check(body.count() == 1 and not body.is_visible(), 'Oceanic areas card should start collapsed')
        head.click(); pg.wait_for_timeout(200)
        t = body.inner_text()
        for k in ['Gander Radio', 'Shanwick Radio', 'New York Radio', 'Santa Maria Radio', 'Iceland Radio', 'Bodo Radio', 'San Francisco Radio',
                  '90\u201360 min before OEP', '90\u201330 min before OEP', 'At least 40 min before OEP', 'At least 20 min before OEP', 'With domestic clearance', 'KZAK', 'CZQX']:
            check(k in t, 'Oceanic areas card is missing "%s"' % k)
        check('Nuuk' not in t and 'BGGL' not in t, 'Oceanic areas card should not list Nuuk')
        check(t.count('Not required') == 2, 'New York and Reykjavik should both say RCL not required')
        check(not BAD.search(t), 'Oceanic areas card shows undefined/NaN')
        # HF box on the ORCA tab
        pg.click('#nav-new'); pg.wait_for_timeout(300)
        oc = pg.locator('#view-new .ocx'); check(oc.count() == 1, 'Oceanic areas card missing on the ORCA tab')
        ob = pg.locator('#view-new .ocx >> xpath=following-sibling::div[contains(@class,"body")]')
        check(ob.count() == 1 and not ob.is_visible(), 'ORCA tab Oceanic areas card should start collapsed')
        oc.click(); pg.wait_for_timeout(150)
        check('Shanwick Radio' in ob.inner_text() and '90\u201330 min before OEP' in ob.inner_text(), 'ORCA tab Oceanic areas card has wrong content')
        check(pg.evaluate("() => { const a = document.querySelector('#view-new .hfx').getBoundingClientRect().top, b = document.querySelector('#view-new .ocx').getBoundingClientRect().top; return b > a; }"), 'Oceanic areas card should sit under the HF box')
        oc.click()
        hf = pg.locator('#view-new .hfx'); check(hf.count() == 1, 'HF Frequencies box missing on the ORCA tab')
        rows = lambda: pg.locator('#view-new .hfxr')
        check(rows().count() == 2, 'HF box should start with two rows')
        check(rows().nth(0).get_attribute('class').find('now') >= 0 and 'NOW' in rows().nth(0).inner_text() and 'NEXT' in rows().nth(1).inner_text(), 'first row should be NOW and the second NEXT')
        pg.locator('#view-new .hfxr select').nth(0).select_option('Gander Radio')
        pg.locator('#view-new .hfxr select').nth(1).select_option('Shanwick Radio')
        # PRI/SEC use the in-app number pad
        pg.locator('#view-new .hfxr input').nth(0).click(); pg.wait_for_timeout(250)
        for d in '5616': pg.locator('.kpd:visible [data-kd="%s"]' % d).click()
        pg.locator('.kpd:visible [data-kx=done]').click(); pg.wait_for_timeout(150)
        check(pg.locator('#view-new .hfxr input').nth(0).input_value() == '5616', 'PRI did not take 5616 from the number pad')
        # 5-digit HF frequencies (11336, 13291, 17946) must fit as well as 4-digit ones
        pg.locator('#view-new .hfxr input').nth(1).click(); pg.wait_for_timeout(250)
        for d in '11336': pg.locator('.kpd:visible [data-kd="%s"]' % d).click()
        pg.locator('.kpd:visible [data-kx=done]').click(); pg.wait_for_timeout(150)
        check(pg.locator('#view-new .hfxr input').nth(1).input_value() == '11336', 'SEC did not take the 5-digit 11336 from the number pad')
        # Next station, Back
        pg.locator('#view-new .hfxn').click(); pg.wait_for_timeout(100)
        check('NOW' in rows().nth(1).inner_text() and 'PAST' in rows().nth(0).inner_text(), 'Next station should move NOW to row 2 and mark row 1 PAST')
        pg.locator('#view-new .hfxn').click(); pg.wait_for_timeout(100)
        check(rows().count() == 3 and 'NOW' in rows().nth(2).inner_text(), 'Next station on the last row should add a row and make it NOW')
        check(pg.locator('#view-new .hfxr input').nth(0).input_value() == '5616', 'earlier row lost its frequency')
        pg.locator('#view-new .hfxb >> text=Back').click(); pg.locator('#view-new .hfxb >> text=Back').click(); pg.wait_for_timeout(100)
        check('NOW' in rows().nth(0).inner_text() and pg.locator('#view-new .hfxr select').nth(0).input_value() == 'Gander Radio', 'Back twice should return to Gander as NOW with its station kept')
        pg.locator('#view-new .hfxb >> text=Back').click()
        check('NOW' in rows().nth(0).inner_text(), 'Back on the first row should stay on the first row')
        # chip on the checklist pages follows the HF rows; Back is hidden when you opened the checklist yourself
        pg.locator('#view-new button:text("ORCA Checklist")').click(); pg.wait_for_timeout(300)
        chip = pg.locator('#orcatools .hfchip'); ct = chip.inner_text()
        check(chip.count() == 1 and 'Gander Radio 5616' in ct and 'Next: Shanwick Radio' in ct, 'checklist chip should show the NOW and NEXT stations: %s' % ct)
        check(pg.locator('.hfback:visible').count() == 0, 'Back should be hidden when the checklist was opened from the ORCA tab')
        chip.click(); pg.wait_for_timeout(250)
        check(pg.locator('.hfsh:visible').count() == 1, 'chip did not open the HF sheet on the checklist')
        pg.locator('.hfsh .hfxn').click(); pg.wait_for_timeout(100)
        pg.locator('.hfsh .btn:text("Close")').click(); pg.wait_for_timeout(200)
        ct = chip.inner_text()
        check('Shanwick Radio' in ct and 'Gander' not in ct, 'chip should show Shanwick as NOW after Next station: %s' % ct)
        pg.click('#nav-new'); pg.wait_for_timeout(300)
        check('NOW' in rows().nth(1).inner_text(), 'ORCA tab box should show the move made in the sheet')
        pg.locator('#view-new .hfxb >> text=Back').click(); pg.wait_for_timeout(100)
        # saved across reload
        pg.locator('#view-new .hfxn').click(); pg.wait_for_timeout(100)
        pg.reload(); pg.wait_for_timeout(800); pg.click('#nav-new'); pg.wait_for_timeout(300)
        check(rows().count() == 3 and 'NOW' in rows().nth(1).inner_text() and pg.locator('#view-new .hfxr input').nth(0).input_value() == '5616' and pg.locator('#view-new .hfxr select').nth(1).input_value() == 'Shanwick Radio', 'HF rows/NOW marker not restored after reload')
        # remove a row keeps NOW on the same station
        pg.locator('#view-new .hfxx').nth(0).click(); pg.wait_for_timeout(100)
        check(rows().count() == 2 and 'NOW' in rows().nth(0).inner_text() and pg.locator('#view-new .hfxr select').nth(0).input_value() == 'Shanwick Radio', 'removing a PAST row should keep NOW on Shanwick')
        # fits at phone width, nothing wider than the screen
        wide = pg.evaluate("() => document.documentElement.scrollWidth > innerWidth + 1")
        check(not wide, 'page scrolls sideways at 390 wide')
        # clear
        pg.locator('#view-new .hfx >> text=Clear all HF').click(); pg.wait_for_timeout(100)
        check(rows().count() == 2 and 'NOW' in rows().nth(0).inner_text() and pg.locator('#view-new .hfxr select').nth(0).input_value() == '', 'Clear all HF did not reset the box')
        check(not errs, 'page errors %s' % errs)
        b.close()
finally:
    srv.terminate()
for f in fails: print('  -', f)
print('oceanic/HF UI: %d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
