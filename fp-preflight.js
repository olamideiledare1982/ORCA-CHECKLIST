/* Flight Plan app, part: preflight. Loaded by index.html in order; shares helpers through window.FP. */
(function(){
"use strict";
var FP = window.FP;
var el = FP.el, viewPre = FP.viewPre, lsJSON = FP.lsJSON, pad2 = FP.pad2, mkCard = FP.mkCard, lsGet = FP.lsGet, inp = FP.inp, flt = FP.flt, field = FP.field, AOA_KEY = FP.AOA_KEY, FM = FP.FM, sel = FP.sel, lsSet = FP.lsSet, tile = FP.tile, addStale = FP.addStale, lsDel = FP.lsDel, setEdited = FP.setEdited, refreshStale = FP.refreshStale, resetters = FP.resetters;
  // ═══════════ 0) FLIGHT + FMS DATA ═══════════
  var flightRef = { dep: "", arr: "", block: "", on: [] };
  var PLAN_KEY = "orca_plan";   // distance and time en route as printed on the loaded flight plan (read-only; separate from the FMS boxes you type)
  try{ var pj = JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); if(pj){ flightRef.planDist = pj.dist || ""; flightRef.planTime = pj.time || ""; } }catch(e){}
  // OFP upload (parsed on this device by the Nav Log page; the PDF never leaves it)
  var ofpBar = el("div", "ofpbar full");
  var ofpTx = el("div", "ofptx");
  ofpTx.appendChild(el("div", "ofpt", "Flight plan"));
  var ofpSt = el("div", "ofps", "");
  ofpTx.appendChild(ofpSt);
  viewPre.appendChild(ofpBar);
  // Parse check panel: sits right under the OFP bar and folds open/closed from the status line (content is drawn by the Nav Log module)
  var pkWrap = el("div", "pkwrap"), pkPage = el("div", "pkpage"); pkPage.hidden = true;
  var pkHd = el("div", "pkhd"), pkX = el("button", "btn big", "Close"); pkHd.appendChild(el("div", "pkt", "Parse check")); pkHd.appendChild(pkX);
  pkPage.appendChild(pkHd); pkPage.appendChild(pkWrap); document.body.appendChild(pkPage);
  pkX.addEventListener("click", function(){ pkToggle(false); });
  document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !pkPage.hidden) pkToggle(false); });
  var pkMounted = false, pkInfo = null, pkNote = "";
  function mountPk(){ if(pkMounted) return; try{ if(window.NavLog && window.NavLog.mountParse){ window.NavLog.mountParse(pkWrap); pkMounted = true; } }catch(e){} }
  [0, 600, 1800, 4000].forEach(function(ms){ setTimeout(mountPk, ms); });
  function dateNote(h){
    var MON = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"], dm = /^(\d{2})([A-Z]{3})(\d{2})$/.exec(String(h.dateLocal || ""));
    if(!dm) return "OFP loaded";
    var od = new Date(2000 + +dm[3], MON.indexOf(dm[2]), +dm[1]), now = new Date(), diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - od) / 86400000);
    return Math.abs(diff) > 1 ? "OFP " + h.dateLocal + " \u00B7 not today" : "OFP dated " + (diff === 0 ? "today" : h.dateLocal);
  }
  function pkPaint(){
    if(!pkInfo){ return; }
    var ok = pkInfo.lvl === "ok" && !/not today/.test(pkNote), t = (ok ? "\u2713 " : pkInfo.hard ? "\u2715 " : "\u26A0 ") + (pkNote || "OFP loaded") + " \u00B7 parse " + pkInfo.passed + "/" + pkInfo.total + (pkInfo.unread ? " \u00B7 " + pkInfo.unread + " not read" : "") + (pkInfo.flagged ? " \u00B7 " + pkInfo.flagged + " flagged" : "") + "  \u203A";
    ofpSt.className = "ofps pk " + (ok ? "ok" : "err"); ofpSt.textContent = t;
    ofpSt.setAttribute("role", "button"); ofpSt.tabIndex = 0; ofpSt.setAttribute("aria-haspopup", "dialog");
  }
  function pkToggle(open){ pkPage.hidden = open == null ? !pkPage.hidden : !open; pkPaint(); if(!pkPage.hidden) pkWrap.scrollTop = 0; }
  ofpSt.addEventListener("click", function(){ if(pkInfo) pkToggle(); });
  ofpSt.addEventListener("keydown", function(e){ if(pkInfo && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); pkToggle(); } });
  window.addEventListener("navlogparse", function(ev){
    pkInfo = ev.detail;
    if(!pkInfo){ pkPage.hidden = true; ofpBar.classList.remove("loaded"); return; }
    // An OFP restored after a reload does not fire navlogloaded: apply the compact bar and the date check here
    ofpBar.classList.add("loaded");
    if(!pkNote){ try{ var h0 = window.NavLog && window.NavLog.header && window.NavLog.header(); if(h0) pkNote = dateNote(h0); }catch(e){} }
    if(pkInfo.open) pkPage.hidden = false;
    pkPaint();
  });
  window.addEventListener("navlogparsefold", function(){ pkToggle(false); });
  window.addEventListener("navlogparseopen", function(){ if(pkInfo) pkToggle(true); });
  ofpBar.appendChild(ofpTx);
  var ofpFile = document.createElement("input"); ofpFile.type = "file"; ofpFile.accept = "application/pdf,.pdf"; ofpFile.style.display = "none";
  var ofpBtn = el("button", "btn big", "Load OFP"); ofpBtn.id = "preLoadPdf";
  ofpBtn.addEventListener("click", function(){ ofpFile.click(); });
  ofpFile.addEventListener("change", function(){
    var f = ofpFile.files && ofpFile.files[0]; if(!f) return;
    ofpSt.className = "ofps"; ofpSt.textContent = "Reading " + f.name + "…";
    try{ window.nlLoadFile(f); }catch(e){ ofpSt.className = "ofps err"; ofpSt.textContent = "Could not start the Nav Log: " + e.message; }
    pendingClear = true;   // cleared once the load finishes (clearing early can break the read on iPad)
  });
  var pendingClear = false;
  function clearPicker(){ if(pendingClear){ pendingClear = false; try{ ofpFile.value = ""; }catch(e){} } }
  window.addEventListener("navlogbusy", function(ev){ if(ev.detail == null){ return; } if(pendingClear){ ofpSt.className = "ofps"; ofpSt.textContent = ev.detail; } });
  var ofpView = el("button", "btn big", "View OFP"); ofpView.id = "preViewPdf"; ofpView.hidden = true;
  var viewBack = null;
  ofpView.addEventListener("click", function(){
    var cur = ["pre","nav","fuel","new","in"].filter(function(k){ var b = document.getElementById("nav-" + k); return b && b.getAttribute("aria-selected") === "true"; })[0];
    viewBack = cur && cur !== "nav" ? "nav-" + cur : null;
    var nb = document.getElementById("nav-nav"); if(nb) nb.click();   // the viewer lives in the Nav Log page
    setTimeout(function(){ try{ window.NavLog.viewPdf(); }catch(e){} }, 60);
  });
  window.addEventListener("navlogpdfclosed", function(){
    if(viewBack){ var b = document.getElementById(viewBack); viewBack = null; if(b) b.click(); }
  });
  function refreshViewBtn(){
    try{ if(window.NavLog && window.NavLog.hasPdf) window.NavLog.hasPdf().then(function(ok){ ofpView.hidden = !ok; }); }catch(e){}
  }
  window.refreshViewBtn = refreshViewBtn;
  ["navlogloaded","navlogerror"].forEach(function(ev){ window.addEventListener(ev, function(){ clearPicker(); setTimeout(refreshViewBtn, 400); }); });
  window.addEventListener("flightcleared", function(){ setTimeout(refreshViewBtn, 500); });
  document.addEventListener("click", function(e){ var t = e.target; if(t && (t.id === "nav-pre" || t.id === "resetAll" || t.id === "wipeAll")) setTimeout(refreshViewBtn, 500); });
  setTimeout(refreshViewBtn, 800);
  ofpBar.appendChild(ofpBtn); ofpBar.appendChild(ofpView); ofpBar.appendChild(ofpFile);
  window.refreshOfpView = function(){};
  window.addEventListener("navlogask", function(){ var nb = document.getElementById("nav-nav"); if(nb) nb.click(); });
  window.addEventListener("navlogerror", function(ev){
    clearTimeout(window.nlTimer); ofpSt.className = "ofps err"; ofpSt.textContent = "Could not read that PDF: " + ev.detail;
  });
  window.addEventListener("navlogloaded", function(ev){
    clearTimeout(window.nlTimer);
    setTimeout(function(){ if(window.refreshOfpView) window.refreshOfpView(); }, 50);
    var d = ev.detail, h = d.h || {}, fm = d.fms || {}, rt = d.routing || {};
    var chk = d.checks ? " · parse " + d.checks[0] + "/" + d.checks[1] : "";
    var cs = String(h.callsign || ""), m = /^([A-Z]{3})(\d+)/.exec(cs);
    var fno = m ? ((m[1] === "UAL" ? "UA" : m[1]) + " " + m[2]) : cs;
    var tm = String(h.ete || "").replace(/^0/, "");
    var ap = String(h.type || "").replace(/^B/, "");
    flightRef.planDist = rt.dist ? String(rt.dist) : ""; flightRef.planTime = tm;
    try{ localStorage.setItem(PLAN_KEY, JSON.stringify({ dist: flightRef.planDist, time: flightRef.planTime })); }catch(e){}
    window.ofpApply({
      flight: fno, dep: h.dep && h.dep.icao, arr: h.arr && h.arr.icao,
      out: h.outZ, off: h.offZ, on: h.onZ, inn: h.inZ, ap: ap,
      zfw: fm.weights && fm.weights.ZFW && fm.weights.ZFW.planned ? (fm.weights.ZFW.planned / 1000).toFixed(1) : "",
      crz: fm.cruiseFL ? "FL" + fm.cruiseFL : "", ci: rt.ci, df: rt.perf, dist: rt.dist, time: tm
    });
    // Fuel page ladder is drawn by the Nav Log module from the parsed OFP. Bingo is never filled from the OFP.
    // Bingo is an on-demand calculator: it is never filled from the OFP.
    window.ofpApplyEtops(d.etops);
    if(window.preRenderRoute) window.preRenderRoute();
    var etn = d.etops && ((d.etops.cps && d.etops.cps.length) || (d.etops.windows && d.etops.windows.length));
    // Date check: the OFP date is local; allow yesterday and tomorrow for time zones.
    var MON = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
    var dm = /^(\d{2})([A-Z]{3})(\d{2})$/.exec(String(h.dateLocal || "")), old = "", diff = null;
    if(dm){
      var od = new Date(2000 + +dm[3], MON.indexOf(dm[2]), +dm[1]), now = new Date();
      diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - od) / 86400000);
      if(Math.abs(diff) > 1) old = "OFP " + h.dateLocal + " \u00B7 not today";
    }
    var bad = d.checks && d.checks[0] !== d.checks[1];
    var pc = d.checks ? "parse " + d.checks[0] + "/" + d.checks[1] : "";
    ofpBar.classList.add("loaded");
    if(bad || old){
      var why = [];
      if(old) why.push(old);
      if(bad) why.push("parse checks " + d.checks[0] + "/" + d.checks[1]);
      ofpSt.className = "ofps err";
      ofpSt.textContent = "\u26A0 " + why.join(" \u00B7 ");
    }else{
      ofpSt.className = "ofps ok";
      ofpSt.textContent = "\u2713 OFP " + (dm ? "dated " + (diff === 0 ? "today" : h.dateLocal) : "loaded") + (pc ? " \u00B7 " + pc : "");
    }
    pkNote = old || ("OFP " + (dm ? "dated " + (diff === 0 ? "today" : h.dateLocal) : "loaded"));
    pkPaint();
  });
  (function(){
    var RT_KEY = "orca_route", FMS_KEY = "orca_fms";
    var r = { dep: "", arr: "", out: "", off: "", on: "", inn: "" }, rt = 0;
    var f = { zfw: "", rsv: "", crz: "", ci: "", df: "", dist: "", time: "" }, ft = 0, open = false;
    (function load(){
      var o = lsJSON(RT_KEY);
      if(o && typeof o === "object"){ Object.keys(r).forEach(function(k){ if(o[k] != null) r[k] = String(o[k]); }); if(typeof o.t === "number") rt = o.t; }
      var p = lsJSON(FMS_KEY);
      if(p && typeof p === "object"){ Object.keys(f).forEach(function(k){ if(p[k] != null) f[k] = String(p[k]); }); if(typeof p.t === "number") ft = p.t; open = false; }
    })();

    function mins(s){
      var m = /^(\d{2})(\d{2})$/.exec(s.trim());
      if(!m || +m[1] > 23 || +m[2] > 59) return null;
      return +m[1] * 60 + +m[2];
    }
    function span(a, b){
      var x = mins(a), y = mins(b);
      if(x === null || y === null) return null;
      return (y - x + 1440) % 1440;
    }
    function hm(n){ return n === null ? "--" : Math.floor(n / 60) + ":" + pad2(n % 60); }

    // ── flight card ──
    var C = mkCard("Flight");
    var preSeg = el("div", "preseg full"); var flightBtn = el("button", "btn big", "Flight"); var fmsBtn = el("button", "btn big", "FMS Data"); var diffBtn = el("button", "btn big", "Differences"); var fmcBtn = el("button", "btn big", "FMC Load"); diffBtn.setAttribute("aria-pressed", "false");
    flightBtn.setAttribute("aria-pressed", "true"); fmsBtn.setAttribute("aria-pressed", "false");
    preSeg.appendChild(flightBtn); preSeg.appendChild(fmcBtn); preSeg.appendChild(diffBtn); viewPre.appendChild(preSeg);
    var diffOn = lsGet("orca_pre_diff") === "1", fmcOn = lsGet("orca_pre_fmc") === "1" && !diffOn;
    var fltIn = inp({ maxlength: "12", autocapitalize: "characters", "aria-label": "Flight number", placeholder: "---" });
    var depIn = inp({ maxlength: "4", autocapitalize: "characters", "aria-label": "Departure", placeholder: "---" });
    var arrIn = inp({ maxlength: "4", autocapitalize: "characters", "aria-label": "Arrival", placeholder: "---" });
    var tIn = {};
    var TL = [["out", "OUT (Z)"], ["off", "OFF (Z)"], ["on", "ON (Z)"], ["inn", "IN (Z)"]];
    TL.forEach(function(x){
      tIn[x[0]] = inp({ inputmode: "numeric", maxlength: "4", placeholder: "---", "aria-label": x[1] });
    });
    depIn.value = r.dep; arrIn.value = r.arr;
    TL.forEach(function(x){ tIn[x[0]].value = r[x[0]]; });
    fltIn.value = flt.value;

    C.wrap.classList.add("fltc");
    var apSaved = lsJSON(AOA_KEY) || {};
    var apId = FM.airplanes.some(function(a){ return a.id === apSaved.ap; }) ? apSaved.ap : FM.defaultAirplane;
    var apSel = sel(FM.airplanes.map(function(a){ return [a.id, a.name]; }), apId);
    apSel.setAttribute("aria-label", "Aircraft type");
    var apField = field("Aircraft", apSel); apField.classList.add("apf");
    apSel.addEventListener("change", function(){
      var o = lsJSON(AOA_KEY) || {};
      o.ap = apSel.value;
      lsSet(AOA_KEY, JSON.stringify(o));
      window.dispatchEvent(new Event("apsync"));
    });
    window.addEventListener("apsync", function(){ var a = (lsJSON(AOA_KEY) || {}).ap; if(a && a !== apSel.value && FM.airplanes.some(function(x){ return x.id === a; })) apSel.value = a; });
    var rowA = el("div", "row3f"); rowA.appendChild(field("Flight number", fltIn)); rowA.appendChild(field("DEP", depIn)); rowA.appendChild(field("ARR", arrIn));
    C.body.appendChild(rowA);
    var rowB = el("div", "row4");
    TL.forEach(function(x){ rowB.appendChild(field(x[1], tIn[x[0]])); });
    C.body.appendChild(rowB);
    var DI = inp({ inputmode: "numeric", placeholder: "---", maxlength: "5", "aria-label": "Distance, nm" });
    var TM = inp({ placeholder: "---", maxlength: "6", "aria-label": "Flight time" });
    DI.value = f.dist; TM.value = f.time;
        function mkRoute(){
      var t = tile("neu", "Route");
      t.sub = el("div", "hint"); t.appendChild(t.sub);
      return t;
    }
    var routeTop = mkRoute(); routeTop.classList.add("rtile");
    var rtHead = el("div", "rthead"); rtHead.appendChild(routeTop); rtHead.appendChild(apField); C.body.insertBefore(rtHead, rowA);
    var tiles = el("div", "tiles");
    var tBlock = tile("acc", "Block (OUT to IN)"), tAir = tile("neu", "Air (OFF to ON)");
    tiles.appendChild(tBlock); tiles.appendChild(tAir);
    C.body.appendChild(tiles);
    var edited = el("div", "edited"); C.body.appendChild(edited);
    var clr = el("button", "btn big", "Clear flight times");
    C.body.appendChild(clr);
    C.body.appendChild(el("div", "hint", "Times are UTC, 4 digits (1435 for 1435Z). Shown in the header on every page."));

    // "From OFP" strip: date, arrival vs schedule, variant, routing, release, tail and nose, as plain text.
    // Edit turns the values into fields; Done turns them back. Edits are kept per loaded flight.
    (function(){
      var OV_KEY = "orca_ofpv";
      var LB = [["date", "Date"], ["ete", "ETE"], ["arr", "Arrival"], ["variant", "Variant"], ["routing", "Routing"], ["release", "Release"], ["tail", "Tail"], ["nose", "Nose"]];
      var box = el("div", "ofpstrip"); box.hidden = true;
      var head = el("div", "ofph"); head.appendChild(el("span", null, "From OFP"));
      var eb = el("button", "ofpe", "Edit"); eb.type = "button"; head.appendChild(eb); box.appendChild(head);
      var txt = el("div", "ofpt"), frm = el("div", "ofpt"); frm.hidden = true;
      box.appendChild(txt); box.appendChild(frm);
      var allb = el("button", "ofpr ofpall", "Reset all to OFP"); allb.type = "button"; allb.hidden = true; box.appendChild(allb);
      allb.addEventListener("click", function(){ if(!ob) return; LB.forEach(function(x){ if(ob[x[0]] != null) vals[x[0]] = ob[x[0]]; }); editing = false; save(); paint(); });
      C.body.appendChild(box);
      var key = "", vals = null, ob = null, ins = {}, editing = false;
      FP.ofpv = function(){ return vals; };
      function dif(k){ return !!ob && ob[k] != null && String(vals[k] || "").trim() !== String(ob[k] || "").trim(); }
      function save(){ lsSet(OV_KEY, JSON.stringify({ k: key, v: vals, b: ob })); }
      function put(par, lab, v, k){
        par.appendChild(document.createTextNode(lab + " "));
        var d = k && !editing && dif(k);
        par.appendChild(el("span", "ofpv" + (d ? " diff" : ""), v || "–"));
        if(d){ var rb = el("button", "ofpr", "OFP " + (ob[k] || "–")); rb.type = "button"; rb.addEventListener("click", function(){ vals[k] = ob[k]; save(); paint(); }); par.appendChild(document.createTextNode(" ")); par.appendChild(rb); }
      }
      function dot(par){ par.appendChild(document.createTextNode(" · ")); }
      function paint(){
        txt.textContent = ""; frm.textContent = "";
        if(!vals){ box.hidden = true; return; }
        box.hidden = false;
        var l1 = el("div"), l2 = el("div"), l3 = el("div");
        txt.appendChild(l1); txt.appendChild(l2); txt.appendChild(l3);
        l1.appendChild(document.createTextNode(vals.cs + " ")); put(l1, "", vals.date, "date"); dot(l1); put(l1, "ETE", vals.ete, "ete"); dot(l1); put(l1, "Arrival", vals.arr, "arr");
        put(l2, "Variant", vals.variant, "variant"); dot(l2); put(l2, "Routing", vals.routing, "routing"); dot(l2); put(l2, "Release", vals.release, "release");
        put(l3, "Tail", vals.tail, "tail"); dot(l3); put(l3, "Nose", vals.nose, "nose");
        var g = el("div", "ofpg"); frm.appendChild(g); ins = {};
        LB.forEach(function(x){
          var f = el("label", "ofpf"); f.appendChild(el("i", null, x[1]));
          var i = document.createElement("input"); i.className = "ofpi"; i.value = vals[x[0]] || ""; i.setAttribute("autocapitalize", "characters");
          f.appendChild(i); g.appendChild(f); ins[x[0]] = i;
          i.classList.toggle("diff", !!ob && ob[x[0]] != null && i.value.trim() !== String(ob[x[0]] || "").trim());
          i.addEventListener("input", function(){ i.classList.toggle("diff", !!ob && ob[x[0]] != null && i.value.trim() !== String(ob[x[0]] || "").trim()); });
        });
        txt.hidden = editing; frm.hidden = !editing; eb.textContent = editing ? "Done" : "Edit";
        allb.hidden = !LB.some(function(x){ return dif(x[0]); });
        if(FP.ftRefresh) FP.ftRefresh();
      }
      eb.addEventListener("click", function(){
        if(editing){
          LB.forEach(function(x){ vals[x[0]] = ins[x[0]].value.trim(); });
          save();
        }
        editing = !editing; paint();
      });
      window.addEventListener("navlogloaded", function(ev){
        var h = (ev.detail && ev.detail.h) || {};
        var d = h.onTimeFlag ? String(h.onTimeDelta) + (h.onTimeFlag === "E" ? " early" : " late") : (h.onTimeDelta === "00:00" ? "On time" : "");
        var base = { cs: String(h.callsign || ""), date: h.dateLocal || "", ete: h.ete || "", arr: d, variant: h.variant || "", routing: h.routing || "", release: h.release || "", tail: h.tail || "", nose: h.nose || "" };
        key = [h.callsign, h.dateLocal, h.tail].join("|");
        var sv = lsJSON(OV_KEY);
        ob = JSON.parse(JSON.stringify(base));
        vals = base;
        if(sv && sv.k === key && sv.v) LB.forEach(function(x){ if(sv.v[x[0]] != null) vals[x[0]] = sv.v[x[0]]; });
        editing = false; save(); paint();
      });
      var sv0 = lsJSON(OV_KEY); if(sv0 && sv0.v && sv0.v.cs){ key = sv0.k; vals = sv0.v; ob = sv0.b || null; paint(); }
      resetters.push(function(){ vals = null; ob = null; editing = false; lsDel(OV_KEY); paint(); });
    })();
    addStale(C.warn, function(){ return rt; }, "flight times");
    viewPre.appendChild(C.wrap);
    // Flight tile: summary band (release, type and tail, route, date, OUT to IN, ETE, early/late). The Flight card below is its panel.
    (function(){
      var OPEN = "orca_ft_open";
      var ft = el("button", "ftile"); ft.type = "button";
      var band = el("div", "fband"), bl = el("span", "fbl"), br = el("span", "fbr"); band.appendChild(bl); band.appendChild(br);
      var rt = el("div", "frt"), rtx = el("b"), rd = el("span", "fdate"); rt.appendChild(rtx); rt.appendChild(rd);
      var g = el("div", "fgrid"), g1 = el("div"), g2 = el("div"), pill = el("span", "fpill");
      var s1 = el("small", null, "OUT → IN"), b1 = el("b"), s2 = el("small", null, "ETE"), b2 = el("b");
      g1.appendChild(s1); g1.appendChild(b1); g2.appendChild(s2); g2.appendChild(b2); g.appendChild(g1); g.appendChild(g2); g.appendChild(pill);
      ft.appendChild(band); ft.appendChild(rt); ft.appendChild(g);
      var close = el("button", "ftx", "×"); close.type = "button"; close.setAttribute("aria-label", "Close");
      C.card.querySelector(".ch").appendChild(close);
      function isOpen(){ return lsGet(OPEN) === "1"; }
      function paintOpen(){ var o = isOpen(); C.card.hidden = !o; ft.classList.toggle("on", o); ft.setAttribute("aria-expanded", o ? "true" : "false"); }
      function setOpen(o){ lsSet(OPEN, o ? "1" : "0"); paintOpen(); window.dispatchEvent(new Event("ftilechange")); }
      ft.addEventListener("click", function(){ setOpen(!isOpen()); });
      close.addEventListener("click", function(){ setOpen(false); });
      window.addEventListener("ptilesclose", function(){ setOpen(false); });
      function t4(v){ v = String(v || "").trim(); return v || "--"; }
      function refresh(){
        var v = (FP.ofpv && FP.ofpv()) || {};
        var cs = String(fltIn.value || v.cs || "").trim(), rel = String(v.release || "").trim();
        bl.textContent = (cs || "---") + (rel ? " · RELEASE " + rel : "");
        var ap = apSel.options[apSel.selectedIndex]; br.textContent = ((ap && ap.text) || "") + (v.tail ? " · " + v.tail : "");
        rtx.textContent = (depIn.value || "---").toUpperCase() + " → " + (arrIn.value || "---").toUpperCase();
        rd.textContent = v.date || "";
        b1.textContent = t4(tIn.out.value) + " → " + t4(tIn.inn.value);
        var e = String(v.ete || "").replace(/^0/, ""); b2.textContent = e || "--";
        var a = String(v.arr || "").trim();
        pill.className = "fpill" + (/early/i.test(a) ? " early" : /late/i.test(a) ? " late" : " ontime");
        pill.textContent = a ? a : (v.ete ? "On time" : ""); pill.hidden = !pill.textContent;
        if(a && !/early|late/i.test(a)) pill.className = "fpill ontime";
      }
      FP.ftRefresh = refresh;
      [fltIn, depIn, arrIn, tIn.out, tIn.inn].forEach(function(i){ i.addEventListener("input", refresh); i.addEventListener("change", refresh); });
      apSel.addEventListener("change", refresh);
      window.addEventListener("navlogloaded", function(){ setTimeout(refresh, 0); });
      FP.ftile = ft;
      viewPre.insertBefore(ft, C.wrap); paintOpen(); refresh();
    })();
    var preBrief = document.createElement("div"); preBrief.id = "preBrief"; viewPre.appendChild(preBrief);
    window.mountPreBrief = function(){ try{ if(window.NavLog && window.NavLog.mountPre) window.NavLog.mountPre(preBrief); }catch(e){} };

    // ── FMS data card ──
    var F = mkCard("FMS Data");
    var ZF = inp({ inputmode: "decimal", placeholder: "---", "aria-label": "ZFW, k lb" });
    var RS = inp({ inputmode: "decimal", placeholder: "---", "aria-label": "Reserves, k lb" });
    var CZ = inp({ placeholder: "---", maxlength: "6", autocapitalize: "characters", "aria-label": "Cruise altitude" });
    var CI = inp({ inputmode: "numeric", placeholder: "CI", maxlength: "4", "aria-label": "Cost index" });
    var DF = inp({ placeholder: "+0.0/+0.0", maxlength: "12", "aria-label": "Drag and fuel flow factors" });
    var map = { zfw: ZF, rsv: RS, crz: CZ, ci: CI, df: DF, dist: DI, time: TM };
    Object.keys(map).forEach(function(k){ map[k].value = f[k]; });
    // ZFW and reserve are thousands of pounds with one decimal (123.5). Whole numbers or pounds are tidied on leaving the box.
    [ZF, RS].forEach(function(box){
      box.addEventListener("blur", function(){
        var x = parseFloat(String(box.value).replace(/,/g, "")); if(isNaN(x)) return;
        if(x >= 1000) x = x / 1000;
        var v = x.toFixed(1);
        if(v !== box.value){ box.value = v; box.dispatchEvent(new Event("input", { bubbles: true })); }
      });
    });
    var rows = [[["ZFW (k lb)", ZF], ["RSV (k lb)", RS]], [["CRZ ALT", CZ], ["CI", CI]], [["D/F (DRAG / FUEL FLOW)", DF], ["DIST (nm)", DI]], [["TIME (from flight plan)", TM]]];
    rows.forEach(function(rw){
      var d = el("div", "row2"); rw.forEach(function(x){ d.appendChild(field(x[0], x[1])); }); F.body.appendChild(d);
    });
    var fEdited = el("div", "edited"); F.body.appendChild(fEdited);
    var fClr = el("button", "btn big", "Clear FMS data"); F.body.appendChild(fClr);
    F.body.appendChild(el("div", "hint", "Reference for programming the FMS. Fuel in thousands of pounds. The OFP and dispatch release govern."));
    addStale(F.warn, function(){ return ft; }, "FMS entries");
    F.wrap.hidden = !open;
    viewPre.appendChild(F.wrap);

    // ── Differences card (757/767 differences card, 19 SEP 25, 756DIFF) ──
    var D = mkCard("757/767 Differences");
    // Takeoff pitch (FCTM 757/767 3.9) and cold-weather run-ups (Flight Manual SP 5.10.4, 5.10.5, 5.10.9; Limitations 1.30.2). 767-200 is not flown.
    var PIT = { "752": ['<small>F1</small>10.3<small>F5</small>10.0<small>F15</small>9.5<small>F20</small>8.5', "12.3", '<small>F1</small>10.9<small>F5</small>10.4<small>F15</small>10.2<small>F20</small>9.8'], "753": ['7.5<small>F5/15/20</small>', "9.5", '8.5<small>F5/15/20</small>'], "763": ['7.5<small>F5/15/20</small>', "9.6", '8.0<small>F5/15/20</small>'], "764": ['6.9<small>F5/15/20</small>', "9.4", '7.2<small>F5/15/20</small>'] };
    var RUA = ["60% N1", "10 sec", "&le; 60 min", "60% N1, ~10 sec"], RUB = ["50% N1", "<span style=\"font-size:12px\">Momentary</span>", "&le; 30 min", "50% N1, ~1 sec"], RUC = ["60% N1", "30 sec", "&le; 30 min", "60% N1, ~30 sec"];
    var RU = { "752": RUA, "753": RUA, "763": RUB, "764": RUC }, RUL = ["Thrust", "Time", "Interval", "T/O static"];
    function ruOpen(){ return lsGet("orca_ru_lim") === "1"; }
    function ruNotes(one763, all){
      var o = ruOpen();
      return '<button type="button" class="rulim" data-rulim="1" aria-expanded="' + (o ? "true" : "false") + '"><span>Limits</span><i aria-hidden="true"></i></button>' +
        '<div class="runotes"' + (o ? "" : " hidden") + '>' +
        '<div><b>First:</b> as soon as practicable after start' + (all ? " (763: within 15 min)" : one763 ? " (within 15 min)" : "") + '</div>' +
        (all ? '<div><b>Max without run-up (763):</b> 30 min (15 min if not verified ice-free)</div>' : one763 ? '<div><b>Max without run-up:</b> 30 min (15 min if not verified ice-free)</div>' : '') +
        '<div><b>Taxi:</b> 35% N1 max in congested areas</div>' +
        '<div><b>Takeoff:</b> static run-up before the roll</div>' +
        '<div class="dnote">Flight Manual SP 5.10.4, 5.10.5, 5.10.9; Limitations 1.30.2 (763). Takeoff pitch: FCTM 757/767 3.9 and 3.38. Tail strike pitch is the same with one engine inoperative. The manuals govern.</div></div>';
    }
    function aiOpen(){ return lsGet("orca_ai_notes") === "1"; }
    function aiNotes(id){
      var o = aiOpen(), is763 = id === "763", all = id === "all";
      return '<button type="button" class="rulim" data-ainotes="1" aria-expanded="' + (o ? "true" : "false") + '"><span>Notes</span><i aria-hidden="true"></i></button>' +
        '<div class="runotes ainotes"' + (o ? "" : " hidden") + '>' +
        '<div><b>Caution:</b> do not rely on visible airframe ice to turn engine anti-ice on. Waiting until buildup shows may cause severe engine damage or flameout.</div>' +
        '<div><b>Above 10&deg;C:</b> no engine anti-ice when OAT on the ground is above 10&deg;C. No engine or wing anti-ice when TAT in flight is above 10&deg;C.</div>' +
        ((is763 || all) ? '<div><b>' + (all ? "763 " : "") + 'MEL:</b> an inoperative engine anti-ice valve in the open position is allowed for dispatch.</div>' : '') +
        '<div class="dnote">Flight Manual Limitations 1.30.2, 1.30.3 (AD 2011-16-02); Supplementary Procedures, Cold Weather Operations. The Flight Manual governs.</div></div>';
    }
    var AI_COM = [["sec", "Icing conditions exist"],
      ["Ground and takeoff", "OAT 10&deg;C or below, and visible moisture (cloud, fog or mist 1 mi or less, rain, snow, sleet, ice crystals), or snow, standing water or slush that can be ingested or freeze on the engine"],
      ["In flight", "TAT 10&deg;C or below, and visible moisture"],
      ["sec", "Engine anti-ice ON"],
      ["When", "Icing conditions exist or are anticipated, except climb and cruise below &minus;40&deg;C SAT"],
      ["Descent", "ON before and during descent in icing conditions (TAT 10&deg;C or below with visible moisture, including below &minus;40&deg;C SAT)"]];
    var AI_W = { "753": "On at the first sign of icing (ice on window frames, windshield center post, wiper post or side windows). Leave on until out of icing. On takeoff, not until after the first power reduction.",
      "764": "ON at or below FL220 before and during descent in icing conditions (TAT 10&deg;C or below with visible moisture). On takeoff, not until after the first power reduction." };
    function aiRows(rows){
      return rows.map(function(r){ return r[0] === "sec" ? '<tr class="aisec"><td colspan="2">' + r[1] + '</td></tr>' : '<tr><th class="rl">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join("");
    }
    function aiOne(id){
      var rows = AI_COM.slice(); if(AI_W[id]) rows.push(["sec", "Wing anti-ice"], [id, AI_W[id]]);
      return '<div style="overflow-x:auto;margin-top:14px"><table class="dtab atab"><colgroup><col style="width:30%"><col style="width:70%"></colgroup><thead><tr><th>Anti-ice</th><th>' + id + '</th></tr></thead><tbody>' + aiRows(rows) + '</tbody></table></div>' + aiNotes(id);
    }
    function aiAll(){
      var rows = AI_COM.concat([["sec", "Wing anti-ice"], ["753", AI_W["753"]], ["764", AI_W["764"]]]);
      return '<div style="overflow-x:auto;margin-top:14px"><table class="dtab atab"><colgroup><col style="width:30%"><col style="width:70%"></colgroup><thead><tr><th>Anti-ice</th><th>All types</th></tr></thead><tbody>' + aiRows(rows) + '</tbody></table></div>' + aiNotes("all");
    }
    function addOne(id){
      var pt = PIT[id], ru = RU[id]; if(!pt) return "";
      function r(l, v, c){ return '<tr' + (c ? ' class="' + c + '"' : '') + '><th class="rl">' + l + '</th><td>' + v + '</td></tr>'; }
      return { pit: '<div style="overflow-x:auto;margin-top:14px"><table class="dtab"><colgroup><col style="width:40%"><col style="width:60%"></colgroup><thead><tr><th>Pitch (&deg;)</th><th>' + id + '</th></tr></thead><tbody>' + r("Normal liftoff", pt[0], "nor") + r("Eng out liftoff", pt[2], "eor") + r("Tail strike", pt[1], "tsr") + '</tbody></table></div>' + '<div class="dnote">Normal: liftoff attitude in about 4 sec using the standard rotation technique (FCTM 3.7). Engine out: about 5 sec (FCTM 3.36).</div>', rest: '<div class="dnote" style="margin:14px 0 4px">Run-ups apply with engine anti-ice ON and OAT 3&deg;C or below.</div><div style="overflow-x:auto"><table class="dtab"><colgroup><col style="width:40%"><col style="width:60%"></colgroup><thead><tr><th>Run-ups</th><th>' + id + '</th></tr></thead><tbody>' + ru.map(function(v, i){ return r(RUL[i], v); }).join("") + '</tbody></table></div>' + ruNotes(id === "763", false) + aiOne(id) };
    }
    function addAll(){
      var ids = ["752", "753", "763", "764"], cg = '<colgroup><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup>';
      function row(l, f, c){ return '<tr' + (c ? ' class="' + c + '"' : '') + '><th class="rl">' + l + '</th>' + ids.map(function(i){ return '<td>' + f(i) + '</td>'; }).join("") + '</tr>'; }
      return { pit: '<div style="overflow-x:auto;margin-top:14px"><table class="dtab">' + cg + '<thead><tr><th>Pitch (&deg;)</th><th>752</th><th>753</th><th>763</th><th>764</th></tr></thead><tbody>' + row("Normal liftoff", function(i){ return PIT[i][0]; }, "nor") + row("Eng out liftoff", function(i){ return PIT[i][2]; }, "eor") + row("Tail strike", function(i){ return PIT[i][1]; }, "tsr") + '</tbody></table></div>' + '<div class="dnote">Normal: liftoff attitude in about 4 sec using the standard rotation technique (FCTM 3.7). Engine out: about 5 sec (FCTM 3.36).</div>', rest: '<div class="dnote" style="margin:14px 0 4px">Run-ups apply with engine anti-ice ON and OAT 3&deg;C or below.</div><div style="overflow-x:auto"><table class="dtab">' + cg + '<thead><tr><th>Run-ups</th><th>752</th><th>753</th><th>763</th><th>764</th></tr></thead><tbody>' + RUL.map(function(l, k){ return row(l, function(i){ return RU[i][k]; }); }).join("") + '</tbody></table></div>' + ruNotes(false, true) + aiAll() };
    }
    var FLARE = '<div style="overflow-x:auto;margin-top:14px"><table class="dtab"><colgroup><col style="width:34%"><col style="width:22%"><col style="width:22%"><col style="width:22%"></colgroup><thead><tr><th>Flare height</th><th colspan="3">All types: 757 and 767</th></tr></thead><tbody>' +
      '<tr><th class="rl">Vertical speed (fpm)</th><td>600</td><td>750</td><td>900</td></tr>' +
      '<tr><th class="rl">Flare height (ft)</th><td>20</td><td>25</td><td>30</td></tr></tbody></table></div>';
    var HOLDH = '<div style="overflow-x:auto;margin-top:14px"><table class="dtab"><colgroup><col style="width:46%"><col style="width:27%"><col style="width:27%"></colgroup><thead><tr><th>Max holding (KIAS)</th><th>FAA</th><th>ICAO</th></tr></thead><tbody>' +
      '<tr><th class="rl">Through 6,000</th><td>200</td><td>230</td></tr>' +
      '<tr><th class="rl">6,001 to 14,000</th><td>230</td><td>230</td></tr>' +
      '<tr><th class="rl">14,001 to 20,000</th><td>265</td><td>240</td></tr>' +
      '<tr><th class="rl">20,001 to 34,000</th><td>265</td><td>265</td></tr>' +
      '<tr><th class="rl">Above 34,000</th><td>265</td><td>.83 M</td></tr></tbody></table></div>' +
      '<div class="dnote">Max holding speeds are the same for all types. FAA is the FOM "Domestic" column. FOM Quick Reference Guide 10.9 (23 OCT 26). The FOM governs.</div>';
    var dh = '<div style="overflow-x:auto"><table class="dtab"><colgroup><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup><thead><tr><th></th><th>752</th><th>753</th><th>763</th><th>764</th></tr></thead><tbody>' +
      '<tr><th class="rl">Min FAs</th><td>4</td><td>5</td><td>5</td><td>6</td></tr>' +
      '<tr><th class="rl">Dom Oil</th><td colspan="2">16 qt</td><td rowspan="2">15 qt</td><td>16 qt</td></tr>' +
      '<tr><th class="rl">ETOPS Oil</th><td colspan="2">18 qt</td><td>18 qt</td></tr>' +
      '<tr><th class="rl">Ground Start</th><td colspan="2">25% N3, 10% N2, EGT&lt;100<sup>1</sup><small>(&ge;15% N3 MM, N2 MM)</small></td><td>MM N2, &gt;Fuel On Cmd bug</td><td>20% N2<small>(&ge;15% MM)</small></td></tr>' +
      '<tr><th class="rl">Warmup<sup>2</sup></th><td colspan="4">3 min (shutdown &le;1.5 hr) / 5 min (&gt;1.5 hr)</td></tr>' +
      '<tr><th class="rl">Cooldown<sup>3</sup></th><td colspan="2">3 min</td><td>5 min</td><td>3 min</td></tr>' +
      '<tr><th class="rl">Turbulence</th><td colspan="4">.78M/290 (&ge;10K) / 250 (&lt;10K)</td></tr>' +
      '</tbody></table></div>' +
      '<div class="dnote"><sup>1</sup>Rich until idle if EGT=0 &nbsp; <sup>2</sup>Should for 757 / Rec. for 767 &nbsp; <sup>3</sup>Rec. for all</div>' +
      '<div style="overflow-x:auto;margin-top:14px"><table class="dtab"><colgroup><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup><thead><tr><th>Max Limit</th><th>752</th><th>753</th><th>763</th><th>764</th></tr></thead><tbody>' +
      '<tr><th class="rl">Taxi</th><td>256.0</td><td>273.5</td><td>408.4</td><td>451.0</td></tr>' +
      '<tr><th class="rl">Takeoff</th><td>255.0</td><td>272.5</td><td>407.0</td><td>450.0</td></tr>' +
      '<tr><th class="rl">Landing</th><td>198.0</td><td>224.0</td><td>320.0</td><td>350.0</td></tr>' +
      '<tr><th class="rl">ZFW</th><td>185.4</td><td>211.7</td><td>291.3</td><td>330.0</td></tr>' +
      '<tr><th class="rl">Wingspan</th><td colspan="2">135 ft<small>41.1 m</small></td><td>167 ft<small>50.9 m</small></td><td>171 ft<small>52.0 m</small></td></tr>' +
      '<tr><th class="rl">180&deg; Turn</th><td>120 ft<small>36.6 m</small></td><td>141 ft<small>43.0 m</small></td><td>146 ft<small>44.6 m</small></td><td>165 ft<small>50.3 m</small></td></tr>' +
      '</tbody></table></div>' + addAll().rest + addAll().pit + HOLDH + FLARE +
      '<div class="dnote">Reference copy of the 757/767 Differences card (19 SEP 25, 756DIFF). Max limit weights in thousands of pounds. The card and the Flight Manual govern.</div>';
    var DT = { "752": { n: "757-200", fa: "4", dom: "16 qt", et: "18 qt", gs: "25% N3, 10% N2, EGT&lt;100<sup>1</sup><small>(&ge;15% N3 MM, N2 MM)</small>", cd: "3 min", lim: ["256.0","255.0","198.0","185.4"], ws: "135 ft<small>41.1 m</small>", tn: "120 ft<small>36.6 m</small>" },
      "753": { n: "757-300", fa: "5", dom: "16 qt", et: "18 qt", gs: "25% N3, 10% N2, EGT&lt;100<sup>1</sup><small>(&ge;15% N3 MM, N2 MM)</small>", cd: "3 min", lim: ["273.5","272.5","224.0","211.7"], ws: "135 ft<small>41.1 m</small>", tn: "141 ft<small>43.0 m</small>" },
      "763": { n: "767-300", fa: "5", dom: "15 qt", et: "15 qt", gs: "MM N2, &gt;Fuel On Cmd bug", cd: "5 min", lim: ["408.4","407.0","320.0","291.3"], ws: "167 ft<small>50.9 m</small>", tn: "146 ft<small>44.6 m</small>" },
      "764": { n: "767-400", fa: "6", dom: "16 qt", et: "18 qt", gs: "20% N2<small>(&ge;15% MM)</small>", cd: "3 min", lim: ["451.0","450.0","350.0","330.0"], ws: "171 ft<small>52.0 m</small>", tn: "165 ft<small>50.3 m</small>" } };
    function oneHTML(id){
      var t = DT[id]; if(!t) return "";
      function r(l, v){ return '<tr><th class="rl">' + l + '</th><td>' + v + '</td></tr>'; }
      return '<div style="overflow-x:auto"><table class="dtab"><colgroup><col style="width:40%"><col style="width:60%"></colgroup><thead><tr><th></th><th>' + id + ' &middot; ' + t.n + '</th></tr></thead><tbody>' +
        r("Min FAs", t.fa) + r("Dom Oil", t.dom) + r("ETOPS Oil", t.et) + r("Ground Start", t.gs) +
        r("Warmup<sup>2</sup>", "3 min (shutdown &le;1.5 hr) / 5 min (&gt;1.5 hr)") + r("Cooldown<sup>3</sup>", t.cd) +
        r("Turbulence", ".78M/290 (&ge;10K) / 250 (&lt;10K)") + '</tbody></table></div>' +
        '<div class="dnote"><sup>1</sup>Rich until idle if EGT=0 &nbsp; <sup>2</sup>Should for 757 / Rec. for 767 &nbsp; <sup>3</sup>Rec. for all</div>' +
        '<div style="overflow-x:auto;margin-top:14px"><table class="dtab"><colgroup><col style="width:40%"><col style="width:60%"></colgroup><thead><tr><th>Max Limit</th><th>' + id + '</th></tr></thead><tbody>' +
        r("Taxi", t.lim[0]) + r("Takeoff", t.lim[1]) + r("Landing", t.lim[2]) + r("ZFW", t.lim[3]) + r("Wingspan", t.ws) + r("180&deg; Turn", t.tn) + '</tbody></table></div>' + (addOne(id).rest || "") + (addOne(id).pit || "") + HOLDH + FLARE +
        '<div class="dnote">Reference copy of the 757/767 Differences card (19 SEP 25, 756DIFF). Max limit weights in thousands of pounds. The card and the Flight Manual govern.</div>';
    }
    var dSeg = el("div", "preseg full dfleet"), dBtns = {};
    FM.airplanes.concat([{ id: "all", name: "All types" }]).forEach(function(a){
      var b = el("button", "btn"); b.type = "button"; b.dataset.fleet = a.id;
      b.innerHTML = '<span class="fid">' + (a.id === "all" ? "All" : a.id) + '</span><small>' + (a.id === "all" ? "types" : String(a.name).replace(/^(\d{3})-?/, "$1-").replace(/\s.*$/, "")) + '</small>';
      b.addEventListener("click", function(){ lsSet("orca_diff_sel", a.id); dView(); });
      dSeg.appendChild(b); dBtns[a.id] = b;
    });
    var dLeg = el("div", "dnote dleg"); dLeg.hidden = true;
    var dbox = document.createElement("div"), dwrap = document.createElement("div"), dall = document.createElement("div");
    dall.innerHTML = dh; D.body.appendChild(dSeg); D.body.appendChild(dLeg); D.body.appendChild(dbox); dbox.appendChild(dwrap); dbox.appendChild(dall);
    function dView(){
      var sv = lsGet("orca_diff_sel"), all0 = lsGet("orca_diff_all") === "1";
      var pick = sv && (sv === "all" || DT[sv]) ? sv : (all0 ? "all" : apSel.value), showAll = pick === "all", id = showAll ? apSel.value : pick;
      var ofp = (lsJSON(AOA_KEY) || {}).of;
      Object.keys(dBtns).forEach(function(k){
        dBtns[k].setAttribute("aria-pressed", k === pick ? "true" : "false");
        dBtns[k].classList.toggle("ofp", !!ofp && k === ofp);
      });
      dLeg.hidden = !(ofp && DT[ofp]); dLeg.innerHTML = ofp && DT[ofp] ? '<span class="ofpdot">\u25cf</span> ' + ofp + ' is the type on the loaded OFP' : "";
      dwrap.innerHTML = oneHTML(id); dwrap.style.display = showAll ? "none" : ""; dall.style.display = showAll ? "" : "none";
    }
    apSel.addEventListener("change", function(){ lsDel("orca_diff_sel"); dView(); }); window.addEventListener("apsync", dView);
    dView();
    D.wrap.classList.add("full"); viewPre.appendChild(D.wrap); FP.diffWrap = D.wrap;
    D.body.addEventListener("click", function(e){
      var ab = e.target.closest && e.target.closest("[data-ainotes]");
      if(ab){ var ao = !aiOpen(); lsSet("orca_ai_notes", ao ? "1" : "0");
        D.body.querySelectorAll("[data-ainotes]").forEach(function(x){ x.setAttribute("aria-expanded", ao ? "true" : "false"); });
        D.body.querySelectorAll(".ainotes").forEach(function(x){ x.hidden = !ao; }); return; }
      var b = e.target.closest && e.target.closest("[data-rulim]"); if(!b) return;
      var o = !ruOpen(); lsSet("orca_ru_lim", o ? "1" : "0");
      D.body.querySelectorAll("[data-rulim]").forEach(function(x){ x.setAttribute("aria-expanded", o ? "true" : "false"); });
      D.body.querySelectorAll(".runotes:not(.ainotes)").forEach(function(x){ x.hidden = !o; });
    });
    // ETOPS Rings: its own card directly under the Differences card (shown with it)
    FP.etpRings.classList.add("full"); D.wrap.parentNode.insertBefore(FP.etpRings, D.wrap.nextSibling);

    // FMC focus: a slim bar replaces the header, notices, OFP bar, flight card and sub-tabs
    var fmBar = el("div", "fmcbar"); fmBar.hidden = true;
    var fmBack = el("button", "fmcb", "\u2039 Flight"), fmDiff = el("button", "fmcb", "Diff \u203a"), fmTt = el("div", "fmctt");
    fmBack.type = "button"; fmDiff.type = "button"; fmBack.setAttribute("aria-label", "Back to Flight"); fmDiff.setAttribute("aria-label", "Go to Differences");
    fmBack.addEventListener("click", function(){ flightBtn.click(); }); fmDiff.addEventListener("click", function(){ diffBtn.click(); });
    fmBar.appendChild(fmBack); fmBar.appendChild(fmTt); fmBar.appendChild(fmDiff); viewPre.insertBefore(fmBar, preBrief);
    function fmTitle(){ var no = String(flt.value || "").trim(), rt = (r.dep && r.arr) ? r.dep + " \u2192 " + r.arr : ""; fmTt.innerHTML = "FMC LOAD" + (no || rt ? "<small></small>" : ""); var sm = fmTt.querySelector("small"); if(sm) sm.textContent = [no, rt].filter(Boolean).join(" \u00b7 "); }
    window.preRenderRoute = function(){ render(); };
    function render(){
      var blk = span(r.out, r.inn), air = span(r.off, r.on);
      tBlock.v.textContent = hm(blk); tAir.v.textContent = hm(air);
      var fm = span(r.out, r.on);
      flightRef.block = fm === null ? "" : hm(fm);
      var rtxt = (r.dep || "----") + " → " + (r.arr || "----");
      var pt = String(flightRef.planTime || "").trim().replace(/^(\d{1,2})(\d{2})$/, "$1:$2");
      var sub = "DIST " + (flightRef.planDist ? flightRef.planDist + " nm" : "--") + "   TIME " + (pt || "--");
      routeTop.v.textContent = rtxt; routeTop.sub.textContent = sub;
      
      fmsBtn.setAttribute("aria-pressed", open && !diffOn ? "true" : "false"); flightBtn.setAttribute("aria-pressed", !open && !diffOn ? "true" : "false");
      diffBtn.setAttribute("aria-pressed", diffOn ? "true" : "false");
      fmcBtn.setAttribute("aria-pressed", fmcOn ? "true" : "false");
      if(fmcOn){ fmsBtn.setAttribute("aria-pressed", "false"); flightBtn.setAttribute("aria-pressed", "false"); }
      preBrief.classList.toggle("full", fmcOn);
      fmBar.hidden = !fmcOn; document.body.classList.toggle("fmcfocus", fmcOn); if(fmcOn) fmTitle();
      try{ if(window.NavLog && window.NavLog.setFmc) window.NavLog.setFmc(fmcOn); }catch(e){}
      F.wrap.hidden = !open || diffOn || fmcOn; C.wrap.hidden = open || diffOn || fmcOn; preBrief.hidden = (open || diffOn) && !fmcOn; D.wrap.hidden = !diffOn; FP.etpRings.hidden = !diffOn;
      if(FP.ftile) FP.ftile.classList.toggle("mini", diffOn);
    }
    function saveRoute(){
      var any = Object.keys(r).some(function(k){ return r[k].trim(); });
      if(!any){ lsDel(RT_KEY); rt = 0; }
      else{ rt = Date.now(); lsSet(RT_KEY, JSON.stringify({ dep: r.dep, arr: r.arr, out: r.out, off: r.off, on: r.on, inn: r.inn, t: rt })); }
      setEdited(edited, rt); refreshStale(); render();
      window.dispatchEvent(new Event("fbsync"));
    }
    function saveFms(){
      var any = Object.keys(f).some(function(k){ return f[k].trim(); });
      if(!any) ft = 0; else ft = Date.now();
      if(!any && !open) lsDel(FMS_KEY);
      else lsSet(FMS_KEY, JSON.stringify({ zfw: f.zfw, rsv: f.rsv, crz: f.crz, ci: f.ci, df: f.df, dist: f.dist, time: f.time, open: open, t: ft }));
      setEdited(fEdited, ft); refreshStale(); render();
    }
    fltIn.addEventListener("input", function(){
      flt.value = fltIn.value; flt.dispatchEvent(new Event("input"));
    });
    window.addEventListener("fltsync", function(){ fltIn.value = flt.value; });
    [["dep", depIn], ["arr", arrIn]].forEach(function(x){
      x[1].addEventListener("input", function(){ x[1].value = x[1].value.toUpperCase(); r[x[0]] = x[1].value; saveRoute(); });
    });
    TL.forEach(function(x){
      var i = tIn[x[0]];
      i.addEventListener("input", function(){ i.value = i.value.replace(/\D/g, "").slice(0, 4); r[x[0]] = i.value; saveRoute(); });
    });
    Object.keys(map).forEach(function(k){
      map[k].addEventListener("input", function(){
        if(k === "crz") map[k].value = map[k].value.toUpperCase();
        f[k] = map[k].value; saveFms();
      });
    });
    function setDiff(v){ diffOn = v; if(v) setFmc(false); lsSet("orca_pre_diff", v ? "1" : "0"); }
    function setFmc(v){ fmcOn = v; if(v){ diffOn = false; lsSet("orca_pre_diff", "0"); } lsSet("orca_pre_fmc", v ? "1" : "0"); }
    fmsBtn.addEventListener("click", function(){ open = true; setFmc(false); setDiff(false); saveFms(); render(); });
    flightBtn.addEventListener("click", function(){ open = false; setFmc(false); setDiff(false); saveFms(); render(); });
    diffBtn.addEventListener("click", function(){ setDiff(true); render(); });
    fmcBtn.addEventListener("click", function(){ setFmc(true); render(); });
    window.addEventListener("fmcopen", function(){ setFmc(true); render(); try{ window.scrollTo(0, 0); }catch(e){} });
    clr.addEventListener("click", function(){
      ["out", "off", "on", "inn"].forEach(function(k){ r[k] = ""; tIn[k].value = ""; });
      saveRoute();
    });
    fClr.addEventListener("click", function(){
      Object.keys(f).forEach(function(k){ f[k] = ""; map[k].value = ""; });
      saveFms();
    });
    resetters.push(function(){
      r.dep = r.arr = ""; depIn.value = arrIn.value = "";
      ["out", "off", "on", "inn"].forEach(function(k){ r[k] = ""; tIn[k].value = ""; });
      Object.keys(f).forEach(function(k){ f[k] = ""; map[k].value = ""; });
      open = false; setDiff(false); lsDel(RT_KEY); lsDel(FMS_KEY); rt = 0; ft = 0;
      setEdited(edited, 0); setEdited(fEdited, 0); render(); refreshStale(); window.dispatchEvent(new Event("fbsync"));
      setTimeout(function(){ if(FP.ftRefresh) FP.ftRefresh(); }, 0);   // the Flight tile reads these fields and the OFP strip, so repaint it after the clear
    });
    var OB_KEY = "orca_ofpb", ofpb = lsJSON(OB_KEY) || {}, dmarks = [];
    function dmark(k, i){
      var rb = el("button", "ofpr ofpd", ""); rb.type = "button"; rb.hidden = true; i.parentNode.appendChild(rb);
      function chk(){ var b = ofpb[k], d = b != null && b !== "" && i.value.trim().toUpperCase() !== String(b).toUpperCase(); i.classList.toggle("diff", d); rb.hidden = !d; if(d) rb.textContent = "OFP " + b; }
      rb.addEventListener("mousedown", function(e){ e.preventDefault(); });
      rb.addEventListener("click", function(e){ e.preventDefault(); e.stopPropagation(); i.value = String(ofpb[k]); i.dispatchEvent(new Event("input")); chk(); });
      i.addEventListener("input", chk); dmarks.push(chk); chk();
    }
    dmark("flight", fltIn); dmark("dep", depIn); dmark("arr", arrIn);
    ["out", "off", "on", "inn"].forEach(function(k){ dmark(k, tIn[k]); });
    window.addEventListener("fltsync", function(){ dmarks.forEach(function(f){ f(); }); });
    resetters.push(function(){ ofpb = {}; lsDel(OB_KEY); dmarks.forEach(function(f){ f(); }); });
    window.ofpApply = function(d){
      ofpb = {}; ["flight", "dep", "arr", "out", "off", "on", "inn"].forEach(function(k){ if(d[k] != null && d[k] !== "") ofpb[k] = String(d[k]); }); lsSet(OB_KEY, JSON.stringify(ofpb));
      function put(i, v){ if(v == null || v === "") return; i.value = String(v); i.dispatchEvent(new Event("input")); }
      put(fltIn, d.flight); put(depIn, d.dep); put(arrIn, d.arr); lsDel("orca_diff_sel");
      put(tIn.out, d.out); put(tIn.off, d.off); put(tIn.on, d.on); put(tIn.inn, d.inn);
      if(d.ap && FM.airplanes.some(function(a){ return a.id === d.ap; })){ var oo = lsJSON(AOA_KEY) || {}; oo.of = d.ap; lsSet(AOA_KEY, JSON.stringify(oo)); apSel.value = d.ap; apSel.dispatchEvent(new Event("change")); }
      // FMS data is never filled from the OFP: typing it is the pilot's own cross-check against the plan.
    };
    setEdited(edited, rt); setEdited(fEdited, ft); render();
  })();


FP.PLAN_KEY = PLAN_KEY; FP.flightRef = flightRef; FP.ofpSt = ofpSt;
})();
