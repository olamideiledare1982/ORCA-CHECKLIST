/* Route Chart: a map of the filed route with fixes, ETOPS and 60 minute rings, alternates and ETOPS critical points.
   build(F, W) turns the parsed OFP into a plain model; mount(el, model, data) draws it. Map data (routechart-data.js,
   Natural Earth public domain, simplified; airports from OurAirports, public domain) is loaded on first use.
   Reference aid only: the OFP and the Flight Manual govern. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RouteChart = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RAD = Math.PI / 180, NS = 'http://www.w3.org/2000/svg', NMR = 3440.065;
  var REGION = [-170, 45, 12, 75];   // lon0, lon1, lat0, lat1 covered by the detailed 50m coastline
  var ROLE_RANK = ['ETOPS alternate', 'Enroute alternate', 'Takeoff alternate', 'Filed alternate', 'Destination', 'Departure'];

  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function fmt(la, lo) {   // OFP format N3740.5 W12230.2
    function p(v, ch, w) { var a = Math.abs(v), d = Math.floor(a), m = ((a - d) * 60).toFixed(1); if (m === '60.0') { d++; m = '0.0'; } return ch + pad(d, w) + (m.length < 4 ? '0' : '') + m; }
    return p(la, la >= 0 ? 'N' : 'S', 2) + ' ' + p(lo, lo >= 0 ? 'E' : 'W', 3);
  }
  function wrapNear(lo, c) { while (lo - c > 180) lo -= 360; while (lo - c < -180) lo += 360; return lo; }
  function ocName(la, lo) {   // oceanic whole-degree point, written like the route string: 48N015W
    var a = Math.round(la * 60), b = Math.round(lo * 60);
    if (Math.abs(la * 60 - a) < 0.06 && Math.abs(lo * 60 - b) < 0.06 && a % 60 === 0 && b % 60 === 0)
      return pad(Math.abs(a / 60), 2) + (la >= 0 ? 'N' : 'S') + pad(Math.abs(b / 60), 3) + (lo >= 0 ? 'E' : 'W');
    return '';
  }
  function icao4(s) { var m = /^([A-Z]{4})/.exec(String(s || '').trim().toUpperCase()); return m ? m[1] : ''; }

  /* FM 4.10.1 distance (the Differences card): same data block, same saved airplane, speed and rule. */
  function ringInfo(F, FM, saved) {
    if (!FM || !FM.airplanes) return null;
    saved = saved || {};
    var t = (F.header && F.header.type || '').match(/75[23]|76[34]/), apId = t ? t[0] : (FM.airplanes.some(function (a) { return a.id === saved.ap; }) ? saved.ap : FM.defaultAirplane);
    var ap = FM.airplanes.filter(function (a) { return a.id === apId; })[0] || FM.airplanes[0];
    var sp = FM.speeds[saved.sp] ? saved.sp : FM.defaultSpeed;
    var ofpMin = F.header && F.header.sys && F.header.sys.etopsMinutes;
    var rt = FM.ruleTimes.indexOf(ofpMin) >= 0 ? ofpMin : (FM.ruleTimes.indexOf(+saved.rt) >= 0 ? +saved.rt : FM.defaultRule);
    var fromOfp = FM.ruleTimes.indexOf(ofpMin) >= 0;
    var etopsNm = rt === FM.ruleTimes[0] ? ap.d60 : ap[sp][FM.ruleTimes.indexOf(rt) - 1];
    return { ap: ap.name, d60: ap.d60, rule: rt, ruleFromOfp: fromOfp, ofpMin: ofpMin || null, etopsNm: etopsNm, speed: rt === FM.ruleTimes[0] ? FM.d60Speed : FM.speeds[sp].tag, source: FM.source + ', ' + FM.date };
  }

  /* ---------- model from the parsed OFP ---------- */
  function build(F, W, apts, FM, saved) {
    apts = apts || {};
    var h = F.header, evs = F.navlogs[0].events, roles = {}, order = [];
    function add(ic, role) { if (!ic) return; if (!roles[ic]) { roles[ic] = []; order.push(ic); } if (roles[ic].indexOf(role) < 0) roles[ic].push(role); }
    add(icao4(h.dep && h.dep.icao), 'Departure'); add(icao4(h.arr && h.arr.icao), 'Destination');
    if (F.takeoffAlternate) add(icao4(F.takeoffAlternate.apt), 'Takeoff alternate');
    ((F.atc && F.atc.alternates) || []).forEach(function (a) { add(icao4(a), 'Filed alternate'); });
    var E = F.etopsAnalysis, etopsApts = [];
    if (E) {
      (E.windows || []).forEach(function (w) { var ic = icao4(w.apt); if (ic) { add(ic, 'ETOPS alternate'); if (etopsApts.indexOf(ic) < 0) etopsApts.push(ic); } });
      add(icao4(E.entryAirport), 'ETOPS alternate'); add(icao4(E.exitAirport), 'ETOPS alternate');
      [E.entryAirport, E.exitAirport].forEach(function (a) { var ic = icao4(a); if (ic && etopsApts.indexOf(ic) < 0) etopsApts.push(ic); });
    }
    var ia = null;
    (F.raw || []).some(function (t) { var m = /^IA:[A-Z0-9:\-]+/.exec(String(t).trim()); if (m) { ia = m[0].split(/[-:]/).filter(function (x) { return /^[A-Z]{4}$/.test(x); }); return true; } return false; });
    (ia || []).forEach(function (ic) { if (!roles[ic]) add(ic, 'Enroute alternate'); else if (roles[ic].length === 1 && roles[ic][0] === 'Departure') { /* dep/dest keep their own role */ } });
    var cps = [];
    evs.forEach(function (e) {
      if (e.type !== 'cp' || e.lat == null) return;
      cps.push({ n: e.n, la: e.lat, lo: e.lon, alts: (e.alts || []).map(function (a) { return { ic: icao4(a.apt), dist: a.dist }; }) });
      (e.alts || []).forEach(function (a) { var ic = icao4(a.apt); if (ic) add(ic, 'ETOPS alternate'); });
    });
    var pts = W.filter(function (w) { return w.lat != null && w.lon != null; }).map(function (w) { return { n: w.pseudo ? '' : (w.ident || ocName(w.lat, w.lon)), la: w.lat, lo: w.lon, ps: !!w.pseudo }; });
    var out = [], missing = [];
    order.forEach(function (ic) {
      var c = apts[ic]; if (!c) { missing.push(ic); return; }
      var rs = roles[ic].slice().sort(function (a, b) { return ROLE_RANK.indexOf(a) - ROLE_RANK.indexOf(b); });
      out.push({ ic: ic, la: c[0], lo: c[1], roles: rs, kind: rs[0], etops: etopsApts.indexOf(ic) >= 0 });
    });
    cps.forEach(function (c) {   // a CP's alternates must be drawable
      c.alts = c.alts.filter(function (a) { var p = apts[a.ic]; if (!p) { if (a.ic && missing.indexOf(a.ic) < 0) missing.push(a.ic); return false; } a.la = p[0]; a.lo = p[1]; return true; });
    });
    var cpTotal = cps.length;
    cps = cps.filter(function (c) { return c.alts.length === 2; });
    return { pts: pts, cps: cps, cpTotal: cpTotal, apts: out, missing: missing, ring: E ? ringInfo(F, FM, saved) : null, hasEtops: !!E, ring60: ringInfo(F, FM, saved), title: h.callsign + ' ' + (h.dep && h.dep.icao) + ' to ' + (h.arr && h.arr.icao) };
  }

  /* ---------- projection (Lambert conformal conic) ---------- */
  function mkProj(la0, la1, lo0) {
    var p1 = la0 * RAD, p2 = la1 * RAD;
    var n = Math.abs(p1 - p2) < 1e-4 ? Math.sin(p1) : Math.log(Math.cos(p1) / Math.cos(p2)) / Math.log(Math.tan(Math.PI / 4 + p2 / 2) / Math.tan(Math.PI / 4 + p1 / 2));
    var Fc = Math.cos(p1) * Math.pow(Math.tan(Math.PI / 4 + p1 / 2), n) / n;
    return function (la, lo) { var r = Fc / Math.pow(Math.tan(Math.PI / 4 + la * RAD / 2), n), t = n * (lo - lo0) * RAD; return [r * Math.sin(t), r * Math.cos(t)]; };
  }
  function destPts(P, la, lo, nm, wrapC) {   // ring of radius nm around a point
    var pts = [], f1 = la * RAD, l1 = lo * RAD, dd = nm / NMR;
    for (var i = 0; i <= 120; i++) {
      var b = i * 3 * RAD, f2 = Math.asin(Math.sin(f1) * Math.cos(dd) + Math.cos(f1) * Math.sin(dd) * Math.cos(b)),
        l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(dd) * Math.cos(f1), Math.cos(dd) - Math.sin(f1) * Math.sin(f2));
      pts.push(P(f2 / RAD, wrapNear(l2 / RAD, wrapC)));
    }
    return pts;
  }
  function greatCircle(P, a, b, n, wrapC) {
    var la1 = a[0] * RAD, lo1 = a[1] * RAD, la2 = b[0] * RAD, lo2 = b[1] * RAD,
      x1 = [Math.cos(la1) * Math.cos(lo1), Math.cos(la1) * Math.sin(lo1), Math.sin(la1)], x2 = [Math.cos(la2) * Math.cos(lo2), Math.cos(la2) * Math.sin(lo2), Math.sin(la2)],
      om = Math.acos(Math.max(-1, Math.min(1, x1[0] * x2[0] + x1[1] * x2[1] + x1[2] * x2[2]))), pts = [];
    for (var i = 0; i <= n; i++) {
      var f = i / n, s1 = Math.sin((1 - f) * om) / Math.sin(om), s2 = Math.sin(f * om) / Math.sin(om), v = [s1 * x1[0] + s2 * x2[0], s1 * x1[1] + s2 * x2[1], s1 * x1[2] + s2 * x2[2]];
      pts.push(P(Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD, wrapNear(Math.atan2(v[1], v[0]) / RAD, wrapC)));
    }
    return pts;
  }

  /* ---------- the interactive map ---------- */
  function mount(host, M, D) {
    var W = 380, H = 300, svg, info, view = { cx: W / 2, cy: H / 2, z: 1 }, show = { n: true, r: true, a: true, c: false }, selCp = null, moved = false;
    var lat0 = 90, lat1 = -90, lon0 = 1e9, lon1 = -1e9, c0 = M.pts.length ? M.pts[0].lo : 0;
    function ext(la, lo) { lat0 = Math.min(lat0, la); lat1 = Math.max(lat1, la); lon0 = Math.min(lon0, lo); lon1 = Math.max(lon1, lo); }
    var pts = M.pts.map(function (p) { var lo = wrapNear(p.lo, c0); ext(p.la, lo); return { n: p.n, la: p.la, lo: lo, ps: p.ps }; });
    var apts = M.apts.map(function (a) { return { ic: a.ic, la: a.la, lo: wrapNear(a.lo, c0), roles: a.roles, kind: a.kind, etops: a.etops }; });
    apts.forEach(function (a) { ext(a.la, a.lo); });
    var cps = M.cps.map(function (c) { return { n: c.n, la: c.la, lo: wrapNear(c.lo, c0), alts: c.alts.map(function (a) { return { ic: a.ic, dist: a.dist, la: a.la, lo: wrapNear(a.lo, c0) }; }) }; });
    cps.forEach(function (c) { ext(c.la, c.lo); });
    var sp = Math.max(lat1 - lat0, 2), midLo = (lon0 + lon1) / 2;
    var proj = mkProj(lat0 + sp / 6, lat1 - sp / 6, midLo), xs = [], ys = [];
    pts.concat(apts).forEach(function (p) { var q = proj(p.la, p.lo); xs.push(q[0]); ys.push(q[1]); });
    var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), pd = 0.14,
      w = Math.max((x1 - x0) * (1 + 2 * pd), 1e-6), hh = Math.max((y1 - y0) * (1 + 2 * pd), 1e-6), s = Math.min(W / w, H / hh), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    function P(la, lo) { var q = proj(la, lo); return [(q[0] - mx) * s + W / 2, (q[1] - my) * s + H / 2]; }
    var crossesDate = (lon1 - lon0) > 175 || lon0 < -180 || lon1 > 180;

    /* map layers */
    var land = '', lakes = '', lines = '', noLand = '';
    if (D && !crossesDate) {
      var m = 12, bb = [lon0 - m, lon1 + m, lat0 - m, lat1 + m], use50 = bb[0] >= REGION[0] && bb[1] <= REGION[1] && bb[2] >= REGION[2] && bb[3] <= REGION[3];
      var big = [lon0 - 45, lon1 + 45, Math.max(lat0 - 35, -85), Math.min(lat1 + 35, 85)];
      var near = function (r) { var a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (var i = 0; i < r.length; i++) { var x = r[i][0], y = r[i][1]; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } return !(b < big[0] || a > big[1] || d < big[2] || c > big[3]); };
      var ringPath = function (rs) { return rs.filter(near).map(function (r) { return 'M' + r.map(function (c) { var q = P(c[1], c[0]); return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L') + 'Z'; }).join(''); };
      var linePath = function (ls) { return ls.filter(near).map(function (r) { return 'M' + r.map(function (c) { var q = P(c[1], c[0]); return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L'); }).join(''); };
      land = ringPath(use50 ? D.l : D.w);
      if (use50) { lakes = ringPath(D.k); lines = linePath(D.s) + linePath(D.b); }
    } else if (crossesDate) noLand = 'Coastlines are not drawn on routes that cross the date line yet.';

    /* grid */
    var span = Math.max(lon1 - lon0, sp * 1.4), st = span > 40 ? 10 : span > 16 ? 5 : span > 8 ? 2 : 1, grid = [],
      ga = Math.floor((lat0 - sp * .15) / st) * st, gb = Math.ceil((lat1 + sp * .15) / st) * st, go0 = Math.floor((lon0 - span * .1) / st) * st, go1 = Math.ceil((lon1 + span * .1) / st) * st;
    for (var a = ga; a <= gb; a += st) { var l = []; for (var o = go0; o <= go1; o += st / 4) l.push(P(a, o)); grid.push({ l: l, t: Math.abs(a) + (a >= 0 ? 'N' : 'S'), lat: true }); }
    for (var o2 = go0; o2 <= go1; o2 += st) { var l2 = []; for (var a2 = ga; a2 <= gb; a2 += st / 4) l2.push(P(a2, o2)); grid.push({ l: l2, t: Math.abs(wrapNear(o2, 0)) + (wrapNear(o2, 0) >= 0 ? 'E' : 'W'), lat: false }); }
    var xy = pts.map(function (p) { return P(p.la, p.lo); });

    /* rings */
    var rings = [], r60 = [];
    if (M.ring60) apts.forEach(function (a) { r60.push(destPts(P, a.la, a.lo, M.ring60.d60, c0)); });
    if (M.ring && M.hasEtops) apts.forEach(function (a) { if (a.etops) rings.push(destPts(P, a.la, a.lo, M.ring.etopsNm, c0)); });

    /* DOM */
    host.innerHTML = '';
    var root = document.createElement('div'); root.className = 'rc'; host.appendChild(root);
    root.innerHTML = '<div class="rc-row" role="group" aria-label="Chart layers"><button data-k="n" aria-pressed="true">Fix names</button><button data-k="r" aria-pressed="true">Rings</button><button data-k="a" aria-pressed="true">Airports</button><button data-k="c" aria-pressed="false">Coords</button></div>' +
      '<div class="rc-box"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Route chart"></svg><div class="rc-zb"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">&minus;</button><button data-z="fit" aria-label="Fit route" style="font-size:12px">Fit</button></div></div>' +
      '<div class="rc-info" aria-live="polite">Pinch, drag, double-tap or use + and &minus;. Tap a fix, airport or CP.</div>';
    svg = root.querySelector('svg'); info = root.querySelector('.rc-info');
    function el(t, at, p) { var e = document.createElementNS(NS, t); for (var k in at) e.setAttribute(k, at[k]); if (p) p.appendChild(e); return e; }
    function poly(ps) { return ps.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }
    function halo(k) { return 'paint-order:stroke;stroke:var(--rc-bg);stroke-width:' + (2.5 * k) + 'px'; }

    function render() {
      var z = view.z, k = 1 / z, fs = 9.5 * k;
      svg.setAttribute('viewBox', (view.cx - W * k / 2) + ' ' + (view.cy - H * k / 2) + ' ' + (W * k) + ' ' + (H * k));
      svg.textContent = '';
      el('rect', { x: view.cx - W * k / 2 - 5, y: view.cy - H * k / 2 - 5, width: W * k + 10, height: H * k + 10, fill: 'var(--rc-bg)' }, svg);
      if (land) el('path', { d: land, fill: 'var(--rc-land)', stroke: 'var(--rc-edge)', 'stroke-width': .8, 'vector-effect': 'non-scaling-stroke', 'fill-rule': 'evenodd' }, svg);
      if (lakes) el('path', { d: lakes, fill: 'var(--rc-bg)', stroke: 'var(--rc-edge)', 'stroke-width': .6, 'vector-effect': 'non-scaling-stroke', 'fill-rule': 'evenodd' }, svg);
      if (lines) el('path', { d: lines, fill: 'none', stroke: 'var(--rc-edge)', 'stroke-width': .6, 'stroke-dasharray': '2 2', 'vector-effect': 'non-scaling-stroke' }, svg);
      grid.forEach(function (g) { el('polyline', { points: poly(g.l), fill: 'none', stroke: 'var(--rc-grid)', 'stroke-width': .6, 'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke' }, svg); });
      var ex0 = view.cx - W * k / 2, ex1 = view.cx + W * k / 2, ey0 = view.cy - H * k / 2, ey1 = view.cy + H * k / 2, usedL = [], usedB = [];
      grid.forEach(function (g) {   // edge labels that follow the screen
        var l = g.l;
        for (var i = 1; i < l.length; i++) {
          var p = l[i - 1], q = l[i];
          if (g.lat) {
            if ((p[0] - ex0) * (q[0] - ex0) <= 0 && p[0] !== q[0]) {
              var y = p[1] + (q[1] - p[1]) * (ex0 - p[0]) / (q[0] - p[0]);
              if (y > ey0 + fs && y < ey1 - fs * 2 && !usedL.some(function (u) { return Math.abs(u - y) < fs * 1.4; })) { usedL.push(y); var t = el('text', { x: ex0 + 3 * k, y: y - 2 * k, 'font-size': fs * .9, fill: 'var(--rc-fg)', style: halo(k) }, svg); t.textContent = g.t; break; }
            }
          } else if ((p[1] - ey1) * (q[1] - ey1) <= 0 && p[1] !== q[1]) {
            var x = p[0] + (q[0] - p[0]) * (ey1 - p[1]) / (q[1] - p[1]);
            if (x > ex0 + fs * 2 && x < ex1 - fs * 3 && !usedB.some(function (u) { return Math.abs(u - x) < fs * 3.2; })) { usedB.push(x); var t2 = el('text', { x: x + 2 * k, y: ey1 - 3 * k, 'font-size': fs * .9, fill: 'var(--rc-fg)', style: halo(k) }, svg); t2.textContent = g.t; break; }
          }
        }
      });
      if (show.r) {
        r60.forEach(function (r) { el('polyline', { points: poly(r), fill: 'none', stroke: 'var(--rc-mut)', 'stroke-width': 1, 'stroke-dasharray': '2 3', 'vector-effect': 'non-scaling-stroke' }, svg); });
        rings.forEach(function (r) { el('polyline', { points: poly(r), fill: 'none', stroke: 'var(--rc-blue)', 'stroke-width': 1.3, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }, svg); });
      }
      if (xy.length > 1) el('polyline', { points: poly(xy), fill: 'none', stroke: 'var(--rc-route)', 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, svg);
      var placed = [];
      function free(x, y, tx, two) {
        var w2 = tx.length * fs * .58 + 3 * k, b = [x, y - fs, x + w2, y + fs * .25 + (two ? fs * 1.05 : 0)];
        if (b[0] < ex0 || b[2] > ex1 || b[1] < ey0 || b[3] > ey1) return false;
        for (var i = 0; i < placed.length; i++) { var q = placed[i]; if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return false; }
        placed.push(b); return true;
      }
      var items = [], col = { 'ETOPS alternate': 'var(--rc-blue)', 'Enroute alternate': 'var(--rc-pur)', 'Takeoff alternate': 'var(--rc-red)', 'Filed alternate': 'var(--rc-green)' };
      if (show.a) apts.forEach(function (a) { var q = P(a.la, a.lo); items.push({ q: q, t: a.ic, c: col[a.kind] || 'var(--rc-fg)', kind: 'apt', pri: 0, cx: fmt(a.la, a.lo), info: a.ic + ' \u00b7 ' + a.roles.join(', ') + ' \u00b7 ' + fmt(a.la, a.lo) }); });
      cps.forEach(function (c, ci) {
        var q = P(c.la, c.lo);
        items.push({ cpi: ci, q: q, t: 'CP-' + c.n, c: 'var(--rc-pur)', kind: 'cp', pri: 1, cx: fmt(c.la, c.lo),
          info: 'CP-' + c.n + ' \u00b7 ' + fmt(c.la, c.lo) + ' \u00b7 ' + c.alts[0].ic + ' ' + c.alts[0].dist + ' nm, ' + c.alts[1].ic + ' ' + c.alts[1].dist + ' nm (OFP). Cross bone ends ' + fmt(c.la + 1, c.lo) + ' and ' + fmt(c.la - 1, c.lo) });
      });
      var step = Math.max(1, Math.round(5 / z)), last = pts.length - 4;
      pts.forEach(function (p, i) { if (!p.n || p.ps) return; items.push({ q: xy[i], t: p.n, c: 'var(--rc-fg)', kind: 'fix', pri: (i < 4 || i > last) ? 1.5 : 2 + ((i % step) ? 1 : 0), cx: fmt(p.la, p.lo), info: p.n + ' \u00b7 ' + fmt(p.la, p.lo) }); });
      items.sort(function (a, b) { return a.pri - b.pri; });
      if (selCp != null && cps[selCp]) {   // dashed great circles to the two alternates, with the OFP distances
        var cc = cps[selCp];
        cc.alts.forEach(function (al) {
          var g = greatCircle(P, [cc.la, cc.lo], [al.la, al.lo], 40, c0);
          el('polyline', { points: poly(g), fill: 'none', stroke: 'var(--rc-pur)', 'stroke-width': 1.6, 'stroke-dasharray': '7 4', 'vector-effect': 'non-scaling-stroke' }, svg);
          var mm = g[20], tt = el('text', { x: mm[0], y: mm[1], 'font-size': fs, fill: 'var(--rc-pur)', 'font-weight': 600, 'text-anchor': 'middle', style: halo(k) }, svg); tt.textContent = al.dist + ' nm';
        });
      }
      items.sort(function (a, b) { return (a.kind === 'cp') - (b.kind === 'cp'); });
      items.forEach(function (m) {
        var q = m.q, g = el('g', { 'data-i': m.info, 'data-cp': m.cpi == null ? '' : m.cpi, style: 'cursor:pointer' }, svg);
        if (m.kind === 'apt') el('circle', { cx: q[0], cy: q[1], r: 5 * k, fill: 'var(--rc-bg)', stroke: m.c, 'stroke-width': 2 * k }, g);
        else if (m.kind === 'cp') {
          var cc2 = cps[m.cpi], pn = P(cc2.la + 1, cc2.lo), ps = P(cc2.la - 1, cc2.lo);   // the cross bone: 1 degree north and south of the CP (FM 4.50.9)
          el('line', { x1: pn[0], y1: pn[1], x2: ps[0], y2: ps[1], stroke: m.c, 'stroke-width': 2.2, 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round' }, g);
          var al = cc2.alts.map(function (a) { return P(a.la, a.lo); });
          var dv = function (e, w3) { var dx = w3[0] - e[0], dy = w3[1] - e[1], n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; };
          var s1 = dv(pn, al[0])[1] * -1 + dv(ps, al[1])[1], s2 = dv(pn, al[1])[1] * -1 + dv(ps, al[0])[1], sw = s2 > s1;
          (z >= 1.8 || selCp === m.cpi ? [[pn, sw ? 1 : 0], [ps, sw ? 0 : 1]] : []).forEach(function (zz) {   // arrows to the alternates, shown when zoomed in or tapped
            var e = zz[0], v = dv(e, al[zz[1]]), vx = v[0], vy = v[1], L = 26 * k, X2 = e[0] + vx * L, Y2 = e[1] + vy * L, hs = 6 * k;
            el('line', { x1: e[0], y1: e[1], x2: X2, y2: Y2, stroke: m.c, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, g);
            el('polygon', { points: [X2 + vx * hs, Y2 + vy * hs, X2 - vx * hs * .6 - vy * hs * .7, Y2 - vy * hs * .6 + vx * hs * .7, X2 - vx * hs * .6 + vy * hs * .7, Y2 - vy * hs * .6 - vx * hs * .7].join(' '), fill: m.c }, g);
            var tl = el('text', { x: X2 + vx * (hs + 3 * k), y: Y2 + vy * (hs + 3 * k) + 3 * k, 'font-size': fs, 'font-weight': 700, 'text-anchor': vx < -0.3 ? 'end' : vx > 0.3 ? 'start' : 'middle', fill: m.c, style: halo(k) }, g); tl.textContent = cc2.alts[zz[1]].ic;
          });
          [pn, ps].forEach(function (e) { el('circle', { cx: e[0], cy: e[1], r: 3.2 * k, fill: 'var(--rc-bg)', stroke: m.c, 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke' }, g); });
          el('rect', { x: q[0] - 4 * k, y: q[1] - 4 * k, width: 8 * k, height: 8 * k, fill: m.c, transform: 'rotate(45 ' + q[0] + ' ' + q[1] + ')' }, g);
          el('circle', { cx: q[0], cy: q[1], r: 9 * k, fill: 'transparent' }, g);
        } else el('circle', { cx: q[0], cy: q[1], r: 2.4 * k, fill: 'var(--rc-route)' }, g);
        el('circle', { cx: q[0], cy: q[1], r: 12 * k, fill: 'transparent' }, g);
        if (m.kind === 'cp') return;
        if (m.kind !== 'fix' || show.n) {
          var x = q[0] + 7 * k, y = q[1] + 3 * k, cz = show.c && z >= 2.2 && m.cx;
          if (free(x, y, cz && m.cx.length > m.t.length ? m.cx : m.t, cz)) {
            if (cz) { var t3 = el('text', { x: x, y: y + fs * 1.05, 'font-size': fs * .85, fill: 'var(--rc-mut)', style: halo(k) }, g); t3.textContent = m.cx; }
            var t = el('text', { x: x, y: y, 'font-size': fs, fill: m.kind === 'fix' ? 'var(--rc-fg)' : m.c, 'font-weight': m.kind === 'fix' ? 400 : 600, style: halo(k) }, g); t.textContent = m.t;
          }
        }
      });
    }
    function zoom(f, cx, cy) {
      var nz = Math.min(12, Math.max(1, view.z * f)), r = nz / view.z;
      if (cx === undefined) { cx = view.cx; cy = view.cy; }
      view.cx = cx + (view.cx - cx) / r; view.cy = cy + (view.cy - cy) / r; view.z = nz;
      if (nz === 1) { view.cx = W / 2; view.cy = H / 2; }
      render();
    }
    root.querySelector('.rc-zb').addEventListener('click', function (e) {
      var b = e.target.closest('[data-z]'); if (!b) return;
      if (b.dataset.z === 'in') zoom(1.6); else if (b.dataset.z === 'out') zoom(1 / 1.6); else { view = { cx: W / 2, cy: H / 2, z: 1 }; render(); }
    });
    root.querySelector('.rc-row').addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      show[b.dataset.k] = !show[b.dataset.k]; b.setAttribute('aria-pressed', show[b.dataset.k]); render();
      if (b.dataset.k === 'c' && show.c && view.z < 2.2) info.textContent = 'Coords show under the names once you zoom in.';
    });
    var ptr = {}, lastTap = { t: 0, x: 0, y: 0 };
    function toV(e) { var r = svg.getBoundingClientRect(), k = 1 / view.z; return [view.cx - W * k / 2 + (e.clientX - r.left) / r.width * W * k, view.cy - H * k / 2 + (e.clientY - r.top) / r.height * H * k]; }
    svg.addEventListener('pointerdown', function (e) { try { svg.setPointerCapture(e.pointerId); } catch (x) {} ptr[e.pointerId] = { x: e.clientX, y: e.clientY }; moved = false; });
    svg.addEventListener('pointermove', function (e) {
      var p = ptr[e.pointerId]; if (!p) return;
      var ids = Object.keys(ptr), r = svg.getBoundingClientRect(), k = 1 / view.z;
      if (ids.length === 1) {
        var dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.abs(dx) + Math.abs(dy) > 0) { if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; view.cx -= dx / r.width * W * k; view.cy -= dy / r.height * H * k; p.x = e.clientX; p.y = e.clientY; render(); }
      } else if (ids.length === 2) {
        var o = ptr[ids[0] == e.pointerId ? ids[1] : ids[0]], d0 = Math.hypot(p.x - o.x, p.y - o.y);
        p.x = e.clientX; p.y = e.clientY; var d1 = Math.hypot(p.x - o.x, p.y - o.y); moved = true;
        if (d0 > 0) { var c = toV({ clientX: (p.x + o.x) / 2, clientY: (p.y + o.y) / 2 }); zoom(d1 / d0, c[0], c[1]); }
      }
    });
    function up(e) { delete ptr[e.pointerId]; }
    svg.addEventListener('pointerup', function (e) {
      up(e);
      if (moved) return;
      var now = Date.now();
      if (now - lastTap.t < 320 && Math.abs(e.clientX - lastTap.x) + Math.abs(e.clientY - lastTap.y) < 30) { lastTap.t = 0; var c = toV(e); zoom(2, c[0], c[1]); return; }   // double-tap zooms in
      lastTap = { t: now, x: e.clientX, y: e.clientY };
      var rn = host.getRootNode && host.getRootNode(), t = (rn && rn.elementFromPoint ? rn : document).elementFromPoint(e.clientX, e.clientY), g = t && t.closest && t.closest('[data-i]'), ns = null;
      if (g) { var cv = g.getAttribute('data-cp'); if (cv !== '' && cv != null) ns = +cv; info.textContent = g.getAttribute('data-i'); }
      if (ns !== selCp) { selCp = ns; render(); }
    });
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', function (e) { e.preventDefault(); var c = toV(e); zoom(e.deltaY < 0 ? 1.25 : .8, c[0], c[1]); }, { passive: false });

    /* legend and notes */
    var lg = document.createElement('div'); lg.className = 'rc-leg';
    var parts = ['<span><i style="background:var(--rc-fg)"></i>Departure, destination</span>', '<span><i style="background:var(--rc-red)"></i>Takeoff alternate</span>', '<span><i style="background:var(--rc-green)"></i>Filed alternate</span>', '<span><i style="background:var(--rc-pur)"></i>Enroute alternate, CP</span>'];
    if (M.hasEtops) parts.push('<span><i style="background:var(--rc-blue)"></i>ETOPS alternate</span>');
    lg.innerHTML = parts.join('');
    root.appendChild(lg);
    var nt = [];
    if (M.hasEtops && M.ring) nt.push('Dashed blue rings: ' + M.ring.rule + ' minute ETOPS, ' + M.ring.etopsNm + ' nm (' + M.ring.ap + ', ' + M.ring.speed + (M.ring.ruleFromOfp ? ', time from the OFP' : ', time from the Differences card; this OFP does not list a time in the FM table') + '), around each ETOPS alternate.');
    if (M.ring60) nt.push('Dotted rings: 60 minutes, ' + M.ring60.d60 + ' nm (' + M.ring60.ap + '), around every airport. Distances come from ' + M.ring60.source + ' (the Differences card). They are one engine inoperative distances and the chart does not adjust them for wind.');
    if (M.cps.length) nt.push('CP: the bar through each CP is the cross bone, 1 degree north and south of the point (FM 4.50.9). Distances are the OFP\u2019s own.');
    if (M.cpTotal > M.cps.length) nt.push((M.cpTotal - M.cps.length) + ' of ' + M.cpTotal + ' critical points on the OFP are not drawn: each needs two alternates with known coordinates.');
    if (M.missing.length) nt.push('Not on the chart, no coordinates on this device: ' + M.missing.join(', ') + '.');
    if (noLand) nt.push(noLand);
    if (!D) nt.push('Map data could not be loaded, so coastlines are not drawn.');
    nt.push('Reference aid only. The OFP and the Flight Manual govern.');
    var pn2 = document.createElement('div'); pn2.className = 'rc-note'; pn2.innerHTML = nt.map(function (t) { return '<p>' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>'; }).join('');
    root.appendChild(pn2);
    render();
    return { render: render, zoom: zoom, view: function () { return view; }, state: function () { return { selCp: selCp, show: show }; } };
  }

  return { build: build, mount: mount, fmt: fmt, ocName: ocName, ringInfo: ringInfo, _p: { mkProj: mkProj, wrapNear: wrapNear } };
});
