/* Tests for routechart.js (model and helpers). Run from the repo folder:  node tests/routechart.test.js
   Flight data below is made up; the ring distances are the FM 4.10.1 table values for the 767-300. */
'use strict';
const assert = require('assert');
const RC = require('../routechart.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const eq = assert.strictEqual;
const FM = { ruleTimes: [60, 75, 90, 120, 138, 180], defaultRule: 138, d60Speed: '.80/310', defaultAirplane: '752', defaultSpeed: 'm290', source: 'FM', date: 'D',
  speeds: { m290: { tag: '.80/290' }, m310: { tag: '.80/310' } },
  airplanes: [{ id: '752', name: '757-200', d60: 430, m290: [519, 620, 822, 943, 1225], m310: [534, 638, 845, 969, 1260] }, { id: '763', name: '767-300', d60: 431, m290: [516, 617, 819, 940, 1223], m310: [536, 641, 851, 977, 1270] }] };
const APTS = { KAAA: [40, -74], KBBB: [51, -1], EDDD: [52.7, -8.9], CEEE: [47.6, -52.7], KFFF: [38.9, -77.4] };
function flt(extra) {
  const F = { header: { type: 'B763', dep: { icao: 'KAAA' }, arr: { icao: 'KBBB' }, callsign: 'UAL 1', sys: { etopsMinutes: 138 } }, atc: { alternates: ['KFFF'] }, raw: ['IA:KAAA-KBBB-KFFF'],
    etopsAnalysis: { entryAirport: 'EDDD/DDD', exitAirport: 'CEEE/EEE', windows: [{ apt: 'EDDD/DDD', from: '0100', to: '0200' }, { apt: 'CEEE/EEE', from: '0100', to: '0200' }], cps: [] },
    navlogs: [{ events: [{ type: 'cp', n: 1, lat: 47, lon: -30, alts: [{ apt: 'EDDD', dist: 900 }, { apt: 'CEEE', dist: 800 }] }] }] };
  return Object.assign(F, extra || {});
}
const W = [{ lat: 40, lon: -74, ident: 'AAA' }, { lat: 48, lon: -15, ident: '', pseudo: '' }, { lat: 51, lon: -1, ident: 'BBB' }];
t('fmt writes the OFP coordinate format', () => { eq(RC.fmt(37.675, -122.5033), 'N3740.5 W12230.2'); eq(RC.fmt(-5.5, 7.25), 'S0530.0 E00715.0'); });
t('ocName names whole-degree oceanic points like the route string', () => { eq(RC.ocName(48, -15), '48N015W'); eq(RC.ocName(-5, 7), '05S007E'); eq(RC.ocName(48.5, -15), ''); });
t('ringInfo takes the ETOPS time from the OFP and the distances from the FM table', () => {
  const r = RC.ringInfo(flt(), FM, { sp: 'm290' });
  eq(r.ap, '767-300'); eq(r.rule, 138); eq(r.etopsNm, 940); eq(r.d60, 431); eq(r.ruleFromOfp, true);
});
t('ringInfo falls back to the saved time when the OFP time is not in the table', () => {
  const F = flt(); F.header.sys.etopsMinutes = 207;
  const r = RC.ringInfo(F, FM, { sp: 'm290', rt: 120 }); eq(r.rule, 120); eq(r.etopsNm, 819); eq(r.ruleFromOfp, false); eq(r.ofpMin, 207);
});
t('ringInfo uses the other speed when saved', () => { eq(RC.ringInfo(flt(), FM, { sp: 'm310' }).etopsNm, 977); });
t('build gathers airports with roles and ETOPS flags', () => {
  const M = RC.build(flt(), W, APTS, FM, {});
  const by = {}; M.apts.forEach(a => by[a.ic] = a);
  eq(by.KAAA.kind, 'Departure'); eq(by.KBBB.kind, 'Destination'); eq(by.KFFF.kind, 'Filed alternate');
  eq(by.EDDD.kind, 'ETOPS alternate'); eq(by.EDDD.etops, true); eq(by.KFFF.etops, false);
  eq(M.missing.length, 0); eq(M.cps.length, 1); eq(M.cps[0].alts.length, 2);
});
t('build names the oceanic point and leaves pseudo points unnamed', () => {
  const M = RC.build(flt(), W.concat([{ lat: 50, lon: -5, ident: '(T/D)', pseudo: 'T/D' }]), APTS, FM, {});
  eq(M.pts[1].n, '48N015W'); eq(M.pts[3].n, '');
});
t('airports with no coordinates are listed, not hidden', () => {
  const A = Object.assign({}, APTS); delete A.CEEE;
  const M = RC.build(flt(), W, A, FM, {});
  assert.ok(M.missing.indexOf('CEEE') >= 0); eq(M.cps.length, 0); eq(M.cpTotal, 1);   // a CP needs both alternates, so it is left off
});
t('a flight with no ETOPS page has no ETOPS ring but keeps the 60 minute ring', () => {
  const F = flt(); F.etopsAnalysis = null;
  const M = RC.build(F, W, APTS, FM, {}); eq(M.ring, null); eq(M.hasEtops, false); eq(M.ring60.d60, 431);
});
console.log(n + ' tests passed');
