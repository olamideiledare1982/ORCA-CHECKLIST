/* Tests for navlog-calc.js (Nav Log time and fuel maths). Run from the repo folder:  node tests/navlog-calc.test.js
   Uses made-up waypoints only, so no real flight data is stored in the repo. Exits non-zero on the first failure. */
'use strict';
const assert = require('assert');
const C = require('../navlog-calc.js');

let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const eq = assert.strictEqual, deep = assert.deepStrictEqual;
const wps = (rows) => rows.map(([etMin, fuel]) => ({ etMin, fuel }));
const st = (o) => Object.assign({ off: '', pass: {}, eta: {} }, o);

/* planned takeoff 0333Z = 213 min; fixes at +0, +10, +25, +40 min */
const W = wps([[0, 100000], [10, 98000], [25, 95000], [40, 92000]]);
const OFF = '0333Z';

t('parseHHMM accepts 3 or 4 digits and rejects bad times', () => {
  eq(C.parseHHMM('0333'), 213); eq(C.parseHHMM('333'), 213); eq(C.parseHHMM('03:33'), 213);
  eq(C.parseHHMM('0000'), 0); eq(C.parseHHMM('2359'), 1439);
  eq(C.parseHHMM('2400'), null); eq(C.parseHHMM('0360'), null); eq(C.parseHHMM('12'), null); eq(C.parseHHMM(''), null); eq(C.parseHHMM(null), null);
});
t('fmtZ and fmtHM', () => {
  eq(C.fmtZ(213), '0333Z'); eq(C.fmtZ(1445), '0005Z'); eq(C.fmtZ(-10), '2350Z');
  eq(C.fmtHM(125), '2:05'); eq(C.fmtHM(-5), '-0:05'); eq(C.fmtHM(0), '0:00');
});
t('fuel helpers: k lb with one decimal, typed k lb or lb', () => {
  eq(C.fk(97500), '97.5'); eq(C.fk(0), '0.0'); eq(C.fk(null), ''); eq(C.fk(NaN), '');
  eq(C.sgnk(-500), '−0.5'); eq(C.sgnk(800), '+0.8'); eq(C.sgnk(0), '±0.0');
  eq(C.fuelIn('97.5'), 97500); eq(C.fuelIn('97,500'), 97500); eq(C.fuelIn('5'), 5000); eq(C.fuelIn('97500'), 97500);
  eq(C.fuelIn('250'), 250000); eq(C.fuelIn('999.9'), 999900); eq(C.fuelIn('1000'), 1000);
  eq(C.fuelIn(''), null); eq(C.fuelIn('abc'), null); eq(C.fuelIn(null), null);
});
t('nearAbs picks the copy of a time-of-day closest to plan', () => {
  eq(C.nearAbs(5, 1440), 1445); eq(C.nearAbs(1435, 1440), 1435); eq(C.nearAbs(180, 238), 180); eq(C.nearAbs(30, 1500), 1470);
});
t('offMin uses the typed takeoff time, else the OFP time', () => {
  eq(C.offMin(st({ off: '0345' }), OFF), 225); eq(C.offMin(st({ off: 'abc' }), OFF), 213); eq(C.offMin(st({}), OFF), 213);
});
t('no entries: every estimate is the plan, no fuel difference', () => {
  const r = C.mflCalc(W, st({}), OFF);
  deep(r.est, [213, 223, 238, 253]); deep(r.d, [null, null, null, null]);
});
t('typed takeoff time shifts the plan', () => {
  deep(C.mflCalc(W, st({ off: '0345' }), OFF).est, [225, 235, 250, 265]);
});
t('an ATA moves every later fix by the planned minutes between fixes', () => {
  const r = C.mflCalc(W, st({ pass: { 1: { ata: '0340' } } }), OFF);
  deep(r.est, [213, 220, 235, 250]);
});
t('a later ATA re-anchors the estimates', () => {
  const r = C.mflCalc(W, st({ pass: { 1: { ata: '0340' }, 2: { ata: '0400' } } }), OFF);
  deep(r.est, [213, 220, 240, 255]);
});
t('a typed ETA anchors like an ATA; an ATA at the same fix wins', () => {
  deep(C.mflCalc(W, st({ eta: { 2: '0300' } }), OFF).est, [213, 223, 180, 195]);
  deep(C.mflCalc(W, st({ eta: { 2: '0300' }, pass: { 2: { ata: '0410' } } }), OFF).est, [213, 223, 250, 265]);
});
t('invalid typed times are ignored', () => {
  deep(C.mflCalc(W, st({ pass: { 1: { ata: 'zz' } }, eta: { 2: '9999' } }), OFF).est, [213, 223, 238, 253]);
});
t('crossing midnight stays continuous', () => {
  const w = wps([[0, 1], [10, 1], [25, 1]]);
  deep(C.mflCalc(w, st({}), '2350Z').est, [1430, 1440, 1455]);
  const r = C.mflCalc(w, st({ pass: { 1: { ata: '0005' } } }), '2350Z');
  deep(r.est, [1430, 1445, 1460]); eq(C.fmtZ(r.est[2]), '0020Z');
});
t('typed fuel carries the difference from plan to every later fix', () => {
  deep(C.mflCalc(W, st({ pass: { 1: { fuel: '97500' } } }), OFF).d, [null, -500, -500, -500]);
});
t('a later fuel entry replaces the carried difference from that fix on', () => {
  deep(C.mflCalc(W, st({ pass: { 1: { fuel: '97500' }, 2: { fuel: '95800' } } }), OFF).d, [null, -500, 800, 800]);
});
t('blank or non-numeric fuel is ignored', () => {
  deep(C.mflCalc(W, st({ pass: { 1: { fuel: '' }, 2: { fuel: 'x' } } }), OFF).d, [null, null, null, null]);
});
t('fuel and time are independent', () => {
  const r = C.mflCalc(W, st({ pass: { 1: { ata: '0340', fuel: '97500' } } }), OFF);
  deep(r.est, [213, 220, 235, 250]); deep(r.d, [null, -500, -500, -500]);
});
t('ataAbs and etaOvrAbs return null when nothing valid is typed', () => {
  eq(C.ataAbs(W, st({}), OFF, 1), null); eq(C.ataAbs(W, st({ pass: { 1: { ata: '' } } }), OFF, 1), null);
  eq(C.etaOvrAbs(W, st({}), OFF, 1), null); eq(C.ataAbs(W, st({ pass: { 1: { ata: '0340' } } }), OFF, 1), 220);
});
t('rsvBase: FAR plus the highest alternate fuel', () => {
  const G = { ladder: [
    { label: 'KLAX/LAX', fuel: 20000 }, { label: 'FAR', fuel: 4497, time: '0:45' },
    { label: 'KSAN/SAN', fuel: 2709 }, { label: 'KLAS/LAS', fuel: 3100 }, { label: 'RESERVE', fuel: 999 } ] };
  const b = C.rsvBase(G);
  eq(b.dest, 'KLAX/LAX'); eq(b.farLb, 4497); eq(b.farMin, 45); eq(b.alt, 'KLAS/LAS'); eq(b.altLb, 3100); eq(b.altN, 2);
});
t('rsvBase: no alternates, and no FAR row', () => {
  const b = C.rsvBase({ ladder: [{ label: 'KLAX/LAX', fuel: 1 }, { label: 'FAR', fuel: 4000, time: '0:45' }] });
  eq(b.alt, ''); eq(b.altLb, 0); eq(b.altN, 0);
  eq(C.rsvBase({ ladder: [{ label: 'KLAX/LAX', fuel: 1 }] }), null); eq(C.rsvBase(null), null);
});

