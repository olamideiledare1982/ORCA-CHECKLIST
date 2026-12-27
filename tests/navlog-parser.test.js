/* Regression tests for navlog-parser.js (OFP text -> fields). Run from the repo folder:  node tests/navlog-parser.test.js
   Uses a made-up OFP laid out like the real one (made-up callsigns, tails, airports, weights and fuel). No real flight data is stored in the repo.
   Each variant below mirrors a layout quirk that once broke the parser. Exits non-zero on the first failure. */
'use strict';
const assert = require('assert');
const P = require('../navlog-parser.js');

let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const eq = assert.strictEqual;

/* text block (monospace layout, like pdftotext -layout) -> pdf.js style items, one per word, x = column * 6 */
function pageItems(text, top) {
  const items = []; let y = top || 800;
  text.split('\n').forEach((ln) => {
    const re = /\S+/g; let m;
    while ((m = re.exec(ln))) items.push({ str: m[0], transform: [1, 0, 0, 1, m.index * 6, y], width: m[0].length * 6 });
    y -= 10;
  });
  return items;
}

/* Fixture builder. o: cs, type, dep, arr, wind ('161200 170000    07:49/00:57E' style tail), tow/zfw/lw lines, to/lw param lines */
function ofp(o) {
  o = Object.assign({
    cs: 'UAL001', tail: 'N001UA/6001', type: 'B763', dep: 'KAAA/AAA', arr: 'KBBB/BBB',
    wind: 'WIND       161200 170000    07:49/00:57E          VRNT 2 RTNG 04 RLSE 02',
    zfw: 'ZFW  250000 / 291300S', tow: 'TOW  350000 / 403744L', lw: 'LW   270000 / 320000S',
    toTemp: 'R10 T20 A3039 W040/08 HW04 XW07', lwTemp: 'R29 T04 A2974 W290/20 HW19 XW05'
  }, o || {});
  const L = [];
  L.push(o.cs + '             OPERATIONAL FLIGHTPLAN PG 1/3 PRTD 16DEC26 1423.35');
  L.push(o.cs + '-16          16DEC26 ' + o.dep + '     OUT 1220Z/1220L OFF 1241Z/1241L');
  L.push(o.tail + '        ' + o.type + '     ' + o.arr + '    ON 2127Z/1627L IN 2135Z/1635L');
  L.push(o.wind);
  L.push('RLSD IFR TO ' + o.arr + '                CH64       TEST DISPATCHER     000-000-0000');
  L.push('MEL ITEM INFO');
  L.push('0000 - TEST ITEM');
  L.push('DISPATCHER REMARKS');
  L.push('TEST REMARK ONE');
  L.push('SYSTEM INFO');
  L.push('180 MINUTE ETOPS');
  L.push('ROUTING');
  L.push('DIST          3376        WC  H17 DRAG/FF    0/+3.7   FECO -381 USD/1K');
  L.push('CI     50     OPTD        F190 AAAAA/F280 BBBBB/F300 CCCCC/F340 DDDDD/F280');
  L.push('FMS INIT LOAD                                 TOW PARAMETERS');
  L.push(o.dep.split('/')[0] + '/' + o.arr.split('/')[0] + '                                     ' + o.toTemp);
  L.push('ARPT REF POINT N3136.5 W00802.5               F15 DRY AI/ANTI-ICE OFF');
  L.push('F190/M15 (P08) TROP F416                      AC/PACKS ON L10170');
  L.push('TOC 313406N0081618W+27NM                      LW PARAMETERS');
  L.push(o.zfw.padEnd(46) + o.lwTemp);
  L.push(o.tow.padEnd(46) + 'F30 DRY AI/E AC/ON ENRT ICE');
  if (o.towWrap) { L.push(String(o.towWrap).padEnd(46) + 'ACCR L6502'); L.push(o.lw); }
  else L.push(o.lw.padEnd(46) + 'ACCR L6502');
  L.push('NO REDISPATCH POINT');
  L.push('INTENDED DEST');
  L.push(o.arr.split('/')[0] + '/' + o.arr.split('/')[1] + '   07:49  83745');
  L.push('FAR        00:30   4103');
  L.push('MIN T/O    09:39  99825');
  L.push('PLAN T/O   10:15 105242');
  L.push('TAXI       00:21   1157');
  L.push('PLAN GATE 10:36 106400');
  L.push('REMF       02:26  21497');
  L.push('CI 120     00:00      0');
  L.push('CI 0       00:22   -688');
  L.push('PER 1K              230');
  return pageItems(L.join('\n'));
}
const parse = (o) => { const r = P.parsePages([ofp(o)]); if (process.env.DBG) console.log(JSON.stringify(r).slice(0,1500)); return r; };

