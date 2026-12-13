/* Flight Plan app, part: calc. Loaded after fp-fuel.js; builds the Calc tab (view-fuel) from the FM calculator module (fm-calc.js).
   Reference aid only. The Flight Manual and OFP govern. */
(function(){
"use strict";
var FP = window.FP, FC = window.FMCalc;
if(!FP || !FC) return;
var el = FP.el, inp = FP.inp, field = FP.field, lsJSON = FP.lsJSON, lsSet = FP.lsSet, lsDel = FP.lsDel, AOA_KEY = FP.AOA_KEY,
    resetters = FP.resetters, mkCard = FP.mkCard, view = FP.viewFuel, FMD = FP.FM;
var EO2_KEY = "orca_eo2";
var list = el("div", "clist"); list.style.gridColumn = "1/-1"; view.appendChild(list);

function num(s){
  s = String(s == null ? "" : s).trim().replace(",", ".");
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? parseFloat(s) : null;
}
function curType(){
  var a = lsJSON(AOA_KEY) || {};
  return FC.TYPES.indexOf(a.ap) >= 0 ? a.ap : (FC.TYPES.indexOf(FMD.defaultAirplane) >= 0 ? FMD.defaultAirplane : FC.TYPES[0]);
}
function typeName(t){
  var a = FMD.airplanes.filter(function(x){ return x.id === t; })[0];
  return a ? a.name : t;
}

// Aircraft chips: every calculator shares the Preflight airplane selection.
var chipSets = [];
function chips(){
  var w = el("div", "cchips"); w.setAttribute("role", "group"); w.setAttribute("aria-label", "Aircraft type");
  var bs = FC.TYPES.map(function(t){
    var b = el("button", "cchip", t); b.type = "button"; b.dataset.t = t;
    b.addEventListener("click", function(){
      var o = lsJSON(AOA_KEY) || {}; o.ap = t; lsSet(AOA_KEY, JSON.stringify(o));
      window.dispatchEvent(new Event("apsync"));
    });
    w.appendChild(b); return b;
  });
  chipSets.push(bs);
  return w;
}
var listeners = [];
function paintChips(){
  var t = curType();
  chipSets.forEach(function(bs){ bs.forEach(function(b){ b.setAttribute("aria-pressed", b.dataset.t === t ? "true" : "false"); }); });
}
window.addEventListener("apsync", function(){ paintChips(); listeners.forEach(function(f){ f(); }); });

function seg(opts, val, onPick){
  var w = el("div", "cseg"), bs = [];
  opts.forEach(function(o){
    var b = el("button", "csegb", o[1]); b.type = "button";
    b.addEventListener("click", function(){ val = o[0]; paint(); onPick(val); });
    w.appendChild(b); bs.push([o[0], b]);
  });
  function paint(){ bs.forEach(function(x){ x[1].setAttribute("aria-pressed", x[0] === val ? "true" : "false"); }); }
  paint();
  return w;
}
function numIn(ph){ return inp({ inputmode: "decimal", placeholder: ph || "---" }); }

// Accordion row: title bar + panel. Several can be open at once.
function row(title, sub, content){
  var s = el("section", "crow");
  var h = el("button", "crh"); h.type = "button"; h.setAttribute("aria-expanded", "false");
  var t = el("span", "crt"); t.appendChild(el("span", "crn", title)); t.appendChild(el("span", "crs", sub));
  h.appendChild(t); h.appendChild(el("span", "crx", "›"));
  var p = el("div", "crb"); p.hidden = true; p.appendChild(content);
  h.addEventListener("click", function(){
    var o = p.hidden; p.hidden = !o; h.setAttribute("aria-expanded", o ? "true" : "false");
  });
  s.appendChild(h); s.appendChild(p);
  list.appendChild(s);
  return s;
}
function body(){ var d = el("div", "cbody"); return d; }
function note(txt){ return el("div", "hint", txt); }
var DISC = "Reference aid only. The Flight Manual and OFP govern.";

// ───────── Bug speeds ─────────
(function(){
  var b = body(), mode = "takeoff", lf = 30, show1 = false;
  b.appendChild(chips());
  var wIn = numIn();
  b.appendChild(seg([["takeoff", "Takeoff"], ["landing", "Landing"]], mode, function(v){ mode = v; lfBox.hidden = v !== "landing"; calc(); }));
  var lfBox = el("div", "cseg2"); lfBox.hidden = true;
  lfBox.appendChild(el("span", "clab", "Landing flaps"));
  lfBox.appendChild(seg([[30, "30"], [25, "25"], [20, "20"]], lf, function(v){ lf = v; calc(); }));
  b.appendChild(lfBox);
  b.appendChild(field("Weight (k lb)", wIn));
  var cb = el("label", "ccheck"); var cbi = document.createElement("input"); cbi.type = "checkbox";
  cb.appendChild(cbi); cb.appendChild(el("span", null, "Show flaps 1 bug"));
  b.appendChild(cb);
  var out = el("div", "cout"); b.appendChild(out);
  var src = el("div", "hint"); b.appendChild(src);
  function calc(){
    var t = curType(), w = num(wIn.value);
    out.textContent = "";
    src.textContent = (FC.VREF[t] ? "VREF: FM " + FC.VREF[t].sec + ". " : "") + "Flap maneuvering speeds: FM 3.150.5. Whole knots. " + DISC;
    if(w === null){ out.appendChild(el("div", "hint", "Enter weight.")); return; }
    var r = FC.bugs(t, mode, w, { landingFlaps: lf });
    if(!r.ok){ out.appendChild(el("div", "msg", r.error === "range" ? "Weight is outside the FM VREF table for the " + typeName(t) + "." : "Enter a weight.")); return; }
    r.rows.forEach(function(x){
      if(x.key === "f1" && !show1) return;
      var d = el("div", "brow" + (x.base ? " base" : ""));
      var l = el("span", "bl"); l.appendChild(el("span", "bn", x.label)); l.appendChild(el("span", "bf", x.formula));
      d.appendChild(l); d.appendChild(el("span", "bv", String(x.kt)));
      out.appendChild(d);
    });
  }
  wIn.addEventListener("input", calc);
  cbi.addEventListener("change", function(){ show1 = cbi.checked; calc(); });
  listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; calc(); });
  row("Bug speeds", "VREF 30, flaps 5, flaps 1, CMS", b);
  calc();
})();

