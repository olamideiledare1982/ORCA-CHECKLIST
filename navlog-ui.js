/* Digital Nav Log, built into the app. Runs in its own shadow root so its styles never touch the app. */
(function () {
'use strict';
var CSS_LINK = '<link rel="stylesheet" href="navlog.css">';
var HTML = "<div id=\"top\" class=\"hide\">\n  <div class=\"bar\">\n    <span class=\"brand\">Nav Log</span>\n    <span class=\"zulu\" id=\"zulu\">----Z</span>\n    <div class=\"flt\" id=\"fltInfo\"></div>\n    <span id=\"chkPill\" class=\"chk-pill\"></span>\n    <button class=\"btn\" id=\"btnView\" hidden>OFP</button>\n    <button class=\"btn\" id=\"btnTheme\" title=\"Day / night\">&#9728;</button>\n    <button class=\"btn\" id=\"btnIdx\" title=\"Index\" aria-label=\"Index of all pages\">&#9776;</button>\n    <span class=\"sdot wait\" id=\"navDot\" title=\"Status\"></span>\n  </div>\n  <nav class=\"tabs\" id=\"tabs\"></nav>\n</div>\n<main id=\"main\">\n  <div id=\"empty\">\n    <h1>Digital Nav Log</h1>\n    <div class=\"drop\" id=\"drop\">\n      <div class=\"ic\">\u2708\ufe0e</div>\n      <p style=\"color:var(--text);font-weight:600;margin:6px 0\">No flight plan loaded</p>\n      <p>Go to Preflight and tap Load OFP.</p>\n    </div>\n    <div id=\"emptyErr\"></div>\n    <div class=\"recent\" id=\"recent\"></div>\n  </div>\n  <div id=\"view\" class=\"hide\"></div>\n</main>\n<input type=\"file\" id=\"file\" accept=\"application/pdf,.pdf\" class=\"hide\">\n<div id=\"busy\" class=\"hide\"><div id=\"busyMsg\">Reading\u2026</div></div>"
var api = {};
var mounted = false;
api.mount = function (host) {
  if (mounted) return; mounted = true;
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = CSS_LINK + '<div class="nl">' + HTML + '</div>';
'use strict';

/* ======================= utilities ======================= */
var $ = function (s, r) { return (r || root).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var store = {
  get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};
var pdfdb = {
  open: function () { return new Promise(function (res, rej) { try { var r = indexedDB.open('navlog-pdf', 1); r.onupgradeneeded = function () { r.result.createObjectStore('pdf'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); },
  tx: function (mode, fn) { return pdfdb.open().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('pdf', mode), st = t.objectStore('pdf'), out = fn(st); t.oncomplete = function () { db.close(); res(out && out.result); }; t.onerror = t.onabort = function () { db.close(); rej(t.error); }; }); }); },
  put: function (k, v) { return pdfdb.tx('readwrite', function (st) { return st.put(v, k); }); },
  get: function (k) { return pdfdb.tx('readonly', function (st) { return st.get(k); }); },
  del: function (k) { return pdfdb.tx('readwrite', function (st) { return st.delete(k); }); },
  clear: function () { return pdfdb.tx('readwrite', function (st) { return st.clear(); }); }
};
var C = window.NavLogCalc, pad = C.pad;
var fmtZ = C.fmtZ;
var fmtHM = C.fmtHM, parseHHMM = C.parseHHMM;
function nowMin() { var d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
function nowZ() { var m = nowMin(); return pad(Math.floor(m / 60)) + pad(m % 60); }
function sgn(n) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n); }
function fmtN(n) { return n == null ? '' : String(n); }
var fk = C.fk;
var sgnk = C.sgnk, fuelIn = C.fuelIn;
function thou(n) { return fk(n); }   // fuel shown FMS-style: k lb, one decimal
function satTxt(s) { if (!s || s === '---') return ''; return (s[0] === 'M' ? '−' : '+') + s.slice(1); }
function flNum(fl) { var m = /^F(\d{3})$/.exec(fl || ''); return m ? parseInt(m[1], 10) : null; }
function copyText(t, btn) {
  function done() { if (btn) { var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = o; }, 1200); } }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
  function fallback() {
    var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = 0;
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); done();
  }
}

/* ======================= state ======================= */
var F = null;            // parsed flight
var ST = null;           // user entries for this flight
var KEY = null;
var TAB = 'nav';
var W = [];              // main-log waypoints
var wpIndex = {};        // event index -> waypoint index

function newState() { return { off: '', pass: {}, eta: {}, note: {}, chk: {}, txt: {}, hidePseudo: false, hidePassed: false, detail: false, logCol: false, colv3: 1 }; }
function saveState() { if (KEY) store.set('navlog:s:' + KEY, ST); }
function flightKey(f) { var h = f.header; return [h.flightKey, h.dateLocal, h.tail, 'R' + h.release].join('|'); }

function setFlight(parsed, persist) {
  store.del('navlog:blank');
  F = parsed; KEY = flightKey(F);
  ST = Object.assign(newState(), store.get('navlog:s:' + KEY) || {});
  if (!ST.colv3) { ST.logCol = false; ST.colv3 = 1; }   // the full waypoint list is the default view; collapsing it shows the position report
  if (!ST.off) ST.off = F.header.offZ;
  W = []; wpIndex = {};
  F.navlogs.forEach(function (log) {
    log.events.forEach(function (e, i) { e._id = log._n + ':' + i; });
  });
  updView();
  F.navlogs[0].events.forEach(function (e, i) { if (e.type === 'wp') { wpIndex[i] = W.length; e._w = W.length; W.push(e); } });
  if (persist) {
    var rec = store.get('navlog:recent') || [];
    rec = rec.filter(function (r) { return r.key !== KEY; });
    rec.unshift({ key: KEY, title: F.header.callsign + '  ' + F.header.dep.icao + '→' + F.header.arr.icao, date: F.header.dateLocal, saved: Date.now(), type: F.header.type, tail: F.header.tail });
    rec.slice(5).forEach(function (r) { store.del('navlog:f:' + r.key); store.del('navlog:s:' + r.key); pdfdb.del(r.key).catch(function () {}); });
    rec = rec.slice(0, 5);
    store.set('navlog:f:' + KEY, F); store.set('navlog:recent', rec);
    saveState();
    try {
      var okc = F.checks.filter(function (c) { return c.ok; }).length;
      renderPre();
      window.dispatchEvent(new CustomEvent('navlogloaded', { detail: { h: F.header, fms: { weights: F.fms && F.fms.weights, cruiseFL: F.fms && F.fms.cruiseFL, isaDev: F.fms && F.fms.isaDev }, routing: { dist: F.routing && F.routing.dist, ci: F.routing && F.routing.ci, perf: F.routing && F.routing.perf }, checks: [okc, F.checks.length], etops: F.etopsAnalysis || null, ladder: F.ladder || [], ladderIntermediate: F.ladderIntermediate || [], lastFuel: W.length ? W[W.length - 1].fuel : null, redispatch: !!F.redispatch } }));
    } catch (e) {}
  }
  computeSuspects();
  showApp();
}

/* ======================= timing maths ======================= */
function offMin() { return C.offMin(ST, F.header.offZ); }
function planAbs(i) { return C.planAbs(W, ST, F.header.offZ, i); }
function ataAbs(i) { return C.ataAbs(W, ST, F.header.offZ, i); }
function lastTimed() { for (var i = W.length - 1; i >= 0; i--) if (ataAbs(i) != null) return i; return -1; }
function lastFueled() { for (var i = W.length - 1; i >= 0; i--) { var p = ST.pass[i]; if (p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel)) return i; } return -1; }
function mflCalc() { return C.mflCalc(W, ST, F.header.offZ); }
function estAbs(i) { return mflCalc().est[i]; }
/* One line under the Departure card: the fix after it, so the first leg is visible without scrolling */
function thenLine(nx) {
  if (nx !== 0) return '';
  for (var j = 1; j < W.length; j++) if (!W[j].pseudo) return '<div class="nxn">then <b>' + esc(W[j].ident) + '</b>' + (W[j].airway ? ' <span>' + esc(W[j].airway) + '</span>' : '') + '</div>';
  return '';
}
function nextIdx() { for (var i = 0; i < W.length; i++) if (!ST.pass[i] && !W[i].pseudo) return i; return -1; }
function firstOpenIdx() { for (var i = 0; i < W.length; i++) if (!ST.pass[i] && !W[i].pseudo) return i; return -1; }

/* ======================= rendering: shell ======================= */
var TABS = [], SUBPG = ['alt', 'notes'];
function buildTabs() {
  TABS = [['nav', 'Nav Log'], ['fuel', 'Fuel'], ['route', 'Route']];
  if (F.etopsAnalysis || F.navlogs[0].events.some(function (e) { return e.type === 'etops' || e.type === 'cp'; })) TABS.push(['etops', 'ETOPS']);
  if (window.OFPHL) TABS.push(['wx', 'Wx & NOTAMs']);
}
function renderTop() {
  var h = F.header;
  $('#fltInfo').innerHTML =
    '<b>' + esc(h.callsign) + '</b><span class="rt">' + esc(h.dep.icao) + ' → ' + esc(h.arr.icao) + '</span>' +
    '<span class="sub">' + esc(h.type) + ' · ' + esc(h.tail) + '<span class="x"> · ' + esc(h.dateLocal) + ' · REL ' + esc(h.release) + '</span></span>';
  var pk = parseInfo(), pill = $('#chkPill');
  pill.className = 'chk-pill ' + (pk.lvl === 'ok' ? 'ok' : 'bad');
  pill.textContent = pk.lvl === 'ok' ? '\u2713' : '\u26a0 ' + pk.passed + '/' + pk.total;
  pill.title = 'Parse check ' + pk.passed + '/' + pk.total + (pk.unread.length ? ' \u00b7 ' + pk.unread.length + ' not read' : '') + ' \u00b7 tap to open';
  buildTabs();
  $('#tabs').innerHTML = TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (t[0] === TAB ? 'on' : '') + '">' + t[1] + '</button>'; }).join('');
  requestAnimationFrame(function () { host.style.setProperty('--hdrh', $('#top').offsetHeight + 'px'); });
}
function showApp() {
  $('#empty').classList.add('hide'); $('#view').classList.remove('hide'); $('#top').classList.remove('hide');
  if (!TABS.length || (SUBPG.indexOf(TAB) < 0 && !TABS.some(function (t) { return t[0] === TAB; }))) TAB = 'nav';
  document.body.classList.add('navflt');
  renderTop(); renderTab(); host.scrollTo(0, 0);
}
function showEmpty(err) {
  document.body.classList.remove('navflt');
  try { renderPre(); } catch (e1) {}
  try { var vb = $('#btnView'); if (vb) vb.hidden = true; } catch (e0) {}
  $('#top').classList.add('hide'); $('#view').classList.add('hide'); $('#empty').classList.remove('hide');
  $('#emptyErr').innerHTML = err ? '<div class="err"><b>Couldn’t read that file.</b><br>' + esc(err) + '</div>' : '';
  var rec = store.get('navlog:recent') || [];
  $('#recent').innerHTML = rec.length ? '<h3>Recent flights on this device</h3>' + rec.map(function (r) {
    return '<button data-recent="' + esc(r.key) + '"><span><span class="t">' + esc(r.title) + '</span> <span class="d">' + esc(r.type) + ' ' + esc(r.tail) + '</span></span><span class="d">' + esc(r.date) + '</span></button>';
  }).join('') + '<div style="margin-top:10px"><button class="btn" id="clearRecent">Clear recent flights</button></div>' : '';
}
function renderTab() {
  var v = $('#view');
  var fn = { nav: renderNav, fuel: renderFuel, route: renderRouteAll, chart: renderChart, etops: renderEtops, wx: renderWx, alt: renderAlt, notes: renderNotes }[TAB];
  v.innerHTML = '';
  fn(v);
  if (SUBPG.indexOf(TAB) >= 0) v.insertAdjacentHTML('afterbegin', '<div class="subbar"><button class="btn" data-tab="' + (TAB === 'alt' ? 'nav' : 'route') + '">\u2039 ' + (TAB === 'alt' ? 'Nav Log' : 'Route') + '</button></div>');
  $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === TAB); });
  if (TAB === 'nav') refreshDynamic();
}

/* ======================= NAV LOG ======================= */
function hdrRow() {
  return '<div class="hdr"><div class="c-chk"></div><div class="c-awy">AWY</div><div class="c-name">Waypoint<small>coordinates · name</small></div>' +
    '<div class="c-dist">Dist<small>remain</small></div><div class="c-et">ET<small>zone min</small></div>' +
    '<div class="c-eta">Est Z<small>(plan)</small></div><div class="c-ata">ATA Z</div><div class="c-fl">FL<small>MOR</small></div><div class="c-mach">Mach</div>' +
    '<div class="c-gs">GS<small>TAS</small></div><div class="c-fuel">Fuel plan<small>burn · k lb</small></div><div class="c-act">Fuel act<small>k lb · Δ plan</small></div></div>';
}
/* Parse check summary, used by the Preflight "Parse check" tile and the Nav Log check pill.
   Verdict: red = the plan did not parse; amber = a check failed, did not run, or a header value was not read; green = all eight checks ran and passed. */
var PCK_NAMES = ['Waypoints parsed', 'Every waypoint has position / ET / fuel', 'Fuel at departure = PLAN T/O', 'Fuel at destination = REMF', 'Route distance matches', 'Leg distances add up', 'Fuel burn is continuous', 'Final ET = planned time en route'];
var PCK_SHORT = { 'Every waypoint has position / ET / fuel': 'Every fix has position / ET / fuel', 'Final ET = planned time en route': 'Final ET = time en route' };
var PSEEN = {}, FMOPEN = '';
function parseInfo() {
  var f = F, h = f.header || {}, ck = f.checks || [], have = {}, wps = ((f.navlogs && f.navlogs[0] && f.navlogs[0].events) || []).filter(function (e) { return e.type === 'wp'; });
  ck.forEach(function (c) { have[c.name] = c; });
  var passed = ck.filter(function (c) { return c.ok; }).length, failed = ck.filter(function (c) { return !c.ok; });
  var notRun = PCK_NAMES.filter(function (n) { return !have[n]; });
  var unread = [];
  function need(v, label) { if (v == null || v === '' || v === '---') unread.push(label); }
  need(h.flightKey || h.callsign, 'flight number'); need(h.dateLocal, 'date'); need(h.dep && h.dep.icao, 'departure airport'); need(h.arr && h.arr.icao, 'arrival airport');
  need(h.tail, 'tail number'); need(h.type, 'aircraft type'); need(h.ete, 'time en route');
  need(f.fuel && f.fuel.planTO && f.fuel.planTO.fuel, 'PLAN T/O fuel'); need(f.fuel && f.fuel.remf && f.fuel.remf.fuel, 'REMF'); need(f.routing && f.routing.dist, 'route distance');
  if (h.sys && h.sys.etopsMinutes && !f.etopsAnalysis) unread.push('ETOPS analysis page');
  try { computeSuspects(); } catch (e) {}
  var flagged = Object.keys(SUSP).map(Number).sort(function (x, y) { return x - y; });
  var hard = wps.length < 2 || (have['Waypoints parsed'] && !have['Waypoints parsed'].ok);
  var lvl = hard ? 'rd' : (failed.length || notRun.length || unread.length) ? 'am' : 'ok';
  return { ck: ck, passed: passed, total: PCK_NAMES.length, failed: failed, notRun: notRun, unread: unread, flagged: flagged, hard: hard, lvl: lvl, nwp: wps.length, have: have };
}
var SUSP = {};
function computeSuspects() {
  SUSP = {};
  var bad = {};
  (F.checks || []).forEach(function (c) { if (!c.ok) bad[c.name] = true; });
  if (!bad['Every waypoint has position / ET / fuel'] && !bad['Leg distances add up'] && !bad['Fuel burn is continuous']) return;
  function add(i, t) { (SUSP[i] = SUSP[i] || []).push(t); }
  for (var i = 0; i < W.length; i++) {
    var w = W[i], p = i ? W[i - 1] : null;
    if (bad['Every waypoint has position / ET / fuel'] && (w.fuel == null || w.etMin == null || w.lat == null)) add(i, 'Some values for this fix could not be read. Check it against the PDF.');
    if (!p) continue;
    if (bad['Leg distances add up'] && w.zoneDist != null && p.remDist != null && w.remDist != null && Math.abs(w.zoneDist - (p.remDist - w.remDist)) > 2)
      add(i, 'Leg distance does not tie: printed ' + w.zoneDist + ' NM, but remaining distance drops ' + (p.remDist - w.remDist) + ' NM.');
    if (bad['Fuel burn is continuous'] && w.fuel != null && p.fuel != null && w.zbo != null && Math.abs(p.fuel - w.zbo - w.fuel) > 2)
      add(i, 'Fuel does not tie: previous fix ' + fmtN(p.fuel) + ' minus burn ' + fmtN(w.zbo) + ' is ' + fmtN(p.fuel - w.zbo) + ', printed ' + fmtN(w.fuel) + '. The error may be here or at the previous fix.');
  }
}
function wpRow(w, ro) {
  var i = w._w;
  function dd(x) { return x === '---' ? '' : x; }
  var flv = flNum(w.fl);
  var phase = w.fl === 'CLB' ? '<span class="phase clb">CLB</span>' : w.fl === 'DSC' ? '<span class="phase dsc">DSC</span>' : (flv != null ? '<span class="big">' + flv + '</span>' : '<span class="sm">–</span>');
  var nameTxt = w.pseudo ? esc(w.ident) : esc(w.ident);
  var desc = (w.desc && w.desc !== w.ident) ? w.desc : '';
  var sat = satTxt(w.sat);
  var gsTas = w.gs != null ? '<div class="big">' + w.gs + '</div><div class="sm">' + w.tas + '</div>' : '<div class="sm">–</div>';
  var mach = w.mach != null ? '.' + pad(Math.round(w.mach * 1000), 3) : '';
  var wind = w.wind && w.wind !== '---/---' ? w.wind : '';
  var h = '<div class="wp' + (w.pseudo ? ' pseudo' : '') + '" id="w' + i + '" data-w="' + i + '">' +
    '<div class="c-chk">' + (ro ? '' : '<button class="passbtn" data-pass="' + i + '" aria-label="Mark passed">✓</button>') + '</div>' +
    '<div class="c-awy awy">' + esc(w.airway) + '</div>' +
    '<div class="c-name"><div class="rn">' + nameTxt + (w.extra ? '<span class="ex">' + esc(w.extra) + '</span>' : '') + '</div>' +
      (SUSP[i] ? '<div class="susp">⚠ ' + SUSP[i].map(esc).join(' ⚠ ') + '</div>' : '') +
      '<div class="pos">' + esc(w.latStr.replace(/^([NS])(\d{2})/, '$1$2°')) + ' ' + esc(w.lonStr.replace(/^([EW])(\d{3})/, '$1$2°')) + (desc ? ' · ' + esc(desc) : '') + '</div></div>' +
    '<div class="c-dist"><span class="lab">Dist / Rem</span><div class="big">' + fmtN(w.zoneDist) + '</div><div class="sm">' + fmtN(w.remDist) + '</div></div>' +
    '<div class="c-et"><span class="lab">ET</span><div class="big">' + esc(w.et) + '</div><div class="sm">' + (w.zoneMin ? fmtN(w.zoneMin) + 'm' : '') + '</div></div>' +
    '<div class="c-eta eta">' + (ro ? '' : '<span class="lab">Est Z</span><div class="big" data-eta></div><div class="sm" data-plan></div>') + '</div>' +
    '<div class="c-ata">' + (ro ? '' : '<span class="lab">ATA Z</span><input type="text" class="t4" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" placeholder="----" data-ata="' + i + '"><div class="delta" data-dt></div>') + '</div>' +
    '<div class="c-fl"><span class="lab">FL</span>' + phase + '<div class="sm">' + esc(dd(w.mor)) + '</div></div>' +
    '<div class="c-mach"><div class="big">' + mach + '</div></div>' +
    '<div class="c-gs"><span class="lab">GS / TAS</span>' + gsTas + '</div>' +
    '<div class="c-fuel"><span class="lab">Fuel / Burn</span><div class="big">' + fk(w.fuel) + '</div><div class="sm">' + (w.zbo ? '−' + fk(w.zbo) : '') + '</div></div>' +
    '<div class="c-act">' + (ro ? '' : '<span class="lab">Fuel actual</span><div class="actwrap"><input type="text" class="t4" inputmode="none" readonly data-kp="fuel" maxlength="6" placeholder="---" data-fuel="' + i + '"><div class="delta" data-df></div></div>') + '</div>' +
    (ro ? '' : '<button class="notebtn" data-note="' + i + '" title="Note">✎</button>') +
    '</div>';
  return h;
}
function evRow(e, ro) {
  var id = e._id;
  if (e.type === 'fir') {
    return '<div class="ev fir"><span class="ic">◇</span><span>ENTERING FIR <b>' + esc(e.icao) + '</b> ' + esc(e.name) + ' <span style="color:var(--muted)">(' + esc(e.region) + ')</span></span>' +
      (ro ? '' : '<input type="text" placeholder="---" data-txt="' + id + '" value="' + esc((ST.txt || {})[id] || '') + '">') + '</div>';
  }
  if (e.type === 'etops') {
    return '<div class="ev etops"><span class="ic">▲</span><span class="tag" style="color:var(--good)">ETOPS ' + esc(e.kind) + '</span><b class="mono">' + esc(e.apt) + '</b>' +
      '<span class="mono">ET ' + esc(e.et) + ' · ' + e.distRem + ' NM to go · ' + esc(e.latStr) + ' ' + esc(e.lonStr) + ' · fuel ' + fk(e.fuel) + '</span></div>';
  }
  if (e.type === 'cp') {
    var alts = e.alts.map(function (a) { return esc(a.apt) + ' ' + a.dist + ' NM'; }).join(' / ');
    return '<div class="ev cp"><span class="ic">◆</span><span class="tag" style="color:var(--warn)">CP-' + e.n + '</span><b class="mono">' + alts + '</b>' +
      '<span class="mono">ET ' + esc(e.et) + ' · ' + esc(e.latStr) + ' ' + esc(e.lonStr) + ' · fuel rem ' + fk(e.fuelRem) + ' / req ' + fk(e.fuelReq) + '</span></div>';
  }
  if (e.type === 'check') {
    return '<div class="ev check"><label><input type="checkbox" data-chk="' + id + '"' + (ST.chk[id] ? ' checked' : '') + (ro ? ' disabled' : '') + '><span>' + esc(e.text) + '</span></label></div>';
  }
  if (e.type === 'class2') {
    var items = e.items.map(function (it, k) {
      var cid = id + '.' + k;
      var hf = /^HF FREQ PRI_*\s+SEC_*$/.test(it);
      if (hf) return '<div class="hf"><span>HF FREQ</span><span>PRI</span><input type="text" data-txt="' + cid + 'p" value="' + esc((ST.txt || {})[cid + 'p'] || '') + '"><span>SEC</span><input type="text" data-txt="' + cid + 's" value="' + esc((ST.txt || {})[cid + 's'] || '') + '"></div>';
      return '<label class="' + (ST.chk[cid] ? 'done' : '') + '"><input type="checkbox" data-chk="' + cid + '"' + (ST.chk[cid] ? ' checked' : '') + '><span>' + esc(it) + '</span></label>';
    }).join('');
    return '<div class="c2 ' + e.kind + '"><h4>' + esc(e.title) + '</h4><div class="cl">' + items + '</div></div>';
  }
  return '<div class="ev check"><span class="ic">•</span><span>' + esc(e.text) + '</span></div>';
}
function renderLog(log, ro) {
  var h = '<div class="navwrap">' + hdrRow();
  log.events.forEach(function (e) {
    if (e.type === 'wp') h += wpRow(e, ro);
    else h += evRow(e, ro);
  });
  return h + '</div>';
}
var cardKey = '';
function mfHead() {
  return '<div class="mg mh"><span></span><span>WPT</span><span>MC</span><span>DIST</span><span style="text-align:center">ETA</span><span style="text-align:center">TIME</span><span style="text-align:center">ATA</span><span>FUEL</span></div>';
}
function mflHeader() {
  var h = F.header, rt = (F.atc && F.atc.route) || '';
  return '<div class="mfh"><div class="t">MASTER FLIGHT LOG</div>' +
    '<div class="r"><span>' + esc(h.flightKey) + '</span><span>' + esc(h.dateLocal) + '</span><span>' + esc(h.dep.icao) + '/' + esc(h.dep.iata) + '</span></div>' +
    '<div class="r c"><span>OUT ' + esc(h.outZ) + 'Z</span><span>OFF ' + esc(h.offZ) + 'Z</span></div>' +
    '<div class="r"><span>' + esc(h.tail) + '/' + esc(h.nose) + '</span><span>' + esc(h.type) + '</span><span>' + esc(h.arr.icao) + '/' + esc(h.arr.iata) + '</span></div>' +
    '<div class="r c"><span>ON ' + esc(h.onZ) + 'Z</span><span>IN ' + esc(h.inZ) + 'Z</span></div>' +
    '<div style="margin-top:6px">RLS: ' + esc(h.release) + '</div>' +
    (rt ? '<details><summary>Route as filed (tap to expand)</summary><div class="rte">' + esc(rt) + '</div></details>' : '') +
    (F.routing && F.routing.dist != null ? '<div>DIST: ' + F.routing.dist + 'NM</div>' : '') + '</div>';
}
function fixDetail(w) {
  var q = [];
  function cell(l, v) { if (v) q.push('<div><span>' + l + '</span>' + esc(v) + '</div>'); }
  cell('WIND', w.wind && w.wind !== '---/---' ? w.wind : '');
  var s = satTxt(w.sat || ''); cell('SAT', s ? s + '\u00b0' : '');
  cell('TROP', w.trop && w.trop !== '---' ? w.trop.replace(/^F/, 'FL') : '');
  cell('TC/TH', w.tc && w.tc !== '---' ? w.tc + '/' + (w.th && w.th !== '---' ? w.th : '\u2013') : '');
  return q.length ? '<div class="fdt">' + q.join('') + '</div>' : '';
}
function mflRow(w, card) {
  var i = w._w, pos = esc((w.latStr || '') + ' ' + (w.lonStr || ''));
  var circ = card ? '<button class="mcb" data-passcard="1" aria-label="Pass"><span class="mo">✓</span></button>'
    : '<button class="mcb" data-pass="' + i + '" aria-label="Mark passed"><span class="mo">✓</span></button>';
  var tap = card ? '' : ' data-tap="' + i + '"';
  var ata = card ? '<input type="text" class="bx at" id="sAta" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" placeholder="----" aria-label="ATA Z">'
    : '<input type="text" class="bx at" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" placeholder="----" data-ata="' + i + '" aria-label="ATA Z">';
  var fob = card ? '<input type="text" class="bx" id="sFob" inputmode="none" readonly data-kp="fuel" maxlength="6" placeholder="FOB" aria-label="FOB k lb">'
    : '<input type="text" class="bx" inputmode="none" readonly data-kp="fuel" maxlength="6" placeholder="FOB" data-fuel="' + i + '" aria-label="FOB k lb">';
  var wx = '';
  if (!card) {
    var q = function (x) { return x == null || x === '---' ? '' : esc(x); };
    var flv2 = flNum(w.fl), fl2 = w.fl === 'CLB' ? 'CLB' : w.fl === 'DSC' ? 'DSC' : (flv2 != null ? flv2 : '');
    wx = '<div class="wx"><span class="x awy">' + q(w.airway) + '</span><span class="x et">' + q(w.et) + '</span><span class="x fl">' + fl2 + '</span><span class="x mach">' + (w.mach != null ? '.' + pad(Math.round(w.mach * 1000), 3) : '') + '</span>' +
      '<span class="x gs">' + (w.gs != null ? w.gs + '<small>/' + w.tas + '</small>' : '') + '</span><span class="x mh">' + q(w.mh) + '</span><span class="x rem">' + fmtN(w.remDist) + '</span><span class="x mor">' + q(w.mor) + '</span>' +
      '<span class="x sat">' + esc(satTxt(w.sat || '')) + '</span><span class="x wnd">' + q(w.wind && w.wind !== '---/---' ? w.wind : '') + '</span></div>';
  }
  return '<div class="sr"><div class="sa">' + circ + '<span class="nm2"' + tap + '>' + esc(w.ident) + '</span><span class="mc2"' + tap + '>' + esc(w.mc) + '</span><span class="di2"' + tap + '>' + fmtN(w.zoneDist) + '</span><div class="fu2" data-fcell></div></div>' +
    '<div class="sb"><div class="bc"><label>EST Z</label><input type="text" class="bx cal" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" data-eta="' + i + '" aria-label="EST Z"><span class="tm2">' + (w.zoneMin ? fmtN(w.zoneMin) : '') + '</span></div>' +
    '<div class="bc"><label>ATA Z</label>' + ata + '</div>' +
    '<div class="bc"><label>FOB</label>' + fob + '<span class="bn">' + (w.zbo ? '\u2212' + fk(w.zbo) : '') + '</span></div></div>' +
    '<div class="sc"><span class="nb">' + (card ? '' : '<button class="notebtn" data-note="' + i + '" title="Note">\u270e</button>') + '</span><span class="ll">' + pos + '</span><span class="lt" data-late></span></div>' + wx + '</div>' + (card ? fixDetail(w) : '');
}
/* T/C and T/D are advisory lines (like FIR entries): no entry boxes, not counted as fixes, never the active fix */
function advRow(w) {
  var c = w.pseudo === 'T/C', fl = w.fl != null && w.fl !== '' ? String(w.fl).replace(/^F(?=\d)/, 'FL') : '';
  return '<div class="ev adv"><span class="ic">' + (c ? '\u25b2' : '\u25bc') + '</span><span class="tag">' + (c ? 'TOP OF CLIMB' : 'TOP OF DESCENT') + '</span>' +
    '<span class="mono">' + [fl, w.et ? 'ET ' + esc(w.et) : '', w.remDist != null ? fmtN(w.remDist) + ' NM to go' : '', w.fuel != null ? 'fuel ' + fk(w.fuel) : ''].filter(Boolean).join(' \u00b7 ') + '</span></div>';
}
function mflLog(log) {
  var h = '<div class="mfl"><div class="wth"><span></span><span>ARWY</span><span>POSITION</span><span>MC<small>MH</small></span><span>DIST<small>REM</small></span><span>ET</span><span>EST</span><span>ATA</span><span>FL<small>MORA</small></span><span>MACH<small>SAT</small></span><span>GS/TAS<small>WIND</small></span><span>FUEL<small>BURN</small></span><span>ACT FOB</span><span></span></div>';
  log.events.forEach(function (e) {
    if (e.type === 'wp' && e.pseudo) h += advRow(e);
    else if (e.type === 'wp') h += '<div class="mw" id="w' + e._w + '" data-w="' + e._w + '">' + mflRow(e, false) + '</div>';
    else h += evRow(e, false);
  });
  return h + '</div>';
}
function renderNav(v) {
  var h = F.header, html = '<div class="mfw">';
  if (F.checks.some(function (c) { return !c.ok; })) {
    html += '<div class="warnbox"><b>Check this nav log against the PDF.</b> Some self-checks failed (tap “Parse” at the top for detail). Raw text is at the bottom of the Route tab.</div>';
  }
  html += '<div id="mfhd"></div>';
  html += '<div class="hfr" id="hfr"></div><div class="nxc" id="nxc"></div><div class="mfe" id="mfe"></div><div class="sumln" id="sumln"></div>';
  html += '<div class="lw' + (ST.logCol ? ' col' : '') + '" id="lw"><div class="lh" data-lcol="1"><span class="t">WAYPOINTS</span><span class="sm" id="lsm"></span><span class="ch">▾</span></div><div class="lb">';
  html += '<div class="ctl"><label>Takeoff <input type="text" class="t4" id="offIn" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" value="' + esc(ST.off) + '"> Z</label>' +
    '<button class="btn small" id="offNow">Now</button><button class="btn small" id="offPlan" title="Reset to the release time">Plan<span class="pz"> ' + esc(h.offZ) + 'Z</span></button>' +
    '<span class="tog' + (ST.hidePassed ? ' on' : '') + '" data-opt="hidePassed">Hide passed</span>' +
    '<button class="btn small" id="jumpNext">↓ Next waypoint</button>' +
    '<button class="btn small" data-copy="fixes" title="Copy the fixes, space separated: names for named points, lat/long for position points, no T/C or T/D">Copy fixes</button></div>';
  html += mflLog(F.navlogs[0]) + '</div></div>' + (F.navlogs.length > 1 ? '<div class="ctl" style="margin:10px 0 0"><button class="btn" data-tab="alt">Alternate nav log \u203a</button></div>' : '') + '</div>';
  cardKey = '';
  v.innerHTML = html;
  renderHdr();
  fillHf();
  applyFilters();
}
// HF chip (current and next station from the HF Frequencies box) and the ORCA Checklist button
function fillHf() {
  var el = $('#hfr'); if (!el) return;
  var s = window.OrcaHF ? window.OrcaHF.summary() : { now: null, next: null };
  el.innerHTML = '<button class="hfc" data-hfopen="1"><small>HF · NOW</small><b>' + esc(s.now || 'tap to set') + '</b>' + (s.next ? '<span>Next: ' + esc(s.next) + '</span>' : '') + '</button>' +
    '<button class="hfo" data-orcago="1">ORCA ↗</button>';
}
window.addEventListener('orcahf', fillHf);
function applyFilters() {
  var v = $('#view');
  v.classList.remove('hp');
  $$('.mw[data-w]', v).forEach(function (r) {
    if (r.dataset.card) return;
    var i = +r.dataset.w;
    var hide = (ST.hidePassed && ST.pass[i] && i !== lastPassedAny());
    r.classList.toggle('hide', !!hide);
  });
}
/* Open the Preflight Parse check card (from the Nav Log check pill) */
function openParseCheck() { window.dispatchEvent(new Event('navlogparseopen')); }
/* Go to one fix in the Nav Log (from the Parse check card): opens the Nav Log tab, unfolds the waypoint list and scrolls to the row */
function jumpFix(i) {
  var b = document.getElementById('nav-nav'); if (b) b.click();
  setTimeout(function () {
    if (!F || !ST) return;
    if (TAB !== 'nav') { TAB = 'nav'; renderTab(); }
    if (ST.logCol) { ST.logCol = false; saveState(); var lw = $('#lw'); if (lw) lw.classList.remove('col'); cardKey = ''; refreshDynamic(); }
    var r = $('#w' + i); if (!r) return;
    host.scrollTo({ top: r.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - ($('#top').offsetHeight + 90), behavior: 'smooth' });
    r.classList.add('pflash'); setTimeout(function () { r.classList.remove('pflash'); }, 2200);
  }, 200);
}
function lastPassedAny() { for (var i = W.length - 1; i >= 0; i--) if (ST.pass[i]) return i; return -1; }

