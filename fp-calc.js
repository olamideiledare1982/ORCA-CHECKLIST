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

// Airplane: one dropdown at the top of the Calc tab; every calculator uses it (shared with Preflight).
var listeners = [], lastD = null, apTag, apBtn, apSel;
(function(){
  var w = el("div", "capw");
  w.appendChild(el("span", "clab", "Airplane"));
  apSel = document.createElement("select"); apSel.className = "capsel"; apSel.setAttribute("aria-label", "Airplane");
  FC.TYPES.forEach(function(t){ var o = document.createElement("option"); o.value = t; o.textContent = typeName(t); apSel.appendChild(o); });
  apSel.addEventListener("change", function(){
    var o = lsJSON(AOA_KEY) || {}; o.ap = apSel.value; lsSet(AOA_KEY, JSON.stringify(o));
    window.dispatchEvent(new Event("apsync"));
  });
  apTag = el("span", "ctag"); apBtn = el("button", "ctapb", ""); apBtn.type = "button"; apBtn.hidden = true;
  apBtn.addEventListener("click", function(){
    var o = lsJSON(AOA_KEY) || {}; if(!o.of) return; o.ap = o.of; lsSet(AOA_KEY, JSON.stringify(o));
    window.dispatchEvent(new Event("apsync"));
  });
  w.appendChild(apSel); w.appendChild(apTag); w.appendChild(apBtn);
  list.appendChild(w);
})();
function paintAp(){
  var t = curType(), o = lsJSON(AOA_KEY) || {};
  apSel.value = t;
  apBtn.hidden = true; apTag.className = "ctag";
  if(o.of && FC.TYPES.indexOf(o.of) >= 0){
    if(o.of === t){ apTag.textContent = "from OFP"; apTag.classList.add("ofp"); }
    else{ apTag.textContent = "selected"; apTag.classList.add("typed"); apBtn.hidden = false; apBtn.textContent = "OFP " + o.of; }
  }else if(t === FMD.defaultAirplane){ apTag.textContent = "default"; }
  else{ apTag.textContent = "selected"; apTag.classList.add("typed"); }
}
window.addEventListener("navlogloaded", function(ev){ lastD = ev.detail || null; });
window.addEventListener("apsync", function(){ paintAp(); listeners.forEach(function(f){ f(); }); });

// Tap-to-use chip: nothing is filled until tapped. The tag says where a field's value came from.
function tapChip(input, text, valFn, onTag){
  var b = el("button", "cchip ctap", text); b.type = "button";
  var tag = el("span", "ctag");
  var flag = false, src = "";
  function setSrc(v){
    src = v; tag.className = "ctag" + (v === "OFP" ? " ofp" : v === "typed" ? " typed" : "");
    tag.textContent = v;
    if(onTag) onTag(v);
  }
  b.addEventListener("click", function(){
    var v = valFn(); if(v == null) return;
    flag = true; input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); flag = false; setSrc("OFP");
  });
  input.addEventListener("input", function(ev){ if(flag) return; setSrc(input.value.trim() ? "typed" : ""); });
  return { btn: b, tag: tag, set: setSrc, get: function(){ return src; } };
}
function kStr(lb){ return (Math.round(lb / 100) / 10).toFixed(1); }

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