// ───────── Time remaining (existing card) ─────────
(function(){
  var c = FP.calcCards.time; if(!c) return;
  var ch = c.querySelector(".ch"); if(ch) ch.hidden = true;
  row("Time remaining", "Planned landing minus current UTC", c);
})();

// ───────── Engine out driftdown ─────────
(function(){
  var b = body();
  b.appendChild(chips());
  var wIn = numIn(), isaIn = inp({ inputmode: "text", placeholder: "---" });
  var rw = el("div", "row2"); rw.appendChild(field("Weight (k lb)", wIn)); rw.appendChild(field("ISA dev (°C)", isaIn));
  b.appendChild(rw);
  var hintIsa = el("div", "hint", "ISA dev fills from the OFP header (P08 = +8). Left blank with no OFP loaded, ISA is assumed (0).");
  b.appendChild(hintIsa);
  var tbl = { s: "", a: "" }, typed = { s: "", a: "" }, saved = lsJSON(EO2_KEY);
  if(saved && typeof saved === "object"){ typed.s = String(saved.s || ""); typed.a = String(saved.a || ""); }
  var boxes = {};
  var grid = el("div", "ddgrid");
  function mk(key, label){
    var f = inp({ inputmode: "decimal", placeholder: "---" }); f.classList.add("ddin");
    var u = el("button", "ddtbl", "Use table"); u.type = "button";
    var wrap = el("div", "ddbox"); wrap.appendChild(field(label, f)); wrap.appendChild(u);
    var editing = false, prevTyped = "";
    function paint(){
      if(editing) return;
      f.value = typed[key] || tbl[key] || "";
      f.classList.toggle("red", !!typed[key]);
      u.style.visibility = typed[key] ? "visible" : "hidden";
    }
    f.addEventListener("focus", function(){ editing = true; prevTyped = typed[key]; f.value = ""; });
    f.addEventListener("input", function(){ typed[key] = f.value.trim(); f.classList.toggle("red", !!typed[key]); });
    f.addEventListener("blur", function(){
      editing = false;
      if(!f.value.trim()) typed[key] = prevTyped;
      paint(); persist();
    });
    u.addEventListener("click", function(){ typed[key] = ""; paint(); persist(); });
    boxes[key] = { paint: paint };
    grid.appendChild(wrap);
  }
  mk("s", "EO speed (KIAS)"); mk("a", "Level-off alt (ft)");
  b.appendChild(grid);
  var msg = el("div", "msg"); msg.hidden = true; b.appendChild(msg);
  var src = el("div", "hint"); b.appendChild(src);
  function persist(){
    if(!typed.s && !typed.a) lsDel(EO2_KEY); else lsSet(EO2_KEY, JSON.stringify({ s: typed.s, a: typed.a, t: Date.now() }));
  }
  function parseIsa(s){
    s = String(s).trim().toUpperCase(); if(!s) return null;
    var n = num(s); if(n !== null) return n;
    var m = /^([PM])\s*(\d+)$/.exec(s); return m ? (m[1] === "M" ? -1 : 1) * parseInt(m[2], 10) : null;
  }
  function calc(){
    var t = curType(), w = num(wIn.value), blank = !isaIn.value.trim(), isa = blank ? 0 : parseIsa(isaIn.value);
    tbl.s = tbl.a = ""; msg.hidden = true;
    src.textContent = "FM " + (FC.DRIFT[t] ? FC.DRIFT[t].sec : "7.30") + " driftdown table, interpolated. Gray = table value; red = typed by you. " + (blank ? "ISA assumed (0). " : "") + DISC;
    if(w !== null && isa !== null){
      var r = FC.driftdown(t, w, isa);
      if(r.ok){ tbl.s = String(r.kias); tbl.a = String(r.altFt); }
      else{
        msg.hidden = false;
        msg.textContent = r.error === "hot" ? "Warmer than ISA +20 is not in the FM table." : r.error === "range" ? "Weight is outside the FM table for the " + typeName(t) + "." : "Enter weight and ISA deviation.";
      }
    }
    boxes.s.paint(); boxes.a.paint();
  }
  wIn.addEventListener("input", calc); isaIn.addEventListener("input", calc);
  window.addEventListener("navlogloaded", function(ev){
    try{
      var d = ev.detail && ev.detail.fms && ev.detail.fms.isaDev, v = d ? FC.isaFromOfp(d) : null;
      if(v != null){ isaIn.value = (v > 0 ? "+" : "") + v; calc(); }
    }catch(e){}
  });
  listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; isaIn.value = ""; typed.s = typed.a = ""; lsDel(EO2_KEY); calc(); });
  row("Engine out driftdown", "Speed and level-off altitude", b);
  calc();
})();

