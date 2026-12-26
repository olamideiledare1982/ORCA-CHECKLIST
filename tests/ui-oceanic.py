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
        # Notes: header button opens the sheet; typed text with a Z time stamp; handwriting with undo; saved across reload; wiped by Clear flight plan
        pg.on('dialog', lambda d: d.accept())
        pg.click('#nav-pre'); pg.wait_for_timeout(300)
        pg.click('#notesBtn'); pg.wait_for_timeout(250)
        check(pg.locator('.ntsh:visible').count() == 1, 'Notes sheet did not open from the header button')
        ta = pg.locator('.ntsh textarea'); ta.click(); ta.type('CLRD FL360'); pg.locator('.ntsh button:text("+ Time (Z)")').click(); pg.wait_for_timeout(100)
        v = ta.input_value(); check(re.search(r'CLRD FL360\n\d{4}Z $', v) is not None, 'time stamp should start a new line with HHMMZ: %r' % v)
        pg.locator('.ntsh [data-ntm=draw]').click(); pg.wait_for_timeout(150)
        box = pg.locator('.ntsh canvas').bounding_box()
        pg.mouse.move(box['x'] + 30, box['y'] + 30); pg.mouse.down(); pg.mouse.move(box['x'] + 120, box['y'] + 80, steps=6); pg.mouse.up()
        pg.mouse.move(box['x'] + 30, box['y'] + 90); pg.mouse.down(); pg.mouse.move(box['x'] + 140, box['y'] + 40, steps=6); pg.mouse.up()
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == 2, 'two strokes should be recorded')
        # Apple Pencil: palm rejection (finger draws until a pen is seen, then pen only), pressure width, eraser. Synthetic pointer events.
        pg.evaluate("""() => { window.__fire = (type, kind, id, x, y, pressure, buttons) => { const cv = document.querySelector('.ntsh canvas'), r = cv.getBoundingClientRect();
          cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: kind, clientX: r.left + x, clientY: r.top + y, pressure: pressure || 0, buttons: buttons || 0 })); };
          window.__stroke = (kind, id, x, y, pr) => { window.__fire('pointerdown', kind, id, x, y, pr, 1); window.__fire('pointermove', kind, id, x + 40, y + 10, pr, 1); window.__fire('pointermove', kind, id, x + 80, y + 20, pr, 1); window.__fire('pointerup', kind, id, x + 80, y + 20, 0, 0); }; }""")
        n0 = pg.evaluate("() => window.OrcaNotes.get().strokes")
        pg.evaluate("() => window.__stroke('touch', 11, 20, 150, 0.5)")
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == n0 + 1, 'finger should draw before any pen is seen (auto mode)')
        pg.evaluate("() => window.__fire('pointerenter', 'pen', 21, 10, 10, 0, 0)")
        check(pg.evaluate("() => window.OrcaNotes.get().pen") is True, 'pen hover should be detected')
        pg.wait_for_timeout(800)
        pg.evaluate("() => window.__stroke('touch', 12, 20, 200, 0.5)")
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == n0 + 1, 'palm/finger should be ignored once a pen has been seen')
        pg.evaluate("() => window.__stroke('pen', 22, 20, 250, 0.9)")
        g = pg.evaluate("() => window.OrcaNotes.get()")
        check(g['strokes'] == n0 + 2 and max(g['widths'][-1]) >= 6, 'pen stroke should draw with pressure width: %s' % g['widths'][-1:])
        pg.evaluate("() => { window.__fire('pointerdown', 'pen', 23, 300, 100, 0.5, 1); window.__fire('pointerdown', 'touch', 24, 330, 100, 0.5, 1); window.__fire('pointermove', 'touch', 24, 360, 120, 0.5, 1); window.__fire('pointerup', 'touch', 24, 360, 120, 0, 0); window.__fire('pointerup', 'pen', 23, 300, 100, 0, 0); }")
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == n0 + 3, 'a palm touch while the pen is down must not start a stroke')
        pg.locator('.ntsh button:text-matches("Input: auto")').click(); pg.locator('.ntsh button:text("Input: pen only")').click(); pg.wait_for_timeout(800)
        pg.evaluate("() => window.__stroke('touch', 13, 20, 300, 0.5)")
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == n0 + 4, 'finger should draw again in pen + finger mode')
        pg.locator('.ntsh button:text("Eraser: off")').click()
        pg.evaluate("() => window.__fire('pointerdown', 'pen', 25, 60, 305, 0.5, 1)"); pg.evaluate("() => window.__fire('pointerup', 'pen', 25, 60, 305, 0, 0)")
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == n0 + 3, 'eraser should remove the stroke it touches')
        pg.locator('.ntsh button:text("Eraser: on")').click()
        pg.locator('.ntsh button:text-matches("Input:")').click()   # pen + finger -> auto
        pg.evaluate("() => { localStorage.removeItem('orca_notes_input'); }")
        before = pg.evaluate("() => window.OrcaNotes.get().strokes")
        pg.locator('.ntsh button:text("Undo stroke")').click()
        check(pg.evaluate("() => window.OrcaNotes.get().strokes") == before - 1, 'Undo stroke should remove one stroke')
        pg.locator('.ntsh button:text("Close")').click(); pg.wait_for_timeout(200)
        pg.reload(); pg.wait_for_timeout(800)
        g = pg.evaluate("() => window.OrcaNotes.get()"); check('CLRD FL360' in g['text'] and g['strokes'] == before - 1, 'notes not restored after reload: %s' % g)
        # Nav Log style button is covered by the smoke test; the Clear flight plan button wipes notes
        pg.click('#nav-pre'); pg.wait_for_timeout(300); pg.locator('#resetAll').click(); pg.wait_for_timeout(300)
        g = pg.evaluate("() => window.OrcaNotes.get()"); check(g['text'] == '' and g['strokes'] == 0, 'Clear flight plan should wipe the notes: %s' % g)
        check(not errs, 'page errors %s' % errs)
        b.close()
finally:
    srv.terminate()
for f in fails: print('  -', f)
print('oceanic/HF UI: %d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
