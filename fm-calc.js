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

/* Driftdown speed / level-off altitude tables (FM 7.30, Non-Normal; 100 ft/min residual rate of climb, includes APU fuel burn).
   Rows: [start driftdown weight (1000 lb), optimum driftdown speed (KIAS), level-off altitude (ft) at ISA+10 and below, ISA+15, ISA+20]. */
FM.DRIFT = {
  '752': { sec: '7.30.13', pdf: 1301, rows: [[260,256,20600,19500,18200],[240,247,22900,21900,20800],[220,236,25200,24400,23300],[200,226,27600,26800,26000],[180,215,30200,29500,28700],[160,203,33100,32300,31600],[140,192,36200,35500,34800],[120,182,39100,38500,37900]] },
  '753': { sec: '7.30.35', pdf: 1323, rows: [[270,261,18500,17200,15700],[250,252,20900,19800,18500],[230,242,23200,22200,21100],[210,232,25600,24700,23800],[190,221,28100,27300,26500],[170,209,30800,30100,29300],[150,197,33900,33100,32400]] },
  '763': { sec: '7.30.56', pdf: 1344, rows: [[420,278,19700,18800,18000],[400,271,20900,20000,19200],[380,265,22000,21400,20500],[360,258,23300,22800,21900],[340,251,24600,24200,23300],[320,244,25900,25600,24800],[300,236,27300,27100,26300],[280,228,28700,28600,27900],[260,220,30300,30200,29500],[240,212,31900,31900,31200],[220,203,33700,33600,33000]] },
  '764': { sec: '7.30.80', pdf: 1368, rows: [[460,271,16600,15500,13800],[440,265,18000,17100,15500],[420,260,19400,18600,17200],[400,254,20600,20000,18800],[380,247,21700,21100,20300],[360,241,22900,22300,21400],[340,235,24200,23500,22600],[320,228,25500,24800,23900],[300,221,27100,26500,25500],[280,213,28700,28400,27700],[260,207,30300,30200,29800],[240,201,31900,31800,31500],[220,196,33500,33500,33300]] }
};

/* ISA deviation as the OFP prints it in the FMS INIT LOAD header, "(P08)" or "P08" -> 8, "(M04)" -> -4, "M00" -> 0.
   P = plus, M = minus (FOM 4.80.10). null if it is not that shape. */
FM.isaFromOfp = function (s) {
  var m = /^\(?\s*([PM])\s*(\d{1,2})\s*\)?$/i.exec(String(s == null ? '' : s).trim());
  if (!m) return null;
  var v = parseInt(m[2], 10);
  return v === 0 ? 0 : (m[1].toUpperCase() === 'M' ? -v : v);
};

/* Maximum holding speeds by altitude (FOM Quick Reference Guide 10.9, 23 OCT 26). The same for every type.
   "Domestic" is the FAA column. altFt is the holding altitude in feet MSL. ICAO is 0.83 Mach above 34,000.
   Returns { faa: KIAS, icao: KIAS or null, icaoMach: .83 or null }, or null if altFt is not a number. */
FM.maxHold = function (altFt) {
  if (typeof altFt !== 'number' || isNaN(altFt)) return null;
  var faa = altFt > 14000 ? 265 : altFt > 6000 ? 230 : 200;
  if (altFt > 34000) return { faa: faa, icao: null, icaoMach: 0.83 };
  return { faa: faa, icao: altFt > 20000 ? 265 : altFt > 14000 ? 240 : 230, icaoMach: null };
};

/* Quick holding speeds when the FMC does not show one, from VREF 30 at the gross weight (1000 lb).
   aboveFl250 = VREF 30 + 100 (FM 3.140.4: gives full maneuver capability until more accurate speeds come from Performance).
   atOrBelowFl250 = VREF 30 + 80, the flaps up maneuvering speed (Boeing FCTM 4.25 guidance, not a United rule).
   Whole knots. Returns { ok:true, vref30, aboveFl250, atOrBelowFl250 } or { ok:false, error:'type'|'weight'|'range' }. */
FM.holdQuick = function (type, wtK) {
  if (!FM.VREF[type]) return { ok: false, error: 'type' };
  if (typeof wtK !== 'number' || isNaN(wtK)) return { ok: false, error: 'weight' };
  var v = FM.vref(type, 30, wtK);
  if (v == null) return { ok: false, error: 'range' };
  return { ok: true, vref30: FM.kt(v), aboveFl250: FM.kt(v + 100), atOrBelowFl250: FM.kt(v + 80) };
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

/* Driftdown at a start weight (1000 lb) and ISA deviation (deg C). Weight and temperature are linearly interpolated.
   ISA +10 and colder all use the printed "ISA +10 and below" column; warmer than ISA +20 is not in the table.
   Returns { ok:true, kias, altFt, sec } (kias whole knots, altFt to the nearest 100 ft)
   or { ok:false, error:'type'|'weight'|'isa'|'range'|'hot' }. */
FM.driftdown = function (type, wtK, isa) {
  var d = FM.DRIFT[type]; if (!d) return { ok: false, error: 'type' };
  if (typeof wtK !== 'number' || isNaN(wtK)) return { ok: false, error: 'weight' };
  if (typeof isa !== 'number' || isNaN(isa)) return { ok: false, error: 'isa' };
  var r = d.rows;
  if (wtK > r[0][0] || wtK < r[r.length - 1][0]) return { ok: false, error: 'range' };
  if (isa > 20) return { ok: false, error: 'hot' };
  var i = 0; while (!(wtK <= r[i][0] && wtK >= r[i + 1][0])) i++;
  var f = (r[i][0] - wtK) / (r[i][0] - r[i + 1][0]);
  var col = function (c) { return r[i][c] + f * (r[i + 1][c] - r[i][c]); };
  var alt = isa <= 10 ? col(2) : isa <= 15 ? col(2) + (isa - 10) / 5 * (col(3) - col(2)) : col(3) + (isa - 15) / 5 * (col(4) - col(3));
  return { ok: true, kias: FM.kt(col(1)), altFt: Math.floor(alt / 100 + 0.5) * 100, sec: d.sec };
};

if (typeof module !== 'undefined' && module.exports) module.exports = FM; else root.FMCalc = FM;
})(typeof self !== 'undefined' ? self : this);