function renderCard() {
  var el = $('#nxc'); if (!el) return;
  var nx = nextIdx(), lp = lastPassedAny(), key = nx + '|' + lp + '|' + (ST.logCol ? 'r' : 'c');
  if (key === cardKey && el.innerHTML) return;
  cardKey = key;
  renderHdr();
  var ub = lp >= 0 ? '<button class="ubtn" data-undo="1">Undo ' + esc(W[lp].ident) + '</button>' : '';
  if (nx >= 0 && ST.logCol) { el.innerHTML = reportHtml(nx, lp, ub); return; }
  if (nx >= 0) {
    var w = W[nx], tag = nx === 0 ? 'RWY ' + esc((F.fms && F.fms.tow && F.fms.tow.rwy) || '') : esc(w.airway);
    el.innerHTML = '<div class="top"><div><div class="k">' + (nx === 0 ? 'Departure' : 'Next waypoint') + '</div><div class="v">' + esc(w.ident) + ' <span style="font-size:14px;color:var(--muted)">' + tag + '</span></div><div class="s" data-nxsub></div></div>' +
      '<div class="btns"><button class="pbtn" data-passcard="1">✓ Pass</button>' + ub + '</div></div>' +
      '<div class="mw" data-w="' + nx + '" data-card="1">' + mflRow(w, true) + '</div>' + thenLine(nx);
  } else {
    el.innerHTML = '<div class="top"><div><div class="k">Status</div><div class="v mok">Arrived</div><div class="s">All waypoints passed</div></div><div class="btns">' + ub + '</div></div>';
  }
}
/* Fuel tracking for the position report. At each passed fix with a POS FUEL entry: difference = POS FUEL minus OFP planned fuel there.
   Minutes = shortfall divided by the OFP planned flow of the next leg (burn into the next fix / its minutes). An estimate: FOM 4.40.4 says tell Dispatch when fuel is short of plan by more than 15 min of endurance at a fix. */
function fuelTrack() {
  var pts = [];
  for (var i = 0; i < W.length; i++) {
    var p = ST.pass[i];
    if (!p || p.fuel === '' || p.fuel == null || isNaN(+p.fuel) || W[i].fuel == null) continue;
    pts.push({ i: i, d: +p.fuel - W[i].fuel });
  }
  if (!pts.length) return null;
  var cur = pts[pts.length - 1], mins = null;
  for (var j = cur.i + 1; j < W.length; j++) {
    var n = W[j]; if (n.pseudo) continue;
    if (n.zbo && +n.zoneMin) mins = Math.round(Math.abs(cur.d) / (n.zbo / +n.zoneMin));
    break;
  }
  var prev = pts.length > 1 ? pts[pts.length - 2].d : null;
  var tr = prev == null ? null : (cur.d - prev > 200 ? 'up' : cur.d - prev < -200 ? 'dn' : 'st');
  var lvl = cur.d >= 0 ? 'ok' : (mins != null && mins > 15 ? 'bd' : 'lo');
  return { cur: cur.d, mins: mins, tr: tr, lvl: lvl, hist: pts.slice(-4).map(function (q) { return q.d; }) };
}
function dK(d) { return (d > 0 ? '+' : d < 0 ? '\u2212' : '') + (Math.round(Math.abs(d) / 100) / 10).toFixed(1); }
/* Position report card, shown in place of the Next waypoint card when you collapse the waypoint list. A small log table, one row per fix:
   LAST (your ATA and POS fuel against plan), TO and NEXT (ETA and estimated fuel), destination (ETA, estimated fuel, minimum arrival fuel).
   Estimated fuel = OFP planned fuel at the fix plus your last entered difference from plan; until you enter a fuel it assumes fuel is as planned and labels the figure "plan". Times are filled by refreshDynamic (data-prx). */
function reportHtml(nx, lp, ub) {
  var th = -1, last = W.length - 1, h = F.header, dash = '<span style="color:var(--muted)">----</span>', Cc = mflCalc(), b = null;
  try { b = rsvBase(F); } catch (e) {}
  var minArr = b ? b.farLb + b.altLb : null;
  for (var i = nx + 1; i < W.length; i++) if (!W[i].pseudo) { th = i; break; }
  function pos(w) { var q = ((w.latStr || '') + ' ' + (w.lonStr || '')).trim(); return q ? '<span class="rp">' + esc(q) + '</span>' : ''; }
  // MFL columns MC, DIST and TIME for the leg into this fix
  function leg(w) {
    if (!w) return '';
    var q = [];
    if (w.mc && w.mc !== '---') q.push('MC ' + w.mc);
    if (w.zoneDist) q.push(w.zoneDist + ' NM');
    if (w.zoneMin) q.push(w.zoneMin + ' min');
    return q.length ? '<span class="rp lg">' + esc(q.join(' \u00b7 ')) + '</span>' : '';
  }
  // No fuel entered yet: assume fuel is as planned (difference 0), labelled 'plan' rather than 'est'
  var noFuel = lastFueled() < 0, EST = noFuel ? 'plan' : 'est';
  function est(i) { return W[i].fuel != null ? W[i].fuel + (Cc.d[i] != null ? Cc.d[i] : 0) : null; }
  function vsPlan(x) { return (x > 0 ? '+' : x < 0 ? '\u2212' : '') + (Math.round(Math.abs(x) / 100) / 10).toFixed(1) + ' vs plan'; }
  // LAST row always has a fuel: what you typed at that fix, else the estimate there (plan plus your last difference), else plan
  function lastFuelCell(w, i, fobv, dfv) {
    if (fobv != null) return '<td>' + fk(fobv) + '<em class="' + (dfv == null ? '' : dfv >= 0 ? 'mok' : 'mlo') + '">' + (dfv == null ? 'POS' : 'plan ' + fk(w.fuel) + ' \u00b7 ' + (dfv > 0 ? '+' : dfv < 0 ? '\u2212' : '') + (Math.round(Math.abs(dfv) / 100) / 10).toFixed(1)) + '</em></td>';
    var e = w && i >= 0 ? est(i) : null;
    if (e == null) return '<td>' + dash + '<em>POS</em></td>';
    var dd = Cc.d[i] != null ? Cc.d[i] : 0;
    return '<td>' + fk(e) + '<em class="' + (noFuel || dd === 0 ? '' : dd > 0 ? 'mok' : 'mlo') + '">' + (noFuel ? 'plan' : 'est \u00b7 ' + vsPlan(dd)) + '</em></td>';
  }
  function tmCell(key, sub) { return '<td><span data-prx="' + key + '">---</span><em>' + sub + ' <span data-prx="' + key + '-late"></span></em></td>'; }
  function fuCell(i, sub, cls) { var e = est(i); return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + (e != null ? fk(e) : dash) + '<em>' + sub + '</em></td>'; }
  var pp = lp >= 0 ? (ST.pass[lp] || {}) : {}, pw = lp >= 0 ? W[lp] : null;
  var fob = pw && pp.fuel !== '' && pp.fuel != null && !isNaN(+pp.fuel) ? +pp.fuel : null, df = fob != null && pw.fuel != null ? fob - pw.fuel : null;
  var dE = est(last), dCls = dE != null && minArr != null ? (dE < minArr ? 'mbd' : 'mok') : '';
  var ft = fuelTrack(), badge = '', banner = '', strip = '';
  if (ft) {
    var ar = ft.tr === 'up' ? '\u2197' : ft.tr === 'dn' ? '\u2198' : ft.tr === 'st' ? '\u2192' : '';
    badge = '<span class="fbg ' + ft.lvl + '" title="POS FUEL against OFP planned fuel">' + (ft.cur >= 0 ? '\u25b2 ' : '\u25bc ') + dK(ft.cur) + (ft.mins != null ? ' \u00b7 ' + ft.mins + ' min' : '') + (ar ? ' <i class="' + ft.tr + '">' + ar + '</i>' : '') + '</span>';
    if (ft.cur < 0 && ft.mins != null) banner = '<div class="fbn ' + ft.lvl + '">' + ft.mins + ' min short of plan \u00b7 ' + (ft.lvl === 'bd' ? 'tell Dispatch (FOM 4.40.4)' : 'Dispatch call at 15 min') + '</div>';
    if (ft.hist.length > 1) strip = '<div class="fhs"><span>Last ' + ft.hist.length + ' fixes</span>' + ft.hist.map(function (x) { return '<b class="' + (x >= 0 ? 'mok' : 'mlo') + '">' + dK(x) + '</b>'; }).join(' \u203a ') + '</div>';
  } else if (lastFueled() < 0) badge = '<span class="fbg gy">no fuel entered</span>';
  var out = '<div class="rpt"><div class="rh2"><span>' + esc((h.callsign || '') + ' POS REPORT') + '</span>' + badge + '</div>' + banner + strip +
    '<table class="rtb"><tr><th>FIX</th><th>TIME</th><th>FUEL</th></tr>' +
    '<tr class="rls"><td><b>' + (pw ? esc(pw.ident) : dash) + '</b>' + (pw ? pos(pw) + leg(pw) : '') + '<em>LAST</em></td><td>' + (pw && pp.ata ? esc(pp.ata) : dash) + '<em>' + (pw && pp.ata ? 'ETA ' + esc(fmtZ(C.planAbs(W, ST, h.offZ, lp)).replace('Z', '')) + ' \u00b7 ATA' : 'ATA') + '</em></td>' +
      lastFuelCell(pw, lp, fob, df) + '</tr>' +
    '<tr class="rto"><td><b>' + esc(W[nx].ident) + '</b>' + pos(W[nx]) + leg(W[nx]) + '<em>TO</em></td>' + tmCell('nx', 'ETA') + fuCell(nx, EST) + '</tr>' +
    (th >= 0 ? '<tr><td><b>' + esc(W[th].ident) + '</b>' + pos(W[th]) + leg(W[th]) + '<em>NEXT</em></td>' + tmCell('th', 'ETA') + fuCell(th, EST) + '</tr>' : '') +
    (last > nx ? '<tr><td><b>' + esc(h.arr.icao) + '</b>' + leg(W[last]) + '<em>DEST</em></td>' + tmCell('de', 'ETA') + fuCell(last, minArr != null ? EST + ' \u00b7 min ' + fk(minArr) : EST, dCls) + '</tr>' : '') +
    '</table><div class="dk"><div class="ent"><div><label for="sAta">ATA Z</label><input type="text" class="bx at" id="sAta" inputmode="none" readonly data-kp="int" data-kpmax="4" maxlength="5" placeholder="now" aria-label="ATA Z"></div>' +
    '<div><label for="sFob">POS FUEL</label><input type="text" class="bx" id="sFob" inputmode="none" readonly data-kp="fuel" maxlength="6" placeholder="k lb" aria-label="POS FUEL k lb"></div></div>' +
    '<button class="pbtn rpass" data-passcard="1">\u2713 ' + (nx === 0 ? 'Airborne' : 'Pass ' + esc(W[nx].ident)) + '</button></div>' + (ub ? '<div class="ul">' + ub + '</div>' : '') + '</div>';
  return out;
}
// Airborne for the first time: switch to the position report (the in-flight view) once; the person can still open the full list
function autoReport() {
  if (ST.autoRpt || !ST.pass[0]) return;
  ST.autoRpt = 1; ST.logCol = true; var lw = $('#lw'); if (lw) lw.classList.add('col'); cardKey = '';
}
// In flight the Master Flight Log block shrinks to one line (tap to open it); before takeoff it is shown in full
function renderHdr() {
  var el = $('#mfhd'); if (!el) return;
  var h = F.header, air = !!ST.pass[0];
  if (air && !ST.hdrOpen) { var rt0 = (F.atc && F.atc.route) || '';
    el.innerHTML = '<button class="mfc" data-hdrtog="1"><b>' + esc(h.callsign || h.flightKey) + '</b><span>' + esc(h.dep.icao) + ' \u2192 ' + esc(h.arr.icao) + '</span><span class="sm">' + esc(h.type) + ' \u00b7 ' + esc(h.tail) + '</span><i>\u25be</i>' +
      '<span class="mfx"><span>' + esc(h.dateLocal) + ' \u00b7 ' + esc(h.dep.iata) + '/' + esc(h.arr.iata) + ' \u00b7 RLS ' + esc(h.release) + (F.routing && F.routing.dist != null ? ' \u00b7 DIST ' + F.routing.dist + ' NM' : '') + '</span>' +
      '<span>OUT ' + esc(h.outZ) + ' \u00b7 OFF ' + esc(h.offZ) + ' \u00b7 ON ' + esc(h.onZ) + ' \u00b7 IN ' + esc(h.inZ) + '</span>' + (rt0 ? '<span class="mfr">' + esc(rt0) + '</span>' : '') + '</span></button>'; }
  else el.innerHTML = mflHeader() + (air ? '<button class="mfc" data-hdrtog="1"><span>Hide flight log</span><i>\u25b4</i></button>' : '');
}
function passCard() {
  var i = nextIdx(); if (i < 0) return;
  var a = $('#sAta'), f = $('#sFob'), e = $('#mfe'), av = a ? a.value.trim() : '', nv = '', fv = '';
  e.textContent = '';
  if (av) { nv = normHHMM(av); if (!nv) { e.textContent = 'Enter ATA as 4 digits, for example 1015.'; return; } }
  if (f && f.value.trim()) { var x = fuelIn(f.value); if (x == null) { e.textContent = 'Enter FOB in k lb, for example 104.5.'; return; } fv = String(x); }
  for (var k = 0; k < i; k++) if (!ST.pass[k]) ST.pass[k] = { ata: '', fuel: '', auto: true };
  ST.pass[i] = { ata: nv || nowZ(), fuel: fv, auto: false };
  if (i === 0) ST.off = ST.pass[0].ata;
  autoReport();
  saveState(); applyFilters(); refreshDynamic();
  var oi = $('#offIn'); if (oi) oi.value = ST.off;
}
function undoLast() {
  var lp = lastPassedAny(); if (lp < 0) return;
  delete ST.pass[lp];
  for (var k = lp - 1; k >= 0 && ST.pass[k] && ST.pass[k].auto && !ST.pass[k].ata; k--) delete ST.pass[k];
  saveState(); applyFilters(); refreshDynamic();
}

