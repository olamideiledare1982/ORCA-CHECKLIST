"""UI test for the OFP highlighter in the PDF viewer. Needs sample OFPs (not in the repo): ORCA_OFP_DIR, samples that are missing are skipped.
Run: python3 tests/ui-highlight.py"""
import glob, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.environ.get('ORCA_OFP_DIR', '/mnt/user-data/uploads')
PORT = 8798
# name, pattern, which chips must find something (ETPs and alternates only exist on ETOPS plans)
SAMPLES = [('767 ETOPS', '*0b836ce5*', ['etp', 'alt', 'fuel', 'wt', 'taf']), ('757 non-ETOPS', '*03f1f864*', ['fuel', 'wt', 'taf'])]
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
        for name, pat, want in SAMPLES:
            hits = glob.glob(os.path.join(DIR, pat))
            if not hits: print('skip  %s (sample not found)' % name); continue
            ran += 1
            ctx = b.new_context(viewport={'width': 400, 'height': 800}, service_workers='block'); pg = ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://localhost:%d/' % PORT); pg.wait_for_timeout(600)
            pg.set_input_files('input[type=file] >> nth=0', hits[0]); pg.wait_for_timeout(14000)
            pg.click('#nav-nav'); pg.wait_for_timeout(500)
            pg.locator('#view-nav >> css=#btnView').click(); pg.wait_for_timeout(2500)
            check(pg.locator('#pv:visible').count() == 1, name + ': viewer did not open')
            pg.locator('#pvbub').click(); pg.wait_for_timeout(300)
            pg.locator('#pvh').click(); pg.wait_for_timeout(300)
            check(pg.locator('#pvhl:visible').count() == 1, name + ': highlight panel did not open')
            for k in ['etp', 'alt', 'fuel', 'wt', 'taf']:
                pg.locator('#pvhl [data-hl=%s]' % k).click(); pg.wait_for_function("() => !document.querySelector('#pvhl').innerText.includes('Reading the OFP')", timeout=60000); pg.wait_for_timeout(300)
            g = pg.evaluate("() => window.OFPHL.get()")
            for k in want:
                c = g['counts'].get(k)
                check(c is not None and c > 0, '%s: chip %s found %s' % (name, k, c))
            if 'etp' not in want: check(g['counts'].get('etp') == 0, name + ': a non-ETOPS plan should find no ETPs, got %s' % g['counts'].get('etp'))
            txt = pg.locator('#pvhl').inner_text()
            check('none found' in txt or 'etp' in want, name + ': empty chips must say none found')
            pg.screenshot(path='/tmp/t/hl-%s.png' % name.split()[0])
            if g['taf'].get('list'):
                for it in g['taf']['list']: print('   TAF %s %s' % (it['ic'], it.get('note') or 'ok'))
            check(pg.evaluate("() => document.querySelectorAll('#pv .ofphl').length") > 0, name + ': no highlight overlays drawn')
            check(not errs, name + ': page errors %s' % errs)
            print('%-14s %s' % (name, g['counts']))
            ctx.close()
        b.close()
finally:
    srv.terminate()
print('%d sample(s) run, %d failure(s)' % (ran, len(fails)))
for f in fails: print('  -', f)
sys.exit(1 if fails else 0)