t('fixture: header, routing and the three weights parse', () => {
  const r = parse();
  eq(r.header.callsign, 'UAL001'); eq(r.header.type, 'B763');
  eq(r.routing.dist, 3376); eq(r.routing.ci, '50');
  eq(r.fms.weights.ZFW.planned, 250000); eq(r.fms.weights.ZFW.max, 291300); eq(r.fms.weights.ZFW.limit, 'S');
  eq(r.fms.weights.TOW.planned, 350000); eq(r.fms.weights.TOW.limit, 'L');
  eq(r.fms.weights.LW.planned, 270000); eq(r.fms.weights.LW.max, 320000);
});
t('fuel ladder keeps CI 120, CI 0 and PER 1K rows', () => {
  const lab = parse().ladder.map((x) => x.label);
  assert.ok(lab.includes('CI 120') && lab.includes('CI 0') && lab.includes('PER 1K'), lab.join('|'));
});
t('WIND line with an E flag gives early time', () => {
  const h = parse().header; eq(h.ete, '07:49'); eq(h.onTimeFlag, 'E');
});
t('WIND line with an L flag gives late time', () => {
  eq(parse({ wind: 'WIND       161200 170000    07:49/00:12L          VRNT 2 RTNG 04 RLSE 02' }).header.onTimeFlag, 'L');
});
t('WIND line with no E/L flag (planned exactly on time) still parses ETE and release', () => {
  const h = parse({ wind: 'WIND       161200 170000    07:49/00:00          VRNT 2 RTNG 04 RLSE 02' }).header;
  eq(h.ete, '07:49'); eq(h.onTimeFlag, ''); eq(h.release, '02');
});
t('planned weight printed on its own line (wrapped) is merged back', () => {
  const w = parse({ tow: 'TOW / 205369L', towWrap: '191958' }).fms.weights.TOW;   /* real layout: "TOW / 205369L", then "191958" on the next line */
  eq(w.planned, 191958); eq(w.max, 205369); eq(w.limit, 'L');
});
t('negative takeoff temperature (T-04) parses', () => {
  const to = parse({ toTemp: 'R04L T-04 A2996 W310/08 HW03 XW06' }).fms.tow;
  eq(String(to.temp), '-4');
});
t('757 and 767 type codes are kept as printed', () => {
  eq(parse({ type: 'B752' }).header.type, 'B752'); eq(parse({ type: 'B764' }).header.type, 'B764');
});
t('weight limit letters all come through (S, L, E, T, P, M, U)', () => {
  'SLETPMU'.split('').forEach((c) => eq(parse({ tow: 'TOW  350000 / 403744' + c }).fms.weights.TOW.limit, c));
});
t('landing line reads engine anti-ice flag E as printed (FOM 4.80.11: engine anti-ice ON)', () => {
  const lw = parse().fms.lw; eq(lw.antiIce, 'E'); eq(lw.bleed, 'ON');
});

t('fleet cost index limits parse in both printed styles', () => {
  const items = ofp().concat(pageItems('B763 . EARLY CI 15/ LATE CI 300/ MAX FLEET CI 300 OR MACH M.840\nB757    | EARLY CI 15/ LATE CI 250/ MAX FLEET CI 300 OR MACH M.830', 300));
  const c = P.parsePages([items]).ciLimits;
  eq(c.B763.late, 300); eq(c.B763.mach, 'M.840'); eq(c.B757.late, 250); eq(c.B757.max, 300);
});

t('nav-log check-line classifier accepts the printed redispatch line (RDSP MSG) and the older MSSG spelling', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'navlog-parser.js'), 'utf8');
  const m = /if \((\/\^\(FMS POSN VERIFIED[^\n]*?\/)\.test\(T\)\)/.exec(src);
  if (!m) throw new Error('check-line classifier not found');
  const re = eval(m[1]);
  for (const line of ['RDSP MSG RDA/RDU UAL _______________', 'RDSP MSSG RDA/RDU UAL ___', 'FMS POSN VERIFIED', 'RVSM ALTIMETER CHECK']) eq(re.test(line), true);
  eq(re.test('RDSP SOMETHING ELSE'), false);
});

t('additional dispatcher release remarks (before the OFP) come out as paragraphs split at the asterisk rows', () => {
  const rr = pageItems('**********\n* ADDITIONAL DISPATCHER RELEASE REMARKS *\n**********\nMADE UP REMARK ONE LINE A\nCONTINUES ON LINE B\n**********\nMADE UP REMARK TWO\n**********\n* END - ADDITIONAL DISPATCHER RELEASE REMARKS *\n**********\n*NEXT - OFP    *\n', 800);
  const r = P.parsePages([rr, ofp()]);
  eq(JSON.stringify(r.releaseRemarks), JSON.stringify(['MADE UP REMARK ONE LINE A CONTINUES ON LINE B', 'MADE UP REMARK TWO']));
});
t('a package with a one-page OFP summary before the full OFP reads the fuel ladder once', () => {
  const r = P.parsePages([ofp(), ofp()]);
  const lab = r.ladder.map((x) => x.label);
  eq(lab.filter((x) => x === 'MIN T/O').length, 1);
  eq(lab.filter((x) => x === 'PER 1K').length, 1);
  eq(lab[lab.length - 1], 'PER 1K');
});

console.log('\n' + n + ' tests passed');