function refreshDynamic() {
  if (TAB !== 'nav') return;
  var C = mflCalc(), nx = nextIdx(), last = W.length - 1, b = null;
  try { b = rsvBase(F); } catch (e) {}
  var minArr = b ? b.farLb + b.altLb : null;
  renderCard();
  $$('.mw[data-w]', $('#view')).forEach(function (r) {
    var i = +r.dataset.w, p = ST.pass[i], card = !!r.dataset.card, est = C.est[i], planT = planAbs(i);
    if (!card) { r.classList.toggle('passed', !!p); r.classList.toggle('next', i === nx); }
    var ei = $('[data-eta]', r);
    if (ei) {
      if (root.activeElement !== ei) ei.value = fmtZ(est).replace('Z', '');
      ei.className = 'bx ' + (ST.eta && ST.eta[i] && !(p && p.ata) ? 'ed' : 'cal');
    }
    var ai = $('[data-ata]', r); if (ai && root.activeElement !== ai) ai.value = p ? (p.ata || '') : '';
    var fi = $('[data-fuel]', r); if (fi && root.activeElement !== fi) fi.value = p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel) ? fk(+p.fuel) : '';
    var late = Math.round(est - planT), lt = $('[data-late]', r);
    if (lt) { lt.textContent = late === 0 ? '' : (late > 0 ? '+' : '−') + Math.abs(late) + 'm'; lt.className = 'lt ' + (late > 0 ? 'mbd' : 'mok'); }
    var fc = $('[data-fcell]', r), d = C.d[i];
    if (fc) {
      if (d == null || W[i].fuel == null) fc.innerHTML = '<span>' + fk(W[i].fuel) + '</span>';
      else {
        var kd = Math.round(Math.abs(d) / 100) / 10, dir = kd === 0 ? 0 : (d > 0 ? 1 : -1);
        var cls = (minArr != null && W[last].fuel != null && W[last].fuel + d < minArr) ? 'mbd' : (dir < 0 ? 'mlo' : dir > 0 ? 'mok' : '');
        fc.innerHTML = '<span class="' + cls + '">' + fk(W[i].fuel + d) + '</span><small class="' + cls + '">' + (dir > 0 ? '▲' : dir < 0 ? '▼' : '•') + kd.toFixed(1) + '</small>';
      }
    }
    var nb = $('.notebtn', r);
    if (nb) nb.classList.toggle('has', !!(ST.note && ST.note[i]));
  });
  [['nx', nx], ['th', (function () { for (var q = nx + 1; q < W.length; q++) if (!W[q].pseudo) return q; return -1; })()], ['de', last > nx ? last : -1]].forEach(function (pr2) {
    var ix = pr2[1], te = $('[data-prx="' + pr2[0] + '"]'); if (!te || ix < 0) return;
    te.textContent = fmtZ(C.est[ix]).replace('Z', '');
    var lq = $('[data-prx="' + pr2[0] + '-late"]'), lt2 = Math.round(C.est[ix] - planAbs(ix));
    if (lq) { lq.textContent = lt2 === 0 ? 'on plan' : (lt2 > 0 ? '+' : '\u2212') + Math.abs(lt2) + 'm'; lq.className = lt2 > 0 ? 'mbd' : 'mok'; }
  });
  var sb = $('[data-nxsub]');
  if (sb && nx >= 0) sb.textContent = nx === 0 ? 'Tap ✓ when airborne · plan OFF ' + esc(F.header.offZ) + 'Z' : fmtZ(C.est[nx]) + ' · ' + (W[nx].zoneDist != null ? W[nx].zoneDist + ' NM · ' : '') + 'MC ' + W[nx].mc;
  var h = F.header, done = Object.keys(ST.pass).filter(function (k) { return W[k] && !W[k].pseudo; }).length;
  var sl = $('#sumln');
  if (sl && last >= 0) sl.innerHTML = '<span>ETA ' + esc(h.arr.icao) + ' <b>' + fmtZ(C.est[last]) + '</b></span><span>plan ' + fmtZ(planAbs(last)) + (h.onZ ? ' · sched ' + esc(h.onZ) + 'Z' : '') + '</span>';
  var ls = $('#lsm'); if (ls) ls.textContent = done + ' / ' + W.filter(function (x) { return !x.pseudo; }).length + ' passed';
}

function togglePass(i) {
  if (ST.pass[i]) { for (var k = i; k < W.length; k++) delete ST.pass[k]; }
  else {
    for (var k2 = 0; k2 < i; k2++) if (!ST.pass[k2]) ST.pass[k2] = { ata: '', fuel: '', auto: true };
    ST.pass[i] = { ata: nowZ(), fuel: '', auto: false };
    if (i === 0) ST.off = ST.pass[0].ata;   // airborne: start the clock
    autoReport();
  }
  saveState(); applyFilters(); refreshDynamic();
  var oi = $('#offIn'); if (oi) oi.value = ST.off;
}
function normHHMM(s) { var m = parseHHMM(s); return m == null ? '' : pad(Math.floor(m / 60)) + pad(m % 60); }

/* ======================= BRIEF ======================= */
function tr(k, v, cls) { return '<tr><td class="k">' + k + '</td><td class="' + (cls || '') + '">' + v + '</td></tr>'; }
var LIMIT = { A: 'Airport operating restriction', E: 'Max enroute terrain weight', F: 'Max fuel tank capacity', L: 'Max allowable landing weight', M: 'MEL restriction', P: 'FPM takeoff performance module', S: 'Structural limit', U: 'Dispatcher override', T: 'Takeoff limit weight' };
function perfCompare(t, l, dep, arr) {
  function cell(p, f) { return p && p.rwy ? f(p) : '<span style="color:var(--muted)">\u2013</span>'; }
  function row(k, f) { return '<tr><td class="k">' + k + '</td><td class="mono">' + cell(t, f) + '</td><td class="mono">' + cell(l, f) + '</td></tr>'; }
  return '<table class="kv perf2" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:38%"><col style="width:38%"></colgroup><tr><th></th><th>Takeoff ' + esc(dep) + '</th><th>Landing ' + esc(arr) + '</th></tr>' +
    row('Runway', function (p) { return 'RWY ' + esc(p.rwy) + (p.rwyLen ? '<br>' + esc(p.rwyLen) + ' ft' : ''); }) +
    row('OAT / QNH', function (p) { return esc(p.temp) + '\u00b0C<br>A' + esc(p.altim); }) +
    row('Wind', function (p) { return esc(p.wdir) + '/' + esc(p.wspd) + '<br>' + esc(p.comp || '') + ' \u00b7 XW' + esc(p.xw || '0'); }) +
    row('Flaps / surface', function (p) { return 'F' + esc(p.flaps) + ' \u00b7 ' + esc(p.surface || ''); }) +
    row('Anti-ice / bleeds', function (p) { return esc(p.antiIce || '') + ' \u00b7 AC ' + esc(p.bleed || '') + (p.enrtIce ? '<br>ENRT ICE' : ''); }) + '</table>';
}
/* ======================= FUEL ======================= */

// ── RESERVES (PERF INIT RSV) build: FAR scaled to 45 min + the highest alternate fuel + any extra, rounded up to 0.1 k lb ──
var RSV_KEY = 'navlog:rsv', rsvCtx = null, piCtx = null, PI_F = ['zfw', 'crz', 'ci', 'rsv', 'df'];
var rsvBase = C.rsvBase, latLonFmc = C.latLon;
function rsvKey(G) { var h = G.header || {}; return [h.callsign, h.dateLocal, h.dep && h.dep.icao, h.arr && h.arr.icao].join('|'); }
function rsvOfp(b) { return { farLb: b.farLb, farMin: b.farMin, target: b.farMin, altLb: b.altLb, extra: 0 }; }
function rsvVals(G, b) {
  var v = rsvOfp(b), st = store.get(RSV_KEY);
  if (st && st.k === rsvKey(G) && st.v) ['farLb', 'farMin', 'target', 'altLb', 'extra'].forEach(function (f) { if (typeof st.v[f] === 'number') v[f] = st.v[f]; });
  return v;
}
function rsvCalc(v) {
  var farScaled = v.farMin > 0 ? Math.round(v.farLb * v.target / v.farMin) : 0, total = farScaled + v.altLb + v.extra;
  return { farScaled: farScaled, total: total, entry: (Math.ceil(total / 100) / 10).toFixed(1) };
}
function rsvEntry(G) { var b = rsvBase(G); return b ? rsvCalc(rsvOfp(b)).entry : null; }
function rsvNote(G) { var b = rsvBase(G); if (!b) return ''; var v = rsvOfp(b); return 'FAR ' + v.farLb + (b.alt ? ' + ' + b.alt.split('/')[0] + ' ' + v.altLb : '') + ' lb'; }
function rsvCard(G) {
  var b = rsvBase(G); if (!b) return '';
  var v = rsvVals(G, b), c = rsvCalc(v), fm = String(Math.floor(b.farMin / 60)).padStart(2, '0') + ':' + String(b.farMin % 60).padStart(2, '0');
  rsvCtx = { G: G, b: b, ofp: rsvOfp(b) };
  function row(id, name, small, val) { return '<div class="rr"><div class="rn">' + name + '<small id="rs_' + id + '">' + small + '</small></div><input type="text" inputmode="none" readonly data-kp="dec" data-rsv="' + id + '" value="' + val + '"><button class="undo" data-undo="' + id + '" aria-label="Reset to OFP value">↺</button></div>'; }
  return '<h3 class="fold" role="button" tabindex="0">Reserves (RSV) build</h3><div class="rsv">' +
    row('farLb', 'FAR fuel on OFP (lb)', 'as printed (' + fm + ')', v.farLb) +
    row('farMin', 'FAR minutes on OFP', '00:45 domestic, 00:30 international', v.farMin) +
    row('target', 'Target FAR minutes', 'FOM 4.40.15: scale to 45', v.target) +
    '<div class="cl"><span id="rsScale"></span><b id="rsFar"></b></div>' +
    row('altLb', 'Alternate burn (lb)', esc(b.alt ? b.alt + (b.altN > 1 ? ' (highest of ' + b.altN + ' alternates)' : '') : 'none on OFP'), v.altLb) +
    row('extra', 'Extra added (lb)', 'your own add, default 0', v.extra) +
    '<div class="cl"><span>Total</span><b id="rsTotal"></b></div>' +
    '<div class="res"><small>Enter on PERF INIT RESERVES</small><div class="big" id="rsEntry">' + c.entry + '</div><div class="bad" id="rsMsg"></div><div class="wn" id="rsWarn"></div>' +
    '<button class="btn small" data-rsvreset="1">Reset all to OFP</button></div></div>';
}
function rsvRecalc() {
  if (!rsvCtx || !preRoot) return;
  var f = ['farLb', 'farMin', 'target', 'altLb', 'extra'], v = {}, ofp = rsvCtx.ofp, edited = false;
  f.forEach(function (k) { var i = preRoot.querySelector('[data-rsv="' + k + '"]'); v[k] = i ? (parseFloat(i.value) || 0) : ofp[k]; });
  var c = rsvCalc(v), q = function (id) { return preRoot.querySelector(id); };
  q('#rsFar').textContent = c.farScaled + ' lb';
  q('#rsScale').textContent = 'FAR x ' + (v.farMin ? (v.target / v.farMin).toFixed(2) : '-') + ' (' + v.target + '/' + v.farMin + ')';
  q('#rsTotal').textContent = c.farScaled + ' + ' + v.altLb + ' + ' + v.extra + ' = ' + c.total + ' lb';
  q('#rsEntry').textContent = c.entry;
  var long = c.entry.length > 4;
  q('#rsEntry').classList.toggle('badc', long);
  q('#rsMsg').textContent = long ? 'Too many characters for the CDU (max 4 incl. decimal)' : '';
  var w = [];
  if (v.farMin !== 30 && v.farMin !== 45) w.push('Unusual FAR minutes on OFP.');
  f.forEach(function (k) {
    var ed = v[k] !== ofp[k]; if (ed) edited = true;
    var i = preRoot.querySelector('[data-rsv="' + k + '"]'), u = preRoot.querySelector('[data-undo="' + k + '"]');
    if (i) i.classList.toggle('ed', ed); if (u) u.classList.toggle('show', ed);
  });
  if (edited) w.push('Edited from OFP values (orange).');
  q('#rsWarn').textContent = w.join(' ');
  var pr = q('#piRsv'); if (pr) pr.textContent = c.entry;
  if (edited) store.set(RSV_KEY, { k: rsvKey(rsvCtx.G), v: v }); else store.del ? store.del(RSV_KEY) : store.set(RSV_KEY, null);
}
function fuelParts(G) {
  var h = G.header, L = G.ladder, P = {};
  var key = { 'MIN T/O': 1, 'PLAN T/O': 1, 'PLAN GATE': 1, 'REMF': 1 };
  var rb = rsvBase(G);
  var rows = L.slice(0, L.length).filter(function (r, i) { return !/^CI (120|0)$|^PER 1K$/.test(r.label) && (i === 0 || key[r.label] || r.fuel !== 0); }).map(function (r, i) {
    var label = r.label;
    if (i === 0) label = '<b>' + esc(label) + '</b> <span style="color:var(--muted)">trip to destination</span>';
    else if (/^[A-Z0-9]{4}\/[A-Z0-9]{3}$/.test(r.label)) label = esc(label) + ' <span style="color:var(--muted)">alternate</span>';
    else label = esc(label);
    var inRsv = rb && (r === rb.farRow || r === rb.altRow);
    if (inRsv) label += ' <span class="tg2">IN RSV</span>';
    var zero = r.fuel === 0 && /^(N\/A|ADD|CF|UNSBL|00 PCT|CAPT)/.test(r.label);
    return '<tr class="' + (key[r.label] ? 'hl' : '') + (inRsv ? ' used' : '') + '" style="' + (zero ? 'opacity:.4' : '') + '"><td>' + label + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + thou(r.fuel) + '</td></tr>';
  }).join('');
  var ci = L.filter(function (r) { return /^CI (120|0)$/.test(r.label); });
  var per = L.filter(function (r) { return r.label === 'PER 1K'; })[0];
  P.ladderTitle = 'Fuel ladder (lb) – ' + esc(h.dep.icao) + ' → ' + esc(h.arr.icao);
  P.ladder = '<table class="kv fuelbig"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' + rows + '</table>';
  P.rdTitle = ''; P.rd = '';
  if (G.redispatch && G.ladderIntermediate && G.ladderIntermediate.length) {
    var rd = G.redispatch;
    P.rdTitle = 'Redispatch – ' + esc(rd.intermediate) + ' (intermediate destination)';
    P.rd = '<table class="kv"><tr><td class="k">Point of redispatch</td><td class="r mono">' + esc(rd.point) + '</td></tr>' +
      '<tr><td class="k">MINF at redispatch</td><td class="r mono">' + thou(rd.minf) + '</td></tr>' +
      '<tr><td class="k">PLNF at redispatch</td><td class="r mono">' + thou(rd.plnf) + '</td></tr></table>' +
      '<table class="kv fuelbig" style="margin-top:8px"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
      G.ladderIntermediate.filter(function (r) { return !(r.fuel === 0 && /^(N\/A|ADD|CF|UNSBL|CAPT)/.test(r.label)); }).map(function (r) {
        return '<tr class="' + (/^(MIN T\/O|PLAN T\/O|PLAN GATE|REMF)$/.test(r.label) ? 'hl' : '') + '"><td>' + esc(r.label) + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + thou(r.fuel) + '</td></tr>';
      }).join('') + '</table>';
  }
  P.ci = '<table class="kv"><tr><th>Option</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
    ci.map(function (r) { return '<tr><td>Fly CI ' + esc(r.label.replace('CI ', '')) + ' instead of ' + esc(G.routing.ci) + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + (r.fuel > 0 ? '+' : '') + thou(r.fuel) + '</td></tr>'; }).join('') +
    (per ? '<tr><td>Fuel burned per 1,000 lb extra TOGW (lb)</td><td class="r"></td><td class="r">' + esc(String(per.fuel)) + '</td></tr>' : '') + '</table>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Time: + = minutes gained, − = lost. Fuel: + = extra burn.</div>';
  P.lcl = '<table class="kv"><tr><th>Apt</th><th class="r">Dist</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
    G.lclApt.map(function (a) { return '<tr><td class="mono">' + esc(a.apt) + '</td><td class="r">' + a.dist + '</td><td class="r">' + esc(a.time) + '</td><td class="r">' + thou(a.fuel) + '</td></tr>'; }).join('') + '</table>';
  P.alt = G.takeoffAlternate ? '<div class="mono">' + esc(G.takeoffAlternate.apt) + ' · ' + G.takeoffAlternate.dist + ' NM · ' + esc(G.takeoffAlternate.time) + ' · ' + thou(G.takeoffAlternate.fuel) + ' lb</div>' : '';
  P.cap = '<table class="kv">' + tr('Captain', esc(G.captain.name) || '<span style="color:var(--muted)">–</span>') + tr('Domicile', esc(G.captain.dom) || '<span style="color:var(--muted)">–</span>') + tr('Minimums', esc(G.captain.min) || '<span style="color:var(--muted)">–</span>') + '</table>';
  return P;
}
function renderFuel(v) {
  var h = F.header, P = fuelParts(F);
  var E = F.etopsAnalysis;
  var o = '<div class="grid"><div><div class="card"><h3>' + P.ladderTitle + '</h3>' + P.ladder + '</div>';
  // ETOPS critical fuel analysis sits right under the fuel ladder
  if (E && E.cps.length) o += '<details class="card cpall" data-cpfold="1" style="margin-top:12px"' + (cpFoldOpen ? ' open' : '') + '><summary><h3>ETOPS critical fuel</h3><i>\u25be</i></summary>' + E.cps.map(function (c) { return cpCard(c).replace('class="card cpc"', 'class="cpc"'); }).join('') + '</details>';
  o += '</div>';
  if (P.rd) o += '<div class="card"><h3>' + P.rdTitle + '</h3>' + P.rd + '</div>';
  o += '<div>';
  o += '<div class="card"><h3>Cost index sensitivity</h3>' + P.ci + '</div>';
  o += '<div class="card" style="margin-top:12px"><h3>Local airports (situational awareness)</h3>' + P.lcl + '</div>';
  if (P.alt) o += '<div class="card" style="margin-top:12px"><h3>Takeoff alternate</h3>' + P.alt + '</div>';
  o += '<div class="card" style="margin-top:12px"><h3>Captain block</h3>' + P.cap + '</div>';
  o += '</div></div>';
  // gate fuel check
  var pg = F.fuel.planGate;
  if (pg) {
    o += '<div class="sec">Gate fuel check</div><div class="card"><div class="ctl" style="margin:0"><label>Fuel on board at gate (k lb) <input type="text" class="t4" style="width:100px" id="gateFuel" inputmode="none" readonly data-kp="dec" value="' + esc(ST.gateFuel || '') + '"></label><span id="gateRes" class="mono"></span></div></div>';
  }
  v.innerHTML = o;
  var gf = $('#gateFuel');
  function upd() {
    var r = $('#gateRes'); if (!r || !gf) return;
    var n = fuelIn(gf.value);
    if (n == null) { r.textContent = 'Plan gate ' + thou(pg.fuel) + '  ·  min T/O + taxi ' + thou((F.fuel.minTO ? F.fuel.minTO.fuel : 0) + (F.fuel.taxi ? F.fuel.taxi.fuel : 0)); r.className = 'mono'; return; }
    var d = Math.round(n - pg.fuel), minGate = (F.fuel.minTO ? F.fuel.minTO.fuel : 0) + (F.fuel.taxi ? F.fuel.taxi.fuel : 0);
    r.innerHTML = 'Plan ' + thou(pg.fuel) + ' · <b class="' + (d < 0 ? 'bad' : 'good') + '">' + sgnk(d) + '</b> · vs min T/O + taxi ' + thou(minGate) + ': <b class="' + (n < minGate ? 'bad' : 'good') + '">' + sgnk(Math.round(n - minGate)) + '</b>';
  }
  if (gf) { gf.addEventListener('input', function () { ST.gateFuel = gf.value; saveState(); upd(); }); upd(); }
}