t('fixList: fix names only, in order, no T/C or T/D, no repeats', () => {
  const w = [{ ident: 'KLAX' }, { ident: 'EVOSE' }, { ident: '(T/C)', pseudo: 'T/C' }, { ident: 'DINTY' }, { ident: 'DINTY' }, { ident: '' }, { ident: '(T/D)' }, { ident: 'PHNL' }];
  eq(C.fixList(w), 'KLAX EVOSE DINTY PHNL'); eq(C.fixList([]), '');
});

t('latLon: 7-character N50W030 for whole degrees, 15-character N5430.0W02000.0 otherwise', () => {
  eq(C.latLon('N5200.0', 'W05000.0'), 'N52W050'); eq(C.latLon('N5000.0', 'W03000.0'), 'N50W030'); eq(C.latLon('S3300.0', 'E01000.0'), 'S33E010');
  eq(C.latLon('N5430.0', 'W02000.0'), 'N5430.0W02000.0'); eq(C.latLon('N5200.0', 'W04930.5'), 'N5200.0W04930.5'); eq(C.latLon('S3359.6', 'E15112.4'), 'S3359.6E15112.4');
  eq(C.latLon('N52', 'W050'), ''); eq(C.latLon(null, null), '');
});
t('fixList: position points are copied as lat/long, named points by name', () => {
  const w = [{ ident: 'KIAD' }, { ident: 'TUDEP' }, { ident: '5250N', latStr: 'N5200.0', lonStr: 'W05000.0' },
    { ident: 'H5420', latStr: 'N5430.0', lonStr: 'W02000.0' }, { ident: '512406N0002', latStr: 'N5124.1', lonStr: 'W00027.6' }, { ident: '5440N' }, { ident: 'EGLL' }];
  eq(C.fixList(w), 'KIAD TUDEP N52W050 N5430.0W02000.0 N5124.1W00027.6 5440N EGLL');
});

console.log('\n' + n + ' tests passed');
