/* Tests for fmc-load.js (FMC LOAD calculations). Run from the repo folder:  node tests/fmc-load.test.js
   Made-up values only, so no real flight data is stored in the repo. */
'use strict';
const assert = require('assert');
const L = require('../fmc-load.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const eq = assert.strictEqual, deep = assert.deepStrictEqual;

t('wind levels follow cruise altitude and type', () => {
  eq(L.windAlts('FL310', 'B763'), '240 300 340 390');
  eq(L.windAlts('FL370', 'B764'), '300 340 390 430');
  eq(L.windAlts('FL370', 'B752'), '300 340 390 410');
  eq(L.windAlts('37000', 'B763'), '300 340 390 430');
  eq(L.windAlts('', 'B763'), '---');
});
t('wind range is first to last', () => { eq(L.windRange('300 340 390 430'), '300\u2013430'); eq(L.windRange('---'), '---'); });
t('taxi fuel is PLAN GATE minus PLAN T/O, only when plausible', () => {
  eq(L.taxiFuel([{ label: 'PLAN GATE', fuel: 100800 }, { label: 'PLAN T/O', fuel: 100000 }]), 800);
  eq(L.taxiFuel([{ label: 'PLAN GATE', fuel: 100000 }, { label: 'PLAN T/O', fuel: 100800 }]), null);
  eq(L.taxiFuel([{ label: 'PLAN GATE', fuel: 102000 }, { label: 'PLAN T/O', fuel: 100000 }]), 2000);
  eq(L.taxiFuel([{ label: 'PLAN GATE', fuel: 106000 }, { label: 'PLAN T/O', fuel: 100000 }]), null);
  eq(L.taxiFuel([]), null); eq(L.taxiFuel(null), null);
});
t('ZFW shift is measured from the unrounded OFP value', () => {
  eq(L.zfwShift(282250, '284.2', '282.3'), 1950);
  eq(L.zfwShift(282250, '282.3', '282.3'), 0);
  eq(L.zfwShift(282250, '', '282.3'), 0);
  eq(L.zfwShift(282250, 'abc', '282.3'), 0);
  eq(L.zfwShift(null, '284.2', '282.3'), 0);
});
t('weights move together, fuel fixed', () => {
  deep(L.weights(380000, 300000, 800, 0), { lw: 300000, tow: 380000, togwLow: 380800, togwHigh: 382000 });
  deep(L.weights(380000, 300000, 800, 2000), { lw: 302000, tow: 382000, togwLow: 382800, togwHigh: 384000 });
  deep(L.weights(380000, null, null, 0), { lw: null, tow: 380000, togwLow: null, togwHigh: 382000 });
  deep(L.weights(null, 300000, 800, 0), { lw: 300000, tow: null, togwLow: null, togwHigh: null });
});
t('one-engine speed: 290 and 310 bands, unclear, none', () => {
  deep(L.oneEngSpeed([{ prof1: '289/M522/FL100' }, { prof1: '291/M522/FL100' }]), { kias: [289, 291], speed: 'm290' });
  eq(L.oneEngSpeed([{ prof1: '309/M522/FL100' }]).speed, 'm310');
  eq(L.oneEngSpeed([{ prof1: '300/M522/FL100' }]).speed, null);
  eq(L.oneEngSpeed([{ prof1: '289/M522/FL100' }, { prof1: '310/M522/FL100' }]).speed, null);
  deep(L.oneEngSpeed([{}]), { kias: [] }); deep(L.oneEngSpeed(null), { kias: [] });
});
const FM = { defaultSpeed: 'm290', d60Speed: '.80/310', ruleTimes: [60, 75, 90, 120, 138, 180],
  speeds: { m290: { tag: '.80/290' }, m310: { tag: '.80/310' } },
  airplanes: [{ id: '763', name: 'B767-300', d60: 424, m290: [500, 600, 800, 918, 1200], m310: [530, 640, 850, 980, 1280] }] };
t('rings use the OFP one-engine speed and the dispatched minutes', () => {
  const r = L.rings({ type: 'B763', minutes: 138, FM, savedSp: 'm310', cps: [{ prof1: '289/M522/FL100' }] });
  eq(r.d60, 424); eq(r.dist, 918); eq(r.tag, '.80/290'); eq(r.ix, 4); assert.ok(/1ENG 289 KIAS on OFP/.test(r.why));
  const u = L.rings({ type: 'B763', minutes: 138, FM, savedSp: 'm310', cps: [{ prof1: '300/M522/FL100' }] });
  eq(u.dist, 980); assert.ok(/unclear/.test(u.why));
  const nz = L.rings({ type: 'B763', minutes: 138, FM, savedSp: 'm290', cps: [] });
  eq(nz.dist, 918); assert.ok(/No 1ENG speed/.test(nz.why));
});
t('rings: non-ETOPS shows 60 min only; unknown aircraft or table gives null', () => {
  const r = L.rings({ type: 'B763', minutes: 0, FM, savedSp: 'm290', cps: [] });
  eq(r.mins, 0); eq(r.dist, null); eq(r.why, '');
  eq(L.rings({ type: 'B738', minutes: 138, FM, savedSp: 'm290', cps: [] }), null);
  eq(L.rings({ type: 'B763', minutes: 138, FM: null, savedSp: 'm290', cps: [] }), null);
});
t('latitude shift by one degree', () => {
  eq(L.shiftLat('N4124.2', 1), 'N4224.2'); eq(L.shiftLat('N4124.2', -1), 'N4024.2');
  eq(L.shiftLat('S1030.0', 1), 'S0930.0'); eq(L.shiftLat('S1030.0', -1), 'S1130.0'); eq(L.shiftLat('S0130.0', 1), '');
  eq(L.shiftLat('N0030.0', 1), ''); eq(L.shiftLat('N8930.0', 1), ''); eq(L.shiftLat('junk', 1), '');
});
t('CP display: entry, CPs with +1/-1 and both alternates, exit', () => {
  const ll = (a, o) => a + o;
  const ev = [{ type: 'etops', kind: 'entry', apt: 'AAAA', latStr: 'N4030.8', lonStr: 'W05556.4' },
    { type: 'cp', n: 1, latStr: 'N4124.2', lonStr: 'W04656.0', alts: [{ apt: 'AAAA' }, { apt: 'BBBB' }] },
    { type: 'cp', n: 2, latStr: 'N4340.9', lonStr: 'W01536.4', alts: [{ apt: 'BBBB' }, { apt: 'CCCC' }] },
    { type: 'etops', kind: 'exit', apt: 'CCCC', latStr: 'N4338.6', lonStr: 'W00657.9' }];
  const d = L.cpDisplay(ev, ll);
  deep(d.entry, { apt: 'AAAA', pos: 'N4030.8W05556.4' });
  eq(d.cps.length, 2); eq(d.cps[0].plus, 'N4224.2W04656.0'); eq(d.cps[0].minus, 'N4024.2W04656.0');
  deep(d.cps[1].alts, ['BBBB', 'CCCC']); deep(d.exit, { apt: 'CCCC', pos: 'N4338.6W00657.9' });
  eq(L.cpDisplay([], ll), null); eq(L.cpDisplay(null, ll), null);
});
console.log('\n' + n + ' tests passed');