/* ======================= ROUTE ======================= */
function renderRouteAll(v) {
  renderRoute(v);
  var d = document.createElement('div'); d.className = 'rcwrap'; v.appendChild(d);
  renderChart(d);
  v.insertAdjacentHTML('beforeend', '<div class="ctl" style="margin:14px 0"><button class="btn" data-tab="notes">Remarks, parse check and raw OFP text \u203a</button></div>');
}
function renderRoute(v) {
  var a = F.atc, h = F.header, o = '';
  o += '<div class="grid">';
  var cold = h.sys && h.sys.coldest, tk = /^B75\d$/.test(h.type || '') ? 'B757' : h.type, cl = F.ciLimits && F.ciLimits[tk], xr = '';
  if (cold) xr += tr('Coldest en route', esc(satTxt(cold.temp) + '\u00b0C ' + (cold.kind === 'TAT' ? 'TAT' : 'fuel temp') + ' \u00b7 ' + cold.at + ' \u00b7 ' + cold.et + ' \u00b7 ' + cold.nm + ' NM'), 'mono');
  if (cl) xr += tr('Cost index limits ' + esc(tk), esc('early ' + cl.early + ' \u00b7 late ' + cl.late + ' \u00b7 max ' + cl.max + ' or ' + cl.mach.replace(/^M/, '')), 'mono');
  if (xr) o += '<div class="card wide"><h3>Cruise limits</h3><table class="kv">' + xr + '</table></div>';
  if (a) {
    o += '<div class="card wide"><h3>ATC filing (ICAO flight plan) <button class="btn small" style="float:right;margin-top:-6px" data-copy="route">Copy route</button></h3><div class="route" id="routeTxt">' + esc(a.route) + '</div></div>';
    o += '<div class="card"><h3>Filed flight plan</h3><table class="kv">' +
      tr('Callsign', esc(a.callsign || ''), 'mono') + tr('Aircraft / wake', esc(a.acType || '') + '/' + esc(a.wake || ''), 'mono') + tr('Departure', esc(a.dep || '') + ' ' + esc(a.etd || '') + 'Z', 'mono') +
      tr('Destination', esc(a.dest || '') + ' · EET ' + esc(a.eet || ''), 'mono') + tr('Alternate(s)', esc((a.alternates || []).join(', ')) || '–', 'mono') + '</table>' +
      '<h3 style="margin-top:12px">Equipment</h3><div class="mono" style="word-break:break-all;font-size:13px">' + esc(a.equip || '') + '</div></div>';
    o += '<div class="card"><h3>Field 18 / other info <button class="btn small" style="float:right;margin-top:-6px" data-copy="f18">Copy</button></h3><div class="mono" style="font-size:13px;word-break:break-word;line-height:1.6" id="f18Txt">' + esc(a.field18 || '') + '</div></div>';
  } else {
    o += '<div class="card wide"><h3>ATC filing</h3><div style="color:var(--muted)">No ICAO flight plan block was found.</div></div>';
  }
  o += '<div class="card wide"><h3>Ground track</h3>' + trackSvg() + '</div>';
  o += '<div class="card wide"><h3>Vertical profile (planned)</h3>' + profileSvg() + '</div>';
  o += '</div>';
  v.innerHTML = o;
}
function trackSvg() {
  var pts = W.map(function (w, i) { return { lat: w.lat, lon: w.lon, w: w, i: i }; });
  if (pts.length < 2) return '';
  var base = pts[0].lon;
  pts.forEach(function (p) { var d = p.lon - base; while (d > 180) d -= 360; while (d < -180) d += 360; p.x = d; });
  var minX = Math.min.apply(null, pts.map(function (p) { return p.x; })), maxX = Math.max.apply(null, pts.map(function (p) { return p.x; }));
  var minY = Math.min.apply(null, pts.map(function (p) { return p.lat; })), maxY = Math.max.apply(null, pts.map(function (p) { return p.lat; }));
  var midLat = (minY + maxY) / 2, k = Math.cos(midLat * Math.PI / 180);
  var spanX = Math.max((maxX - minX) * k, 0.5), spanY = Math.max(maxY - minY, 0.5);
  var Wd = 1000, Ht = Math.max(180, Math.min(420, Wd * spanY / spanX)), m = 40;
  var s = Math.min((Wd - 2 * m) / spanX, (Ht - 2 * m) / spanY);
  var ox = (Wd - spanX * s) / 2, oy = (Ht - spanY * s) / 2;
  function X(p) { return ox + (p.x - minX) * k * s; }
  function Y(p) { return Ht - oy - (p.lat - minY) * s; }
  var line = pts.map(function (p) { return X(p).toFixed(1) + ',' + Y(p).toFixed(1); }).join(' ');
  var done = lastPassedAny();
  var doneLine = done > 0 ? pts.slice(0, done + 1).map(function (p) { return X(p).toFixed(1) + ',' + Y(p).toFixed(1); }).join(' ') : '';
  var dots = '';
  pts.forEach(function (p, i) {
    var w = p.w;
    if (w.pseudo) { dots += '<rect x="' + (X(p) - 3) + '" y="' + (Y(p) - 3) + '" width="6" height="6" fill="var(--warn)" transform="rotate(45 ' + X(p) + ' ' + Y(p) + ')"/>'; return; }
    var big = i === 0 || i === pts.length - 1;
    dots += '<circle cx="' + X(p).toFixed(1) + '" cy="' + Y(p).toFixed(1) + '" r="' + (big ? 6 : 3.2) + '" fill="' + (ST.pass[i] ? 'var(--good)' : 'var(--accent)') + '"/>';
    if (big || (i % Math.max(1, Math.round(pts.length / 9)) === 0)) dots += '<text x="' + (X(p) + 8).toFixed(1) + '" y="' + (Y(p) - 8).toFixed(1) + '" font-size="13" fill="var(--text)">' + esc(w.ident.replace(/ .*/, '')) + '</text>';
  });
  F.navlogs[0].events.forEach(function (e) {
    if ((e.type === 'etops' || e.type === 'cp') && e.lat != null) {
      var p = { x: ((e.lon - base + 540) % 360) - 180, lat: e.lat };
      var col = e.type === 'cp' ? 'var(--warn)' : 'var(--good)';
      dots += '<path d="M' + X(p) + ' ' + (Y(p) - 8) + ' l7 12 h-14z" fill="' + col + '" opacity=".95"/>';
      dots += '<text x="' + (X(p) + 10) + '" y="' + (Y(p) + 16) + '" font-size="11" fill="' + col + '">' + (e.type === 'cp' ? 'CP-' + e.n : 'ETOPS ' + e.kind) + '</text>';
    }
  });
  return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" width="100%" style="max-height:440px;background:var(--panel2);border-radius:10px"><polyline points="' + line + '" fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<polyline points="' + line + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>' +
    (doneLine ? '<polyline points="' + doneLine + '" fill="none" stroke="var(--good)" stroke-width="3.2"/>' : '') + dots + '</svg>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Schematic only (no map). ◆ T/C, T/D · ▲ ETOPS / critical points · green = passed.</div>';
}
function profileSvg() {
  var first = W[0];
  var pts = [{ d: 0, fl: 0 }];
  W.forEach(function (w) {
    var f = flNum(w.fl);
    if (f != null) pts.push({ d: first.remDist - w.remDist, fl: f, name: w.pseudo ? w.ident : w.ident });
  });
  var last = W[W.length - 1];
  pts.push({ d: first.remDist, fl: 0 });
  var Wd = 1000, Ht = 260, ml = 46, mr = 14, mt = 14, mb = 28;
  var maxD = first.remDist, maxF = Math.max(100, Math.ceil(Math.max.apply(null, pts.map(function (p) { return p.fl; })) / 100) * 100);
  function X(d) { return ml + (Wd - ml - mr) * d / maxD; }
  function Y(f) { return mt + (Ht - mt - mb) * (1 - f / maxF); }
  var g = '';
  for (var f = 0; f <= maxF; f += 100) g += '<line x1="' + ml + '" x2="' + (Wd - mr) + '" y1="' + Y(f) + '" y2="' + Y(f) + '" stroke="var(--line)"/><text x="' + (ml - 6) + '" y="' + (Y(f) + 4) + '" font-size="11" fill="var(--muted)" text-anchor="end">' + (f ? 'FL' + f : '0') + '</text>';
  var line = pts.map(function (p) { return X(p.d).toFixed(1) + ',' + Y(p.fl).toFixed(1); }).join(' ');
  var mk = '';
  var di = lastPassedAny();
  if (di >= 0) { var dd = first.remDist - W[di].remDist; mk = '<line x1="' + X(dd) + '" x2="' + X(dd) + '" y1="' + mt + '" y2="' + (Ht - mb) + '" stroke="var(--good)" stroke-dasharray="4 3"/>'; }
  var xt = ''; for (var q = 0; q <= 4; q++) { var dv = Math.round(maxD * q / 4); xt += '<text x="' + X(dv) + '" y="' + (Ht - 8) + '" font-size="11" fill="var(--muted)" text-anchor="middle">' + dv + ' NM</text>'; }
  return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" width="100%" style="background:var(--panel2);border-radius:10px">' + g + '<polyline points="' + line + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>' + mk + xt + '</svg>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Drawn through the planned levels at T/C, step points and T/D; climb and descent are straight-line approximations.</div>';
}

/* ======================= ETOPS ======================= */
/* One critical point: OFP fuel table in k lb, margin per column, governing case, optional FOB check. */
function cpNum(x) { return /^\d+$/.test(x) ? parseInt(x, 10) : null; }
function cpGov(c) {   // index of the alternate whose column sets the required fuel for this CP
  var tot = null;
  c.rows.forEach(function (r) { if (!r.header && /TOTAL/.test(r.label)) tot = r.values.map(cpNum); });
  if (!tot || tot.length !== c.alts.length * 2) return -1;
  var g = -1; tot.forEach(function (t, i) { if (t != null && (g < 0 || t > tot[g])) g = i; });
  return g < 0 ? -1 : g >> 1;
}
function cpCard(c) {
  var nAlt = c.alts.length, nCol = nAlt * 2;
  var tot = null, fuelRows = [], infoRows = [], seenHdr = false;
  c.rows.forEach(function (r) {
    if (r.header) { seenHdr = true; return; }
    if (!seenHdr) { infoRows.push(r); return; }
    fuelRows.push(r);
    if (/TOTAL/.test(r.label)) tot = r.values.map(cpNum);
  });
  var gov = -1, req = c.fuelReq;
  if (tot && tot.length === nCol) tot.forEach(function (t, i) { if (t != null && (gov < 0 || t > tot[gov])) gov = i; });   // most restrictive column
  function colHead() {
    var h1 = '<tr><th></th>' + c.alts.map(function (a, k) {
      var sub = altInfo.map(function (r) { return '<div class="ai">' + esc(r.tag) + ' <b>' + esc(r.values[k]) + '</b></div>'; }).join('');
      return '<th colspan="2" style="text-align:center">' + esc(a.split('/').pop()) + sub + '</th>';
    }).join('') + '</tr>';
    var h2 = '<tr><th></th>' + c.alts.map(function (a, k) { return '<th class="r' + (gov === k * 2 ? ' gov' : '') + '">2 eng</th><th class="r' + (gov === k * 2 + 1 ? ' gov' : '') + '">1 eng</th>'; }).join('') + '</tr>';
    return h1 + h2;
  }
  function na(i) { return !!tot && tot.length === nCol && tot[i] === 0; }   // column the OFP did not compute (e.g. 2-eng at an exit CP)
  function cells(vals, fn) { return vals.map(function (x, i) { return '<td class="r' + (i === gov ? ' gov' : '') + '">' + (na(i) ? '–' : fn(x, i)) + '</td>'; }).join(''); }
  var altInfo = [], looseInfo = [];   // distance / wind / OAT belong to the alternate, so they go in its header
  infoRows.forEach(function (r) {
    var tag = /^DIST/.test(r.label) ? 'NM' : /WIND/.test(r.label) ? 'Wind' : /OAT/.test(r.label) ? 'OAT' : null;
    if (tag && r.values.length === nAlt) altInfo.push({ tag: tag, values: r.values }); else looseInfo.push(r);
  });
  var body = looseInfo.map(function (r) {
    if (r.values.length !== nCol) return '<tr><td>' + esc(r.label) + '</td>' + r.values.map(function (x) { return '<td class="r" style="text-align:center" colspan="' + (nCol / r.values.length) + '">' + esc(x) + '</td>'; }).join('') + '</tr>';
    return '<tr><td>' + esc(r.label) + '</td>' + cells(r.values, function (x) { return esc(x); }) + '</tr>';
  }).join('');
  body += fuelRows.map(function (r) {
    var strong = /TOTAL/.test(r.label);
    return '<tr' + (strong ? ' class="hl"' : '') + '><td>' + esc(r.label.replace(/^DESCENT\/CRZ FL100\/APPR\S*/, 'Desc / cruise / appr').replace(/^HOLDING 15 MINS.*/, 'Hold 15 min')) + '</td>' +
      cells(r.values, function (x) { var n = cpNum(x); return n == null ? esc(x) : (n === 0 && !strong ? '–' : fk(n)); }) + '</tr>';
  }).join('');
  var tm = '';   // time to the alternate, with the speed / altitude the OFP flew to get it
  if (c.t2) tm += '<tr><td style="padding-left:14px">2 eng</td><td class="r mono">' + fmtHM(c.t2) + ' · ' + esc(c.prof2 || '') + '</td></tr>';
  if (c.t1) tm += '<tr><td style="padding-left:14px">1 eng</td><td class="r mono">' + fmtHM(c.t1) + ' · ' + esc(c.prof1 || '') + '</td></tr>';
  var kind = c.kind ? ' · ETOPS ' + esc(c.kind) : '';
  return '<div class="card cpc" data-cp="' + c.n + '"><h3>CP-' + c.n + kind + (req != null ? ' · ' + thou(req) : '') + '</h3>' +
    '<div class="mono" style="font-size:12px;margin-bottom:6px">' + esc(c.latStr) + ' ' + esc(c.lonStr) + '</div>' +
    '<table class="kv"><tr><td>Fuel remaining (plan)</td><td class="r mono"><b>' + thou(c.fuelRem) + '</b></td></tr>' +
    '<tr><td>Fuel required</td><td class="r mono"><b>' + thou(req) + '</b></td></tr>' +
    (tm ? '<tr><td colspan="2">Time from CP to alternate <span style="color:var(--muted);font-size:11px">(KIAS / Mach / altitude)</span></td></tr>' + tm : '') + '</table>' +
    '<details class="cpd"><summary>Fuel by alternate</summary><div style="overflow-x:auto"><table class="kv cptab" style="margin-top:8px"><colgroup></colgroup>' + colHead() + body + '</table></div>' +
    '<p style="color:var(--muted);font-size:12px;margin:6px 0 0">Fuel in k lb, as printed on the OFP. Highlighted column is the highest total required.</p></details></div>';
}

function renderEtops(v) {
  var E = F.etopsAnalysis, h = F.header, o = '<div class="grid">';
  o += '<div class="card"><h3>ETOPS</h3><table class="kv">' +
    tr('Rule', h.sys && h.sys.etopsMinutes ? h.sys.etopsMinutes + ' minute' : '–', 'mono') +
    tr('Alternates', esc(h.sys && h.sys.etopsChain ? h.sys.etopsChain : '–'), 'mono') +
    (E ? tr('Entry airport', esc(E.entryAirport), 'mono') + tr('Exit airport', esc(E.exitAirport), 'mono') : '') + '</table>';
  var evs = F.navlogs[0].events.filter(function (e) { return e.type === 'etops'; });
  if (evs.length) o += '<h3 style="margin-top:12px">Entry / exit points</h3><table class="kv"><tr><th></th><th>Apt</th><th class="r">ET</th><th class="r">NM to go</th><th class="r">Fuel</th></tr>' +
    evs.map(function (e) { return '<tr><td>' + esc(e.kind) + '</td><td class="mono">' + esc(e.apt) + '</td><td class="r">' + esc(e.et) + '</td><td class="r">' + e.distRem + '</td><td class="r">' + fk(e.fuel) + '</td></tr>'; }).join('') + '</table>';
  o += '</div>';
  if (E && E.windows.length) {
    o += '<div class="card"><h3>Earliest / latest arrival at ETOPS alternates</h3><table class="kv"><tr><th>Airport</th><th>Status</th><th class="r">Earliest</th><th class="r">Latest</th></tr>' +
      E.windows.map(function (w) { return '<tr><td class="mono">' + esc(w.apt) + '</td><td>' + esc(w.status) + '</td><td class="r">' + esc(w.from) + 'Z</td><td class="r">' + esc(w.to) + 'Z</td></tr>'; }).join('') + '</table></div>';
  }
  o += '</div>';
  if (E && E.windows.length && window.OFPHL) o += '<div class="sec">TAF at the required times</div><div id="etafs"><div class="card"><p style="color:var(--muted);font-size:13px;margin:0">Reading the TAFs from the saved OFP…</p></div></div>';
  v.innerHTML = o;
  if (E && E.windows.length && window.OFPHL) etopsTafs(v, E);
}
var etafCache = {};
var ORG = 'background:rgba(255,160,60,.38);border-radius:3px;padding:0 2px';
function tafCard(it) {
  var tags = it.wins.map(function (w) { return '<span class="tag" style="' + ORG + ';border:0;color:inherit">' + esc(OFPHL.fmtZ(w.a)) + '\u2013' + esc(OFPHL.fmtZ(w.b)) + '</span>'; }).join(' ');
  var why = it.wins.map(function (w) { return esc(w.why) + (w.exact ? '' : ' \u00b160 min'); }).join('; ');
  var body;
  if (it.parts) body = '<div class="mono" style="font-size:12.5px;line-height:1.7;word-break:break-word">' + it.parts.map(function (g) { return g.on ? '<span style="' + ORG + '">' + esc(g.text) + '</span>' : '<span style="color:var(--muted)">' + esc(g.text) + '</span>'; }).join(' ') + '</div>';
  else body = '<div style="color:#ff6b6b;font-size:13px"><b>' + esc(it.note || 'TAF not found in the OFP') + '</b></div>';
  return '<div class="card"><h3><span class="mono">' + esc(it.ic) + '</span> ' + tags + '</h3>' +
    '<div style="color:var(--muted);font-size:12px;margin-bottom:6px">Required: ' + why + (it.from != null ? ' \u00b7 TAF valid ' + esc(OFPHL.fmtDZ(it.from)) + ' to ' + esc(OFPHL.fmtDZ(it.to)) : '') + '</div>' + body +
    (it.parts && it.note ? '<div style="color:#ff6b6b;font-size:12.5px;margin-top:6px"><b>' + esc(it.note) + '</b></div>' : '') + '</div>';
}
async function etopsTafs(v, E) {
  var key = pdfKey(), box = v.querySelector('#etafs');
  function show(h) { var b = v.querySelector('#etafs'); if (b && v.isConnected) b.innerHTML = h; }
  var foot = '<p style="color:var(--muted);font-size:12px;margin:4px 2px 0">Orange: TAF groups in force during the required time (the earliest to latest times listed on the OFP for each ETOPS alternate). Reference aid only, the OFP governs.</p>';
  if (key && etafCache[key]) { show(etafCache[key]); return; }
  var d = null, h;
  try {
    var rec = key ? await pdfdb.get(key) : null;
    if (!rec) { show('<div class="card"><p style="margin:0;font-size:13px">The saved OFP is no longer on this device, so TAFs cannot be read. Load it again on the Preflight tab.</p></div>'); return; }
    await ensureLibs();
    d = await window.pdfjsLib.getDocument({ data: new Uint8Array(rec.buf.slice(0)) }).promise;
    var r = await window.OFPHL.tafInfo(d);
    if (r.err) h = '<div class="card"><p style="margin:0;font-size:13px"><b>' + esc(r.err) + '</b> TAFs not shown.</p></div>';
    else {
      var set = {}; E.windows.forEach(function (w) { set[String(w.apt).slice(0, 4)] = 1; });
      var list = r.list.filter(function (it) { return set[it.ic]; });
      E.windows.forEach(function (w) { if (!list.some(function (it) { return it.ic === String(w.apt).slice(0, 4); })) list.push({ ic: String(w.apt).slice(0, 4), wins: [], note: 'No required window could be worked out for this airport' }); });
      h = '<div class="grid">' + list.map(tafCard).join('') + '</div>' + foot;
      if (key) etafCache[key] = h;
    }
  } catch (e) { h = '<div class="card"><p style="margin:0;font-size:13px"><b>Could not read the TAFs:</b> ' + esc(e && e.message || e) + '</p></div>'; }
  try { if (d) { window.OFPHL.setDoc(null); d.destroy(); } } catch (e2) {}
  show(h);
}

/* ======================= WEATHER & NOTAMS ======================= */
var wxCache = {}, wxPlain = false;
try { wxPlain = localStorage.getItem('navlog:wxplain') === '1'; } catch (e) {}
function wxCard(it) {
  var tags = it.wins.map(function (w) { return '<span class="tag" style="' + ORG + ';border:0;color:inherit">' + esc(OFPHL.fmtZ(w.a)) + '\u2013' + esc(OFPHL.fmtZ(w.b)) + '</span>'; }).join(' ');
  var roles = it.roles.map(function (r) { return '<span class="tag">' + esc(r) + '</span>'; }).join(' ');
  var why = it.wins.map(function (w) { return esc(w.why); }).join('; ');
  var wx = it.parts ? '<div class="mono" style="font-size:12.5px;line-height:1.7;word-break:break-word">' + it.parts.map(function (g) { return g.on ? '<span style="' + ORG + '">' + esc(g.text) + '</span>' : '<span style="color:var(--muted)">' + esc(g.text) + '</span>'; }).join(' ') + '</div>'
    : '<div style="color:#ff6b6b;font-size:13px"><b>' + esc(it.note || 'TAF not found in the OFP') + '</b></div>';
  var nn = it.notams, nh;
  if (!nn) nh = '<div style="color:#ff6b6b;font-size:13px;margin-top:8px"><b>No NOTAM section found in the OFP for this airport</b></div>';
  else if (!nn.length) nh = '<div style="color:var(--muted);font-size:13px;margin-top:8px">NOTAMs: none listed in the OFP</div>';
  else {
    var act = nn.filter(function (n) { return n.status === 'Active'; }).length;
    var rank = { '': 0, 'Active': 0, 'Starts later': 1, 'Ended': 2 };
    var sorted = nn.map(function (n, i) { return { n: n, i: i }; }).sort(function (a, b) { return rank[a.n.status] - rank[b.n.status] || a.i - b.i; });
    nh = '<details' + (act ? ' open' : '') + ' style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;color:var(--muted)">NOTAMs \u00b7 ' + nn.length + ' listed' + (it.wins.length ? ' \u00b7 ' + act + ' active in the window' : ' \u00b7 no time window, all shown') + '</summary>' +
      sorted.map(function (o) {
        var n = o.n, on = n.status === 'Active';
        return '<div style="border-top:1px solid var(--border2,rgba(128,128,128,.25));padding:8px 0;font-size:12.5px"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;color:var(--muted);font-size:11.5px">' + (n.status ? '<span class="tag" style="order:-1;' + (on ? ORG + ';border:0;color:inherit' : '') + '">' + (on && n.est ? 'Active, end time estimated' : esc(n.status)) + '</span>' : '') + '<span class="mono">' + esc(n.id) + ' \u00b7 ' + esc(OFPHL.fmtN(n.s)) + ' \u2013 ' + (n.est ? 'end time estimated' : esc(OFPHL.fmtN(n.e))) + '</span></div><div class="mono" style="white-space:pre-wrap;word-break:break-word;margin-top:2px">' + esc(wxPlain && window.NotamPlain ? window.NotamPlain.decode(n.text.join('\n')) : n.text.join('\n')) + '</div></div>';
      }).join('') + '</details>';
  }
  if (it.noTaf) return '<div class="card"><h3><span class="mono">' + esc(it.ic) + '</span> ' + roles + '</h3><div style="color:var(--muted);font-size:12px;margin-bottom:6px">Weather is read only for ETOPS page airports, IA-line alternates and the takeoff alternate.</div>' + nh + '</div>';
  return '<div class="card"><h3><span class="mono">' + esc(it.ic) + '</span> ' + roles + ' ' + tags + '</h3>' +
    '<div style="color:var(--muted);font-size:12px;margin-bottom:6px">TAF window: ' + (it.wins.length ? why : 'none (enroute alternate, no time window)') + (it.from != null ? ' \u00b7 TAF valid ' + esc(OFPHL.fmtDZ(it.from)) + ' to ' + esc(OFPHL.fmtDZ(it.to)) : '') + '</div>' + wx + nh + '</div>';
}
async function renderWx(v, inPre) {
  v.innerHTML = '<div class="sec" style="display:flex;align-items:center;justify-content:' + (inPre ? 'flex-end' : 'space-between') + ';gap:8px">' + (inPre ? '' : 'Weather and NOTAMs') + '<button class="btn" id="wxPlainBtn" aria-pressed="' + wxPlain + '" style="min-height:36px">Plain language: ' + (wxPlain ? 'On' : 'Off') + '</button></div><div id="wxs"><div class="card"><p style="color:var(--muted);font-size:13px;margin:0">Reading the TAFs and NOTAMs from the saved OFP\u2026</p></div></div>';
  var key = pdfKey();
  function show(h) { var b = v.querySelector('#wxs'); if (b && v.isConnected) b.innerHTML = h; }
  var foot = '<p style="color:var(--muted);font-size:12px;margin:4px 2px 0">TAF is read only for ETOPS page airports (alternates, entry, exit), IA-line alternates and the takeoff alternate. Orange tags: TAF window (takeoff alternate off time \u00b160 min; ETOPS alternates use the earliest to latest times on the OFP). Orange TAF text: groups in force in the window. NOTAM Active: its printed times overlap the window (departure, destination and filed alternates use their off or on time \u00b160 min). ETOPS entry and exit airports and enroute alternates (the OFP IA line) have no window: their TAF is shown without highlight and all NOTAMs are listed. Times as printed on the OFP; NOTAMs with an estimated end print as 2037. Plain language uses a fixed abbreviation list and leaves anything it does not know as printed. Reference aid only, the OFP and the NOTAM package govern.</p>';
  function paintWx() { var c = wxCache[key]; if (c) show('<div class="grid">' + c.list.map(wxCard).join('') + '</div>' + foot); }
  var pb = v.querySelector('#wxPlainBtn');
  if (pb) pb.onclick = function () { wxPlain = !wxPlain; try { localStorage.setItem('navlog:wxplain', wxPlain ? '1' : '0'); } catch (e) {} pb.textContent = 'Plain language: ' + (wxPlain ? 'On' : 'Off'); pb.setAttribute('aria-pressed', wxPlain); paintWx(); };
  if (key && wxCache[key]) { paintWx(); return; }
  var d = null, h;
  try {
    var rec = key ? await pdfdb.get(key) : null;
    if (!rec) { show('<div class="card"><p style="margin:0;font-size:13px">The saved OFP is no longer on this device, so weather and NOTAMs cannot be read. Load it again on the Preflight tab.</p></div>'); return; }
    await ensureLibs();
    d = await window.pdfjsLib.getDocument({ data: new Uint8Array(rec.buf.slice(0)) }).promise;
    var r = await window.OFPHL.wxInfo(d, { takeoffAlt: F && F.takeoffAlternate ? F.takeoffAlternate.apt : null, etopsEntry: F && F.etopsAnalysis ? F.etopsAnalysis.entryAirport : null, etopsExit: F && F.etopsAnalysis ? F.etopsAnalysis.exitAirport : null });
    if (r.err) h = '<div class="card"><p style="margin:0;font-size:13px"><b>' + esc(r.err) + '</b> Weather and NOTAMs not shown.</p></div>';
    else if (key) { wxCache[key] = r; h = null; } else h = '<div class="grid">' + r.list.map(wxCard).join('') + '</div>' + foot;
  } catch (e) { h = '<div class="card"><p style="margin:0;font-size:13px"><b>Could not read the OFP:</b> ' + esc(e && e.message || e) + '</p></div>'; }
  try { if (d) { window.OFPHL.setDoc(null); d.destroy(); } } catch (e2) {}
  if (h == null) paintWx(); else show(h);
}

