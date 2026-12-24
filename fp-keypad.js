/* On-screen number pad shared by every numeric entry box (iPadOS ignores inputmode for a pure number pad).
   A box opts in with data-kp="int | dec | neg | fuel" and is readonly + inputmode="none":
     int   digits only, up to maxlength (default 4)
     dec   digits and one decimal point
     neg   decimal, plus a +/- key
     fuel  digits with the decimal auto-inserted before the last one (194 -> 19.4)
   FPKeypad.create({ root, scroller, css }) works in the page or inside a shadow root.
   The pad writes the value and fires input on every key and change when the box is left, so existing handlers run as before. */
(function () {
  'use strict';
  var SEL = '[data-kp]';
  var CSS = '.kpd{position:fixed;z-index:10050;left:0;right:0;bottom:0;background:var(--kp-bg,#111720);border-top:1px solid var(--kp-line,#2a3f5c);padding:8px 10px max(10px,env(safe-area-inset-bottom))}' +
    '.kpd[hidden]{display:none}' +
    '.kpd .kph{font:11px var(--kp-mono,monospace);letter-spacing:.06em;color:var(--kp-dim,#6b7f96);text-align:center;margin:0 0 6px;min-height:14px;text-transform:uppercase}' +
    '.kpd .kpg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
    '.kpd .kk{min-height:56px;border-radius:12px;border:1px solid var(--kp-line,#2a3f5c);background:var(--kp-key,#0b0f14);color:var(--kp-text,#cdd8e8);font:600 24px var(--kp-mono,monospace);touch-action:manipulation;-webkit-tap-highlight-color:transparent;padding:0}' +
    '.kpd .kk:active{background:var(--kp-acc,#2b9bf0);color:#04121f}' +
    '.kpd .kk.fn{font:600 16px var(--kp-ui,sans-serif);color:var(--kp-acc,#2b9bf0)}' +
    '.kpd .kk.done{grid-column:1/-1;min-height:48px;font:600 16px var(--kp-ui,sans-serif);background:var(--kp-acc,#2b9bf0);color:#04121f;border-color:var(--kp-acc,#2b9bf0)}' +
    '.kpd .kk[hidden]{display:none}' +
    '.kpd[data-m=dec] .kk.done,.kpd[data-m=neg] .kk.done{grid-column:auto}' +
    '.kpd[data-m=dec] .kk.sg{display:none}.kpd[data-m=dec] .kk.done{grid-column:2/-1}' +
    '@media (min-width:1040px){.kpd{left:auto;right:16px;bottom:16px;width:320px;border:1px solid var(--kp-line,#2a3f5c);border-radius:16px}}' +
    '[data-kp]{caret-color:transparent}' +
    '[data-kp].kpsel{border-color:var(--kp-acc,#2b9bf0)!important;box-shadow:0 0 0 2.5px var(--kp-acc,#2b9bf0)!important;outline:none!important}';

  function create(o) {
    var root = o.root, doc = root.ownerDocument || root, scroller = o.scroller || null;
    var inShadow = !!root.host;
    var cont = inShadow ? root : doc.body;
    // Inside a shadow root the pad is still built in the page body, outside the app's scrolling area: iOS Safari clips and mis-orders a fixed element that sits inside a scroller, which hid the bottom row and Done.
    var padHost = doc.body, styleHost = inShadow ? (doc.head || doc.body) : doc.body;
    var q = function (s) { return root.querySelectorAll ? root.querySelectorAll(s) : doc.querySelectorAll(s); };
    var kp = { el: null, raw: '', fresh: false, was: '' };
    if (o.css !== false && !doc.getElementById('kpd-css')) { var st = doc.createElement('style'); st.id = 'kpd-css'; st.textContent = CSS; styleHost.appendChild(st); }
    var pad = doc.createElement('div'); pad.className = 'kpd'; if (!inShadow) pad.id = 'kpd'; pad.hidden = true; pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Number pad');
    pad.innerHTML = '<div class="kph"></div><div class="kpg">' +
      ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(function (d) { return '<button type="button" class="kk" data-kd="' + d + '">' + d + '</button>'; }).join('') +
      '<button type="button" class="kk fn nx" data-kx="next">Next</button><button type="button" class="kk" data-kd="0">0</button><button type="button" class="kk fn" data-kx="del" aria-label="Delete">\u232b</button>' +
      '<button type="button" class="kk fn dt" data-kx="dot" hidden>.</button><button type="button" class="kk fn sg" data-kx="neg" hidden>+/\u2212</button>' +
      '<button type="button" class="kk done" data-kx="done">Done</button></div>';
    padHost.appendChild(pad);
    // colours come from the app's own theme variables (read at open time so a theme change is followed)
    var THEME = { '--kp-bg': '--panel', '--kp-line': '--line', '--kp-dim': '--muted', '--kp-key': '--panel2', '--kp-text': '--text', '--kp-acc': '--accent', '--kp-mono': '--sans', '--kp-ui': '--sans' };
    function theme(el) {
      if (!inShadow) return;
      var cs = getComputedStyle(el);
      Object.keys(THEME).forEach(function (k) { var v = cs.getPropertyValue(THEME[k]).trim(); if (v) pad.style.setProperty(k, v); });
    }
    var lab = pad.querySelector('.kph');
    var mode = function (el) { return el.getAttribute('data-kp') || 'int'; };
    function maxLen(el) { var k = parseInt(el.getAttribute('data-kpmax'), 10); if (k > 0) return k; var m = parseInt(el.getAttribute('maxlength'), 10); return m > 0 ? m : (mode(el) === 'int' || mode(el) === 'fuel' ? 4 : 8); }
    function fmt(el, raw) {
      if (mode(el) !== 'fuel') return raw;
      if (!raw) return '';
      return raw.length === 1 ? '0.' + raw : raw.slice(0, -1) + '.' + raw.slice(-1);
    }
    function show() { if (kp.el) { kp.el.value = fmt(kp.el, kp.raw); kp.el.dispatchEvent(new Event('input', { bubbles: true })); } }
    function labelOf(el) {
      var n = el.getAttribute('aria-label');
      if (!n) { var l = el.closest('label, .fld, .field, .bc, td, .rr'); var t = l && (l.querySelector(':scope > span, label, .lbl, .rn, .fl') || l.previousElementSibling); n = t && t.textContent; }
      if (!n) n = el.getAttribute('placeholder') || '';
      return String(n).replace(/\s+/g, ' ').trim().slice(0, 40);
    }
    function layout(el) {
      var m = mode(el); pad.setAttribute('data-m', m === 'neg' ? 'neg' : m === 'dec' ? 'dec' : 'int');
      var dt = pad.querySelector('.dt'), sg = pad.querySelector('.sg'), nx = pad.querySelector('.nx');
      dt.hidden = !(m === 'dec' || m === 'neg'); sg.hidden = m !== 'neg';
      // the dot takes the Next key's place in the bottom digit row; Next moves up beside it on the last row
      var kg = pad.querySelector('.kpg'), zero = pad.querySelector('[data-kd="0"]');
      if (!dt.hidden) { kg.insertBefore(dt, zero); kg.insertBefore(nx, pad.querySelector('.done')); if (!sg.hidden) kg.insertBefore(sg, pad.querySelector('.done')); }
      else { kg.insertBefore(nx, zero); }
    }
    function open(el) {
      if (kp.el && kp.el !== el) commit();
      kp.el = el; kp.fresh = true; kp.was = el.value;
      var m = mode(el); kp.raw = m === 'fuel' ? String(el.value || '').replace(/\D/g, '') : String(el.value || '');
      q('.kpsel').forEach(function (x) { x.classList.remove('kpsel'); }); el.classList.add('kpsel');
      lab.textContent = labelOf(el); layout(el); theme(el); pad.hidden = false;
      var h = pad.offsetHeight + 24;
      if (scroller) scroller.style.paddingBottom = h + 'px'; else if (cont === doc.body) doc.body.style.paddingBottom = h + 'px';
      setTimeout(function () { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 30);
    }
    function commit() {
      var el = kp.el; if (!el) return;
      el.classList.remove('kpsel');
      if (kp.was !== el.value) el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function close() {
      commit(); var el = kp.el; kp.el = null; pad.hidden = true;
      if (scroller) scroller.style.paddingBottom = ''; else if (cont === doc.body) doc.body.style.paddingBottom = '';
      if (el) try { el.blur(); } catch (e) {}
    }
    function next() {
      var cur = kp.el, all = Array.prototype.filter.call(q(SEL), function (x) { return x.offsetParent !== null && !x.disabled; });
      var i = all.indexOf(cur); commit();
      var nx = i >= 0 ? all[i + 1] : null;
      if (!nx) { close(); return; }
      kp.el = null; nx.focus({ preventScroll: true }); open(nx);
    }
    root.addEventListener('focusin', function (e) { var t = e.target; if (t.matches && t.matches(SEL) && kp.el !== t && !t.matches('.card:not(.pie) [data-pi]')) open(t); });
    root.addEventListener('click', function (e) { var t = e.target; if (t.matches && t.matches(SEL) && kp.el === t) kp.fresh = true; });
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pad.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !kp.el) return;
      var m = mode(kp.el), mx = maxLen(kp.el);
      if (b.dataset.kd != null) {
        if (kp.fresh) { kp.raw = ''; kp.fresh = false; }
        if (kp.raw.length < mx) kp.raw += b.dataset.kd;
        show();
      } else if (b.dataset.kx === 'dot') {
        if (kp.fresh) { kp.raw = ''; kp.fresh = false; }
        if (kp.raw.indexOf('.') < 0) kp.raw += kp.raw === '' || kp.raw === '-' ? '0.' : '.';
        show();
      } else if (b.dataset.kx === 'neg') {
        if (kp.fresh) { kp.raw = kp.raw || ''; kp.fresh = false; }
        kp.raw = kp.raw.charAt(0) === '-' ? kp.raw.slice(1) : '-' + kp.raw; show();
      } else if (b.dataset.kx === 'del') { kp.fresh = false; kp.raw = kp.raw.slice(0, -1); show(); }
      else if (b.dataset.kx === 'next') next();
      else if (b.dataset.kx === 'done') close();
    });
    doc.addEventListener('pointerdown', function (e) {
      if (!kp.el) return;
      var p = e.composedPath ? e.composedPath() : [];
      for (var i = 0; i < p.length; i++) { var n = p[i]; if (n === pad || (n.matches && n.matches(SEL))) return; }
      close();
    }, true);
    return { close: close, open: open, pad: pad };
  }
  window.FPKeypad = { create: create, SEL: SEL };
})();
