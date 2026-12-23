/* FMC LOAD calculations: pure functions, no DOM and no app state (the panel in navlog-ui.js only lays the results out).
   Also loads in Node for testing: node tests/fmc-load.test.js */
(function (root) {
'use strict';
var L = {};

/* Wind levels to enter on LEGS > RTE DATA: set by cruise altitude (FM 5.40). 757 top level is 410, 767 is 430. */
L.windAlts = function (crz, type) {
  var n = parseInt(String(crz || '').replace(/\D/g, ''), 10);
  if (!n) return '---'; if (n >= 1000) n = Math.round(n / 100);
  var t757 = /^B?75/.test(String(type || '').toUpperCase());
  return (n <= 320 ? ['240', '300', '340', '390'] : ['300', '340', '390', t757 ? '410' : '430']).join(' ');
};
/* "300 340 390 430" -> "300\u2013430" (first to last) */
L.windRange = function (list) { var w = String(list).split(' '); return w.length > 1 ? w[0] + '\u2013' + w[w.length - 1] : String(list); };

/* Planned taxi fuel (lb) = PLAN GATE minus PLAN T/O on the fuel ladder; null when either is missing or the result is not plausible (0 to under 2000) */
L.taxiFuel = function (ladder) {
  var l = ladder || [], g = l.filter(function (r) { return /^PLAN GATE/.test(r.label); })[0], t = l.filter(function (r) { return /^PLAN T\/O/.test(r.label); })[0];
  return g && t && typeof g.fuel === 'number' && typeof t.fuel === 'number' && g.fuel >= t.fuel && g.fuel - t.fuel < 2000 ? g.fuel - t.fuel : null;
};

/* ZFW edit: change in lb against the OFP's own (unrounded) planned ZFW. Zero when nothing is edited or the entry is not a number.
   edited and ofpShown are the strings in the box and the OFP value as shown (k lb, one decimal). */
L.zfwShift = function (zfwPlannedLb, edited, ofpShown) {
  var z = parseFloat(edited);
  return zfwPlannedLb != null && isFinite(z) && edited !== ofpShown ? Math.round(z * 1000 - zfwPlannedLb) : 0;
};

/* Weights for APPROACH REF and TAKEOFF DATA REQUEST, all lb. Fuel is held fixed, so a ZFW change moves LW, TOW and both TOGW limits equally.
   togwLow = TOW + taxi (null without taxi); togwHigh = TOW + 2000. */
L.weights = function (towLb, lwLb, taxiLb, shiftLb) {
  var d = shiftLb || 0;
  return {
    lw: lwLb == null ? null : lwLb + d,
    tow: towLb == null ? null : towLb + d,
    togwLow: towLb == null || taxiLb == null ? null : towLb + taxiLb + d,
    togwHigh: towLb == null ? null : towLb + 2000 + d
  };
};

/* One-engine speed from the OFP's ETOPS analysis ("289/M522/FL100"): the KIAS of each critical point.
   All within 5 kt of 290 -> 'm290'; all within 5 of 310 -> 'm310'; otherwise null (unclear). Returns {speed, kias[]}; speed is undefined when there is no reading. */
L.oneEngSpeed = function (cps) {
  var ks = (cps || []).map(function (c) { var m = /^(\d+)\//.exec(c.prof1 || ''); return m ? +m[1] : null; }).filter(function (k) { return k != null; });
  if (!ks.length) return { kias: ks };
  var near = function (t) { return ks.every(function (k) { return Math.abs(k - t) <= 5; }); };
  return { kias: ks, speed: near(290) ? 'm290' : near(310) ? 'm310' : null };
};

/* ETOPS ring radii for the FIX page. o: {type, minutes, FM (the FM data block), savedSp (selector), cps}. Returns null when the aircraft or table is unknown. */
L.rings = function (o) {
  var FMd = o.FM; if (!FMd || !FMd.airplanes) return null;
  var tm = /(75[23]|76[34])/.exec(String(o.type || '')), ap = FMd.airplanes.filter(function (x) { return tm && x.id === tm[1]; })[0];
  if (!ap) return null;
  var sp = FMd.speeds[o.savedSp] ? o.savedSp : FMd.defaultSpeed, mins = o.minutes, ix = FMd.ruleTimes.indexOf(mins), why = '', e = L.oneEngSpeed(o.cps);
  if (e.kias.length) {
    var shown = e.kias.filter(function (k, i) { return e.kias.indexOf(k) === i; }).join(' / ');
    if (e.speed) { sp = e.speed; why = '1ENG ' + shown + ' KIAS on OFP \u2192 ' + FMd.speeds[sp].tag; }
    else why = '1ENG ' + shown + ' KIAS on OFP is unclear, using ' + FMd.speeds[sp].tag + ' (Differences card setting)';
  } else if (mins) why = 'No 1ENG speed found on OFP, using ' + FMd.speeds[sp].tag + ' (Differences card setting)';
  return { name: ap.name, d60: ap.d60, mins: mins || 0, ix: ix, dist: ix > 0 ? ap[sp][ix - 1] : null, tag: FMd.speeds[sp].tag, d60Speed: FMd.d60Speed, why: why };
};

/* A latitude string like N4124.2 moved north (+1) or south (-1) by whole degrees, minutes kept (FM 4.50.9 critical point display).
   Southern latitudes move the other way (S1030.0 +1 = S0930.0). '' within a degree of the equator, past 89, or when it can't be read. */
L.shiftLat = function (ls, d) {
  var m = /^([NS])(\d{2})(\d{2})(\.\d)?$/.exec(ls || ''); if (!m || +m[2] === 0) return '';
  var north = m[1] === 'N', dd = (+m[2]) + (north ? d : -d);
  if (dd <= 0 || dd > 89) return '';
  return m[1] + String(dd).padStart(2, '0') + m[3] + (m[4] || '');
};

/* ETOPS display data from the nav-log events. latLon(latStr, lonStr) formats an FMC position.
   Returns null with no ETOPS data, else {entry, cps:[{n, pos, plus, minus, alts[]}], exit}; entry/exit are {apt, pos}. A missing +1/-1 is ''. */
L.cpDisplay = function (events, latLon) {
  var evs = events || [], cpE = evs.filter(function (e) { return e.type === 'cp'; }), ee = evs.filter(function (e) { return e.type === 'etops'; });
  if (!cpE.length && !ee.length) return null;
  function pos(e) { return latLon(e.latStr, e.lonStr) || ((e.latStr || '') + ' ' + (e.lonStr || '')); }
  function pt(e) { return e ? { apt: e.apt, pos: pos(e) } : null; }
  return {
    entry: pt(ee.filter(function (e) { return e.kind === 'entry'; })[0]),
    cps: cpE.map(function (c) {
      var n = L.shiftLat(c.latStr, 1), s = L.shiftLat(c.latStr, -1);
      return { n: c.n, pos: pos(c), plus: n ? latLon(n, c.lonStr) : '', minus: s ? latLon(s, c.lonStr) : '', alts: (c.alts || []).map(function (x) { return x.apt; }) };
    }),
    exit: pt(ee.filter(function (e) { return e.kind === 'exit'; }).pop())
  };
};

if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.FmcLoad = L;
})(typeof window !== 'undefined' ? window : this);
