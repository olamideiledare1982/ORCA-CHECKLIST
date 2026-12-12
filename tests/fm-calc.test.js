/* Tests for fm-calc.js (VREF and bug speeds). Run from the repo folder:  node tests/fm-calc.test.js
   Expected values come from the FM VREF tables (FM 7.20); examples are made-up weights. Exits non-zero on the first failure. */
'use strict';
const assert = require('assert');
const FM = require('../fm-calc.js');

let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const eq = assert.strictEqual, deep = assert.deepStrictEqual;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
const kts = (r) => r.rows.map((x) => x.label + '=' + x.kt).join(' ');

t('typeFromOfp maps OFP types and rejects the 767-200', () => {
  eq(FM.typeFromOfp('B752'), '752'); eq(FM.typeFromOfp('B753'), '753'); eq(FM.typeFromOfp('B763'), '763');
  eq(FM.typeFromOfp('B764'), '764'); eq(FM.typeFromOfp('764'), '764');
  eq(FM.typeFromOfp('B762'), null); eq(FM.typeFromOfp(''), null); eq(FM.typeFromOfp(null), null); eq(FM.typeFromOfp('A320'), null);
});
t('weightIn reads k lb, pounds and decimal commas', () => {
  eq(FM.weightIn('198.0'), 198); eq(FM.weightIn('198,0'), 198); eq(FM.weightIn('198000'), 198); eq(FM.weightIn('198,000'), 198);
  eq(FM.weightIn(''), null); eq(FM.weightIn('abc'), null); eq(FM.weightIn('0'), null); eq(FM.weightIn(null), null);
});
t('table rows return the printed VREF', () => {
  eq(FM.vref('752', 30, 200), 133); eq(FM.vref('752', 25, 200), 135); eq(FM.vref('752', 20, 200), 144);
  eq(FM.vref('752', 30, 260), 155); eq(FM.vref('752', 30, 140), 109);
  eq(FM.vref('763', 30, 420), 179); eq(FM.vref('763', 25, 420), 171); eq(FM.vref('763', 20, 220), 128);
  eq(FM.vref('764', 20, 460), 189); eq(FM.vref('764', 30, 260), 128); eq(FM.vref('753', 30, 280), 164);
});
t('interpolates between rows (198.0 on the 752 is not a table row)', () => {
  near(FM.vref('752', 30, 198), 132.2); near(FM.vref('752', 25, 198), 134.2); near(FM.vref('752', 20, 198), 143.2);
  near(FM.vref('752', 30, 235), 146); near(FM.vref('763', 30, 330), 148);
});
t('never extrapolates', () => {
  eq(FM.vref('752', 30, 260.1), null); eq(FM.vref('752', 30, 139.9), null); eq(FM.vref('764', 30, 461), null);
  eq(FM.vref('752', 30, NaN), null); eq(FM.vref('752', 35, 200), null); eq(FM.vref('762', 30, 200), null);
  deep(FM.range('763'), { min: 220, max: 420 }); eq(FM.range('x'), null);
});
t('every table is strictly descending in weight and monotonic in speed', () => {
  FM.TYPES.forEach((ty) => {
    const d = FM.VREF[ty];
    ['f30', 'f25', 'f20'].forEach((k) => eq(d[k].length, d.w.length));
    for (let i = 0; i < d.w.length - 1; i++) assert.ok(d.w[i] > d.w[i + 1]);
    ['f30', 'f25'].forEach((k) => { for (let i = 0; i < d.w.length - 1; i++) assert.ok(d[k][i] >= d[k][i + 1], ty + k + i); });
  });
});
t('takeoff bugs, 752 at 235.0 (VREF 30 = 146)', () => {
  const r = FM.bugs('752', 'takeoff', 235);
  eq(r.ok, true); eq(kts(r), 'VREF 30=146 Flaps 5=186 Flaps 1=206 CMS=226');
  eq(r.rows[0].base, true);
});
t('landing bugs, flaps 30, 752 at 198.0: one VREF 30 row', () => {
  const r = FM.bugs('752', 'landing', 198);
  eq(kts(r), 'VREF 30=132 Flaps 5=172 Flaps 1=192 CMS=212');
  eq(r.rows[0].formula, 'VREF bug and base');
});
t('landing bugs, flaps 25 and 20 add the selected VREF row above the base', () => {
  eq(kts(FM.bugs('752', 'landing', 198, { landingFlaps: 25 })), 'VREF 25=134 VREF 30=132 Flaps 5=172 Flaps 1=192 CMS=212');
  eq(kts(FM.bugs('752', 'landing', 198, { landingFlaps: 20 })), 'VREF 20=143 VREF 30=132 Flaps 5=172 Flaps 1=192 CMS=212');
});
t('rounding is to the nearest knot with .5 up', () => {
  eq(FM.kt(132.2), 132); eq(FM.kt(132.5), 133); eq(FM.kt(132.49), 132);
  eq(kts(FM.bugs('752', 'landing', 195)), 'VREF 30=131 Flaps 5=171 Flaps 1=191 CMS=211');   /* 131.0 exactly: 129 + .5*4 */
  eq(FM.bugs('752', 'landing', 195.5).rows[0].kt, 131);                                      /* 131.2 -> 131 */
  eq(FM.bugs('752', 'landing', 198.75).rows[0].kt, 133);                                     /* 132.5 exactly -> up */
});
t('bug speeds on every type at a mid weight', () => {
  eq(kts(FM.bugs('753', 'takeoff', 245)), 'VREF 30=151 Flaps 5=191 Flaps 1=211 CMS=231');
  eq(kts(FM.bugs('763', 'takeoff', 350)), 'VREF 30=155 Flaps 5=195 Flaps 1=215 CMS=235');
  eq(kts(FM.bugs('764', 'landing', 330, { landingFlaps: 25 })), 'VREF 25=150 VREF 30=146 Flaps 5=186 Flaps 1=206 CMS=226');
});
t('bugs reports why it cannot answer', () => {
  deep(FM.bugs('752', 'takeoff', 300), { ok: false, error: 'range' });
  deep(FM.bugs('752', 'takeoff', null), { ok: false, error: 'weight' });
  deep(FM.bugs('762', 'takeoff', 200), { ok: false, error: 'type' });
});

