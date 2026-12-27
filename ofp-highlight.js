/* OFP highlighter for the PDF viewer. Finds items in the saved OFP's text layer and draws boxes over them.
   Nothing is written into the PDF. Reference aid only: the OFP governs. */
(function () {
  "use strict";
  var HOUR = 3600000, DAYMS = 86400000, MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  var MARGIN = 60;   // minutes before and after a required time: the TAF must cover it (verify against your manual)

  /* ---------- pure parts (tested in node) ---------- */
  // A TAF day-hour (DDHH) as an epoch, in the month nearest to the reference time.
  function tafTime(dd, hh, ref) {
    var r = new Date(ref), y = r.getUTCFullYear(), m = r.getUTCMonth();
    if (dd < r.getUTCDate() - 15) m++; else if (dd > r.getUTCDate() + 15) m--;
    return Date.UTC(y, m, dd, 0, 0) + hh * HOUR;
  }
  // Splits a TAF (one line of text) into its base period and change groups with start and end times.
  function tafGroups(s, ref) {
    var v = /\bTAF(?: AMD| COR)?(?: [A-Z]{4})? (\d{6})Z (\d{2})(\d{2})\/(\d{2})(\d{2})/.exec(s);
    if (!v) return null;
    var vFrom = tafTime(+v[2], +v[3], ref), vTo = tafTime(+v[4], +v[5], ref);
    var end = s.length, k = s.indexOf("=", v.index); if (k >= 0) end = k;
    var rm = /\sRMK\b/.exec(s.slice(v.index)); if (rm && v.index + rm.index < end) end = v.index + rm.index;
    var re = /(FM(\d{2})(\d{2})(\d{2})|BECMG (\d{2})(\d{2})\/(\d{2})(\d{2})|TEMPO (\d{2})(\d{2})\/(\d{2})(\d{2})|PROB\d{2}(?: TEMPO)? (\d{2})(\d{2})\/(\d{2})(\d{2}))/g, ch = [], m;
    re.lastIndex = v.index + v[0].length;
    while ((m = re.exec(s)) && m.index < end) {
      var g = { s0: m.index, text: m[0] };
      if (m[2]) { g.kind = "FM"; g.start = tafTime(+m[2], +m[3], ref) + (+m[4]) * 60000; g.end = null; }
      else if (m[5]) { g.kind = "BECMG"; g.start = tafTime(+m[5], +m[6], ref); g.end = null; }
      else if (m[9]) { g.kind = "TEMPO"; g.start = tafTime(+m[9], +m[10], ref); g.end = tafTime(+m[11], +m[12], ref); }
      else { g.kind = "PROB"; g.start = tafTime(+m[13], +m[14], ref); g.end = tafTime(+m[15], +m[16], ref); }
      ch.push(g);
    }
    var groups = [{ kind: "BASE", s0: v.index, start: vFrom, end: null }].concat(ch);
    groups.forEach(function (g, i) {
      g.s1 = i + 1 < groups.length ? groups[i + 1].s0 : end;
      if (g.end == null) {   // a base, FM or BECMG group holds until the next FM or BECMG group, else to the end of the TAF
        g.end = vTo;
        for (var j = i + 1; j < groups.length; j++) if (groups[j].kind === "FM" || groups[j].kind === "BECMG") { g.end = groups[j].start; break; }
      }
    });
    return { from: vFrom, to: vTo, end: end, groups: groups };
  }
  // The groups in force at any time inside one of the windows [{a, b}] (epoch ms)
  function relevant(t, wins) {
    return t.groups.filter(function (g) { return wins.some(function (w) { return g.start < w.b && g.end > w.a; }); });
  }

  /* ---------- text layer ---------- */
  var doc = null, docKey = 0, pages = {}, scan = null, active = {}, rects = {}, info = { taf: [], counts: {} }, listeners = [];
  var CHIPS = [["etp", "ETPs"], ["alt", "Alternates"], ["fuel", "Fuel"], ["wt", "Weights"], ["taf", "TAF, required times"]];
  // Each rule is tested on a whole line of text (leading spaces removed). The match is what gets the box.
  var RULES = {
    etp: [/^CP-\d+\s+[NS]\d{4}.*$/, /^FUEL REMAINING \d+ FUEL REQD \d+/, /^\dENG TIME FROM CP TO ALTN.*$/, /^TOTAL FUEL REQD.*$/, /^\d+ MINUTE ETOPS/],
    alt: [/^TKOF ALTN\b.*$/, /^ETOPS (?:ENTRY|EXIT) AIRPORT \S+/, /^[A-Z]{4}\/[A-Z]{3}\s+SUITABLE \d{4}Z\/\d{4}Z/, /RALT\/[A-Z0-9]{3,4}(?: (?![A-Z0-9]{3,4}\/)[A-Z0-9]{3,4})*/, /^IA:\S+/],
    fuel: [/^(?:MIN T\/O|PLAN T\/O|PLAN GATE|EXTRA|REMF|TAXI)\s+\d{2}:\d{2}\s+\d+/],
    wt: [/^(?:ZFW|TOW|LW)\s+\d{5,6}\s*\/\s*\d{5,6}[A-Z]?/]
  };

  Object.keys(RULES).forEach(function (k) { RULES[k] = RULES[k].map(function (re) { return new RegExp(re.source.replace(/ /g, "\\s+")); }); });   // tolerate wider gaps between words

  function mul(a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }

  async function pageLines(n) {
    if (pages[n]) return pages[n];
    var pg = await doc.getPage(n), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), its = [];
    tc.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      var t = mul(vp.transform, it.transform), h = Math.hypot(t[2], t[3]);
      if (Math.abs(t[1]) > 0.01 * h || !(h > 1) || !(it.width > 0)) return;   // rotated text is left alone
      its.push({ s: it.str, x: t[4], y: t[5], w: it.width * vp.scale, h: h });
    });
    its.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    var lines = [], cur = null;
    its.forEach(function (it) {
      if (cur && Math.abs(it.y - cur.y) <= 0.35 * it.h) cur.items.push(it);
      else { cur = { y: it.y, h: it.h, items: [it] }; lines.push(cur); }
    });
    lines.forEach(function (L) {
      L.items.sort(function (a, b) { return a.x - b.x; });
      var text = "", px = [], cwid = [], prevEnd = null;
      L.items.forEach(function (it) {
        var cw = it.w / it.s.length;
        if (prevEnd !== null) {
          var gap = it.x - prevEnd;
          if (gap > 0.35 * cw) { var ns = Math.max(1, Math.round(gap / cw)); for (var k = 0; k < ns; k++) { text += " "; px.push(prevEnd + k * (gap / ns)); cwid.push(gap / ns); } }
        }
        for (var i = 0; i < it.s.length; i++) { text += it.s[i]; px.push(it.x + i * cw); cwid.push(cw); }
        prevEnd = it.x + it.w;
      });
      L.text = text; L.px = px; L.cw = cwid;
    });
    pages[n] = { lines: lines, vw: vp.width, vh: vp.height };
    return pages[n];
  }
  function box(n, L, i0, i1) {   // a rectangle in % of the page for characters i0..i1 of a line
    var P = pages[n], x0 = L.px[i0], x1 = L.px[i1 - 1] + L.cw[i1 - 1];
    return { s: L.text.slice(i0, i1), n: n, l: x0 / P.vw * 100, t: (L.y - 0.82 * L.h) / P.vh * 100, w: (x1 - x0) / P.vw * 100, h: 1.04 * L.h / P.vh * 100 };
  }
  async function scanAll() {
    if (scan) return scan;
    var key = docKey;
    scan = (async function () {
      for (var n = 1; n <= doc.numPages; n++) { await pageLines(n); if (key !== docKey) return null; }
      return true;
    })();
    return scan;
  }

  /* ---------- finding things ---------- */
  function findRules(kind) {
    var out = [];
    Object.keys(pages).forEach(function (k) {
      var n = +k;
      pages[k].lines.forEach(function (L) {
        var lead = L.text.length - L.text.replace(/^\s+/, "").length, t = L.text.slice(lead);
        RULES[kind].forEach(function (re) {
          var m = re.exec(t);
          if (m) out.push(box(n, L, lead + m.index, lead + m.index + m[0].replace(/\s+$/, "").length));
        });
      });
    });
    return out;
  }
  function flat() {   // every line in reading order: {n, L}
    var out = [];
    Object.keys(pages).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) { pages[n].lines.forEach(function (L) { out.push({ n: n, L: L }); }); });
    return out;
  }
  function hhmm(s) { return { h: +s.slice(0, 2), m: +s.slice(2, 4) }; }
  function zText(ms) { var d = new Date(ms); return ("0" + d.getUTCHours()).slice(-2) + ("0" + d.getUTCMinutes()).slice(-2) + "Z"; }
  function findTaf(custom) {
    var all = flat(), outE = null, dest = null, destOn = null, etops = {}, alts = [], j, dep = null, offH = null, ralt = [], ia = [];
    all.forEach(function (e) {
      var t = e.L.text, m = /(\d{2})([A-Z]{3})(\d{2})\s+[A-Z]{4}\/[A-Z]{3}\s+OUT\s+(\d{4})Z\/(\d{4})L/.exec(t);
      var om = /([A-Z]{4})\/[A-Z]{3}\s+OUT\s+\d{4}Z\/\d{4}L\s+OFF\s+(\d{4})Z/.exec(t); if (om && dep === null) { dep = om[1]; offH = om[2]; }
      var im = /^IA:[A-Z0-9:\-]+/.exec(t.trim()); if (im && !ia.length) ia = im[0].split(/[-:]/).filter(function (x) { return /^[A-Z]{4}$/.test(x); });
      var rm = /RALT\/((?:[A-Z0-9]{4}(?= |$) ?)+)/.exec(t); if (rm && !ralt.length) ralt = rm[1].trim().split(/\s+/);
      if (m && outE === null && MON[m[2]] !== undefined) {
        var z = hhmm(m[4]), l = hhmm(m[5]), off = ((z.h * 60 + z.m - (l.h * 60 + l.m) + 2160) % 1440) - 720;   // Z minus local, -12 h to +12 h
        outE = Date.UTC(2000 + +m[3], MON[m[2]], +m[1], l.h, l.m) + off * 60000;
      }
      var o = /([A-Z]{4})\/[A-Z]{3}\s+ON\s+(\d{4})Z/.exec(t); if (o && destOn === null) { dest = o[1]; destOn = o[2]; }
      var fp = /^-([A-Z]{4})(\d{4})((?: [A-Z]{4}){1,2})\s*$/.exec(t.trim()); if (fp && !alts.length) alts = fp[3].trim().split(" ");   // alternates named on the filed flight plan line
      var s = /^([A-Z]{4})\/[A-Z]{3}\s+SUITABLE\s+(\d{4})Z\/(\d{4})Z/.exec(t.trim()); if (s) (etops[s[1]] = etops[s[1]] || []).push([s[2], s[3]]);
    });
    if (outE === null) return { err: "Could not read the flight date and out time from this OFP." };
    function after(h4) { var z = hhmm(h4), d = new Date(outE), e = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), z.h, z.m); return e < outE ? e + DAYMS : e; }
    var wins = {};
    Object.keys(etops).forEach(function (ic) {
      etops[ic].forEach(function (p) { var a = after(p[0]), b = after(p[1]); if (b < a) b += DAYMS; (wins[ic] = wins[ic] || []).push({ a: a, b: b, why: "ETOPS " + p[0] + "Z to " + p[1] + "Z, as listed on the OFP", exact: true }); });
    });
    if (custom) wins = custom({ outE: outE, after: after, dep: dep, offH: offH, dest: dest, destOn: destOn, alts: alts, ralt: ralt, ia: ia, etops: etops, wins: wins });
    // airport blocks: "LEBL -BCN - BARCELONA", then METARs and the TAF
    var blocks = [], cur = null;
    all.forEach(function (e) {
      var t = e.L.text.trim(), h = /^([A-Z]{4}) -[A-Z]{0,3} +- \S/.exec(t);
      if (h) { cur = { ic: h[1], lines: [] }; blocks.push(cur); return; }
      if (cur) cur.lines.push(e);
    });
    var result = [], hl = [];
    Object.keys(wins).forEach(function (ic) {
      var b = blocks.filter(function (x) { return x.ic === ic; })[0], item = { ic: ic, wins: wins[ic], note: "" };
      result.push(item);
      if (!b) { item.note = "No weather block found for this airport"; return; }
      var str = "", map = [], on = false;
      for (j = 0; j < b.lines.length; j++) {
        var e = b.lines[j], t = e.L.text;
        if (/OPERATIONAL FLIGHTPLAN|page \d+\/\d+|Non Standard MET|^\s*_{8,}/.test(t)) continue;
        if (!on) { if (!/^\s*TAF\b/.test(t)) continue; on = true; }
        if (/^\s*(METAR|SPECI)\b/.test(t)) break;
        var s0 = str.length + (str ? 1 : 0), tt = t.replace(/\s+$/, ""), lead = tt.length - tt.replace(/^\s+/, "").length;
        str += (str ? " " : "") + tt.slice(lead).replace(/\s+/g, " ");
        // map each char of the compacted line to its place on the page
        var src = tt.slice(lead), k2 = 0, prevSp = false;
        for (var c = 0; c < src.length; c++) {
          var ch = src[c], sp = /\s/.test(ch);
          if (sp && prevSp) continue;
          map[s0 + k2] = { n: e.n, L: e.L, i: lead + c }; k2++; prevSp = sp;
        }
        if (/=\s*$/.test(t.trim())) break;
      }
      var tg = str ? tafGroups(str, outE) : null;
      if (!tg) { item.note = "TAF not found in the OFP"; return; }
      item.from = tg.from; item.to = tg.to;
      var rel = relevant(tg, wins[ic]);
      wins[ic].forEach(function (w) { if (w.a < tg.from || w.b > tg.to) item.note = "TAF is valid " + zText(tg.from) + " to " + zText(tg.to) + ", which does not cover " + zText(w.a) + " to " + zText(w.b); });
      rel.forEach(function (g) {
        var a = g.s0, z = Math.min(g.s1, tg.end); while (z > a && /\s/.test(str[z - 1])) z--;
        var seg = null;
        for (var p = a; p < z; p++) {
          var mp = map[p]; if (!mp) continue;
          if (seg && seg.L === mp.L && mp.i === seg.i1) seg.i1 = mp.i + 1;
          else { if (seg) hl.push(box(seg.n, seg.L, seg.i0, seg.i1)); seg = { n: mp.n, L: mp.L, i0: mp.i, i1: mp.i + 1 }; }
        }
        if (seg) hl.push(box(seg.n, seg.L, seg.i0, seg.i1));
      });
      item.shown = rel.length;
      item.parts = tg.groups.map(function (g) { var z = Math.min(g.s1, tg.end); return { text: str.slice(g.s0, z).replace(/\s+$/, ""), on: rel.indexOf(g) >= 0 }; });
    });
    hl.forEach(function (r) { r.k = "t"; });
    return { list: result, rects: hl, outE: outE, all: all };
  }

  /* ---------- overlay ---------- */
  function paint(slot) {
    var n = +slot.dataset.pg, old = slot.querySelector(":scope > .ofphl"); if (old) old.remove();
    var rs = [];
    Object.keys(active).forEach(function (k) { if (active[k]) (rects[k] || []).forEach(function (r) { if (r.n === n) rs.push(r); }); });
    if (!rs.length) return;
    var d = document.createElement("div"); d.className = "ofphl";
    d.style.cssText = "position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;mix-blend-mode:multiply";
    rs.forEach(function (r) {
      var b = document.createElement("div");
      b.style.cssText = "position:absolute;left:" + (r.l - 0.15) + "%;top:" + r.t + "%;width:" + (r.w + 0.3) + "%;height:" + r.h + "%;border-radius:2px;background:" + (r.k === "t" ? "rgba(255,160,60,.62)" : "rgba(255,224,60,.72)");
      d.appendChild(b);
    });
    slot.appendChild(d);
  }
  function paintAll(root) { (root || document).querySelectorAll("#pv [data-pg]").forEach(paint); }

  /* ---------- panel ---------- */
  var panel = null, busy = false, jumpAt = -1;
  function save() { try { localStorage.setItem("navlog:pvhl", JSON.stringify(active)); } catch (e) {} }
  function load() { try { var o = JSON.parse(localStorage.getItem("navlog:pvhl") || "{}"); if (o && typeof o === "object") active = o; } catch (e) {} }
  function render() {
    if (!panel) return;
    var h = '<div class="hlh"><b>Highlight</b><span class="hlx" role="button" tabindex="0" aria-label="Close" data-hl="x">\u00d7</span></div><div class="hlc">';
    CHIPS.forEach(function (c) {
      var k = c[0], n = info.counts[k], on = active[k], sub = n == null ? "" : (n === 0 ? " \u00b7 none found" : " \u00b7 " + n);
      h += '<button class="hlb' + (on ? " on" : "") + (k === "taf" ? " tf" : "") + '" data-hl="' + k + '" aria-pressed="' + (on ? "true" : "false") + '">' + c[1] + (on ? sub : "") + '</button>';
    });
    h += '<button class="hlb nx" data-hl="next">Next \u25b8</button></div>';
    if (busy) h += '<div class="hlm">Reading the OFP text\u2026</div>';
    if (active.taf && info.taf.err) h += '<div class="hlm bad">' + info.taf.err + '</div>';
    if (active.taf && info.taf.list) {
      h += '<div class="hlt">';
      info.taf.list.forEach(function (it) {
        h += '<div><b>' + it.ic + '</b> ' + it.wins.map(function (w) { return zText(w.a) + "\u2013" + zText(w.b) + " (" + w.why + (w.exact ? "" : " \u00b1" + MARGIN + " min") + ")"; }).join("; ") + (it.note ? ' <span class="bad">' + it.note + '</span>' : "") + '</div>';
      });
      h += '<div class="hlm">TAF groups in force during the required time are orange. ETOPS alternates use the earliest and latest times listed on the OFP; destination and filed alternates use ETA \u00b1' + MARGIN + ' min (confirm in your manual). Reference aid only, the OFP governs.</div></div>';
    }
    panel.innerHTML = h;
  }
  async function compute(k) {
    if (rects[k]) return;
    busy = true; render();
    var ok = await scanAll(); busy = false;
    if (!ok) { render(); return; }
    if (k === "taf") { var r = findTaf(); info.taf = r.err ? { err: r.err } : { list: r.list }; rects.taf = r.rects || []; info.counts.taf = r.rects ? r.list.reduce(function (a, i) { return a + (i.shown || 0); }, 0) : 0; if (r.err) info.counts.taf = null; }
    else { rects[k] = findRules(k); info.counts[k] = rects[k].length; }
  }
  async function toggle(k) {
    active[k] = !active[k]; save();
    if (active[k]) { var tok = docKey; await compute(k); if (tok !== docKey) return; }
    render(); paintAll();
    if (active[k] && (rects[k] || []).length) jump(rects[k][0]);
  }
  function jump(r) {
    var body = document.querySelector("#pv #pvb"), slot = document.querySelector('#pv [data-pg="' + r.n + '"]');
    if (!body || !slot) return;
    var y = slot.offsetTop + (r.t / 100) * slot.offsetHeight - body.clientHeight * 0.3;
    body.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }
  function next() {
    var all = [];
    Object.keys(active).forEach(function (k) { if (active[k]) (rects[k] || []).forEach(function (r) { all.push(r); }); });
    if (!all.length) return;
    all.sort(function (a, b) { return a.n - b.n || a.t - b.t; });
    jumpAt = (jumpAt + 1) % all.length; jump(all[jumpAt]);
  }
  function mount(pv) {
    var st = document.createElement("style");
    st.textContent = "#pvhl{position:absolute;left:10px;right:10px;bottom:max(10px,env(safe-area-inset-bottom,0px));z-index:4;background:rgba(13,25,40,.96);border:1px solid #4a6384;border-radius:14px;padding:10px 76px 10px 12px;color:#e6eef9;font:13px -apple-system,Helvetica,Arial,sans-serif;max-height:42%;overflow:auto;box-shadow:0 6px 24px #000a}#pvhl[hidden]{display:none}#pvhl .hlh{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:15px}#pvhl .hlx{width:44px;height:36px;display:flex;align-items:center;justify-content:center;font-size:24px;cursor:pointer;margin:-6px -64px -6px 0}#pvhl .hlc{display:flex;flex-wrap:wrap;gap:8px}#pvhl .hlb{min-height:44px;padding:0 14px;border-radius:999px;border:1px solid #4a6384;background:#182534;color:#e6eef9;font:600 14px -apple-system,Helvetica,Arial,sans-serif}#pvhl .hlb.on{background:#ffe03c;border-color:#c9a400;color:#3a2a00}#pvhl .hlb.on.tf{background:#ffa03c;border-color:#b86a00;color:#2e1a00}#pvhl .hlb.nx{margin-left:auto;border-style:dashed}#pvhl .hlm{margin-top:8px;color:#9fb3c8;font-size:12px}#pvhl .bad{color:#ff8f8f}#pvhl .hlt{margin-top:10px;display:flex;flex-direction:column;gap:6px;font-size:13px}";
    document.head.appendChild(st);
    panel = document.createElement("div"); panel.id = "pvhl"; panel.hidden = true; pv.appendChild(panel);
    load(); render();
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("[data-hl]"); if (!b) return; var k = b.dataset.hl;
      if (k === "x") panel.hidden = true; else if (k === "next") next(); else toggle(k);
    });
  }
  function setDoc(d) {
    doc = d; docKey++; pages = {}; scan = null; rects = {}; info = { taf: {}, counts: {} }; jumpAt = -1; busy = false;
    if (panel) { panel.hidden = true; render(); }
    if (d) { load(); var keys = Object.keys(active).filter(function (k) { return active[k]; }), tok = docKey; keys.reduce(function (p, k) { return p.then(function () { return tok === docKey ? compute(k) : null; }); }, Promise.resolve()).then(function () { if (tok === docKey) { render(); paintAll(); } }); }
  }
  // TAF data for the Nav Log ETOPS tab: opens the given pdf.js document, reads it, returns {list} or {err}. Draws nothing.
  async function tafInfo(d) {
    if (d !== doc) setDoc(d);
    var tok = docKey, ok = await scanAll();
    if (!ok || tok !== docKey) return { err: "Reading the OFP was interrupted." };
    return findTaf();
  }
  var MONS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  var VAL = /^\*(\d{2}) ([A-Z]{3}) (\d{4}) (\d{2}):?(\d{2})-(\d{2}) ([A-Z]{3}) (\d{4}) (\d{2}):?(\d{2})\*?(.*)$/;
  // NOTAMs the OFP lists per airport: "KIAD / IAD" block, then "*start-end*  ID" and the text
  function findNotams(all, ics) {
    var out = {}, cur = null, nt = null, title = null;
    function end() { nt = null; }
    all.forEach(function (e) {
      var t = e.L.text.trim();
      if (!t) return;
      if (/^ENROUTE INFORMATION/.test(t)) { cur = null; end(); return; }
      var h = /^([A-Z]{4}) \/ \S/.exec(t);
      if (h) { cur = ics.indexOf(h[1]) >= 0 ? h[1] : null; end(); title = null; if (cur) out[cur] = out[cur] || []; return; }
      if (!cur) return;
      if (/Official Pilot Briefing|Trans ID|Creation Time|^Page \d+\/\d+/.test(t)) return;
      var v = VAL.exec(t);
      if (v) {
        var id = /(\S+)\s*$/.exec(v[11].trim()), s0 = Date.UTC(+v[3], MONS.indexOf(v[2]), +v[1], +v[4], +v[5]), e0 = Date.UTC(+v[8], MONS.indexOf(v[7]), +v[6], +v[9], +v[10]);
        nt = { id: id ? id[1].replace(/^\*/, "") : "", s: s0, e: e0, est: +v[8] >= 2037, text: [], title: title };
        title = null; out[cur].push(nt); return;
      }
      t = t.replace(/\s*\(\d{2} [A-Z]{3} \d{2}\)\s*$/, "").trim();
      if (!t) return;
      if (!nt) { if (/^COTAM\b/.test(t)) title = t; return; }
      if (/^COTAM\b/.test(t) && nt.text.length === 0) { nt.title = t; return; }
      nt.text.push(t);
    });
    return out;
  }
  // Weather and NOTAMs for the departure, takeoff alternate, destination, filed and route alternates.
  // opts.takeoffAlt: ICAO from the parsed OFP. Windows: off / on time +-60 min; ETOPS alternates also get their earliest-latest window.
  async function wxInfo(d, opts) {
    opts = opts || {};
    if (d !== doc) setDoc(d);
    var tok = docKey, ok = await scanAll();
    if (!ok || tok !== docKey) return { err: "Reading the OFP was interrupted." };
    var roles = {}, order = [], M = MARGIN * 60000;
    function add(ic, role, a, b, why, exact) {
      if (!ic) return;
      if (!roles[ic]) { roles[ic] = { ic: ic, roles: [], wins: [] }; order.push(ic); }
      if (roles[ic].roles.indexOf(role) < 0) roles[ic].roles.push(role);
      roles[ic].wins.push({ a: a, b: b, why: why, exact: !!exact });
    }
    var r = findTaf(function (c) {
      var wins = {};
      var off = c.offH ? c.after(c.offH) : null, on = c.destOn ? c.after(c.destOn) : null;
      if (c.dep && off !== null) add(c.dep, "Departure", off - M, off + M, "off " + c.offH + "Z \u00b1" + MARGIN + " min");
      if (opts.takeoffAlt && off !== null) add(opts.takeoffAlt, "Takeoff alternate", off - M, off + M, "off " + c.offH + "Z \u00b1" + MARGIN + " min");
      if (c.dest && on !== null) add(c.dest, "Destination", on - M, on + M, "on " + c.destOn + "Z \u00b1" + MARGIN + " min");
      c.alts.forEach(function (ic) { if (on !== null) add(ic, "Filed alternate", on - M, on + M, "on " + c.destOn + "Z \u00b1" + MARGIN + " min"); });
      Object.keys(c.etops).forEach(function (ic) {
        c.etops[ic].forEach(function (p) { var a = c.after(p[0]), b = c.after(p[1]); if (b < a) b += DAYMS; add(ic, "ETOPS alternate", a, b, "ETOPS " + p[0] + "Z to " + p[1] + "Z, as listed on the OFP", true); });
      });
      c.ralt.forEach(function (ic) { if (!roles[ic] && on !== null) add(ic, "Route alternate", on - M, on + M, "on " + c.destOn + "Z \u00b1" + MARGIN + " min"); });
      [[opts.etopsEntry, "ETOPS entry airport"], [opts.etopsExit, "ETOPS exit airport"]].forEach(function (p) {   // airports on the ETOPS page: no time window
        var ic = /^[A-Z]{4}/.test(p[0] || "") ? p[0].slice(0, 4) : null; if (!ic) return;
        if (!roles[ic]) { roles[ic] = { ic: ic, roles: [], wins: [] }; order.push(ic); }
        if (roles[ic].roles.indexOf(p[1]) < 0) roles[ic].roles.push(p[1]);
      });
      c.ia.forEach(function (ic) { if (!roles[ic]) { roles[ic] = { ic: ic, roles: ["Enroute alternate"], wins: [] }; order.push(ic); } });   // listed on the OFP's IA line: no time window
      order.forEach(function (ic) { wins[ic] = roles[ic].wins; });
      return wins;
    });
    if (r.err) return r;
    var notams = findNotams(r.all, order), byIc = {};
    r.list.forEach(function (it) { byIc[it.ic] = it; });
    var list = order.map(function (ic) {
      var it = byIc[ic] || { ic: ic, wins: roles[ic].wins, note: "No weather block found for this airport" };
      var ws = roles[ic].wins, nn = notams[ic] || null;
      var items = nn ? nn.map(function (n) {
        var st = ws.length ? "Ended" : "";
        if (!ws.length) st = "";
        else if (ws.some(function (w) { return n.s < w.b && n.e > w.a; })) st = "Active";
        else if (ws.every(function (w) { return n.s >= w.b; })) st = "Starts later";
        return { id: n.id, s: n.s, e: n.e, est: n.est, text: n.title ? [n.title].concat(n.text) : n.text, status: st };
      }) : null;
      var noTaf = !roles[ic].roles.some(function (r) { return /^(ETOPS alternate|ETOPS entry airport|ETOPS exit airport|Enroute alternate|Takeoff alternate)$/.test(r); });   // weather is read only for ETOPS, IA-line and takeoff alternates
      return { ic: ic, roles: roles[ic].roles, noTaf: noTaf, wins: ws, note: it.note, parts: it.parts || null, from: it.from, to: it.to, notams: items };
    });
    return { list: list };
  }
  function fmtN(ms) { var d = new Date(ms); return ("0" + d.getUTCDate()).slice(-2) + " " + MONS[d.getUTCMonth()] + " " + ("0" + d.getUTCHours()).slice(-2) + ("0" + d.getUTCMinutes()).slice(-2) + "Z"; }
  function fmtZ(ms) { return zText(ms); }
  function fmtDZ(ms) { return ("0" + new Date(ms).getUTCDate()).slice(-2) + "/" + zText(ms); }
  function open() { if (!panel) return; panel.hidden = false; render(); }

  window.OFPHL = { wxInfo: wxInfo, fmtN: fmtN, tafInfo: tafInfo, fmtZ: fmtZ, fmtDZ: fmtDZ, mount: mount, setDoc: setDoc, paint: paint, open: open, _pure: { tafTime: tafTime, tafGroups: tafGroups, relevant: relevant }, _pages: function () { return pages; }, _rects: function () { return rects; }, get: function () { return { counts: info.counts, taf: info.taf, active: active }; } };
})();
