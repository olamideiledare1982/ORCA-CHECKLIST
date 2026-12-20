/* Floating menu: one button that opens the Index, status, flight info and (on the Nav Log tab) the takeoff time and list actions.
   The original controls stay in the page, hidden; this menu drives them, so their behaviour is unchanged. */
(function () {
  'use strict';
  var idx = document.getElementById('idxBtn'), st = document.getElementById('status'), info = document.querySelector('label.flt');
  if (!idx || !st) return;
  var css = document.createElement('style');
  css.textContent = '.fabx-hide{display:none!important}' +
    '#fabx{position:fixed;z-index:10040;right:14px;touch-action:none;user-select:none;-webkit-user-select:none}' +
    '#fabx .bub{position:relative;width:56px;height:56px;border-radius:18px;background:rgba(30,40,56,.88);border:1px solid #4a6384;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 18px #0007;padding:0;transition:opacity .25s;cursor:pointer}' +
    '#fabx .bub svg{width:26px;height:26px;stroke:#dbe9fb;fill:none;stroke-width:2;stroke-linecap:round;transition:transform .25s}' +
    '#fabx.idle .bub{opacity:.45}#fabx.open .bub svg{transform:rotate(90deg)}' +
    '#fabx .dot{position:absolute;top:7px;right:7px;width:11px;height:11px;border-radius:50%;border:2px solid #1a2433;background:var(--wp,#f0a500)}#fabx .dot.ok{background:var(--done,#00d4a0)}#fabx .dot.bad{background:#ff6b6b}' +
    '#fabx .sheet{position:absolute;right:0;bottom:66px;width:330px;max-width:calc(100vw - 28px);background:rgba(20,30,44,.97);border:1px solid #4a6384;border-radius:18px;padding:12px;opacity:0;pointer-events:none;transform:translateY(8px) scale(.97);transform-origin:bottom right;transition:opacity .18s,transform .18s;box-shadow:0 8px 30px #000a;max-height:70vh;overflow:auto}' +
    '#fabx.left .sheet{right:auto;left:0;transform-origin:bottom left}#fabx.down .sheet{bottom:auto;top:66px;transform:translateY(-8px) scale(.97);transform-origin:top right}#fabx.down.left .sheet{transform-origin:top left}' +
    '#fabx.open .sheet{opacity:1;pointer-events:auto;transform:none}' +
    '#fabx h5{margin:2px 4px 8px;font:700 10px var(--mono);letter-spacing:.1em;color:var(--dim)}' +
    '#fabx .g{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}#fabx .g .w{grid-column:1/-1}' +
    '#fabx .b{min-height:48px;border-radius:12px;border:1px solid var(--border2);background:#182534;color:var(--text);font:600 14px var(--ui);padding:0 12px;touch-action:manipulation}' +
    '#fabx .b.on{background:#2b9bf0;color:#04121f;border-color:#2b9bf0}#fabx .b.wait{color:var(--wp)}#fabx .b.ok{color:var(--done)}#fabx .b.bad{color:#ff6b6b}' +
    '#fabx .tk{display:flex;align-items:center;gap:8px;margin-bottom:12px}#fabx .tk span{font:600 12px var(--ui);color:var(--dim)}' +
    '#fabx .tk input{flex:1;min-width:0;height:48px;border-radius:12px;border:1px dashed #3b5373;background:#0d1520;color:var(--text);text-align:center;font:600 18px var(--mono)}#fabx .tk input:not(:placeholder-shown){border:1px solid var(--done)}' +
    '#fabx .fi{display:flex;align-items:center;gap:8px;margin-bottom:12px}#fabx .fi span{font:700 10px var(--mono);letter-spacing:.1em;color:var(--dim)}#fabx .fi input{flex:1;min-width:0;height:48px;border-radius:12px;border:1px solid var(--border2);background:#0d1520;color:var(--text);padding:0 12px;font:600 16px var(--mono);-webkit-user-select:text;user-select:text}';
  document.head.appendChild(css);
  [idx, st].forEach(function (e) { e.classList.add('fabx-hide'); });
  var f = document.createElement('div'); f.id = 'fabx';
  f.innerHTML = '<div class="sheet"><div id="fxnl" class="fabx-hide"><h5>TAKEOFF</h5><div class="tk"><span>Z</span><input id="fxoff" type="text" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" placeholder="----" aria-label="Takeoff Z"><button class="b" id="fxnow" type="button">Now</button><button class="b" id="fxplan" type="button">Plan</button></div>' +
    '<h5>LIST</h5><div class="g"><button class="b" id="fxhp" type="button">Hide passed</button><button class="b" id="fxnx" type="button">\u2193 Next waypoint</button><button class="b w" id="fxcf" type="button">Copy fixes</button></div></div>' +
    '<div id="fxinfo"></div><h5>APP</h5><div class="g"><button class="b" id="fxidx" type="button">\u2630 Index</button><button class="b" id="fxst" type="button">Status</button></div></div>' +
    '<button class="bub" id="fxb" type="button" aria-label="Menu" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg><i class="dot" id="fxdot"></i></button>';
  document.body.appendChild(f);
  if (info) { var wrap = document.createElement('div'); wrap.className = 'fi'; wrap.innerHTML = '<span>INFO</span>'; var inp = info.querySelector('input'); wrap.appendChild(inp); f.querySelector('#fxinfo').appendChild(wrap); info.classList.add('fabx-hide'); }
  var $ = function (id) { return f.querySelector('#' + id); }, bub = $('fxb'), idleT = 0, drag = null, KEYP = 'fabx:pos';
  function nl() { return window.NavLog && window.NavLog.q ? window.NavLog : null; }
  function navOn() { var b = document.getElementById('nav-nav'); return !!(b && b.getAttribute('aria-selected') === 'true' && nl() && nl().q('#offIn')); }
  function sync() {
    $('fxnl').classList.toggle('fabx-hide', !navOn());
    var s = $('fxst'); s.textContent = '\u25cf ' + st.textContent.trim(); s.className = 'b ' + (st.classList.contains('ok') ? 'ok' : st.classList.contains('bad') ? 'bad' : 'wait');
    $('fxdot').className = 'dot ' + (st.classList.contains('ok') ? 'ok' : st.classList.contains('bad') ? 'bad' : '');
    if (navOn()) {
      var n = nl(), o = n.q('#offIn'), p = n.q('#offPlan'), hp = n.q('[data-opt=hidePassed]');
      if (document.activeElement !== $('fxoff')) $('fxoff').value = o.value;
      $('fxplan').textContent = p ? p.textContent.replace(/^Plan\s*/, 'Plan ') : 'Plan';
      $('fxhp').classList.toggle('on', !!(hp && hp.classList.contains('on')));
    }
  }
  new MutationObserver(sync).observe(st, { attributes: true, childList: true, characterData: true, subtree: true });
  function place() {
    var nav = document.querySelector('.mainnav'); var top = nav ? nav.getBoundingClientRect().top : innerHeight;
    if (!f.dataset.moved) { f.style.bottom = Math.max(14, innerHeight - top + 10) + 'px'; f.style.top = 'auto'; }
    orient();
  }
  function orient() { var r = bub.getBoundingClientRect(); f.classList.toggle('down', r.top < 300); f.classList.toggle('left', r.left + 28 < innerWidth / 2); }
  function wake() { f.classList.remove('idle'); clearTimeout(idleT); if (!f.classList.contains('open')) idleT = setTimeout(function () { f.classList.add('idle'); }, 2500); }
  function setOpen(o) { if (o) sync(); f.classList.toggle('open', o); bub.setAttribute('aria-expanded', o ? 'true' : 'false'); if (!o) f.style.bottom = f.dataset.moved ? f.style.bottom : f.style.bottom; wake(); }
  function put(l, t) { f.dataset.moved = '1'; f.style.right = 'auto'; f.style.bottom = 'auto'; f.style.left = Math.max(6, Math.min(innerWidth - 62, l)) + 'px'; f.style.top = Math.max(6, Math.min(innerHeight - 62, t)) + 'px'; orient(); }
  bub.addEventListener('pointerdown', function (e) { var r = f.getBoundingClientRect(); drag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, m: false }; try { bub.setPointerCapture(e.pointerId); } catch (x) { } wake(); });
  bub.addEventListener('pointermove', function (e) { if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.m && Math.abs(dx) + Math.abs(dy) > 6) { drag.m = true; setOpen(false); } if (drag.m) put(drag.l + dx, drag.t + dy); });
  bub.addEventListener('pointerup', function () {
    if (!drag) return; var d = drag; drag = null;
    if (d.m) { var r = f.getBoundingClientRect(), left = r.left + 28 < innerWidth / 2; f.style.transition = 'left .2s'; f.style.left = (left ? 14 : innerWidth - 70) + 'px'; setTimeout(function () { f.style.transition = ''; orient(); }, 220); try { localStorage.setItem(KEYP, JSON.stringify({ l: left ? 1 : 0, t: r.top / innerHeight })); } catch (e) { } }
    else setOpen(!f.classList.contains('open'));
  });
  bub.addEventListener('pointercancel', function () { drag = null; });
  document.addEventListener('pointerdown', function (e) {
    if (!f.classList.contains('open')) return; var p = e.composedPath ? e.composedPath() : [];
    if (p.indexOf(f) >= 0 || p.some(function (n) { return n && n.id === 'kpd'; })) return; setOpen(false);
  }, true);
  /* keep the open sheet above the number pad while a box in it is being edited */
  document.addEventListener('focusin', function (e) { if (f.contains(e.target) && e.target.matches('[data-kp]')) setTimeout(function () { var k = document.getElementById('kpd'); if (k && !k.hidden) { f.dataset.pb = f.style.bottom; if (!f.dataset.moved) f.style.bottom = (k.offsetHeight + 16) + 'px'; } }, 80); });
  document.addEventListener('change', function (e) { if (e.target === $('fxoff')) { var o = nl() && nl().q('#offIn'); if (o) { o.value = e.target.value; o.dispatchEvent(new Event('change', { bubbles: true })); } place(); } });
  var kpd = document.getElementById('kpd'); if (kpd) new MutationObserver(function () { if (kpd.hidden) place(); }).observe(kpd, { attributes: true, attributeFilter: ['hidden'] });
  function click(sel) { var n = nl(), el = n && n.q(sel); if (el) el.click(); }
  $('fxidx').addEventListener('click', function () { setOpen(false); idx.click(); });
  $('fxst').addEventListener('click', function () { st.click(); });
  $('fxnow').addEventListener('click', function () { click('#offNow'); setTimeout(sync, 30); });
  $('fxplan').addEventListener('click', function () { click('#offPlan'); setTimeout(sync, 30); });
  $('fxhp').addEventListener('click', function () { click('[data-opt=hidePassed]'); setTimeout(sync, 30); });
  $('fxnx').addEventListener('click', function () { setOpen(false); click('#jumpNext'); });
  $('fxcf').addEventListener('click', function () { var b = nl() && nl().q('[data-copy=fixes]'), self = this; if (!b) return; b.click(); setTimeout(function () { self.textContent = b.textContent.trim() || 'Copied'; setTimeout(function () { self.textContent = 'Copy fixes'; }, 1500); }, 150); });
  window.addEventListener('resize', place); window.addEventListener('orientationchange', function () { setTimeout(place, 200); });
  ['nav-pre', 'nav-nav', 'nav-fuel', 'nav-new', 'nav-in'].forEach(function (id) { var b = document.getElementById(id); if (b) b.addEventListener('click', function () { setOpen(false); setTimeout(place, 50); }); });
  try { var s = JSON.parse(localStorage.getItem(KEYP) || 'null'); if (s) { put(s.l ? 14 : innerWidth - 70, s.t * innerHeight); } } catch (e) { }
  sync(); place(); wake();
})();