t('isaFromOfp reads the OFP header deviation (P = plus, M = minus)', () => {
  eq(FM.isaFromOfp('(P08)'), 8); eq(FM.isaFromOfp('P08'), 8); eq(FM.isaFromOfp('(M04)'), -4); eq(FM.isaFromOfp('M00'), 0);
  eq(FM.isaFromOfp('P11'), 11); eq(Object.is(FM.isaFromOfp('M00'), -0), false);
  eq(FM.isaFromOfp(''), null); eq(FM.isaFromOfp(null), null); eq(FM.isaFromOfp('X08'), null); eq(FM.isaFromOfp('M34 P08'), null);
});
t('driftdown returns the printed row at a table weight', () => {
  deep(FM.driftdown('752', 200, 10), { ok: true, kias: 226, altFt: 27600, sec: '7.30.13' });
  eq(FM.driftdown('752', 200, 15).altFt, 26800); eq(FM.driftdown('752', 200, 20).altFt, 26000);
  eq(FM.driftdown('763', 420, 10).kias, 278); eq(FM.driftdown('763', 220, 20).altFt, 33000);
  eq(FM.driftdown('764', 460, 20).altFt, 13800); eq(FM.driftdown('753', 150, 10).kias, 197);
});
t('driftdown: ISA +10 and colder use the same column, so cold days never raise it', () => {
  eq(FM.driftdown('752', 200, 10).altFt, FM.driftdown('752', 200, 0).altFt);
  eq(FM.driftdown('752', 200, -25).altFt, 27600);
});
t('driftdown interpolates weight and temperature', () => {
  /* 752 at 198: speed 226 - .1*11 = 224.9; altitude at ISA+10 27860, at +15 27070; ISA+12 = 27860 - .4*790 = 27544 */
  const r = FM.driftdown('752', 198, 12);
  eq(r.kias, 225); eq(r.altFt, 27500);
  eq(FM.driftdown('752', 190, 10).altFt, 28900);   /* halfway 27600..30200 = 28900 */
  eq(FM.driftdown('752', 200, 12.5).altFt, 27200);   /* halfway 27600..26800 */
});
t('driftdown does not extrapolate and says why', () => {
  deep(FM.driftdown('752', 119, 10), { ok: false, error: 'range' });
  deep(FM.driftdown('752', 261, 10), { ok: false, error: 'range' });
  deep(FM.driftdown('752', 200, 21), { ok: false, error: 'hot' });
  deep(FM.driftdown('752', 200, NaN), { ok: false, error: 'isa' });
  deep(FM.driftdown('752', NaN, 10), { ok: false, error: 'weight' });
  deep(FM.driftdown('762', 200, 10), { ok: false, error: 'type' });
});
t('driftdown tables are strictly descending in weight and monotonic', () => {
  FM.TYPES.forEach((ty) => {
    const r = FM.DRIFT[ty].rows;
    for (let i = 0; i < r.length - 1; i++) {
      assert.ok(r[i][0] > r[i + 1][0]); assert.ok(r[i][1] > r[i + 1][1]);
      for (let c = 2; c <= 4; c++) assert.ok(r[i][c] < r[i + 1][c], ty + ' col' + c + ' row' + i);
    }
    r.forEach((x) => { assert.ok(x[2] >= x[3] && x[3] >= x[4], ty + ' hotter is lower'); });
  });
});

t('maxHold: FAA (domestic) and ICAO limits by altitude band', () => {
  deep(FM.maxHold(0), { faa: 200, icao: 230, icaoMach: null });
  deep(FM.maxHold(6000), { faa: 200, icao: 230, icaoMach: null });
  deep(FM.maxHold(6001), { faa: 230, icao: 230, icaoMach: null });
  deep(FM.maxHold(14000), { faa: 230, icao: 230, icaoMach: null });
  deep(FM.maxHold(14001), { faa: 265, icao: 240, icaoMach: null });
  deep(FM.maxHold(20000), { faa: 265, icao: 240, icaoMach: null });
  deep(FM.maxHold(20001), { faa: 265, icao: 265, icaoMach: null });
  deep(FM.maxHold(34000), { faa: 265, icao: 265, icaoMach: null });
  deep(FM.maxHold(34001), { faa: 265, icao: null, icaoMach: 0.83 });
  deep(FM.maxHold(41000), { faa: 265, icao: null, icaoMach: 0.83 });
  eq(FM.maxHold(NaN), null); eq(FM.maxHold(null), null);
});
t('holdQuick: VREF 30 + 100 above FL250, VREF 30 + 80 at or below', () => {
  deep(FM.holdQuick('752', 200), { ok: true, vref30: 133, aboveFl250: 233, atOrBelowFl250: 213 });
  deep(FM.holdQuick('752', 198), { ok: true, vref30: 132, aboveFl250: 232, atOrBelowFl250: 212 });
  deep(FM.holdQuick('763', 330), { ok: true, vref30: 148, aboveFl250: 248, atOrBelowFl250: 228 });
  deep(FM.holdQuick('752', 300), { ok: false, error: 'range' });
  deep(FM.holdQuick('752', NaN), { ok: false, error: 'weight' });
  deep(FM.holdQuick('762', 200), { ok: false, error: 'type' });
});

console.log('\n' + n + ' passed');