// Accordion row: title bar + panel. Several can be open at once. The bar shows the result on the right.
function row(title, sub, content, red){
  var s = el("section", "crow");
  var h = el("button", "crh" + (red ? " red" : "")); h.type = "button"; h.setAttribute("aria-expanded", "false");
  var t = el("span", "crt"); var subEl = el("span", "crs", sub); t.appendChild(el("span", "crn", title)); t.appendChild(subEl);
  var r = el("span", "crv"), r1 = el("span", "crv1", "--"), r2 = el("span", "crv2"); r.appendChild(r1); r.appendChild(r2);
  h.appendChild(t); h.appendChild(r); h.appendChild(el("span", "crx", "\u203A"));
  var p = el("div", "crb"); p.hidden = true; p.appendChild(content);
  h.addEventListener("click", function(){
    var o = p.hidden; p.hidden = !o; h.setAttribute("aria-expanded", o ? "true" : "false");
  });
  s.appendChild(h); s.appendChild(p);
  list.appendChild(s);
  // bar(main, small): main may be a string or an array of [text, cls] parts joined by spaces/dots.
  function put(node, v){
    node.textContent = "";
    if(v == null || v === "") return;
    if(typeof v === "string"){ node.textContent = v; return; }
    v.forEach(function(x, i){
      if(i) node.appendChild(document.createTextNode(x[2] || " "));
      var sp = el("span", x[1] || null, x[0]); node.appendChild(sp);
    });
  }
  return { sub: function(v){ subEl.textContent = v; }, bar: function(main, small){
    var empty = main == null || main === "";
    r1.className = "crv1" + (empty ? " mute" : ""); put(r1, empty ? "--" : main); put(r2, small);
  } };
}
function body(){ var d = el("div", "cbody"); return d; }
function note(txt){ return el("div", "hint", txt); }
var DISC = "Reference aid only. The Flight Manual and OFP govern.";

// ───────── Bug speeds ─────────
(function(){
  var b = body(), mode = "takeoff", lf = 30, show1 = false;
  var wIn = numIn(), R;
  b.appendChild(seg([["takeoff", "Takeoff"], ["landing", "Landing"]], mode, function(v){
    mode = v; lfBox.hidden = v !== "landing";
    if(wChip.get() === "OFP"){ wIn.value = ""; wChip.set(""); }
    paintChip(); calc();
  }));
  var lfBox = el("div", "cseg2"); lfBox.hidden = true;
  lfBox.appendChild(el("span", "clab", "Landing flaps"));
  lfBox.appendChild(seg([[30, "30"], [25, "25"], [20, "20"]], lf, function(v){ lf = v; calc(); }));
  b.appendChild(lfBox);
  b.appendChild(field("Weight (k lb)", wIn));
  var tapRow = el("div", "taprow");
  var wChip = tapChip(wIn, "", function(){
    var w = lastD && lastD.fms && lastD.fms.weights, p = w && w[mode === "landing" ? "LW" : "TOW"];
    return p && p.planned ? kStr(p.planned) : null;
  }, function(){ calc(); });
  tapRow.appendChild(wChip.btn); tapRow.appendChild(wChip.tag); b.appendChild(tapRow);
  function paintChip(){
    var w = lastD && lastD.fms && lastD.fms.weights, p = w && w[mode === "landing" ? "LW" : "TOW"];
    tapRow.hidden = !(p && p.planned);
    wChip.btn.textContent = p && p.planned ? "OFP " + (mode === "landing" ? "LW " : "TOW ") + kStr(p.planned) : "";
  }
  var cb = el("label", "ccheck"); var cbi = document.createElement("input"); cbi.type = "checkbox";
  cb.appendChild(cbi); cb.appendChild(el("span", null, "Show flaps 1 bug"));
  b.appendChild(cb);
  var out = el("div", "cout"); b.appendChild(out);
  var src = el("div", "hint"); b.appendChild(src);
  function calc(){
    var t = curType(), w = num(wIn.value);
    out.textContent = "";
    var wsrc = wChip.get() === "OFP" ? " (OFP " + (mode === "landing" ? "LW" : "TOW") + ")" : (w !== null ? " (typed)" : "");
    R.sub(t + ", " + (mode === "landing" ? "Landing, flaps " + lf : "Takeoff") + (w !== null ? ", " + w.toFixed(1) + wsrc : ""));
    R.bar(null);
    src.textContent = (FC.VREF[t] ? "VREF: FM " + FC.VREF[t].sec + ". " : "") + "Flap maneuvering speeds: FM 3.150.5. Whole knots. " + DISC;
    if(w === null){ out.appendChild(el("div", "hint", "Enter weight.")); return; }
    var r = FC.bugs(t, mode, w, { landingFlaps: lf });
    if(!r.ok){ out.appendChild(el("div", "msg", r.error === "range" ? "Weight is outside the FM VREF table for the " + typeName(t) + "." : "Enter a weight.")); return; }
    var bp = [];
    r.rows.forEach(function(x){
      if(x.key === "f1" && !show1) return;
      bp.push(x);
      var d = el("div", "brow" + (x.base ? " base" : ""));
      var l = el("span", "bl"); l.appendChild(el("span", "bn", x.label)); l.appendChild(el("span", "bf", x.formula));
      d.appendChild(l); d.appendChild(el("span", "bv", String(x.kt)));
      d.classList.add("sp-" + x.key);
      out.appendChild(d);
    });
    var v = bp[0], rest = bp.slice(1).map(function(x){ return [(x.key === "cms" ? "CMS" : x.key === "f5" ? "F5" : "F1") + " " + x.kt, "sv sv-" + x.key, " \u00B7 "]; });
    rest.forEach(function(x, i){ if(i === 0) x[2] = " "; });
    R.bar([["VREF " + v.kt, "sv sv-vref30"]], rest);
  }
  wIn.addEventListener("input", calc);
  cbi.addEventListener("change", function(){ show1 = cbi.checked; calc(); });
  window.addEventListener("navlogloaded", function(){ wChip.set(""); paintChip(); calc(); });
  paintChip();
  listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; wChip.set(""); calc(); });
  R = row("Bug speeds", "", b);
  calc();
})();