// ───────── Holding speed (quick rule) ─────────
(function(){
  var b = body();
  b.appendChild(chips());
  var wIn = numIn();
  b.appendChild(field("Weight (k lb)", wIn));
  var out = el("div", "cout"); b.appendChild(out);
  b.appendChild(note("Use when the FMC shows no holding speed. VREF 30 + 100 above FL250: FM 3.140.4. VREF 30 + 80 at or below FL250: Boeing FCTM 4.25 (not United-specific). Max holding speeds are on Preflight > Differences. " + DISC));
  function calc(){
    var t = curType(), w = num(wIn.value);
    out.textContent = "";
    if(w === null){ out.appendChild(el("div", "hint", "Enter weight.")); return; }
    var r = FC.holdQuick(t, w);
    if(!r.ok){ out.appendChild(el("div", "msg", r.error === "range" ? "Weight is outside the FM VREF table for the " + typeName(t) + "." : "Enter a weight.")); return; }
    [["VREF 30", "base", r.vref30, true], ["Above FL250", "VREF 30 + 100", r.aboveFl250], ["FL250 and below", "VREF 30 + 80", r.atOrBelowFl250]].forEach(function(x){
      var d = el("div", "brow" + (x[3] ? " base" : ""));
      var l = el("span", "bl"); l.appendChild(el("span", "bn", x[0])); l.appendChild(el("span", "bf", x[1]));
      d.appendChild(l); d.appendChild(el("span", "bv", String(x[2]))); out.appendChild(d);
    });
  }
  wIn.addEventListener("input", calc); listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; calc(); });
  row("Holding speed", "Quick rule when the FMC has none", b);
  calc();
})();

// ───────── Bingo fuel (existing card) ─────────
(function(){
  var c = FP.calcCards.bingo; if(!c) return;
  var ch = c.querySelector(".ch"); if(ch) ch.hidden = true;
  row("Bingo fuel", "FOB, destination, alternate, reserve", c);
})();

paintChips();
})();
