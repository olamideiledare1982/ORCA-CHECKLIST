/* Flight Manual calculations: pure functions, no DOM and no app state. Also loads in Node for testing.
   Reference aid only. The Flight Manual and OFP govern.
   Data: United 757/767 Flight Manual, Performance > Normal > landing reference speeds (VREF) tables (FM 7.20, 5 JUN 26),
   and the flap speed additives to VREF 30 (FM 3.90.15 takeoff flap retraction, FM 3.150.5 flap maneuvering speeds).
   Weights are in thousands of pounds, speeds in KIAS. Interpolation between table rows is allowed by FM 7.10.1. */
(function (root) {
'use strict';
var FM = {};

FM.TYPES = ['752', '753', '763', '764'];

/* VREF tables: w = table weights (1000 lb, high to low); f30/f25/f20 = VREF for that landing flap setting. */
FM.VREF = {
  '752': { sec: '7.20.10', pdf: 1233,
    w:   [260, 240, 230, 220, 210, 200, 190, 180, 170, 160, 150, 140],
    f30: [155, 148, 144, 140, 137, 133, 129, 125, 121, 117, 113, 109],
    f25: [157, 150, 146, 142, 139, 135, 131, 127, 123, 119, 115, 111],
    f20: [165, 158, 155, 151, 148, 144, 140, 136, 132, 128, 124, 119] },
  '753': { sec: '7.20.27', pdf: 1250,
    w:   [280, 270, 260, 250, 240, 230, 220, 210, 200, 190, 180, 170],
    f30: [164, 161, 157, 153, 149, 146, 142, 139, 135, 131, 127, 124],
    f25: [171, 168, 164, 161, 158, 155, 151, 148, 144, 140, 136, 132],
    f20: [177, 174, 171, 168, 164, 161, 157, 153, 149, 146, 142, 138] },
  '763': { sec: '7.20.44', pdf: 1267,
    w:   [420, 400, 380, 360, 340, 320, 300, 280, 260, 240, 220],
    f30: [179, 172, 166, 159, 151, 145, 140, 135, 130, 124, 119],
    f25: [171, 166, 162, 158, 153, 149, 144, 139, 134, 129, 123],
    f20: [179, 174, 169, 164, 159, 154, 149, 144, 139, 134, 128] },
  '764': { sec: '7.20.60', pdf: 1283,
    w:   [460, 440, 420, 400, 380, 360, 340, 320, 300, 280, 260],
    f30: [172, 169, 165, 161, 157, 152, 148, 143, 139, 134, 128],
    f25: [174, 171, 168, 164, 160, 156, 152, 147, 142, 137, 132],
    f20: [189, 186, 183, 179, 174, 170, 164, 160, 155, 150, 144] }
};

/* additives to VREF 30 for the bug speeds (maneuvering speed for that flap setting) */
FM.ADD = { f5: 40, f1: 60, cms: 80 };
FM.SRC = { takeoff: 'FM 3.90.15', maneuver: 'FM 3.150.5' };

/* OFP aircraft type ("B752", "B764", "752") to one of FM.TYPES, or null (e.g. no 767-200 in the fleet) */
FM.typeFromOfp = function (s) {
  var m = /(75[23]|76[34])/.exec(String(s == null ? '' : s));
  return m ? m[1] : null;
};

/* weight limits of a type's VREF table, in 1000 lb */
FM.range = function (type) {
  var d = FM.VREF[type]; if (!d) return null;
  return { min: d.w[d.w.length - 1], max: d.w[0] };
};

/* accepts 198, "198", "198.0", "198,0"; returns 1000 lb or null. Whole numbers of 1000 lb or more only
   (a typed 198000 is read as pounds). */
FM.weightIn = function (s) {
  var x = parseFloat(String(s == null ? '' : s).replace(/,/g, '.'));
  if (isNaN(x) || x <= 0) return null;
  return x >= 1000 ? x / 1000 : x;
};

/* VREF for a landing flap setting (30, 25 or 20) at a weight, linearly interpolated, unrounded.
   null when the type, flap setting or weight is not covered: the table is never extrapolated. */
FM.vref = function (type, flaps, wtK) {
  var d = FM.VREF[type]; if (!d || typeof wtK !== 'number' || isNaN(wtK)) return null;
  var vs = d['f' + flaps]; if (!vs) return null;
  var ws = d.w;
  if (wtK > ws[0] || wtK < ws[ws.length - 1]) return null;
  for (var i = 0; i < ws.length - 1; i++) {
    if (wtK <= ws[i] && wtK >= ws[i + 1]) {
      var f = (ws[i] - wtK) / (ws[i] - ws[i + 1]);
      return vs[i] + f * (vs[i + 1] - vs[i]);
    }
  }
  return null;
};

/* whole knots, nearest, .5 up */
FM.kt = function (x) { return Math.floor(x + 0.5); };

/* Bug speeds. mode: 'takeoff' or 'landing'. opts.landingFlaps: 30 (default), 25 or 20.
   Returns { ok:true, vref30, rows:[{key,label,formula,kt}] } or { ok:false, error:'type'|'weight'|'range' }.
   Rows, in order:
     takeoff: VREF 30 (base), Flaps 5, Flaps 1, CMS.
     landing, flaps 30: VREF 30 (the VREF bug and the base), Flaps 5, Flaps 1, CMS.
     landing, flaps 25/20: VREF 25 or 20, VREF 30 (base), Flaps 5, Flaps 1, CMS.
   Flaps 5, Flaps 1 and CMS are VREF 30 plus 40, 60 and 80 whatever the landing flap setting. The additives are whole
   numbers, so rounding the unrounded VREF 30 before or after adding gives the same knots. */
FM.bugs = function (type, mode, wtK, opts) {
  if (!FM.VREF[type]) return { ok: false, error: 'type' };
  if (typeof wtK !== 'number' || isNaN(wtK)) return { ok: false, error: 'weight' };
  var v30 = FM.vref(type, 30, wtK);
  if (v30 == null) return { ok: false, error: 'range' };
  var lf = (opts && opts.landingFlaps) || 30, rows = [];
  if (mode === 'landing' && lf !== 30) {
    var vr = FM.vref(type, lf, wtK);
    if (vr == null) return { ok: false, error: 'range' };
    rows.push({ key: 'vref' + lf, label: 'VREF ' + lf, formula: 'FM ' + FM.VREF[type].sec, kt: FM.kt(vr) });
  }
  rows.push({ key: 'vref30', label: 'VREF 30', formula: mode === 'landing' && lf === 30 ? 'VREF bug and base' : 'base', kt: FM.kt(v30), base: true });
  rows.push({ key: 'f5', label: 'Flaps 5', formula: 'VREF 30 + ' + FM.ADD.f5, kt: FM.kt(v30 + FM.ADD.f5) });
  rows.push({ key: 'f1', label: 'Flaps 1', formula: 'VREF 30 + ' + FM.ADD.f1, kt: FM.kt(v30 + FM.ADD.f1) });
  rows.push({ key: 'cms', label: 'CMS', formula: 'VREF 30 + ' + FM.ADD.cms, kt: FM.kt(v30 + FM.ADD.cms) });
  return { ok: true, vref30: v30, rows: rows };
};

if (typeof module !== 'undefined' && module.exports) module.exports = FM; else root.FMCalc = FM;
})(typeof self !== 'undefined' ? self : this);