// ───────── Time remaining (existing card) ─────────
(function(){
  var c = FP.calcCards.time; if(!c) return;
  var ch = c.querySelector(".ch"); if(ch) ch.hidden = true;
  var R = row("Time remaining", "Planned landing minus current UTC", c);
  var ins = c.querySelectorAll("input"), land = ins[0], cur = ins[1];
  var liveBtn = Array.prototype.filter.call(c.querySelectorAll("button"), function(b){ return /UTC|live/i.test(b.textContent); })[0];
  var tv = c.querySelector(".tv");
  var row2 = c.querySelector(".row2");
  var tapRow = el("div", "taprow");
  var chip = tapChip(land, "", function(){ var h = lastD && lastD.h; return h && /^\d{4}$/.test(h.onZ || "") ? h.onZ : null; }, function(){ paint(); });
  tapRow.appendChild(chip.btn); tapRow.appendChild(chip.tag);
  row2.parentNode.insertBefore(tapRow, row2);
  function paintChip(){
    var h = lastD && lastD.h, ok = h && /^\d{4}$/.test(h.onZ || "");
    tapRow.hidden = !ok; chip.btn.textContent = ok ? "OFP ON " + h.onZ + "Z" : "";
  }
  function paint(){
    var v = tv ? tv.textContent.trim() : "", live = liveBtn && /stop/i.test(liveBtn.textContent);
    var good = v && !/^-+$/.test(v) && /\d/.test(v);
    var ls = chip.get() === "OFP" ? "ON OFP" : land.value.trim() ? "ON typed" : "";
    var cs = live ? "clock, live" : cur.value.trim() ? "now " + cur.value.trim() + "Z, typed" : "";
    R.bar(good ? v : null, [ls, cs].filter(Boolean).join(" \u00B7 "));
  }
  if(tv) new MutationObserver(paint).observe(tv, { childList: true, characterData: true, subtree: true });
  [land, cur].forEach(function(i){ i.addEventListener("input", paint); });
  if(liveBtn) liveBtn.addEventListener("click", function(){ setTimeout(paint, 0); });
  window.addEventListener("navlogloaded", function(){ chip.set(""); paintChip(); paint(); });
  FP.resetters.push(function(){ chip.set(""); setTimeout(paint, 0); });
  paintChip(); paint();
})();