/* ======================= ROUTE CHART ======================= */
async function renderChart(v) {
  v.innerHTML = '<div class="sec">Route Chart</div><div id="rcbox"><div class="card"><p style="margin:0;font-size:13px;color:var(--muted)">Loading the map\u2026</p></div></div>';
  var box = v.querySelector('#rcbox');
  try {
    await loadScript('routechart.js');
    var haveData = true;
    try { await loadScript('routechart-data.js'); } catch (e1) { haveData = false; }
    var D = haveData ? window.RCDATA : null, saved = null;
    try { saved = JSON.parse(localStorage.getItem(window.FP && window.FP.AOA_KEY || 'orca_aoa') || 'null'); } catch (e2) {}
    if (!v.isConnected) return;
    var M = window.RouteChart.build(F, W, D && D.ap, window.FP && window.FP.FM, saved);
    if (M.pts.length < 2) { box.innerHTML = '<div class="card"><p style="margin:0;font-size:13px">No route points were read from this OFP, so there is no chart.</p></div>'; return; }
    window.RouteChart.mount(box, M, D);
  } catch (e) { box.innerHTML = '<div class="card"><p style="margin:0;font-size:13px"><b>Could not draw the chart:</b> ' + esc(e && e.message || e) + '</p></div>'; }
}

/* ======================= ALTERNATE ======================= */
function renderAlt(v) {
  var o = '';
  F.navlogs.slice(1).forEach(function (log) {
    o += '<div class="sec">' + esc(log.label) + ' (from destination – reference)</div>' + renderLog(log, true);
  });
  v.innerHTML = o;
  // read-only alternate rows need the dynamic cells blanked
  $$('.wp', v).forEach(function (r) { var e = $('[data-eta]', r); });
}

/* ======================= NOTES / RAW ======================= */
function renderNotes(v) {
  var o = '<div class="grid">';
  o += '<div class="card"><h3>Parse check</h3><table class="kv">' + F.checks.map(function (c) {
    return '<tr class="' + (c.ok ? 'ok-row' : 'bad-row') + '"><td>' + (c.ok ? '✓' : '⚠') + ' ' + esc(c.name) + '</td><td class="r">' + esc(c.detail) + '</td></tr>';
  }).join('') + '</table><p style="color:var(--muted);font-size:12.5px;margin:8px 0 0">These tie the parsed nav log back to totals printed elsewhere on the plan (fuel ladder, distance, time). If one fails, compare against the PDF before relying on this view.</p></div>';
  if (F.terrain && F.terrain.length) o += '<div class="card"><h3>Critical terrain scenario</h3><div class="lines">' + F.terrain.map(function (x) { return '<div class="mono" style="font-size:12.5px">' + esc(x) + '</div>'; }).join('') + '</div></div>';
  if (F.releaseRemarks && F.releaseRemarks.length) o += '<div class="card wide"><h3>Additional dispatcher release remarks</h3><pre class="raw">' + esc(F.releaseRemarks.join('\n')) + '</pre></div>';
  o += '<div class="card wide"><h3>Entries on this device</h3><div class="ctl" style="margin:0"><button class="btn" id="clearEntries">Clear all ATA / fuel / notes for this flight</button><button class="btn" id="delFlight">Remove this flight from the device</button></div></div>';
  o += '<div class="card wide"><h3>Extracted OFP text (for cross-checking)</h3><pre class="raw">' + esc((F.raw || []).join('\n')) + '</pre></div>';
  o += '</div>';
  v.innerHTML = o;
}

/* ======================= PDF loading ======================= */
function busy(msg) { try { window.dispatchEvent(new CustomEvent('navlogbusy', { detail: msg })); } catch (e) {} if (msg == null) { $('#busy').classList.add('hide'); return; } $('#busy').classList.remove('hide'); $('#busyMsg').textContent = msg; }
var libsP = null;
function loadScript(u) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = u; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + u + '. Open the app once while online.')); }; document.head.appendChild(s); }); }
function ensureLibs() {
  if (!libsP) libsP = loadScript('vendor/pdf.min.js').then(function () { return loadScript('navlog-parser.js'); }).then(function () {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  }).catch(function (e) { libsP = null; throw e; });
  return libsP;
}
var PARSER_V = 6;   // bump whenever navlog-parser.js changes what it extracts: saved flights are then re-read from their stored PDF
async function readPdf(raw, say) {
  await ensureLibs();
  var buf = new Uint8Array(raw);
  var doc = await window.pdfjsLib.getDocument({ data: buf }).promise;
  var pages = [], sawOFP = false, stoppedAt = 0;
  for (var i = 1; i <= doc.numPages; i++) {
    say('Reading flight plan page ' + i + '…');
    var pg = await doc.getPage(i);
    var tc = await pg.getTextContent();
    pages.push(tc.items);
    var txt = tc.items.map(function (x) { return x.str; }).join(' ').replace(/\s+/g, ' ');
    if (/OPERATIONAL FLIGHTPLAN PG/.test(txt)) sawOFP = true;
    if (sawOFP && /END - OFP/.test(txt)) { stoppedAt = i; break; }   // everything after (winds, MEL/LOG docs, NOTAMs) is not used
  }
  say('Building nav log…');
  var parsed = window.NavLogParser.parsePages(pages);
  if (!parsed.ok && stoppedAt && stoppedAt < doc.numPages) {   // safety net: if the short read failed, read the rest and try again
    for (var j = stoppedAt + 1; j <= doc.numPages; j++) { say('Reading page ' + j + ' of ' + doc.numPages + '…'); var pg2 = await doc.getPage(j); pages.push((await pg2.getTextContent()).items); }
    parsed = window.NavLogParser.parsePages(pages);
  }
  if (!parsed.ok) throw new Error(parsed.error || 'Could not parse this flight plan.');
  parsed.pv = PARSER_V;
  parsed.navlogs.forEach(function (l, n) { l._n = n; });
  return parsed;
}
/* saved flights keep their parsed copy; when the parser improves, re-read each saved PDF so old flights get the fix too */
async function upgradeStored() {
  var rec = store.get('navlog:recent') || [], V = PARSER_V;
  for (var i = 0; i < rec.length; i++) {
    var k = rec[i].key, f = store.get('navlog:f:' + k);
    if (!f || f.pv === V) continue;
    try {
      var r = await pdfdb.get(k);
      if (!r || !r.buf) continue;
      busy('Updating saved flight ' + rec[i].title + '…');
      var p = await readPdf(r.buf.slice(0), busy);
      if (flightKey(p) === k) store.set('navlog:f:' + k, p);
    } catch (e) { console.log('upgradeStored', e && e.message); }
  }
  busy(null);
}
async function loadPdf(file) {
  try {
    busy('Opening ' + file.name + '…');
    var raw = await file.arrayBuffer(); var rawCopy = raw.slice(0);
    var parsed = await readPdf(raw, busy);
    busy(null);
    var key0 = flightKey(parsed), sv = store.get('navlog:s:' + key0);
    var nPass = sv ? Object.keys(sv.pass || {}).filter(function (k) { return sv.pass[k]; }).length : 0;
    var hasE = sv && (nPass || Object.keys(sv.note || {}).length || Object.keys(sv.chk || {}).length || Object.keys(sv.txt || {}).length || sv.gateFuel);
    if (hasE) {
      var keep = await askKeep(parsed.header.callsign + ' ' + parsed.header.dep.icao + '\u2192' + parsed.header.arr.icao, nPass);
      if (!keep) { store.del('navlog:s:' + key0); }
    }
    TAB = 'nav';
    try { await pdfdb.put(flightKey(parsed), { buf: rawCopy, name: file.name, saved: Date.now() }); } catch (e3) {}
    setFlight(parsed, true);
  } catch (err) {
    busy(null);
    var msg = err && err.message ? err.message : String(err);
    if (/password/i.test(msg)) msg = 'This PDF is password-protected.';
    try { window.dispatchEvent(new CustomEvent('navlogerror', { detail: msg })); } catch (e2) {}
    if (F) { alert('Couldn’t read that file: ' + msg); } else showEmpty(msg);
  }
}
function openRecent(key) {
  var f = store.get('navlog:f:' + key);
  if (!f) { showEmpty('That flight is no longer stored on this device.'); return; }
  f.navlogs.forEach(function (l, n) { l._n = n; });
  TAB = 'nav'; setFlight(f, false);
}

/* ======================= events ======================= */
var cpFoldOpen = false;   // ETOPS critical fuel card on the Fuel tab: folded closed unless opened (kept while the tab redraws)
root.addEventListener('toggle', function (e) { var d = e.target; if (d && d.dataset && d.dataset.cpfold != null) cpFoldOpen = d.open; }, true);
root.addEventListener('click', function (e) {
  var t = e.target.closest('[data-pass],[data-tap],[data-hfopen],[data-orcago],[data-passcard],[data-undo],[data-lcol],[data-hdrtog],[data-tab],[data-opt],[data-note],[data-recent],[data-copy],#btnOpen,#btnChoose,#btnView,#clearRecent,#btnTheme,#chkPill,#offNow,#offPlan,#jumpNext,#clearEntries,#delFlight');
  if (!t) return;
  if (t.dataset.pass != null) { togglePass(+t.dataset.pass); return; }
  if (t.dataset.tap != null) { var ti = +t.dataset.tap; if (!ST.pass[ti]) togglePass(ti); return; }
  if (t.dataset.hfopen != null) { if (window.OrcaHF) window.OrcaHF.open(); return; }
  if (t.dataset.orcago != null) { if (window.OrcaNav) window.OrcaNav.toChecklist(); return; }
  if (t.dataset.passcard != null) { passCard(); return; }
  if (t.dataset.undo != null) { undoLast(); return; }
  if (t.dataset.hdrtog != null) { ST.hdrOpen = !ST.hdrOpen; saveState(); cardKey = ''; renderCard(); return; }
  if (t.dataset.lcol != null) { ST.logCol = !ST.logCol; saveState(); var lw = $('#lw'); if (lw) lw.classList.toggle('col', !!ST.logCol); cardKey = ''; refreshDynamic(); return; }
  if (t.dataset.tab) { TAB = t.dataset.tab; renderTab(); host.scrollTo(0, 0); return; }
  if (t.dataset.opt) { ST[t.dataset.opt] = !ST[t.dataset.opt]; saveState(); t.classList.toggle('on', ST[t.dataset.opt]); applyFilters(); return; }
  if (t.dataset.note != null) {
    var i = +t.dataset.note, row = $('#w' + i), ex = $('.noterow', row);
    if (ex) { ex.remove(); return; }
    var d = document.createElement('div'); d.className = 'noterow';
    d.innerHTML = '<input type="text" placeholder="Note for ' + esc(W[i].ident) + '" value="' + esc((ST.note || {})[i] || '') + '">';
    row.appendChild(d); var inp = $('input', d); inp.focus();
    inp.addEventListener('input', function () { ST.note[i] = inp.value; saveState(); refreshDynamic(); });
    return;
  }
  if (t.dataset.recent) { openRecent(t.dataset.recent); return; }
  if (t.dataset.copy) { copyText(t.dataset.copy === 'fixes' ? C.fixList(W) : t.dataset.copy === 'route' ? F.atc.route : F.atc.field18, t); return; }
  switch (t.id) {
    case 'btnView': viewPdf(); break;
    case 'clearRecent': if (confirm('Clear all recent flights on this device? This removes their saved entries and PDFs.')) {
      (store.get('navlog:recent') || []).forEach(function (r) { store.del('navlog:f:' + r.key); store.del('navlog:s:' + r.key); });
      store.set('navlog:recent', []); pdfdb.clear().catch(function () {}); F = null; ST = null; KEY = null; showEmpty();
    } break;
    case 'btnOpen': case 'btnChoose': $('#file').value = ''; $('#file').click(); break;
    case 'btnTheme': var th = host.dataset.theme === 'light' ? 'dark' : 'light'; host.dataset.theme = th; t.innerHTML = th === 'light' ? '&#9790;' : '&#9728;'; store.set('navlog:theme', th); break;
    case 'chkPill': openParseCheck(); break;
    case 'offNow': ST.off = nowZ(); saveState(); $('#offIn').value = ST.off; refreshDynamic(); break;
    case 'offPlan': ST.off = F.header.offZ; saveState(); $('#offIn').value = ST.off; refreshDynamic(); break;
    case 'jumpNext': if (ST.logCol) { ST.logCol = false; saveState(); var lw2 = $('#lw'); if (lw2) lw2.classList.remove('col'); cardKey = ''; refreshDynamic(); } var nx = firstOpenIdx(); if (nx >= 0) { var r = $('#w' + nx); if (r) { var off = $('#top').offsetHeight + 60; host.scrollTo({ top: r.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - off - 60, behavior: 'smooth' }); } } break;
    case 'clearEntries': if (confirm('Clear all ATA, fuel, checklist ticks and notes for this flight?')) { var off2 = ST.off; ST = newState(); ST.off = off2; saveState(); renderTab(); } break;
    case 'delFlight': if (confirm('Remove this flight from this device?')) { pdfdb.del(KEY).catch(function () {}); store.del('navlog:f:' + KEY); store.del('navlog:s:' + KEY); store.set('navlog:recent', (store.get('navlog:recent') || []).filter(function (r) { return r.key !== KEY; })); F = null; ST = null; showEmpty(); } break;
  }
});
root.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'file') { if (t.files && t.files[0]) loadPdf(t.files[0]); return; }
  if (t.id === 'offIn') { var n = normHHMM(t.value); if (n) { ST.off = n; t.value = n; saveState(); refreshDynamic(); } else t.value = ST.off; return; }
  if (t.dataset.eta != null) {
    var ei = +t.dataset.eta, ev = t.value.trim();
    if (!ev) { if (ST.eta) delete ST.eta[ei]; }
    else { var en = normHHMM(ev); if (!en) { t.value = fmtZ(mflCalc().est[ei]).replace('Z', ''); return; } ST.eta = ST.eta || {}; ST.eta[ei] = en; }
    saveState(); refreshDynamic(); return;
  }
  if (t.dataset.ata != null) {
    var i = +t.dataset.ata, v = t.value.trim();
    if (!v) { for (var k = i; k < W.length; k++) delete ST.pass[k]; }
    else {
      var nv = normHHMM(v); if (!nv) { t.value = ST.pass[i] ? ST.pass[i].ata : ''; return; }
      if (!ST.pass[i]) for (var k2 = 0; k2 < i; k2++) if (!ST.pass[k2]) ST.pass[k2] = { ata: '', fuel: '', auto: true };
      ST.pass[i] = Object.assign({ fuel: '' }, ST.pass[i] || {}, { ata: nv, auto: false });
      if (i === 0) { ST.off = nv; var oi2 = $('#offIn'); if (oi2) oi2.value = nv; }
    }
    saveState(); applyFilters(); refreshDynamic(); return;
  }
  if (t.dataset.fuel != null) {
    var j = +t.dataset.fuel, fv = (function (x) { return x == null ? '' : String(x); })(fuelIn(t.value));
    if (fv === '') { if (ST.pass[j]) ST.pass[j].fuel = ''; }
    else {
      if (!ST.pass[j]) { for (var k3 = 0; k3 < j; k3++) if (!ST.pass[k3]) ST.pass[k3] = { ata: '', fuel: '', auto: true }; ST.pass[j] = { ata: nowZ(), fuel: '', auto: false }; }
      ST.pass[j].fuel = fv;
    }
    saveState(); applyFilters(); refreshDynamic(); return;
  }
  if (t.dataset.chk != null) { ST.chk[t.dataset.chk] = t.checked; saveState(); var lb = t.closest('label'); if (lb && lb.closest('.cl')) lb.classList.toggle('done', t.checked); return; }
});
root.addEventListener('input', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.txt != null) { ST.txt[t.dataset.txt] = t.value; saveState(); }
});
root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });

var drop = $('#drop');
['dragenter', 'dragover'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
root.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) loadPdf(f); });

setInterval(function () { var d = new Date(); $('#zulu').textContent = pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; }, 1000);
(function () { var d = new Date(); $('#zulu').textContent = pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; })();
window.addEventListener('resize', function () { host.style.setProperty('--hdrh', ($('#top').offsetHeight || 96) + 'px'); });

var th0 = store.get('navlog:theme'); if (th0) { host.dataset.theme = th0; }
// test / integration hook: window.NavLogApp.load(parsedJson)


/* ======================= on-screen keypad ======================= */
/* iPadOS ignores inputmode for a pure number pad, so the entry boxes are readonly + inputmode="none" and use this keypad instead.
   ATA / EST / takeoff: up to 4 digits (1015). Fuel boxes: up to 4 digits, decimal inserted automatically (194 shows 19.4, 1045 shows 104.5). */
var kpad = FPKeypad.create({ root: root, scroller: host });
api.keypadClose = kpad.close;

/* ======================= keep / fresh dialog ======================= */
var kstyle = document.createElement('style');
kstyle.textContent = '#kd{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:20px}#kd[hidden]{display:none}#kd .kb{max-width:440px;width:100%;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px;color:var(--text);font:15px -apple-system,Helvetica,Arial,sans-serif}#kd h3{margin:0 0 8px;font-size:18px}#kd p{margin:0 0 16px;color:var(--muted);line-height:1.4}#kd .kr{display:flex;gap:10px;flex-wrap:wrap}#kd .kr .btn{flex:1;min-height:48px}';
root.appendChild(kstyle);
var kd = document.createElement('div'); kd.id = 'kd'; kd.hidden = true;
kd.innerHTML = '<div class="kb"><h3>This flight is already saved</h3><p id="kdt"></p><div class="kr"><button class="btn primary" id="kdk">Keep my entries</button><button class="btn" id="kdf">Start fresh</button></div></div>';
root.appendChild(kd);
function askKeep(title, nPass) {
  return new Promise(function (res) {
    $('#kdt').textContent = title + ' has entries on this device' + (nPass ? ' (' + nPass + ' waypoints marked passed)' : '') + '. Keep them, or clear them and start this plan fresh?';
    try { window.dispatchEvent(new CustomEvent('navlogask')); } catch (e) {}
    kd.hidden = false;
    function done(v) { kd.hidden = true; kd.removeEventListener('click', h); res(v); }
    function h(e) { var id = e.target && e.target.id; if (id === 'kdk') done(true); else if (id === 'kdf') done(false); }
    kd.addEventListener('click', h);
  });
}

