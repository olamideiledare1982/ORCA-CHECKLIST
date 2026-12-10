/* Nav Log calculations: pure functions, no DOM and no app state. navlog-ui.js passes in the waypoint list (W),
   the saved per-flight state (ST) and the planned takeoff (offZ). Also loads in Node for testing. */
(function (root) {
'use strict';
var C = {};
C.pad = function (n, l) { return String(n).padStart(l || 2, '0'); };
C.fmtZ = function (min) { min = ((Math.round(min) % 1440) + 1440) % 1440; return C.pad(Math.floor(min / 60)) + C.pad(min % 60) + 'Z'; };
C.fmtHM = function (min) { var s = min < 0 ? '-' : ''; min = Math.abs(Math.round(min)); return s + Math.floor(min / 60) + ':' + C.pad(min % 60); };
C.parseHHMM = function (s) {
  var d = String(s || '').replace(/\D/g, '');
  if (d.length < 3 || d.length > 4) return null;
  d = d.padStart(4, '0');
  var h = +d.slice(0, 2), m = +d.slice(2);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
};
C.fk = function (n) { return n == null || isNaN(n) ? '' : (Math.round(n / 100) / 10).toFixed(1); };
C.sgnk = function (n) { var k = Math.round(n / 100) / 10; return (k > 0 ? '+' : k < 0 ? '−' : '±') + Math.abs(k).toFixed(1); };
C.fuelIn = function (s) { var x = parseFloat(String(s == null ? '' : s).replace(/,/g, '')); if (isNaN(x)) return null; return Math.round(x < 1000 ? x * 1000 : x); };
/* the copy of minute-of-day m (+/- whole days) that lies closest to the planned time */
C.nearAbs = function (m, plan) { var best = m, bd = 1e9; for (var k = -1; k <= 2; k++) { var c = m + 1440 * k, d = Math.abs(c - plan); if (d < bd) { bd = d; best = c; } } return best; };
/* planned takeoff: typed time if valid, else the OFP's */
C.offMin = function (ST, offZ) { var m = C.parseHHMM(ST.off); return m == null ? C.parseHHMM(offZ) : m; };
C.planAbs = function (W, ST, offZ, i) { return C.offMin(ST, offZ) + W[i].etMin; };
C.ataAbs = function (W, ST, offZ, i) {
  var p = ST.pass[i]; if (!p || !p.ata) return null;
  var m = C.parseHHMM(p.ata); if (m == null) return null;
  return C.nearAbs(m, C.planAbs(W, ST, offZ, i));
};
C.etaOvrAbs = function (W, ST, offZ, i) { var s2 = ST.eta && ST.eta[i]; if (!s2) return null; var m = C.parseHHMM(s2); return m == null ? null : C.nearAbs(m, C.planAbs(W, ST, offZ, i)); };
/* Estimated times and carried fuel: every fix after a typed ATA (or typed ETA) is that time plus the planned minutes between the fixes;
   fuel typed at a fix moves every later fix by the same difference from plan. */
C.mflCalc = function (W, ST, offZ) {
  var est = [], d = [], anc = null, ancEt = 0, lastD = null;
  for (var i = 0; i < W.length; i++) {
    var v = C.ataAbs(W, ST, offZ, i); if (v == null) v = C.etaOvrAbs(W, ST, offZ, i);
    if (v != null) { anc = v; ancEt = W[i].etMin; }
    est[i] = anc == null ? C.planAbs(W, ST, offZ, i) : anc + (W[i].etMin - ancEt);
    var p = ST.pass[i];
    if (p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel) && W[i].fuel != null) lastD = +p.fuel - W[i].fuel;
    d[i] = lastD;
  }
  return { est: est, d: d };
};
/* reserves build from the OFP fuel ladder: FAR + highest alternate fuel */
C.rsvBase = function (G) {
  var L = (G && G.ladder) || [], icao = /^[A-Z0-9]{4}\/[A-Z0-9]{3}$/, far = null, alts = [];
  L.forEach(function (r, i) { if (r.label === 'FAR') far = r; else if (i > 0 && icao.test(r.label) && r.fuel > 0) alts.push(r); });
  if (!L[0] || !far) return null;
  alts.sort(function (a, b) { return b.fuel - a.fuel; });
  var m = /^(\d+):(\d+)$/.exec(far.time || '');
  return { dest: L[0].label, farRow: far, altRow: alts[0] || null, altN: alts.length, farLb: far.fuel, farMin: m ? (+m[1]) * 60 + (+m[2]) : 0, alt: alts[0] ? alts[0].label : '', altLb: alts[0] ? alts[0].fuel : 0 };
};
/* a position in the FMC's own formats (FM 4.30.3, 4.30.5): whole degrees as the 7-character N50W030,
   anything with minutes as the expanded 15-character N5000.0W03000.0, both exactly as the OFP prints the position */
C.latLon = function (latStr, lonStr) {
  var a = /^([NS])(\d{2})(\d{2})(?:\.(\d))?$/.exec(latStr || ''), o = /^([EW])(\d{3})(\d{2})(?:\.(\d))?$/.exec(lonStr || '');
  if (!a || !o) return '';
  if (+a[3] === 0 && +(a[4] || 0) === 0 && +o[3] === 0 && +(o[4] || 0) === 0) return a[1] + a[2] + o[1] + o[2];
  return a[1] + a[2] + a[3] + '.' + (a[4] || '0') + o[1] + o[2] + o[3] + '.' + (o[4] || '0');
};
/* a fix that is a position rather than a named point: 5250N, H5420, 512406N0002 */
C.isPosFix = function (id) { return /^\d/.test(id) || /\d{4}/.test(id); };
/* just the fixes in order, space separated, for pasting into a route field. Named points are copied by name,
   latitude/longitude points as their position. T/C and T/D points are left out. */
C.fixList = function (W) {
  var out = [];
  W.forEach(function (w) {
    var id = String(w.ident || '').trim();
    if (!id || w.pseudo || /^\(.*\)$/.test(id)) return;
    if (C.isPosFix(id)) id = C.latLon(w.latStr, w.lonStr) || id;
    if (out[out.length - 1] !== id) out.push(id);
  });
  return out.join(' ');
};
if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.NavLogCalc = C;
})(typeof window !== 'undefined' ? window : this);