// ───────── Engine out driftdown ─────────
(function(){
  var b = body(), R, isaOfp = false;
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
    var es = typed.s || tbl.s, ea = typed.a || tbl.a;
    R.sub(blank ? "ISA 0 assumed" : isaOfp ? "ISA from OFP" : "ISA typed");
    R.bar(es && ea ? es + " / " + Number(ea).toLocaleString("en-US") : null,
      (typed.s || typed.a ? (typed.s && typed.a ? "speed, alt typed" : typed.s ? "speed typed" : "alt typed") : w !== null ? "typed weight" : ""));
  }
  wIn.addEventListener("input", calc); isaIn.addEventListener("input", function(){ isaOfp = false; calc(); });
  window.addEventListener("navlogloaded", function(ev){
    try{
      var d = ev.detail && ev.detail.fms && ev.detail.fms.isaDev, v = d ? FC.isaFromOfp(d) : null;
      if(v != null){ isaIn.value = (v > 0 ? "+" : "") + v; isaOfp = true; calc(); }
    }catch(e){}
  });
  listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; isaIn.value = ""; typed.s = typed.a = ""; lsDel(EO2_KEY); calc(); });
  R = row("Engine out driftdown", "Speed and level-off altitude", b, true);
  calc();
})();

// ───────── Holding speed (quick rule) ─────────
(function(){
  var b = body(), R;
  var wIn = numIn();
  b.appendChild(field("Weight (k lb)", wIn));
  var out = el("div", "cout"); b.appendChild(out);
  b.appendChild(note("Use when the FMC shows no holding speed. VREF 30 + 100 above FL250: FM 3.140.4. VREF 30 + 80 at or below FL250: Boeing FCTM 4.25 (not United-specific). Max holding speeds are on Preflight > Differences. " + DISC));
  function calc(){
    var t = curType(), w = num(wIn.value);
    out.textContent = ""; R.bar(null);
    if(w === null){ out.appendChild(el("div", "hint", "Enter weight.")); return; }
    var r = FC.holdQuick(t, w);
    if(!r.ok){ out.appendChild(el("div", "msg", r.error === "range" ? "Weight is outside the FM VREF table for the " + typeName(t) + "." : "Enter a weight.")); return; }
    [["VREF 30", "base", r.vref30, true], ["Above FL250", "VREF 30 + 100", r.aboveFl250], ["FL250 and below", "VREF 30 + 80", r.atOrBelowFl250]].forEach(function(x){
      var d = el("div", "brow" + (x[3] ? " base" : ""));
      var l = el("span", "bl"); l.appendChild(el("span", "bn", x[0])); l.appendChild(el("span", "bf", x[1]));
      d.appendChild(l); d.appendChild(el("span", "bv", String(x[2]))); out.appendChild(d);
    });
    R.bar([["FL250+ " + r.aboveFl250]], [["below " + r.atOrBelowFl250]]);
  }
  wIn.addEventListener("input", calc); listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; calc(); });
  R = row("Holding speed", "Quick rule when the FMC has none", b);
  calc();
})();