/* ======================= stored PDF viewer ======================= */
var vstyle = document.createElement('style');
vstyle.textContent = '#pv{position:fixed;inset:0;z-index:9999;background:#05090e;display:flex;flex-direction:column}#pv[hidden]{display:none}#pv .pvh{flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px;background:#0d1928;border-bottom:2px solid #004b87;color:#e7eef6;font:700 14px -apple-system,Helvetica,Arial,sans-serif}#pv .pvh{padding-top:max(56px,calc(env(safe-area-inset-top,0px) + 8px));padding-left:max(14px,env(safe-area-inset-left,0px));padding-right:max(14px,env(safe-area-inset-right,0px))}#pv button{font:600 14px -apple-system,Helvetica,Arial,sans-serif;min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;border:1px solid #233245;background:#182534;color:#e7eef6;touch-action:manipulation;cursor:pointer}#pv button.primary{background:#4cc3ff;border-color:#4cc3ff;color:#04121c;font-weight:700}#pv .pvh span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#pv .pvb{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px;text-align:center}#pv .pvb{padding-top:max(44px,env(safe-area-inset-top,0px));touch-action:pan-x pan-y;overscroll-behavior:contain;position:relative;text-align:left}#pv #pvw{transform-origin:0 0;width:max-content;min-width:100%}#pv canvas{max-width:none;background:#fff;margin:0;display:block}#pv .pvm{color:#8fa3b8;padding:30px;font:14px -apple-system,Helvetica,Arial,sans-serif}';
vstyle.textContent += '.pvf{position:absolute;right:14px;bottom:14px;z-index:5;touch-action:none;user-select:none;-webkit-user-select:none}#pv .pvbub{width:56px;height:56px;min-width:56px;padding:0;border-radius:18px;background:rgba(30,40,56,.82);border:1px solid #4a6384;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 18px #0007;transition:opacity .25s}#pv .pvbub svg{width:26px;height:26px;stroke:#dbe9fb;fill:none;stroke-width:2;stroke-linecap:round;transition:transform .25s}.pvf.idle .pvbub{opacity:.45}.pvf.open .pvbub svg{transform:rotate(90deg)}.pvf .pvmenu{position:absolute;right:0;bottom:66px;display:flex;flex-direction:column;gap:8px;opacity:0;pointer-events:none;transform:translateY(8px) scale(.96);transform-origin:bottom right;transition:opacity .18s,transform .18s}.pvf.left .pvmenu{right:auto;left:0;transform-origin:bottom left}.pvf.down .pvmenu{bottom:auto;top:66px;transform:translateY(-8px) scale(.96);transform-origin:top right}.pvf.down.left .pvmenu{transform-origin:top left}.pvf.open .pvmenu{opacity:1;pointer-events:auto;transform:none}#pv .pvmenu button{text-transform:none;letter-spacing:0;white-space:nowrap;min-width:150px;min-height:50px;border-radius:14px;border:1px solid #4a6384;background:rgba(24,34,48,.94);color:#e6eef9;font:600 15px -apple-system,Helvetica,Arial,sans-serif;display:flex;align-items:center;gap:10px;padding:0 14px}#pv .pvmenu button b{font:700 20px -apple-system,Helvetica,Arial,sans-serif;width:22px;text-align:center;color:#4cc3ff}#pv .pvmenu button.primary{background:#4cc3ff;border-color:#4cc3ff;color:#04121c}#pv .pvmenu button.primary b{color:#04121c}';
document.head.appendChild(vstyle);
var pv = document.createElement('div'); pv.id = 'pv'; pv.hidden = true;
pv.innerHTML = '<span id="pvt" hidden>OFP</span><div class="pvb" id="pvb"></div><div class="pvf" id="pvf"><div class="pvmenu"><button class="btn" id="pvp"><b>+</b>Zoom in</button><button class="btn" id="pvm"><b>\u2212</b>Zoom out</button><button class="btn" id="pvz"><b><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg></b><span>Fit width</span></button><button class="btn primary" id="pvc"><b>\u00d7</b>Close</button></div><button class="pvbub" id="pvbub" aria-label="Viewer menu" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div>';
document.body.appendChild(pv);
var pvDoc = null, pvZoom = 1, pvToken = 0, pvIO = null, pvSlots = [], pvBase = 0, pvAsp = 1.294, pvVis = {}, pvTimer = 0, pvBusy = {};
var PV_MAX = 4, PV_MAXPX = 9e6;
function pvSize() { var w = Math.floor(pvBase * pvZoom); return { w: w, h: Math.floor(w * pvAsp), gap: Math.round(w * 0.025) }; }
function pvLayout() {
  var z = pvSize();
  pvSlots.forEach(function (d) {
    d.style.width = z.w + 'px'; d.style.height = z.h + 'px'; d.style.borderBottomWidth = z.gap + 'px';
    var c = d.querySelector('canvas'); if (c) { c.style.width = z.w + 'px'; c.style.height = z.h + 'px'; }
  });
  pv.querySelector('#pvz span').textContent = pvZoom === 1 ? 'Fit width' : Math.round(pvZoom * 100) + '%';
}
async function pvDraw(d) {
  var n = +d.dataset.pg, z = pvSize(), tok = pvToken;
  if (pvBusy[n] || (d.firstChild && +d.dataset.rw === z.w)) return;
  pvBusy[n] = 1;
  try {
    var pg = await pvDoc.getPage(n), vp0 = pg.getViewport({ scale: 1 });
    var dpr = Math.min(window.devicePixelRatio || 1, 2), q = Math.min(dpr, Math.sqrt(PV_MAXPX / (z.w * z.h)));
    var vp = pg.getViewport({ scale: (z.w / vp0.width) * q });
    var cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    if (tok !== pvToken || !pvVis[n]) return;
    var z2 = pvSize(); cv.style.cssText = 'width:' + z2.w + 'px;height:' + z2.h + 'px;display:block';
    d.replaceChildren(cv); d.dataset.rw = z.w;
  } catch (e) { } finally { pvBusy[n] = 0; }
  if (tok === pvToken && pvVis[n] && +d.dataset.rw !== pvSize().w) pvDraw(d);
}
function pvRedrawSoon() {
  clearTimeout(pvTimer);
  pvTimer = setTimeout(function () { pvSlots.forEach(function (d) { if (pvVis[+d.dataset.pg]) pvDraw(d); }); }, 140);
}
function setZoom(z, fx, fy) {
  var body = pv.querySelector('#pvb'), nz = Math.max(1, Math.min(PV_MAX, Math.round(z * 100) / 100));
  if (nz === pvZoom || !pvDoc) { var w0 = pv.querySelector('#pvw'); if (w0) w0.style.transform = ''; return; }
  var wrap = pv.querySelector('#pvw'); if (fx == null) { fx = body.clientWidth / 2; fy = body.clientHeight / 2; }
  var r = nz / pvZoom, cx = body.scrollLeft + fx - wrap.offsetLeft, cy = body.scrollTop + fy - wrap.offsetTop;
  pvZoom = nz; wrap.style.transform = ''; pvLayout();
  body.scrollLeft = cx * r + wrap.offsetLeft - fx; body.scrollTop = cy * r + wrap.offsetTop - fy;
  pvRedrawSoon();
}
(function () {
  var d0 = 0, z0 = 1, sc = 1, on = false, cx = 0, cy = 0, f2x = 0, f2y = 0, lastTap = 0, lx = 0, ly = 0;
  function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
  var body = pv.querySelector('#pvb');
  function focal(e) { var rc = body.getBoundingClientRect(); return [(e.touches[0].clientX + e.touches[1].clientX) / 2 - rc.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - rc.top]; }
  body.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2 && pvDoc) {
      var w = pv.querySelector('#pvw'); if (!w) return;
      on = true; d0 = dist(e.touches); z0 = pvZoom; sc = 1;
      var f = focal(e); f2x = f[0]; f2y = f[1];
      cx = body.scrollLeft + f2x - w.offsetLeft; cy = body.scrollTop + f2y - w.offsetTop;
      w.style.transformOrigin = '0 0'; w.style.willChange = 'transform';
    }
  }, { passive: true });
  body.addEventListener('touchmove', function (e) {
    if (!on || e.touches.length !== 2) return;
    e.preventDefault();
    var w = pv.querySelector('#pvw'); if (!w) return;
    sc = Math.max(1 / z0, Math.min(PV_MAX / z0, dist(e.touches) / d0));
    var f = focal(e); f2x = f[0]; f2y = f[1];
    var tx = f2x + body.scrollLeft - w.offsetLeft - sc * cx, ty = f2y + body.scrollTop - w.offsetTop - sc * cy;
    w.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
  }, { passive: false });
  function end(e) {
    if (on) {
      if (e.touches.length >= 2) return;
      on = false; var w = pv.querySelector('#pvw'); if (!w) return;
      var nz = Math.max(1, Math.min(PV_MAX, Math.round(z0 * sc * 100) / 100));
      w.style.transform = ''; w.style.willChange = '';
      if (Math.abs(nz - pvZoom) < 0.01) return;
      var r = nz / pvZoom; pvZoom = nz; pvLayout();
      body.scrollLeft = cx * r + w.offsetLeft - f2x; body.scrollTop = cy * r + w.offsetTop - f2y;
      pvRedrawSoon(); return;
    }
    if (e.type === 'touchend' && e.changedTouches.length === 1 && e.touches.length === 0 && pvDoc) {
      var t = e.changedTouches[0], now = Date.now(), near = Math.abs(t.clientX - lx) + Math.abs(t.clientY - ly) < 30;
      if (now - lastTap < 320 && near) {
        var rc = body.getBoundingClientRect(); lastTap = 0;
        if (pvZoom > 1.05) setZoom(1, t.clientX - rc.left, t.clientY - rc.top); else setZoom(2.5, t.clientX - rc.left, t.clientY - rc.top);
      } else { lastTap = now; lx = t.clientX; ly = t.clientY; }
    }
  }
  body.addEventListener('touchend', end, { passive: true });
  body.addEventListener('touchcancel', end, { passive: true });
})();
async function pvRender() {
  var tok = ++pvToken, body = pv.querySelector('#pvb'); body.innerHTML = '<div id="pvw"></div>'; var wrap = body.firstChild;
  if (pvIO) { pvIO.disconnect(); pvIO = null; }
  pvVis = {}; pvBusy = {}; pvSlots = [];
  pvBase = body.clientWidth - 20;
  var p1 = await pvDoc.getPage(1), v1 = p1.getViewport({ scale: 1 }); pvAsp = v1.height / v1.width;
  if (tok !== pvToken) return;
  for (var i = 1; i <= pvDoc.numPages; i++) {
    var d = document.createElement('div'); d.dataset.pg = i;
    d.style.cssText = 'margin:0;background:#fff;position:relative;box-sizing:content-box;border-bottom:0 solid #05090e';
    wrap.appendChild(d); pvSlots.push(d);
  }
  pvLayout();
  pvIO = new IntersectionObserver(function (es) {
    es.forEach(function (en) {
      var n = +en.target.dataset.pg;
      if (en.isIntersecting) { pvVis[n] = 1; pvDraw(en.target); }
      else { pvVis[n] = 0; var c = en.target.querySelector('canvas'); if (c && !pvBusy[n]) { c.width = c.height = 1; en.target.removeChild(c); delete en.target.dataset.rw; } }
    });
  }, { root: body, rootMargin: '500px 0px' });
  pvSlots.forEach(function (d) { pvIO.observe(d); });
}
function pdfKey() { if (KEY) return KEY; var rec = store.get('navlog:recent') || []; return rec.length ? rec[0].key : null; }   // the open flight, else the last saved one
async function viewPdf() {
  var rec = null, pk = pdfKey();
  try { rec = pk ? await pdfdb.get(pk) : null; } catch (e) {}
  pv.hidden = false; var body = pv.querySelector('#pvb');
  if (!rec) { pv.querySelector('#pvt').textContent = 'OFP'; body.innerHTML = '<div class="pvm">The saved OFP is no longer on this device. Load it again on the Preflight tab.</div>'; return; }
  pv.querySelector('#pvt').textContent = rec.name || 'Flight plan';
  body.innerHTML = '<div class="pvm">Opening…</div>';
  try {
    await ensureLibs(); pvZoom = 1;
    pvDoc = await window.pdfjsLib.getDocument({ data: new Uint8Array(rec.buf.slice(0)) }).promise;
    await pvRender();
  } catch (e) { body.innerHTML = '<div class="pvm">Could not open the saved PDF: ' + esc(e && e.message || e) + '</div>'; }
}
pv.addEventListener('click', function (e) {
  var bt = e.target && e.target.closest && e.target.closest('button'), id = bt ? bt.id : (e.target && e.target.id);
  if (id === 'pvc') { window.dispatchEvent(new Event('navlogpdfclosed')); pv.hidden = true; pvToken++; if (pvIO) { pvIO.disconnect(); pvIO = null; } pvDoc = null; pv.querySelector('#pvb').innerHTML = ''; }
  else if (id === 'pvz') { if (!pvDoc) return; setZoom(1); }
  else if (id === 'pvp') { if (!pvDoc) return; setZoom(pvZoom * 1.4); }
  else if (id === 'pvm') { if (!pvDoc) return; setZoom(pvZoom / 1.4); }
});
(function () {
  var fab = pv.querySelector('#pvf'), bub = pv.querySelector('#pvbub'), idleT = 0, drag = null, KEYP = 'navlog:pvfab';
  function wake() { fab.classList.remove('idle'); clearTimeout(idleT); if (!fab.classList.contains('open')) idleT = setTimeout(function () { fab.classList.add('idle'); }, 2500); }
  function setOpen(o) { fab.classList.toggle('open', o); bub.setAttribute('aria-expanded', o ? 'true' : 'false'); wake(); }
  function orient() { fab.classList.toggle('down', fab.offsetTop < 260); fab.classList.toggle('left', fab.offsetLeft + 28 < pv.clientWidth / 2); }
  function put(left, top) {
    fab.style.right = 'auto'; fab.style.bottom = 'auto';
    fab.style.left = Math.max(6, Math.min(pv.clientWidth - 62, left)) + 'px'; fab.style.top = Math.max(40, Math.min(pv.clientHeight - 62, top)) + 'px'; orient();
  }
  function restore() {
    var s = null; try { s = JSON.parse(localStorage.getItem(KEYP) || 'null'); } catch (e) { }
    if (s && pv.clientWidth) put(s.side === 'l' ? 14 : pv.clientWidth - 70, s.y);
    else { fab.style.left = ''; fab.style.top = ''; fab.style.right = '14px'; fab.style.bottom = '14px'; orient(); }
  }
  window.pvfabRestore = restore;
  bub.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, l: fab.offsetLeft, t: fab.offsetTop, m: false }; try { bub.setPointerCapture(e.pointerId); } catch (x) { } wake(); });
  bub.addEventListener('pointermove', function (e) {
    if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.m && Math.abs(dx) + Math.abs(dy) > 6) { drag.m = true; setOpen(false); }
    if (drag.m) put(drag.l + dx, drag.t + dy);
  });
  function up() {
    if (!drag) return; var d = drag; drag = null;
    if (d.m) {
      var left = fab.offsetLeft + 28 < pv.clientWidth / 2;
      fab.style.transition = 'left .2s'; fab.style.left = (left ? 14 : pv.clientWidth - 70) + 'px';
      setTimeout(function () { fab.style.transition = ''; orient(); }, 220);
      try { localStorage.setItem(KEYP, JSON.stringify({ side: left ? 'l' : 'r', y: fab.offsetTop })); } catch (e) { }
    } else setOpen(!fab.classList.contains('open'));
  }
  bub.addEventListener('pointerup', up);
  bub.addEventListener('pointercancel', function () { drag = null; });
  fab.querySelector('.pvmenu').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.id !== 'pvc') wake(); });
  pv.querySelector('#pvb').addEventListener('pointerdown', function () { if (fab.classList.contains('open')) setOpen(false); });
  window.addEventListener('resize', function () { if (!pv.hidden) restore(); });
  new MutationObserver(function () { if (!pv.hidden) { setOpen(false); restore(); wake(); } }).observe(pv, { attributes: true, attributeFilter: ['hidden'] });
})();
function updView() {
  var b = $('#btnView'); if (!b) return;
  if (!KEY) { b.hidden = true; return; }
  var k = KEY; pdfdb.get(k).then(function (r) { if (k === KEY) b.hidden = !r; }).catch(function () { b.hidden = true; });
}
/* Index button and status dot: mirror the main header controls (hidden there while the Nav Log is showing) */
(function () {
  function wire() {
    var bi = $('#btnIdx'), dot = $('#navDot'); if (!bi || !dot) return;
    bi.addEventListener('click', function () { var m = document.getElementById('idxBtn'); if (m) m.click(); });
    var st = document.getElementById('status'); if (!st) return;
    function sync() { dot.className = 'sdot ' + (st.classList.contains('ok') ? 'ok' : st.classList.contains('bad') ? 'bad' : 'wait'); dot.title = st.title || st.textContent; }
    new MutationObserver(sync).observe(st, { attributes: true, childList: true, characterData: true, subtree: true }); sync();
  }
  wire();
})();
var preRoot = null, fmcMode = false;
api.setFmc = function (on) { fmcMode = !!on; var b = preRoot && preRoot.querySelector('.pre'); if (b) b.classList.toggle('fmcmode', fmcMode); };

/* Parse check card. Lives under the OFP bar on the Preflight page (mountParse) and opens from the Nav Log check pill.
   Returns { inner, lvl, pk, conf }. */