// ───────── Bingo fuel (existing card) ─────────
(function(){
  var c = FP.calcCards.bingo; if(!c) return;
  var ch = c.querySelector(".ch"); if(ch) ch.hidden = true;
  var R = row("Bingo fuel", "FOB, destination, alternate, reserve", c, true);
  var ins = c.querySelectorAll("input"), fob = ins[0], dst = ins[1], alt = ins[2], rsv = ins[3];
  var tv = c.querySelector(".tv");
  var wrap = document.createElement("div"); wrap.className = "bgtap";
  c.querySelector(".bfx").parentNode.insertBefore(wrap, c.querySelector(".bfx"));
  var tags = { alt: { get: function(){ return ""; } }, min: { get: function(){ return ""; } } };
  var chipsAll = [];
  function ofpRows(lad){
    var o = { dest: null, alt: null, remf: null };
    if(!lad || !lad.length) return o;
    o.dest = (lad[0].label || "").split("/")[0];
    for(var i = 1; i < lad.length; i++){ if(/^[A-Z]{4}\//.test(lad[i].label || "")){ o.alt = lad[i]; break; } }
    for(var j = 0; j < lad.length; j++){ if(lad[j].label === "REMF"){ o.remf = lad[j]; break; } }
    return o;
  }
  var tagAlt = el("span", "ctag"), tagMin = el("span", "ctag");
  function setTag(node, v){ node.className = "ctag" + (v === "OFP" ? " ofp" : v === "typed" ? " typed" : ""); node.textContent = v; node.dataset.v = v; }
  var flag = false;
  function fill(input, tagNode, val){ flag = true; input.value = val; input.dispatchEvent(new Event("input", { bubbles: true })); flag = false; setTag(tagNode, "OFP"); paint(); }
  alt.addEventListener("input", function(){ if(!flag) setTag(tagAlt, alt.value.trim() ? "typed" : ""); paint(); });
  rsv.addEventListener("input", function(){ if(!flag) setTag(tagMin, rsv.value.trim() ? "typed" : ""); paint(); });
  fob.addEventListener("input", paint); dst.addEventListener("input", paint);
  function build(){
    wrap.textContent = "";
    var groups = [];
    var main = ofpRows(lastD && lastD.ladder);
    var inter = lastD && lastD.redispatch ? ofpRows(lastD.ladderIntermediate) : null;
    if(main.alt || main.remf) groups.push([inter ? "Intended destination " + main.dest : "From OFP", main]);
    if(inter && (inter.alt || inter.remf)) groups.push(["Intermediate " + inter.dest, inter]);
    groups.forEach(function(g){
      var d = g[1], box = el("div", "bggrp");
      box.appendChild(el("span", "clab", g[0]));
      var rowc = el("div", "taprow");
      if(d.alt && d.alt.fuel){
        var b1 = el("button", "cchip ctap", "OFP ALTN " + d.alt.label.split("/")[0] + " " + kStr(d.alt.fuel)); b1.type = "button";
        b1.addEventListener("click", function(){ fill(alt, tagAlt, kStr(d.alt.fuel)); });
        rowc.appendChild(b1);
      }
      if(d.remf && d.remf.fuel){
        var b2 = el("button", "cchip ctap", "OFP REMF " + d.dest + " " + kStr(d.remf.fuel)); b2.type = "button";
        b2.addEventListener("click", function(){ fill(rsv, tagMin, kStr(d.remf.fuel)); });
        rowc.appendChild(b2);
      }
      box.appendChild(rowc); wrap.appendChild(box);
    });
    var st = el("div", "taprow"); st.appendChild(el("span", "clab", "Alt")); st.appendChild(tagAlt); st.appendChild(el("span", "clab", "Rsv")); st.appendChild(tagMin);
    if(groups.length) wrap.appendChild(st);
    wrap.hidden = !groups.length;
  }
  function paint(){
    var v = tv ? tv.textContent.trim() : "", good = /\d/.test(v) && v.indexOf("--") < 0;
    var o = [], t = [];
    [["FOB", fob, null], ["Dest", dst, null], ["Alt", alt, tagAlt], ["Rsv", rsv, tagMin]].forEach(function(x){
      if(!x[1].value.trim()) return;
      ((x[2] && x[2].dataset.v === "OFP") ? o : t).push(x[0]);
    });
    var parts = [];
    if(o.length) parts.push(o.join(", ") + " OFP");
    if(t.length) parts.push(t.join(", ") + " typed");
    R.bar(good ? v : null, parts.join(" \u00B7 "));
  }
  if(tv) new MutationObserver(paint).observe(tv, { childList: true, characterData: true, subtree: true });
  window.addEventListener("navlogloaded", function(){ setTag(tagAlt, ""); setTag(tagMin, ""); build(); paint(); });
  var prev = window.ofpApplyBingo;
  window.ofpApplyBingo = function(){ if(prev) prev.apply(this, arguments); setTag(tagAlt, ""); setTag(tagMin, ""); paint(); };
  FP.resetters.push(function(){ setTag(tagAlt, ""); setTag(tagMin, ""); setTimeout(paint, 0); });
  build(); paint();
})();

paintAp();
})();