function parseCardHtml() {
  var G = F, h = G.header, rt = G.routing || {}, pk = parseInfo(), pck = 'navlog:pchk:' + KEY, conf = !!store.get(pck);
  function kf1(lb) { return (Math.round(lb / 100) / 10).toFixed(1); }
  var cs = String((G.atc && G.atc.callsign) || h.callsign || '').replace(/^([A-Z]{2,3})0+(?=\d)/, '$1');
  var NF = '<span style="color:var(--warn);font-size:13px">not found</span>';
  function cmp(l, v) { return '<tr' + (v == null || v === '' ? ' class="nfr"' : '') + '><td>' + l + '</td><td class="r mono">' + (v == null || v === '' ? NF : esc(v)) + '</td></tr>'; }
  var pt = G.fuel && G.fuel.planTO, rf = G.fuel && G.fuel.remf;
  var cmpRows = cmp('Flight', cs || h.flightKey) + cmp('Date', h.dateLocal) + cmp('Route', h.dep && h.arr ? h.dep.icao + ' \u2192 ' + h.arr.icao : '') + cmp('Tail / type', h.tail && h.type ? h.tail + ' \u00b7 ' + h.type : '') +
    cmp('Fuel at departure', pt && pt.fuel != null ? kf1(pt.fuel) : '') + cmp('Fuel at destination (REMF)', rf && rf.fuel != null ? kf1(rf.fuel) : '') + cmp('Route distance', rt.dist != null ? rt.dist + ' NM' : '') +
    cmp('Time en route', h.ete) + cmp('Fixes', pk.nwp ? String(pk.nwp) : '');
  var ckRows = PCK_NAMES.map(function (n) {
    var c = pk.have[n], nme = PCK_SHORT[n] || n;
    if (!c) return '<tr class="bad-row"><td>\u26a0 ' + esc(nme) + '</td><td class="r mono">not run</td></tr>';
    return '<tr class="' + (c.ok ? 'ok-row' : 'bad-row') + '"><td>' + (c.ok ? '\u2713' : '\u26a0') + ' ' + esc(nme) + '</td><td class="r mono">' + esc(c.detail) + '</td></tr>';
  }).join('');
  var ids = pk.flagged.map(function (i) { return W[i] ? esc(W[i].ident) : ''; }).filter(Boolean);
  var vd = pk.hard ? '<div class="pvd rd"><b>Could not read this plan</b><small>Only ' + pk.nwp + ' waypoint' + (pk.nwp === 1 ? '' : 's') + ' found. Do not use the app for this flight.</small></div>'
    : pk.lvl === 'ok' ? '<div class="pvd ok"><b>All ' + pk.total + ' checks passed</b><small>Now match the values below to the paper OFP.</small></div>'
    : '<div class="pvd am"><b>' + (pk.flagged.length ? pk.flagged.length + ' fix' + (pk.flagged.length === 1 ? '' : 'es') + ' need a look against the PDF' : pk.failed.length ? pk.failed.length + ' check' + (pk.failed.length === 1 ? '' : 's') + ' failed' : pk.passed + ' of ' + pk.total + ' checks passed' + (pk.notRun.length ? ' \u00b7 ' + pk.notRun.length + ' not run' : '')) + '</b><small>' +
      (pk.flagged.length ? esc(ids.slice(0, 3).join(', ')) + (ids.length > 3 ? ' and ' + (ids.length - 3) + ' more' : '') + ': a value does not tie. The error may be at the fix before. ' : '') + (pk.unread.length ? pk.unread.length + ' item' + (pk.unread.length === 1 ? ' was' : 's were') + ' not read. Take ' + (pk.unread.length === 1 ? 'it' : 'them') + ' from the PDF yourself.' : '') + (!pk.flagged.length && !pk.unread.length ? 'Compare with the PDF before relying on this plan.' : '') + '</small></div>';
  var btns = pk.hard ? '<button type="button" class="pbt p" data-pload="1">Load a different file</button>'
    : (pk.flagged.slice(0, 2).map(function (i, n) { return '<button type="button" class="pbt' + (n ? '' : ' p') + '" data-pfix="' + i + '">' + (n ? 'Next flagged fix \u00b7 ' : 'Go to ') + esc(W[i].ident) + '</button>'; }).join('')) +
      '<button type="button" class="pbt' + (pk.flagged.length ? '' : ' p') + '" data-pconf="1">' + (pk.lvl === 'ok' ? 'Looks right \u00b7 close' : 'Checked against the PDF \u00b7 carry on') + '</button>';
  var inner = vd + (pk.hard ? '' : '<h4 class="psh">COMPARE WITH THE PDF</h4><table class="kv">' + cmpRows + '</table>') + '<h4 class="psh">CHECKS</h4><table class="kv">' + ckRows + '</table>' +
    (pk.unread.length ? '<div class="pcant"><b>Not read:</b> ' + esc(pk.unread.join(' \u00b7 ')) + '</div>' : '') +
    (pk.hard ? '<div class="pcant"><b>Try:</b> load the original OFP PDF, not a photo or a print of a screen.</div>' : '') + '<div class="pbts">' + btns + '</div>' +
    '<p class="pnote2">Passing shows the numbers agree with each other. Your read of the paper OFP is the other half.</p>';
  return { inner: inner, lvl: pk.lvl, pk: pk, conf: conf };
}
var parRoot = null;
function renderParse() {
  if (!parRoot) return;
  var box = parRoot.querySelector('.pcard'); if (!box) return;
  if (!F || !ST) { box.innerHTML = ''; window.dispatchEvent(new CustomEvent('navlogparse', { detail: null })); return; }
  var p;
  try { p = parseCardHtml(); } catch (e) { box.innerHTML = ''; return; }
  box.innerHTML = p.inner;
  var fresh = !p.conf && !PSEEN[KEY]; if (fresh) PSEEN[KEY] = 1;
  window.dispatchEvent(new CustomEvent('navlogparse', { detail: { lvl: p.lvl, passed: p.pk.passed, total: p.pk.total, unread: p.pk.unread.length, flagged: p.pk.flagged.length, hard: p.pk.hard, open: fresh } }));
}
api.mountParse = function (host) {
  if (parRoot) return;
  parRoot = host.attachShadow({ mode: 'open' });
  parRoot.innerHTML = CSS_LINK + '<div class="nl pre pcard" style="height:auto;overflow:visible"></div>';
  parRoot.addEventListener('click', function (e) {
    var q = e.target.closest && e.target.closest('[data-pfix],[data-pconf],[data-pload]'); if (!q) return;
    if (q.dataset.pfix != null) { window.dispatchEvent(new Event('navlogparsefold')); jumpFix(+q.dataset.pfix); return; }
    if (q.dataset.pload != null) { window.dispatchEvent(new Event('navlogparsefold')); var fi = root.querySelector('#file'); if (fi) fi.click(); return; }
    if (q.dataset.pconf != null) { if (KEY) store.set('navlog:pchk:' + KEY, 1); window.dispatchEvent(new Event('navlogparsefold')); }
  });
  renderParse();
};
api.mountPre = function (host) {
  if (preRoot) return;
  preRoot = host.attachShadow({ mode: 'open' });
  preRoot.innerHTML = CSS_LINK + '<style>.pre .pi td.v{font-family:var(--mono);font-size:19px;font-weight:600;white-space:nowrap}.pre .pi td.t{text-align:right}.pre .pi .tg{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.05em;padding:2px 7px;border-radius:5px;border:1px solid currentColor;white-space:nowrap}.pre .pi .tg.up{color:var(--good)}.pre .pi .tg.man{color:var(--warn)}.pre .actype{font-family:var(--mono);font-size:13px;font-weight:600;color:var(--muted);margin-left:8px}.pre .card>h3.fold{cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin:-12px -14px 6px;padding:14px;min-height:48px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}.pre .card>h3.fold:active{background:rgba(43,140,255,.12)}.pre .card.col>h3.fold{margin-bottom:-12px}.pre .card>h3.fold:after{content:"\\25BE";color:var(--muted)}.pre .card.col>h3.fold:after{content:"\\25B8"}.pre .card.col>:not(h3.fold){display:none}.pre .src{font-size:12px;color:var(--muted);margin:0 2px 8px}.pre .grid{align-items:start}.pre .jump{display:flex;gap:8px;flex-wrap:nowrap;overflow-x:auto;margin:0 0 10px;position:sticky;top:0;z-index:5;background:var(--bg);padding:4px 0 6px;-webkit-overflow-scrolling:touch}\n.pre .jump button{flex:none}.pre .jump button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:600 14px inherit;touch-action:manipulation}.pre .jump button:active{background:rgba(43,140,255,.2)}</style><div class="nl pre" style="height:auto;overflow:visible"></div>';
  FPKeypad.create({ root: preRoot, scroller: host });
  preRoot.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copyroute]'); if (!b) return;
    e.stopPropagation();
    var txt = (F && F.atc && F.atc.route) || '', done = function (ok) { b.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(function () { b.textContent = 'Copy route'; }, 1600); };
    var fb = function () { try { var t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); document.body.removeChild(t); done(ok); } catch (x) { done(false); } };
    try { navigator.clipboard.writeText(txt).then(function () { done(true); }, fb); } catch (x) { fb(); }
  });
  function piSave() {
    if (!piCtx || !preRoot) return;
    var v = {}, ed = false;
    PI_F.forEach(function (f) {
      var i = preRoot.querySelector('[data-pi="' + f + '"]'), u = preRoot.querySelector('[data-piundo="' + f + '"]'); if (!i) return;
      v[f] = i.value.trim(); var e = v[f] !== piCtx.ofp[f]; if (e) ed = true;
      i.classList.toggle('ed', e); if (u) u.classList.toggle('show', e);
    });
    PI_F.forEach(function (f) { var sp = preRoot.querySelector('[data-pis="' + f + '"]'); if (sp) sp.textContent = v[f] || '---'; });
    preRoot.querySelectorAll('[data-wlist]').forEach(function (wl) { wl.textContent = windAlts(v.crz, piCtx.type); });
    PI_F.forEach(function (f) { var q = preRoot.querySelector('[data-pisum="' + f + '"]'); if (q) q.textContent = v[f] || '---'; preRoot.querySelectorAll('[data-fsum="' + f + '"]').forEach(function (z) { z.textContent = v[f] || '---'; }); });
    (function () {   // planned weights follow a ZFW edit by the same amount (fuel unchanged)
      var d = window.FmcLoad.zfwShift(piCtx.zfw0, v.zfw, piCtx.ofp.zfw);
      preRoot.querySelectorAll('[data-fmw]').forEach(function (q) { q.textContent = ((+q.dataset.fmw + d) / 1000).toFixed(1); q.style.color = d ? 'var(--warn)' : ''; });
      var wn = preRoot.querySelector('[data-fmwn]'); if (wn) { wn.hidden = !d; var wd = wn.querySelector('[data-fmwd]'); if (wd) wd.textContent = (d > 0 ? '+' : '\u2212') + (Math.abs(d) / 1000).toFixed(1); }
      var wq = preRoot.querySelector('[data-wsum]'); if (wq) wq.textContent = window.FmcLoad.windRange(windAlts(v.crz, piCtx.type));
    })();
    var ps = preRoot.querySelector('[data-pisrc]'); if (ps) ps.textContent = ed ? 'Edited' : 'From OFP \u00b7 k lb';
    var pa = preRoot.querySelector('[data-piall]'); if (pa) pa.classList.toggle('show', ed);
    if (ed) store.set('navlog:pinit', { k: piCtx.k, v: v }); else store.del('navlog:pinit');
  }
  window.addEventListener('ftilechange', function () { var ca = preRoot.querySelector('[data-pcall]'); if (ca) ca.hidden = !ftOpen() && !preRoot.querySelector('.ptile.on'); });
  preRoot.addEventListener('input', function (e) { if (e.target.dataset && e.target.dataset.pi) piSave(); });
  preRoot.addEventListener('click', function (e) {
    var nt = e.target.closest && e.target.closest('[data-fmnotes]');
    if (nt) {
      var on = store.get('navlog:fmnotes') === 0; store.set('navlog:fmnotes', on ? 1 : 0);
      var pg = nt.closest('.fmcpage'); if (pg) pg.classList.toggle('nonotes', !on);
      nt.textContent = 'Notes ' + (on ? 'on' : 'off'); nt.setAttribute('aria-pressed', on); return;
    }
    var fg = e.target.closest && e.target.closest('[data-fmtog]');
    if (fg) {
      var fk = fg.dataset.fmtog; FMOPEN = FMOPEN === fk ? '' : fk;
      preRoot.querySelectorAll('[data-fmstep]').forEach(function (q) { var on = q.dataset.fmstep === FMOPEN; q.classList.toggle('open', on); var hd = q.querySelector('[data-fmtog]'); if (hd) hd.setAttribute('aria-expanded', on ? 'true' : 'false'); });
      var st0 = preRoot.querySelector('[data-fmstep="' + FMOPEN + '"]'); if (st0 && st0.scrollIntoView) st0.scrollIntoView({ block: 'nearest' });
      return;
    }
    var pe = e.target.closest && e.target.closest('[data-piedit]');
    if (pe && !pe.closest('.card').classList.contains('pie')) {   // Edit opens the PERF INIT line, where the values are typed
      FMOPEN = 'perf'; preRoot.querySelectorAll('[data-fmstep]').forEach(function (q) { var on = q.dataset.fmstep === 'perf'; q.classList.toggle('open', on); var hd = q.querySelector('[data-fmtog]'); if (hd) hd.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    }
    if (pe) { var pc = pe.closest('.card'), on = !pc.classList.contains('pie'); pc.classList.toggle('pie', on); pe.textContent = on ? 'Done' : 'Edit'; pc.querySelectorAll('[data-pi]').forEach(function (i) { if (on) i.removeAttribute('readonly'); else i.setAttribute('readonly', ''); }); if (on) { var f1 = pc.querySelector('[data-pi]'); if (f1) f1.focus(); } return; }
    if (e.target.closest && e.target.closest('[data-piall]') && piCtx) { PI_F.forEach(function (f) { var i = preRoot.querySelector('[data-pi="' + f + '"]'); if (i) i.value = piCtx.ofp[f]; }); piSave(); return; }
    var pu = e.target.closest && e.target.closest('[data-piundo]');
    if (pu && piCtx) { var pi = preRoot.querySelector('[data-pi="' + pu.dataset.piundo + '"]'); if (pi) pi.value = piCtx.ofp[pu.dataset.piundo]; piSave(); return; }
    var ub = e.target.closest && e.target.closest('[data-undo],[data-rsvreset]');
    if (ub && rsvCtx) {
      var ks = ub.dataset.undo ? [ub.dataset.undo] : ['farLb', 'farMin', 'target', 'altLb', 'extra'];
      ks.forEach(function (k) { var i = preRoot.querySelector('[data-rsv="' + k + '"]'); if (i) i.value = rsvCtx.ofp[k]; });
      rsvRecalc(); return;
    }
    var tb = e.target.closest && e.target.closest('[data-tile],[data-pclose],[data-pcall]');
    if (!tb) return;
    if (tb.dataset.tile === 'pinit') { window.dispatchEvent(new Event('fmcopen')); return; }   // FMC LOAD has its own page (Preflight > FMC Load)
    var m = store.get('navlog:ptiles') || {};
    if (tb.dataset.pcall != null) { m = {}; } else { var k = tb.dataset.tile || tb.dataset.pclose; m[k] = tb.dataset.tile ? (m[k] ? 0 : 1) : 0; }
    store.set('navlog:ptiles', m);
    var any = false;
    preRoot.querySelectorAll('[data-tile]').forEach(function (t) { var on = !!m[t.dataset.tile]; if (on) any = true; t.classList.toggle('on', on); t.setAttribute('aria-expanded', on ? 'true' : 'false'); var pn = preRoot.querySelector('[data-panel="' + t.dataset.tile + '"]'); if (pn) pn.hidden = !on; });
    var ca = preRoot.querySelector('[data-pcall]'); if (ca) ca.hidden = !any && !ftOpen();
    if (tb.dataset.pcall != null) window.dispatchEvent(new Event('ptilesclose'));
    if (tb.dataset.tile === 'wx' && m.wx) wxInPre();
    if (tb.dataset.tile === 'efuel' && m.efuel) efuelTafs();
    if (tb.dataset.tile && m[tb.dataset.tile]) { var op = preRoot.querySelector('[data-panel="' + tb.dataset.tile + '"]'); if (op && op.scrollIntoView) op.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  renderPre();
};
var ladRoot = null;
api.mountLadder = function (host) {
  if (ladRoot) return;
  ladRoot = host.attachShadow({ mode: 'open' });
  ladRoot.innerHTML = CSS_LINK + '<div class="nl pre" style="height:auto;overflow:visible"></div>';
  renderLadder();
};
function renderLadder() {
  if (!ladRoot) return;
  var box = ladRoot.querySelector('.pre'); if (!box) return;
  var G = F;
  if (!G) {
    var rec = store.get('navlog:recent') || [];
    G = rec.length ? store.get('navlog:f:' + rec[0].key) : null;
  }
  if (!G) {
    var blank = ['INTENDED DEST', 'FAR', 'ACF90', 'ALTN', 'MIN T/O', 'EXTRA', 'PLAN T/O', 'TAXI', 'PLAN GATE', 'REMF'];
    var key = { 'MIN T/O': 1, 'PLAN T/O': 1, 'PLAN GATE': 1, 'REMF': 1 };
    box.innerHTML = '<div class="card"><h3>Fuel ladder</h3><table class="kv fuelbig"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
      blank.map(function (l) { return '<tr class="' + (key[l] ? 'hl' : '') + '"><td>' + l + '</td><td class="r">--:--</td><td class="r">---</td></tr>'; }).join('') +
      '</table><div style="font-size:12px;color:var(--muted);margin-top:8px">Load the OFP on the Preflight tab.</div></div>';
    return;
  }
  var P = fuelParts(G);
  box.innerHTML = '<div class="card"><h3>' + P.ladderTitle + '</h3>' + P.ladder + '</div>' + (P.rd ? '<div class="card" style="margin-top:12px"><h3>' + P.rdTitle + '</h3>' + P.rd + '</div>' : '');
}
// LEGS RTE DATA wind altitudes: CRZ 320 or lower loads 240 300 340 390; 330 or above loads 300 340 390 then 410 (757) or 430 (767).
function windAlts(crz, type) { return window.FmcLoad.windAlts(crz, type); }
function ftOpen() { try { return localStorage.getItem('orca_ft_open') === '1'; } catch (e) { return false; } }
function renderPre() {
  try { renderLadder(); } catch (eL) {}
  try { renderParse(); } catch (eP) {}
  if (!preRoot) return;
  var box = preRoot.querySelector('.pre'); if (!box) return;
  var G = F, stale = false;
  if (!G && !store.get('navlog:blank')) {   // no flight open: keep showing the last saved one so the cards survive a reload
    var rec = store.get('navlog:recent') || [];
    G = rec.length ? store.get('navlog:f:' + rec[0].key) : null; stale = !!G;
  }
  box.classList.toggle('fmcmode', fmcMode);
  if (!G) { box.innerHTML = fmcMode ? '<div class="pnote fmcpage">Load an OFP to see the FMC load.</div>' : ''; return; }
  var C = {}, TS = {}, opened = store.get('navlog:ptiles') || {};
  opened.pinit = 0;
  // Each section is a tile (summary) that opens a panel under its row. card() keeps the section body and drops its old accordion heading.
  function card(k, inner) { return { k: k, inner: inner.replace(/<h3 class="fold"[^>]*>[\s\S]*?<\/h3>/, '') }; }
  function kf(lb) { return (Math.round(lb / 100) / 10).toFixed(1); }
  function ptile(k, title, sum, red) { return '<button type="button" class="ptile' + (opened[k] ? ' on' : '') + (red ? ' pamb' : '') + '" data-tile="' + k + '" aria-expanded="' + (opened[k] ? 'true' : 'false') + '"><span class="ptt">' + title + '</span>' + sum + '</button>'; }
  function ppanel(k, title, inner) { return '<div class="ppanel" data-panel="' + k + '"><div class="pph"><h2>' + title + '</h2><button type="button" class="ppx" data-pclose="' + k + '" aria-label="Close">\u00d7</button></div><div class="ppb">' + inner + '</div></div>'; }
  function psp(arr) { return '<span class="psp">' + arr.map(function (x) { return '<span><small>' + x[0] + '</small><b' + (x[2] ? ' class="' + x[2] + '"' : '') + (x[3] ? ' data-pis="' + x[3] + '"' : '') + '>' + x[1] + '</b></span>'; }).join('') + '</span>'; }
  function lines(arr, mono) { return arr.length ? arr.map(function (x) { return '<div' + (mono ? ' class="mono" style="font-size:12.5px"' : '') + '>' + esc(x) + '</div>'; }).join('') : '<div style="color:var(--muted)">None parsed \u2013 check the OFP</div>'; }
  var h = G.header, rt = G.routing, fm = G.fms, wt = fm.weights, a = G.atc, o = (stale ? '<div class="src">Last loaded flight ' + esc(h.callsign) + ' ' + esc(h.dateLocal) + '. Load a new OFP to replace it.</div>' : '') ;
  var remL = (h.remarks || []).concat(G.remarksContinued || []).filter(function (x) { return !/^CONTINUED AT END OF OFP\b/i.test(String(x).trim()); }), melL = h.mel || [], sysL = h.systemInfo || [], basL = h.basis || [];
  C.disp = card('disp', '<h3 class="fold" role="button" tabindex="0">Dispatch</h3><table class="kv">' +
    tr('Released', esc(h.releasedRules || '') + ' to ' + esc(h.releasedTo || ''), 'mono') +
    tr('Dispatcher', esc(h.dispatcher || '') + ' · ' + esc(h.dispatchSector || '')) +
    tr('Phone', h.dispatcherPhone ? '<a style="color:var(--accent)" href="tel:' + esc(h.dispatcherPhone) + '">' + esc(h.dispatcherPhone) + '</a>' : '', 'mono') + '</table>' +
    '<h3 style="margin-top:12px">Release basis' + '</h3><div class="lines">' + lines(basL) + '</div>');
  C.mel = card('mel', '<h3 class="fold" role="button" tabindex="0">MEL / placard info' + '</h3><div class="lines">' + lines(melL) + '</div>');
  C.rem = card('rem', '<h3 class="fold" role="button" tabindex="0">Dispatcher remarks' + '</h3><div class="lines">' + lines(remL) + '</div>');
  C.sys = card('sys', '<h3 class="fold" role="button" tabindex="0">System info' + '</h3><div class="lines">' + lines(sysL, true) + '</div>');
  // Vertical profile: climb and cruise levels only. Drop anything after T/D (descent levels).
  var vertical = (function () {
    var v = rt.vertical || [], td = -1, i;
    for (i = 0; i < W.length; i++) if (W[i].pseudo === 'T/D') { td = i; break; }
    if (td >= 0) {
      var after = {};
      for (i = td + 1; i < W.length; i++) after[W[i].ident] = 1;
      var keep = [];   // the list runs along the route, so stop at the first fix past T/D
      for (i = 0; i < v.length; i++) { if (after[v[i].fix]) break; keep.push(v[i]); }
      return keep;
    }
    var out = [], prev = null;
    for (i = 0; i < v.length; i++) { var L = parseInt(String(v[i].level).replace(/\D/g, ''), 10); if (prev !== null && L < prev) break; out.push(v[i]); prev = L; }
    return out;
  })();
  var vp = '<span class="chip">Init <b>' + esc((rt.initialLevel || '').replace('F', 'FL')) + '</b></span>' + vertical.map(function (x) { return '<span class="chip">' + esc(x.fix) + ' → <b>' + esc(x.level.replace('F', 'FL')) + '</b></span>'; }).join('');
  // PERF INIT / PERF DATA: values read from the OFP, each tagged with how it reaches the FMC.
  (function () {
    var rsv = rsvEntry(G), df = rt.perf ? String(rt.perf) : '', k = rsvKey(G), st = store.get('navlog:pinit');
    var ofp = { zfw: wt && wt.ZFW && wt.ZFW.planned ? (wt.ZFW.planned / 1000).toFixed(1) : '', crz: fm.cruiseFL ? 'FL' + fm.cruiseFL : '', ci: rt.ci != null && rt.ci !== '' ? String(rt.ci) : '', rsv: rsv == null ? '' : String(rsv), df: df };
    piCtx = { ofp: ofp, k: k, zfw0: wt && wt.ZFW && wt.ZFW.planned ? wt.ZFW.planned : null };
    var cur = {}; PI_F.forEach(function (f) { cur[f] = ofp[f]; });
    piCtx.cur = cur;
    piCtx.type = h.type;
    if (st && st.k === k && st.v) PI_F.forEach(function (f) { if (typeof st.v[f] === 'string') cur[f] = st.v[f]; });
    function pr(f, l, note) {
      var ed = cur[f] !== ofp[f];
      return '<tr><td>' + l + '</td><td class="v"><input type="text" inputmode="' + (f === 'zfw' || f === 'rsv' || f === 'ci' ? 'none' : 'text') + '"' + (f === 'zfw' || f === 'rsv' ? ' data-kp="dec"' : f === 'ci' ? ' data-kp="int"' : '') + ' data-pi="' + f + '" readonly value="' + esc(cur[f]) + '" placeholder="---" class="' + (ed ? 'ed' : '') + '"></td><td class="t"><button class="undo' + (ed ? ' show' : '') + '" data-piundo="' + f + '" aria-label="Restore OFP value">OFP ' + esc(ofp[f] || '---') + '</button></td></tr>';
    }
    var cs = String((a && a.callsign) || h.callsign || '').replace(/^([A-Z]{2,3})0+(?=\d)/, '$1');
    var towP = wt && wt.TOW && wt.TOW.planned ? wt.TOW.planned : null;
    function kk1(n) { return (n / 1000).toFixed(1); }
    // ETOPS ring radii for the FIX page, from the FM data block the ETOPS Rings card uses (FP.FM); aircraft from the OFP type, speed from that card
    var rings = null;
    try { rings = window.FmcLoad.rings({ type: h.type, minutes: h.sys && h.sys.etopsMinutes, FM: window.FP && window.FP.FM, savedSp: ((window.FP.lsJSON && window.FP.lsJSON(window.FP.AOA_KEY)) || {}).sp, cps: G.etopsAnalysis && G.etopsAnalysis.cps }); } catch (eRg) { rings = null; }
    function ringRow(l, v, tag) { return tr(l, v == null ? nfd : v + ' NM' + (v > 511 ? ' <span style="color:var(--warn)">(FIX max 511)</span>' : '') + (tag ? ' <span style="color:var(--muted)">' + tag + '</span>' : ''), 'mono'); }
    var ringHtml = '<table class="kv fmv">' + ringRow('60 min', rings ? rings.d60 : null, rings ? rings.d60Speed : '') +
      (rings && rings.mins ? (rings.ix > 0 ? ringRow(rings.mins + ' min (dispatched)', rings.dist, rings.tag) : tr(rings.mins + ' min (dispatched)', '<span style="color:var(--muted)">not in the ring table</span>')) : '') + '</table>' +
      '<div class="pnote">' + (rings && rings.why ? esc(rings.why) + '. ' : '') + (rings ? esc(rings.name) + ' \u00b7 ' + (rings.mins ? 'ETOPS minutes from this OFP \u00b7 ' : 'No ETOPS minutes on this OFP \u00b7 ') : '') + 'Rings above 511 NM cannot be set on the FIX page; a 420 NM ring around the airport marks approximate ETOPS entry and exit (FM 4.50.2).</div>';
    // Redispatch OFP: RESERVES above is for the final (intended) destination; this is the figure for the intermediate destination if redispatch is not accepted
    var rdNote = '';
    try {
      var bI = G.redispatch && G.ladderIntermediate && G.ladderIntermediate.length ? rsvBase({ ladder: G.ladderIntermediate }) : null;
      if (bI) rdNote = '<div class="pnote">If redispatch is not accepted and you continue to <b>' + esc(String(bI.dest).split('/')[0]) + '</b>: RESERVES <b>' + rsvCalc(rsvOfp(bI)).entry + '</b> (FAR ' + kk1(bI.farLb) + (bI.alt ? ' + ' + esc(bI.alt.split('/')[0]) + ' ' + kk1(bI.altLb) : '') + ')</div>';
    } catch (eRd) {}
    var nfd = '<span style="color:var(--muted)">not found</span>';
    // ETOPS CP display: E.ENT, then per CP its position, the points 1 degree north and south (FM 4.50.9) and both ETOPS alternates (FM 4.50.4), then E.EXT
    var cpHtml = '', cpSum = '';
    (function () {
      try {
        var d = window.FmcLoad.cpDisplay((G.navlogs && G.navlogs[0] && G.navlogs[0].events) || [], latLonFmc);
        if (!d) return;
        function apRow(l, e) { return '<div class="fmap"><small>' + l + ' \u00b7 ' + esc(e.apt) + '</small><b>' + esc(e.pos) + '</b></div>'; }
        var h2 = d.entry ? apRow('ETOPS ENTRY', d.entry) : '';
        d.cps.forEach(function (c) {
          h2 += '<div class="fmcp"><div class="fmk"><small>CP-' + c.n + '</small><b>' + esc(c.pos) + '</b></div>' +
            '<div class="fmk fmm"><small>+1</small><b>' + (c.plus ? esc(c.plus) : nfd) + '</b></div>' +
            '<div class="fmk fmm"><small>\u22121</small><b>' + (c.minus ? esc(c.minus) : nfd) + '</b></div>' +
            '<div class="fmea"><small>ETOPS ALTERNATES</small>' + (c.alts.length ? c.alts.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') : '<span class="fmnf">not found</span>') + '</div></div>';
        });
        if (d.exit) h2 += apRow('ETOPS EXIT', d.exit);
        cpHtml = h2 + '<div class="pnote">Enter on LEGS after the last waypoint and a discontinuity, with the destination runway in place; delete when no longer needed. Do not activate RTE 2 (FM 4.50.4, 4.50.9).</div>';
        cpSum = (d.entry ? 'E.ENT, ' : '') + d.cps.length + ' CP' + (d.exit ? ', E.EXT' : '');
      } catch (eCp) { cpHtml = ''; }
    })();
    var taxi = window.FmcLoad.taxiFuel(G.ladder);   // planned taxi fuel: PLAN GATE minus PLAN T/O
    // One page in FM 5.40 load order
    var stepN = 0;
    /* One line per step (number, name, the values); tap the line to open its path, notes and any inputs. One step is open at a time (all open on wide screens). */
    function step(key, name, where, body, sum) {
      stepN++;
      return '<div class="fmstep' + (FMOPEN === key ? ' open' : '') + '" data-fmstep="' + key + '"><span class="fmnum">' + stepN + '</span><div class="fmbody"><div class="fmsh" role="button" tabindex="0" aria-expanded="' + (FMOPEN === key ? 'true' : 'false') + '" data-fmtog="' + key + '"><b>' + name + '</b><span class="fmsv">' + (sum || '') + '</span><i>\u203a</i></div><div class="fmdet"><div class="fmwh">' + where + '</div>' + body + '</div></div></div>';
    }
    function hint(s) { return '<div class="pnote fmhint">' + s + '</div>'; }
    function fc(l, v, k) { return '<span class="fc' + (k ? ' ' + k : '') + '"><small>' + l + '</small><em>' + v + '</em></span>'; }
    var fmNotes = store.get('navlog:fmnotes') !== 0;
    function ch(list, f) { return '<div class="chips">' + list.map(f).join('') + '</div>'; }
    var nSteps = vertical.length;
    function pcell(f, l) {
      var ed = cur[f] !== ofp[f];
      return '<span class="pcell"><small>' + l + '</small><input type="text" inputmode="' + (f === 'zfw' || f === 'rsv' || f === 'ci' ? 'none' : 'text') + '"' + (f === 'zfw' || f === 'rsv' ? ' data-kp="dec"' : f === 'ci' ? ' data-kp="int"' : '') + ' data-pi="' + f + '" readonly value="' + esc(cur[f]) + '" placeholder="---" style="width:' + (Math.max(String(cur[f] == null ? '' : cur[f]).length, 3) + 0.5) + 'ch" class="' + (ed ? 'ed' : '') + '"><button class="undo' + (ed ? ' show' : '') + '" data-piundo="' + f + '" aria-label="Restore OFP value">OFP ' + esc(ofp[f] || '---') + '</button></span>';
    }
    var perfBody = '<div class="psp one pi pcells">' + pcell('zfw', 'ZFW') + pcell('rsv', 'RES') + pcell('crz', 'CRZ ALT') + pcell('ci', 'CI') + '<span class="pcell"><small>STEP</small><b>2000</b></span></div><div class="pnote fmhint">ZFW and RES in k lb.</div>' + rdNote;
    var lwP = wt && wt.LW && wt.LW.planned ? wt.LW.planned : null;
    var dz = window.FmcLoad.zfwShift(piCtx.zfw0, cur.zfw, ofp.zfw);   // a saved ZFW edit shifts the weights below
    var w0 = window.FmcLoad.weights(towP, lwP, taxi, 0), wS = window.FmcLoad.weights(towP, lwP, taxi, dz);
    function wtCell(key) { return w0[key] == null ? nfd : '<span data-fmw="' + w0[key] + '"' + (dz ? ' style="color:var(--warn)"' : '') + '>' + kk1(wS[key]) + '</span>'; }
    var tkoBody = '<table class="kv fmv">' + tr('TOW (k lb)', wtCell('tow'), 'mono') + tr('TOW + taxi fuel' + (taxi != null ? ' (' + kk1(taxi) + ')' : ''), wtCell('togwLow'), 'mono') + tr('TOW + 2000', wtCell('togwHigh'), 'mono') + '</table>' +
      '<div class="pnote" data-fmwn="1"' + (dz ? '' : ' hidden') + '>Weights follow your ZFW edit: ZFW <span data-fmwd>' + (dz ? (dz > 0 ? '+' : '\u2212') + (Math.abs(dz) / 1000).toFixed(1) : '') + '</span> k lb, fuel unchanged.</div>';
    C.pinit = card('pinit', '<h3 class="fold" role="button" tabindex="0">FMC LOAD</h3><div class="pih"><span>From OFP \u00b7 FM 5.40 load order</span><button data-fmnotes="1" aria-pressed="' + fmNotes + '">Notes ' + (fmNotes ? 'on' : 'off') + '</button><button data-piedit="1">Edit</button></div>' +
      '<button class="piall' + (PI_F.some(function (f) { return cur[f] !== ofp[f]; }) ? ' show' : '') + '" data-piall="1">Reset all to OFP</button>' +
      step('ident', 'IDENT', 'INIT REF &gt; IDENT', '<table class="kv pi">' + pr('df', 'DRAG / FF', '') + '</table>' + hint('Drag factor 0. The FF factor must match the OFP routing section (FM 5.40.1).'), '<span data-fsum="df">' + (esc(cur.df) || '---') + '</span>') +
      step('route', 'ROUTE', 'RTE page 1', '<table class="kv fmv">' + tr('FLT NO', cs ? esc(cs) : nfd, 'mono') + '</table>' + hint('Exactly as on the ICAO flight plan, no initial zeros (FM 5.40.3).') + (a && a.route ? '<details class="fmroute"><summary>Filed route</summary><div class="route">' + esc(a.route) + '</div><button class="btn" data-copyroute>Copy route</button></details>' : ''), esc(cs) || '---') +
      step('winds', 'WINDS', 'LEGS &gt; RTE DATA &gt; WIND', '<table class="kv fmv">' + tr('Desired altitudes', '<b class="fmw" data-wlist>' + windAlts(cur.crz, h.type) + '</b>', 'mono') + '</table>' + hint('Set by the initial cruise altitude (FM 5.40.4).'), '<span data-wlist>' + windAlts(cur.crz, h.type) + '</span>') +
      step('steps', 'STEP POINTS', 'LEGS', (nSteps ? ch(vertical, function (x) { return '<span class="chip">' + esc(x.fix) + ' <b>' + esc(String(x.level).replace(/^F/, '')) + 'S</b></span>'; }) : '<div style="color:var(--muted)">none parsed</div>') + hint('Altitude plus S at the waypoint. Do not create new waypoints (FM 5.40.5).'), nSteps ? vertical.map(function (x) { return '<span class="chip">' + esc(x.fix) + ' <b>' + esc(String(x.level).replace(/^F/, '')) + 'S</b></span>'; }).join('') : 'none parsed') +
      step('rwy', 'RUNWAYS', 'DEP / ARR', '<table class="kv fmv">' + tr('T/O RWY', fm.tow && fm.tow.rwy ? esc(fm.tow.rwy) : nfd, 'mono') + tr('LDG RWY', fm.lw && fm.lw.rwy ? esc(fm.lw.rwy) : nfd, 'mono') + '</table>' + hint('Planned runways from the OFP.'), fc('TAKEOFF', fm.tow && fm.tow.rwy ? esc(fm.tow.rwy) : '---') + fc('LANDING', fm.lw && fm.lw.rwy ? esc(fm.lw.rwy) : '---')) +
      step('perf', 'PERF INIT', 'INIT REF &gt; PERF INIT', perfBody, fc('ZFW', '<span data-fsum="zfw">' + (esc(cur.zfw) || '---') + '</span>', 'kw') + fc('RES', '<span data-fsum="rsv">' + (esc(cur.rsv) || '---') + '</span>', 'kw') + fc('CRZ ALT', '<span data-fsum="crz">' + (esc(cur.crz) || '---') + '</span>', 'ka') + fc('CI', '<span data-fsum="ci">' + (esc(cur.ci) || '---') + '</span>', 'kc') + fc('STEP', '2000', 'ka')) +
      step('tko', 'TAKEOFF DATA', 'ACARS takeoff data request', tkoBody, fc('TOW', wtCell('tow')) + fc('+ TAXI', wtCell('togwLow')) + fc('+ 2000', wtCell('togwHigh'))) +
      step('rings', 'RINGS', 'FIX page', ringHtml, rings ? fc('60 MIN', rings.d60 != null ? rings.d60 + ' NM' : '---') + (rings.mins && rings.ix > 0 ? fc(rings.mins + ' MIN', rings.dist + ' NM') : '') : 'not found') + (cpHtml ? step('cpd', 'ETOPS CP DISPLAY', 'LEGS, after the route', cpHtml, esc(cpSum)) : '') +
      '<div class="pnote">Reference aid only. The Flight Manual and OFP govern.</div>');
  })();
  function hlr(t) { return t.replace('<tr>', '<tr class="used">').replace('</td>', ' <span class="tg2">PERF INIT</span></td>'); }
  C.route = card('route', '<h3 class="fold" role="button" tabindex="0">Routing &amp; profile</h3>' + (a && a.route ? '<div class="rh"><h3 style="margin:2px 0 0">Filed flight plan</h3><button class="btn" data-copyroute>Copy route</button></div><div class="route">' + esc(a.route) + '</div>' : '') +
    (rt.dist ? '<div class="rdist card"><small>TOTAL DISTANCE</small><b>' + esc(rt.dist) + '</b><i>NM</i></div>' : '') +
    '<table class="kv" style="margin-top:8px">' +
    tr('Avg wind comp', (rt.windCompLabel ? (rt.windCompLabel[0] === 'H' ? 'Headwind ' : 'Tailwind ') + esc(rt.windCompLabel.slice(1)) + ' kt' : ''), 'mono') +
    hlr(tr('Perf factor (' + esc(rt.perfLabel || '') + ')', esc(rt.perf || ''), 'mono')) +
    tr('FECO', esc(rt.feco || ''), 'mono') +
    hlr(tr('Cost index', rt.ci ? esc(rt.ci) + ' \u00b7 ' + esc(rt.ciMode || '') : '', 'mono')) +
    hlr(tr('Cruise \u00b7 SAT \u00b7 ISA dev \u00b7 TROP', (fm.cruiseFL ? 'FL' + fm.cruiseFL : '') + ' \u00b7 ' + esc(satTxt(fm.sat || '')) + '\u00b0C \u00b7 ' + esc(fm.isaDev || '') + ' \u00b7 FL' + (fm.trop || ''), 'mono')) +
    tr('Top of climb', esc(fm.toc || ''), 'mono') +
    tr('Ref point', esc(fm.refPoint || ''), 'mono') + '</table>' +
    '<h3 style="margin-top:12px">Vertical profile</h3><div class="chips">' + vp + '</div>' + '<div class="wl" data-wl><small>LEGS RTE DATA WINDS</small><b data-wlist></b></div>' + '<h3 style="margin-top:12px">Takeoff &amp; landing performance</h3>' + perfCompare(fm.tow, fm.lw, h.dep.icao, h.arr.icao));
  function wrow(k, w) { return w ? '<tr><td class="k">' + k + '</td><td class="r">' + thou(w.planned) + '</td><td class="r">' + thou(w.max) + ' <span class="flag" title="' + esc(LIMIT[w.limit] || '') + '">' + esc(w.limit) + '</span></td></tr>' : ''; }
  C.perf = card('perf', '<h3 class="fold" role="button" tabindex="0">Takeoff &amp; landing performance</h3>' + perfCompare(fm.tow, fm.lw, h.dep.icao, h.arr.icao));
  try {
    var FP_ = G.ladder && G.ladder.length ? fuelParts(G) : null;
    if (FP_) {
      C.fuel = card('fuel', '<h3 class="fold" role="button" tabindex="0">' + FP_.ladderTitle + '</h3>' + FP_.ladder);
      if (FP_.rd) C.rd = card('rd', '<h3 class="fold" role="button" tabindex="0">' + FP_.rdTitle + '</h3>' + FP_.rd);
    }
  } catch (e) {}
  var P1 = function (lb) { return lb == null ? '---' : kf(lb); };
  var cnt = function (n, w) { return n ? n + ' ' + w + (n === 1 ? '' : 's') : 'None'; };
  // FMC LOAD tile (was Perf Init): the five FMC numbers on one line; the panel lists every value in load order
  var cs = String((a && a.callsign) || h.callsign || '').replace(/^([A-Z]{2,3})0+(?=\d)/, '$1');
  var pc = (piCtx && piCtx.cur) || {}, pedited = piCtx && PI_F.some(function (f) { return pc[f] !== piCtx.ofp[f]; });
  TS.pinit = ptile('pinit', 'FMC LOAD <span class="actype">' + esc(h.type || '') + (cs ? ' \u00b7 ' + esc(cs) : '') + '</span>', '<span class="psp one">' + [['ZFW', 'zfw'], ['CRZ', 'crz'], ['CI', 'ci'], ['RES', 'rsv'], ['DRAG/FF', 'df']].map(function (x) { return '<span><small>' + x[0] + '</small><b data-pis="' + x[1] + '">' + esc(pc[x[1]] || '---') + '</b></span>'; }).join('') + '</span><span class="pfoot" data-pisrc="1">' + (pedited ? 'Edited' : 'From OFP · k lb') + '</span>');
  if (C.route) C.route.inner = C.route.inner.replace('<b data-wlist></b>', '<b data-wlist>' + windAlts(pc.crz, h.type) + '</b>');
  // Weights tile
  function wline(k, w) { return '<span class="wtl"><small>' + k + '</small><b>' + (w ? P1(w.planned) + ' / ' + P1(w.max) + '<i class="fl">' + esc(w.limit || '') + '</i>' : '---') + '</b></span>'; }
  TS.wts = ptile('wts', 'WEIGHTS', '<span class="wtls">' + wline('ZFW', wt.ZFW) + wline('TOW', wt.TOW) + wline('LW', wt.LW) + '</span><span class="pfoot">planned / max \u00b7 k lb \u00b7 S/L = limiting factor</span>');
  function wrow2(k, w) { return w ? '<tr><td class="k">' + k + '</td><td class="r">' + P1(w.planned) + '</td><td class="r">' + P1(w.max) + ' <span class="flag" title="' + esc(LIMIT[w.limit] || '') + '">' + esc(w.limit) + '</span></td><td class="r wmg">' + P1(w.max - w.planned) + '</td></tr>' : ''; }
  C.wts = { inner: '<table class="kv wt"><colgroup><col style="width:25%"><col style="width:24%"><col style="width:30%"><col style="width:21%"></colgroup><tr><th></th><th class="r">Planned</th><th class="r">Max / Limit</th><th class="r">Margin</th></tr>' + hlr(wrow2('ZFW', wt.ZFW)) + wrow2('TOW', wt.TOW) + wrow2('LW', wt.LW) + '</table><div class="pnote">' + (function () { var seen = {}; ['ZFW', 'TOW', 'LW'].forEach(function (k) { if (wt[k] && wt[k].limit) seen[wt[k].limit] = 1; }); var ks = Object.keys(seen).sort(); return ks.length ? ks.map(function (k) { return esc(k) + ' = ' + esc(LIMIT[k] || 'see FOM 4.80'); }).join(' · ') + '. ' : ''; })() + 'Margin = max minus planned. k lb.</div>' };
  // Routing tile: the filed plan when closed
  var rwy = (fm.tow && fm.tow.rwy ? 'T/O RWY ' + esc(fm.tow.rwy) : '') + (fm.lw && fm.lw.rwy ? (fm.tow && fm.tow.rwy ? ' · ' : '') + 'LDG RWY ' + esc(fm.lw.rwy) : '');
  TS.route = ptile('route', 'ROUTING', '<span class="proute">' + (a && a.route ? esc(a.route) : '--') + '</span>' + (rt.dist ? '<span class="rdist"><small>TOTAL DISTANCE</small><b>' + esc(rt.dist) + '</b><i>NM</i></span>' : '') + '<span class="pfoot">Filed flight plan' + (rt.windCompLabel ? ' · ' + (rt.windCompLabel[0] === 'H' ? 'Headwind ' : 'Tailwind ') + esc(rt.windCompLabel.slice(1)) + ' kt' : '') + '</span>' + (rwy ? '<span class="pfoot rw">' + rwy + '</span>' : ''));
  // Fuel tile: one ladder, FMC style (k lb, one decimal)
  var Lm = G.ladder || [], Li = G.ladderIntermediate || [], rd = G.redispatch;
  function frow(L, re) { return L.filter(function (r) { return re.test(r.label); })[0]; }
  function fline(L, name) {
    var g = frow(L, /^PLAN GATE/), m = frow(L, /^MIN T\/O/), r = frow(L, /^REMF/);
    return '<span class="fl3"><em>' + esc(String(name).split('/')[0]) + '</em><span><small>PLAN GATE</small><b>' + (g ? P1(g.fuel) : '---') + '</b></span><span><small>MIN T/O</small><b>' + (m ? P1(m.fuel) : '---') + '</b></span><span><small>REMF</small><b>' + (r ? P1(r.fuel) : '---') + '</b></span></span>';
  }
  function ftab(L) {
    return '<table class="kv fl"><tr><th></th><th class="r">Time</th><th class="r">Fuel</th></tr>' + L.filter(function (r) { return !/^(CI (120|0)|PER 1K)$/.test(r.label); }).map(function (r, i) {
      var key = i === 0 || /^(MIN T\/O|PLAN T\/O|PLAN GATE|REMF)$/.test(r.label), zero = r.fuel === 0 && !key;
      return '<tr class="' + (key ? 'kr' : '') + (zero ? ' zr' : '') + '"><td>' + esc(r.label) + '</td><td class="r">' + esc(r.time || '') + '</td><td class="r">' + P1(r.fuel) + '</td></tr>';
    }).join('') + '</table>';
  }
  if (Lm.length) {
    var hasRd = rd && Li.length, ds = esc(h.arr.icao), is = rd ? esc(rd.intermediate || '') : '';
    TS.fuel = ptile('fuel', 'FUEL', fline(Lm, ds) + (hasRd ? fline(Li, is) : '') + '<span class="pfoot">' + (hasRd ? 'Redispatch · k lb' : 'Fuel ladder · k lb') + '</span>');
    var cis = Lm.filter(function (r) { return /^CI (120|0)$/.test(r.label); }), per = frow(Lm, /^PER 1K$/);
    function sg(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + kf(Math.abs(n)); }
    C.fuel = { inner: (hasRd ? '<div class="fl2"><div><h4>INTENDED DEST ' + ds + '</h4>' + ftab(Lm) + '</div><div><h4>INTERMEDIATE ' + is + '</h4>' + ftab(Li) + '</div></div><div class="pnote mono">POINT OF RDSP ' + esc(rd.point || '--') + ' · MINF AT RDSP ' + P1(rd.minf) + ' · PLNF AT RDSP ' + P1(rd.plnf) + '</div>' : ftab(Lm) + '<div class="pnote mono">NO REDISPATCH POINT</div>') +
      (cis.length || per ? '<table class="kv fl ci"><tr><th></th><th class="r">Time</th><th class="r">Fuel</th></tr>' + cis.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + sg(r.fuel) + '</td></tr>'; }).join('') + (per ? '<tr><td>PER 1K</td><td class="r"></td><td class="r">' + esc(String(per.fuel)) + '</td></tr>' : '') + '</table><div class="pnote">CI 120 / CI 0: time gain and fuel penalty of flying that cost index instead of the planned one (k lb). PER 1K: fuel burned per 1000 lb increase in TOGW (lb). FOM 4.80.13.</div>' : '') +
      (G.extraReason ? '<div class="pnote"><b>EXTRA fuel reason:</b> ' + esc(G.extraReason) + '</div>' : '') +
      (G.lclApt && G.lclApt.length ? '<h4 style="margin:12px 0 4px">Local airports (LCL APT)</h4><table class="kv fl"><tr><th>Apt</th><th class="r">NM</th><th class="r">Time</th><th class="r">Fuel</th></tr>' + G.lclApt.map(function (a) { return '<tr><td class="mono">' + esc(a.apt) + '</td><td class="r">' + a.dist + '</td><td class="r">' + esc(a.time) + '</td><td class="r">' + P1(a.fuel) + '</td></tr>'; }).join('') + '</table>' : '') };
  }
  var ecp = G.etopsAnalysis && G.etopsAnalysis.cps && G.etopsAnalysis.cps.length ? G.etopsAnalysis.cps : null;
  if (ecp) {
    var EA0 = G.etopsAnalysis, ic4 = function (x) { return String(x || '').split('/')[0].slice(0, 4); }, en = ic4(EA0.entryAirport), ex = ic4(EA0.exitAirport),
      alts = (EA0.windows || []).map(function (w) { return ic4(w.apt); }).filter(function (a, k, l) { return a && l.indexOf(a) === k; }),
      seg = (en || ex) ? '<span class="psp one" style="margin-bottom:8px"><span style="color:var(--accent)"><small style="color:inherit">ENTRY</small><b>' + esc(en || '--') + '</b></span><span style="color:var(--warn)"><small style="color:inherit">ETOPS ALT</small><b>' + (alts.length ? esc(alts.join(' ')) : '--') + '</b></span><span style="color:var(--accent)"><small style="color:inherit">EXIT</small><b>' + esc(ex || '--') + '</b></span></span>' : '';
    TS.efuel = ptile('efuel', 'ETOPS FUEL', seg + '<span class="psp one">' + ecp.map(function (c) { var gi = cpGov(c), al = (c.alts || []).map(function (x, k) { var a = esc(String(x).replace(/^CP-/, '').split('/')[0].slice(0, 4)); return k === gi ? '<u style="font-weight:700">' + a + '</u>' : a; }); return '<span><small>CP-' + c.n + ' REQ</small><b style="color:var(--warn)">' + (c.fuelReq != null ? P1(c.fuelReq) : '---') + '</b>' + (al.length ? '<small style="color:var(--warn)">' + al.join(' \u00b7 ') + '</small>' : '') + '</span>'; }).join('') + '</span><span class="pfoot">Critical fuel \u00b7 k lb \u00b7 alternates for each CP \u00b7 underlined sets the fuel</span>');
    var EA = G.etopsAnalysis;
    C.efuel = { inner:
      '<table class="kv">' + (G.header.sys && G.header.sys.etopsMinutes ? tr('ETOPS', esc(G.header.sys.etopsMinutes) + ' minute', 'mono') : '') + (G.header.sys && G.header.sys.etopsChain ? tr('Alternates', esc(G.header.sys.etopsChain), 'mono') : '') + tr('ETOPS entry airport', esc(EA.entryAirport || '--'), 'mono') + tr('ETOPS exit airport', esc(EA.exitAirport || '--'), 'mono') + '</table>' +
      (EA.windows && EA.windows.length ? '<h4 style="margin:12px 0 4px">Earliest / latest arrival at ETOPS alternates</h4><table class="kv"><tr><th>Airport</th><th>Status</th><th class="r">Earliest</th><th class="r">Latest</th></tr>' + EA.windows.map(function (w) { return '<tr><td class="mono">' + esc(w.apt) + '</td><td>' + esc(w.status) + '</td><td class="r">' + esc(w.from) + 'Z</td><td class="r">' + esc(w.to) + 'Z</td></tr>'; }).join('') + '</table>' : '') +
      ecp.map(function (c) { return '<div style="margin-top:14px;border-top:1px solid var(--line);padding-top:10px">' + cpCard(c).replace('class="card cpc"', 'class="cpc"').replace('<details class="cpd">', '<details class="cpd" open>') + '</div>'; }).join('') +
      (EA.windows && EA.windows.length && window.OFPHL ? '<h4 style="margin:16px 0 6px">TAF at the required times</h4><div id="etafs"><p style="color:var(--muted);font-size:13px;margin:0">Reading the TAFs from the saved OFP\u2026</p></div>' : '') };
  }
  // Text sections
  TS.disp = ptile('disp', 'DISPATCH', '<span class="pcnt">' + (basL.length ? 'Release basis · ' + basL.length + ' line' + (basL.length === 1 ? '' : 's') : 'Release basis') + '</span>');
  TS.mel = ptile('mel', 'MEL / PLACARD', '<span class="pcnt' + (melL.length ? ' am' : ' dim') + '">' + cnt(melL.length, 'item') + '</span>', melL.length);
  TS.rem = ptile('rem', 'REMARKS', '<span class="pcnt' + (remL.length ? '' : ' dim') + '">' + cnt(remL.length, 'line') + '</span>');
  TS.sys = ptile('sys', 'SYSTEM INFO', '<span class="pcnt' + (sysL.length ? '' : ' dim') + '">' + cnt(sysL.length, 'line') + '</span>');
  if (window.OFPHL) { TS.wx = ptile('wx', 'WX & NOTAMS', '<span class="pcnt dim">TAF \u00b7 NOTAM</span>'); C.wx = { inner: '<div id="pwx"></div>' }; }
  var TITLE = { wx: 'Weather and NOTAMs', pinit: 'FMC Load', wts: 'Weights', route: 'Routing', fuel: 'Fuel', efuel: 'ETOPS fuel', disp: 'Dispatch', mel: 'MEL / Placard', rem: 'Dispatcher remarks', sys: 'System info' };
  var rows = [['disp', 'mel'], ['wx'], ['rem', 'sys'], ['route'], ['pinit'], ['wts'], ['fuel'], ['efuel']], anyOpen = false;
  o += '<div class="pcall"><button type="button" data-pcall="1"' + (Object.keys(opened).some(function (k) { return opened[k]; }) || ftOpen() ? '' : ' hidden') + '>Collapse all</button></div>';
  rows.forEach(function (r) {
    var ks = r.filter(function (k) { return TS[k] && C[k]; });
    if (!ks.length) return;
    o += '<div class="prow' + (ks.length > 1 ? ' two' : '') + '">' + ks.map(function (k) { return TS[k]; }).join('') + '</div>';
    ks.forEach(function (k) { if (k === 'pinit') return; var pn = ppanel(k, TITLE[k], C[k].inner); o += pn.replace('class="ppanel"', 'class="ppanel card"').replace('data-panel="' + k + '"', 'data-panel="' + k + '"' + (opened[k] ? '' : ' hidden')); });
  });
  if (C.pinit) o += '<div class="fmcpage card' + (store.get('navlog:fmnotes') !== 0 ? '' : ' nonotes') + '" data-fmcpage><h2 class="fmch">FMC LOAD</h2>' + C.pinit.inner + '</div>';
  box.innerHTML = o; try { rsvRecalc(); } catch (eR) {}
  if (opened.wx) wxInPre();
  if (opened.efuel) efuelTafs();
}
function efuelTafs() { var E = F && F.etopsAnalysis; if (preRoot && E && E.windows && E.windows.length && window.OFPHL && preRoot.querySelector('#etafs')) etopsTafs(preRoot, E); }
function wxInPre() { var c = preRoot && preRoot.querySelector('#pwx'); if (c && window.OFPHL) renderWx(c, true); }
api.viewPdf = viewPdf;
api.hasPdf = function () { var k = pdfKey(); return k ? pdfdb.get(k).then(function (r) { return !!r; }).catch(function () { return false; }) : Promise.resolve(false); };
api.reset = function () {
  ['navlog:pinit', RSV_KEY].forEach(function (k) { store.del(k); });
  store.set('navlog:blank', 1);
  F = null; ST = null; KEY = null; piCtx = null; rsvCtx = null; showEmpty();
};
api.canReset = function () { return !!(F && ST); };
api.header = function () { return F ? F.header : null; };
/* RCL window helper (Calc tab): the route's fixes with live ETAs, and the fix the WOM's OEP rule points to for a given oceanic authority.
   Gander: last named waypoint before the first lat-long waypoint. Shanwick, Santa Maria, Bodo: the waypoint right after the FIR line. */
function isLL(e) { return /^\d{2,4}[NS]$/.test(e.ident || '') || /^[NS]\d{2,4}(\/|$)/.test(e.ident || '') || /^\d{2}[NS]\d{3}[EW]$/.test(e.ident || '') || /^[NS]\d{2}\s?\d{0,2}\s+[EW]\d{3}/.test(e.extra || ''); }
api.rclFixes = function () {
  if (!F || !ST || !F.navlogs || !F.navlogs[0]) return null;
  var mc = mflCalc(), out = [];
  F.navlogs[0].events.forEach(function (e, i) {
    if (e.type !== 'wp' || e.pseudo || !e.ident) return;
    var wi = wpIndex[i], m = mc.est[wi]; if (m == null) return;
    out.push({ name: e.ident, ll: isLL(e), est: ((Math.round(m) % 1440) + 1440) % 1440, ev: i });
  });
  // mark the fix that follows an oceanic FIR line (a possible entry point)
  var OC = { EGGX: 1, CZQX: 1, LPPO: 1, ENOB: 1, BIRD: 1, KZWY: 1, KZAK: 1 }, ev = F.navlogs[0].events;
  ev.forEach(function (e, i) {
    if (e.type !== 'fir' || !OC[e.icao]) return;
    for (var y = 0; y < out.length; y++) if (out[y].ev > i) { out[y].afterFir = e.icao; break; }
  });
  return out;
};
/* Which oceanic authority the route meets first, and its entry fix: the earliest of the rule fixes, or of the no-RCL areas (Reykjavik, New York East). */
api.rclAuto = function () {
  if (!F || !ST) return null;
  var best = null, ev = F.navlogs[0].events, fx = api.rclFixes() || [];
  ['gander', 'shanwick', 'santamaria', 'bodo'].forEach(function (k) {
    var s = api.rclSuggest(k); if (s && (!best || s.ev < best.fix.ev)) best = { auth: k, fix: s };
  });
  var none = { BIRD: 'reykjavik', KZWY: 'nyeast' };
  for (var i = 0; i < ev.length; i++) {
    if (ev[i].type === 'fir' && none[ev[i].icao]) {
      if (!best || i < best.fix.ev) best = { auth: none[ev[i].icao], fix: null };
      break;
    }
  }
  return best;
};
api.rclSuggest = function (auth) {
  var fx = api.rclFixes(); if (!fx || !fx.length) return null;
  var ev = F.navlogs[0].events;
  if (auth === 'gander') {
    var from = -1;
    for (var i = 0; i < ev.length; i++) if (ev[i].type === 'fir' && (ev[i].icao === 'CZQX')) { from = i; break; }
    if (from < 0) return null;
    var k = -1;
    for (var j = 0; j < fx.length; j++) if (fx[j].ev >= from && fx[j].ll) { k = j; break; }
    if (k < 1) return null;
    for (var q = k - 1; q >= 0; q--) if (!fx[q].ll) return fx[q];
    return null;
  }
  var ic = { shanwick: 'EGGX', santamaria: 'LPPO', bodo: 'ENOB' }[auth]; if (!ic) return null;
  for (var x = 0; x < ev.length; x++) if (ev[x].type === 'fir' && ev[x].icao === ic) {
    for (var y = 0; y < fx.length; y++) if (fx[y].ev > x) return fx[y];
    return null;
  }
  return null;
};
api.loggedCount = function () { var c = 0; try { if (ST && ST.pass) Object.keys(ST.pass).forEach(function (k) { var q = ST.pass[k]; if (q && (q.ata || q.fuel)) c++; }); } catch (e) {} return c; };
api.resetEntries = function () {
  if (!F || !ST) return false;
  if (!confirm('Reset the Nav Log?\n\nThis clears all ATA, fuel, checklist ticks and notes for this flight. The OFP stays loaded.')) return false;
  var off2 = ST.off; ST = newState(); ST.off = off2; saveState(); renderTab(); return true;
};
api.load = function (p) { p.navlogs.forEach(function (l, n) { l._n = n; }); TAB = 'nav'; setFlight(p, false); };
api.loadFile = loadPdf;
/* on launch, reopen the most recent saved flight (iOS relaunches the app after it sleeps); fall back to the empty screen */
(function () {
  var rec = store.get('navlog:recent') || [], f = rec.length && !store.get('navlog:blank') ? store.get('navlog:f:' + rec[0].key) : null;
  if (f && f.navlogs && f.header) { try { openRecent(rec[0].key); } catch (e) { showEmpty(); } } else showEmpty();
  upgradeStored().then(function () { var r3 = store.get('navlog:recent') || []; if (F && r3.length && r3[0].key === KEY && !store.get('navlog:blank')) { var g3 = store.get('navlog:f:' + KEY); if (g3 && g3.pv === PARSER_V && (!F.pv)) { try { openRecent(KEY); } catch (e) {} } } }).catch(function () {});
})();
};
window.NavLog = api;
})();
