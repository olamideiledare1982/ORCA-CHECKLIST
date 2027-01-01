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
var grid = el("div", "tgrid"), panel = el("div", "tpanel"), panelHead = el("div", "tph"), panelTitle = el("h2", "tpt", ""), panelX = el("button", "tpx", "\u00D7");
panelX.type = "button"; panelX.setAttribute("aria-label", "Close");
panelHead.appendChild(panelTitle); panelHead.appendChild(panelX); panel.appendChild(panelHead); panel.hidden = true;
var openRow = null;
panelX.addEventListener("click", function(){ if(openRow) openRow.close(); });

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
var listeners = [], lastD = null, apTag, apBtn, apBtns = [];
(function(){
  var w = el("div", "capw"), bw = el("div", "capb");
  w.appendChild(el("span", "clab", "Airplane"));
  FC.TYPES.forEach(function(t){
    var b = el("button", "capbtn", t); b.type = "button"; b.dataset.t = t;
    b.addEventListener("click", function(){
      var o = lsJSON(AOA_KEY) || {}; o.ap = t; lsSet(AOA_KEY, JSON.stringify(o));
      window.dispatchEvent(new Event("apsync"));
    });
    bw.appendChild(b); apBtns.push(b);
  });
  w.appendChild(bw);
  var w2 = el("div", "capt");
  apTag = el("span", "ctag"); apBtn = el("button", "ctapb", ""); apBtn.type = "button"; apBtn.hidden = true;
  apBtn.addEventListener("click", function(){
    var o = lsJSON(AOA_KEY) || {}; if(!o.of) return; o.ap = o.of; lsSet(AOA_KEY, JSON.stringify(o));
    window.dispatchEvent(new Event("apsync"));
  });
  w2.appendChild(apTag); w2.appendChild(apBtn);
  list.appendChild(w); list.appendChild(w2); list.appendChild(grid); list.appendChild(panel);
})();
function paintAp(){
  var t = curType(), o = lsJSON(AOA_KEY) || {};
  apBtns.forEach(function(b){ b.setAttribute("aria-pressed", b.dataset.t === t ? "true" : "false"); });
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

// Result tile + shared input panel. Tapping a tile opens its calculator in the panel below the grid (one at a time).
function row(title, sub, content, red, wide){
  var h = el("button", "ctile" + (red ? " red" : "") + (wide ? " wide" : "")); h.type = "button"; h.setAttribute("aria-expanded", "false");
  h.appendChild(el("span", "tt", title));
  var r1 = el("span", "big mute", "--"), r2 = el("span", "sm"), sp = el("span", "sp");
  if(wide){ h.appendChild(sp); } else { h.appendChild(r1); }
  h.appendChild(r2);
  content.hidden = true; panel.appendChild(content);
  grid.appendChild(h);
  var me = { close: function(){
    content.hidden = true; panel.hidden = true; h.setAttribute("aria-expanded", "false"); openRow = null;
  } };
  h.addEventListener("click", function(){
    if(openRow === me){ me.close(); return; }
    if(openRow) openRow.close();
    openRow = me; content.hidden = false; panel.hidden = false; panelTitle.textContent = title;
    h.setAttribute("aria-expanded", "true");
    try{ panel.scrollIntoView({ block: "nearest", behavior: "smooth" }); }catch(e){}
  });
  function put(node, v){
    node.textContent = "";
    if(v == null || v === "") return;
    if(typeof v === "string"){ node.textContent = v; return; }
    v.forEach(function(x, i){ if(i) node.appendChild(document.createTextNode(" \u00B7 ")); node.appendChild(el("span", x[1] || null, x[0])); });
  }
  return {
    sub: function(v){ if(wide) r2.textContent = v; },
    spd: function(list){
      sp.textContent = "";
      if(!list){ sp.appendChild(el("span", "big mute", "--")); return; }
      list.forEach(function(x){ var c = el("span", "spc"); c.appendChild(el("small", null, x[0])); c.appendChild(el("b", "sv sv-" + x[2], String(x[1]))); sp.appendChild(c); });
    },
    tile: h, sp: sp, sm: r2,
    bar: function(main, small){
      if(wide) return;
      var empty = main == null || main === "";
      r1.className = "big" + (empty ? " mute" : ""); put(r1, empty ? "--" : main); put(r2, small);
    }
  };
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
    R.spd(null);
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
    R.spd(bp.map(function(x){ return [x.key === "vref30" ? "VREF" : x.key === "cms" ? "CMS" : x.key === "f5" ? "F5" : "F1", x.kt, x.key]; }));
  }
  wIn.addEventListener("input", calc);
  cbi.addEventListener("change", function(){ show1 = cbi.checked; calc(); });
  window.addEventListener("navlogloaded", function(){ wChip.set(""); paintChip(); calc(); });
  paintChip();
  listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; wChip.set(""); calc(); });
  R = row("Bug speeds", "", b, false, true);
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

// ───────── Holding speed (quick rule) ─────────
(function(){
  var b = body(), R;
  var wIn = numIn();
  b.appendChild(field("Weight (k lb)", wIn));
  var out = el("div", "cout"); b.appendChild(out);
  b.appendChild(note("Use when the FMC shows no holding speed. VREF 30 + 100 above FL250: FM 3.140.4. VREF 30 + 80 at or below FL250: Boeing FCTM 4.25 (not United-specific). Max holding speeds are on Preflight > Differences. " + DISC));
  function calc(){
    var t = curType(), w = num(wIn.value);
    out.textContent = ""; R.bar(null, "FL250+ \u00B7 below");
    if(w === null){ out.appendChild(el("div", "hint", "Enter weight.")); return; }
    var r = FC.holdQuick(t, w);
    if(!r.ok){ out.appendChild(el("div", "msg", r.error === "range" ? "Weight is outside the FM VREF table for the " + typeName(t) + "." : "Enter a weight.")); return; }
    [["VREF 30", "base", r.vref30, true], ["Above FL250", "VREF 30 + 100", r.aboveFl250], ["FL250 and below", "VREF 30 + 80", r.atOrBelowFl250]].forEach(function(x){
      var d = el("div", "brow" + (x[3] ? " base" : ""));
      var l = el("span", "bl"); l.appendChild(el("span", "bn", x[0])); l.appendChild(el("span", "bf", x[1]));
      d.appendChild(l); d.appendChild(el("span", "bv", String(x[2]))); out.appendChild(d);
    });
    R.bar(String(r.aboveFl250), "FL250+ \u00B7 below " + r.atOrBelowFl250);
  }
  wIn.addEventListener("input", calc); listeners.push(calc);
  resetters.push(function(){ wIn.value = ""; calc(); });
  R = row("Holding speed", "Quick rule when the FMC has none", b);
  calc();
})();

// ───────── Engine out driftdown ─────────
(function(){
  var b = body(), R, isaOfp = false;
  var wIn = numIn(), isaIn = inp({ inputmode: "text", "data-kp": "neg", placeholder: "---" });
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
  R = row("Engine out", "Speed and level-off altitude", b, true);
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


// ───────── RCL window (North Atlantic) ─────────
// WOM NAT.30.13 to NAT.30.19 (17 APR 26): when to send the RCL, counted back from the ETO at the oceanic entry point (OEP).
(function(){
  var RK = "orca_rcl";
  var AUTH = [
    { k: "gander", n: "Gander", s: "90\u201360", max: 90, min: 60, rule: "OEP: the last named waypoint before the first lat-long waypoint in the Gander OCA or GOTA. Only the first oceanic area gets an RCL." },
    { k: "shanwick", n: "Shanwick", s: "90\u201330", max: 90, min: 30, rule: "OEP: the waypoint on the FIR boundary (or, crossing an OTA, on the OTA\u2013Shanwick boundary). 30 min or less from wheels-up to the OEP: send before takeoff. Only the first oceanic area gets an RCL." },
    { k: "santamaria", n: "Santa Maria", s: "\u2265 40", max: null, min: 40, rule: "OEP: the waypoint on the FIR boundary. Only the first oceanic area gets an RCL." },
    { k: "bodo", n: "Bod\u00F8", s: "\u2265 20", max: null, min: 20, rule: "OEP: the waypoint on the FIR boundary. Only the first oceanic area gets an RCL." },
    { k: "reykjavik", n: "Reykjavik", s: "no RCL", none: true, rule: "Reykjavik OCA has no RCL requirement. Give your desired Mach and level by CPDLC or voice." },
    { k: "nyeast", n: "NY East", s: "no RCL", none: true, rule: "New York OCA East has no RCL requirement. Be ready to give your desired Mach and level to the domestic controller." }
  ];
  function byK(k){ return AUTH.filter(function(a){ return a.k === k; })[0] || null; }
  function hhmm(m){ m = ((Math.round(m) % 1440) + 1440) % 1440; return FP.pad2(Math.floor(m / 60)) + FP.pad2(m % 60); }
  function parseT(s){ s = String(s || "").replace(/\D/g, ""); if(s.length !== 4) return null; var h = +s.slice(0, 2), m = +s.slice(2); return h < 24 && m < 60 ? h * 60 + m : null; }
  function nowMin(){ var d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
  // Pure window maths (also used by the tests). eta and now are minutes after 0000Z.
  function calc(a, eta, now){
    if(!a || a.none || eta == null) return null;
    var to = ((eta - now) % 1440 + 1440) % 1440; if(to > 720) to -= 1440;     // minutes until the OEP (negative = passed)
    var late = eta - a.min, early = a.max == null ? null : eta - a.max, st, mins;
    if(to < a.min){ st = "closed"; mins = a.min - to; }
    else if(a.max != null && to > a.max){ st = "wait"; mins = to - a.max; }
    else { st = "open"; mins = to - a.min; }
    return { state: st, mins: mins, early: early, late: late, toOEP: to };
  }
  window.orcaRclCalc = function(k, etaZ, nowMinutes){ return calc(byK(k), parseT(etaZ), nowMinutes == null ? nowMin() : nowMinutes); };
  var S = lsJSON(RK) || {};
  function save(){ lsSet(RK, JSON.stringify(S)); }
  var b = body();
  var chips = el("div", "rclch"), chipB = {};
  AUTH.forEach(function(a){
    var x = el("button", "rclc" + (a.none ? " na" : "")); x.type = "button"; x.dataset.k = a.k;
    x.appendChild(document.createTextNode(a.n)); x.appendChild(el("small", null, a.s));
    x.addEventListener("click", function(){ S.auth = a.k; if(S.mode === "fix"){ S.mode = ""; S.fix = ""; } save(); paint(); });
    chips.appendChild(x); chipB[a.k] = x;
  });
  b.appendChild(chips);
  var rule = el("div", "rclrule"); b.appendChild(rule);
  b.appendChild(el("div", "clab rclh", "ETA AT OEP (Z)"));
  var tIn = inp({ inputmode: "none", placeholder: "----", maxlength: "4" });
  tIn.setAttribute("data-kp", "int"); tIn.setAttribute("data-kpmax", "4"); tIn.readOnly = true; tIn.classList.add("rclt");
  var trow = el("div", "rclrow"); trow.appendChild(tIn); trow.appendChild(el("span", "ctag", "UTC")); b.appendChild(trow);
  var sug = el("div", "rclsug"), sugTx = el("span", "rclsugt"), sugB = el("span", "rclsugb");
  var useB = el("button", "rclbtn", "Use"), chgB = el("button", "rclbtn", "Change"); useB.type = chgB.type = "button";
  sugB.appendChild(useB); sugB.appendChild(chgB); sug.appendChild(sugTx); sug.appendChild(sugB); b.appendChild(sug);
  var res = el("div", "rclres"), rLab = el("small", null, "SEND RCL BETWEEN"), rBig = el("b", null, "--"), rSt = el("div", "rclst", "");
  res.appendChild(rLab); res.appendChild(rBig); res.appendChild(rSt); b.appendChild(res);
  var fields = el("div", "hint rclct"); b.appendChild(fields);
  b.appendChild(note("If no \u201CRCL RECEIVED\u201D arrives within 15 min of sending, use voice. Source: WOM NAT.30.13\u201319 (17 APR 26). The WOM governs."));
  var R = row("RCL window", "North Atlantic", b, false, true);
  try{ var tl = grid.querySelectorAll(".ctile"), eo = null; for(var q = 0; q < tl.length; q++) if(tl[q].firstChild && tl[q].firstChild.textContent === "Engine out") eo = tl[q]; if(eo) grid.insertBefore(R.tile, eo); }catch(e){}

  function fixList(){ try{ return window.NavLog && window.NavLog.rclFixes ? window.NavLog.rclFixes() : null; }catch(e){ return null; } }
  function fixFor(name){ var l = fixList() || []; for(var i = 0; i < l.length; i++) if(l[i].name === name) return l[i]; return null; }
  function suggest(k){ try{ return window.NavLog && window.NavLog.rclSuggest ? window.NavLog.rclSuggest(k) : null; }catch(e){ return null; } }
  // The ETO: typed, or the live ETA of the chosen fix (it follows your ATAs).
  function eta(a){
    if(!S.mode && !S.time && a && !a.none){ var sg0 = suggest(a.k); if(sg0) return { m: sg0.est, src: sg0.name, sugg: true }; return null; }
    if(S.mode === "fix" && S.fix){ var f = fixFor(S.fix); if(f) return { m: f.est, src: f.name }; }
    var t = parseT(S.time); return t == null ? null : { m: t, src: "" };
  }
  function auto(){ try{ return window.NavLog && window.NavLog.rclAuto ? window.NavLog.rclAuto() : null; }catch(e){ return null; } }
  function paint(){
    var au = auto(), sugg = !S.mode && !S.time;          // nothing confirmed yet: show the Nav Log's suggestion, clearly marked
    var a = byK(S.auth || (au && au.auth) || "gander") || AUTH[0];
    AUTH.forEach(function(x){ chipB[x.k].setAttribute("aria-pressed", x.k === a.k ? "true" : "false"); });
    rule.textContent = a.rule;
    var e = eta(a), sg = a.none ? null : suggest(a.k);
    tIn.value = e ? hhmm(e.m) : "";
    trow.hidden = res.hidden = fields.hidden = sug.hidden = !!a.none; rLab.parentNode.hidden = !!a.none;
    b.querySelector(".rclh").hidden = !!a.none;
    if(!a.none){
      if(sg){ sugTx.textContent = "Nav Log: "; var bb = el("b", null, sg.name); sugTx.appendChild(bb); sugTx.appendChild(document.createTextNode(" " + hhmm(sg.est) + "Z")); useB.hidden = !!(S.mode === "fix" && S.fix === sg.name); useB.textContent = sugg ? "Confirm" : "Use"; }
      else{ sugTx.textContent = (fixList() ? "No fix matches this rule." : "No OFP loaded.") + " Type the time."; useB.hidden = true; }
      chgB.hidden = !fixList();
    }
    var c = e ? calc(a, e.m, nowMin()) : null, txt = "", sub = "", cls = "rcl-off";
    if(a.none){ rBig.textContent = "No RCL"; rSt.textContent = ""; }
    else if(!c){ rBig.textContent = "--"; rSt.textContent = "Set the time at the entry point."; }
    else{
      var win = c.early == null ? "by " + hhmm(c.late) + "Z" : hhmm(c.early) + "\u2013" + hhmm(c.late) + "Z";
      rBig.textContent = win; txt = win;
      if(c.state === "wait"){ sub = "Opens in " + c.mins + " min \u00B7 now " + hhmm(nowMin()) + "Z"; cls = "rcl-wait"; }
      else if(c.state === "open"){ sub = "SEND NOW \u00B7 closes in " + c.mins + " min"; cls = "rcl-go"; }
      else{ sub = "Closed " + c.mins + " min ago \u00B7 use voice"; cls = "rcl-late"; }
      rSt.textContent = sub; rSt.className = "rclst " + cls;
    }
    tIn.classList.toggle("rclsg", !!(e && e.sugg));
    fields.textContent = e ? "Send: " + (e.src || "entry fix") + " \u00B7 ETO " + hhmm(e.m) + "Z \u00B7 Mach (ECON) \u00B7 flight level, MAX FL in remarks. Use lat-long like 53N015W if the fix has no name." : "";
    // the tile
    var tile = R.tile; tile.classList.remove("rcl-off", "rcl-wait", "rcl-go", "rcl-late"); tile.classList.add(a.none ? "rcl-off" : cls);
    tile.classList.toggle("rcl-sug", !!(e && e.sugg));
    R.sp.textContent = "";
    if(a.none){ R.sp.appendChild(el("span", "rclt1", a.n + " \u00B7 no RCL required")); R.sm.textContent = ""; }
    else if(!c){ R.sp.appendChild(el("span", "rclt1", a.n + " \u00B7 tap to set the OEP time")); R.sm.textContent = ""; }
    else{ R.sp.appendChild(el("span", "rclt1", (e.sugg ? "SUGGESTED \u00B7 " : "") + a.n + (e.src ? " \u00B7 " + e.src : "") + " " + hhmm(e.m) + "Z")); R.sp.appendChild(el("b", "rclt2", txt)); R.sm.textContent = (e.sugg ? "tap to confirm \u00B7 " : "") + (c.state === "wait" ? "opens in " + c.mins + " min" : c.state === "open" ? "SEND NOW \u00B7 closes in " + c.mins + " min" : "CLOSED \u00B7 use voice"); }
  }
  // Fix picker (bottom sheet)
  var ov = el("div", "rclov"); ov.hidden = true; document.body.appendChild(ov);
  function curAuth(){ var au = auto(); return byK(S.auth || (au && au.auth) || "gander") || AUTH[0]; }
  function openPick(){
    var a = curAuth(), l = (fixList() || []).slice(), sg = a.none ? null : suggest(a.k);
    var named = l.filter(function(f){ return !(sg && f.ev === sg.ev) && !f.ll; }), ordered = [];
    if(sg){
      ordered.push(sg);
      var bef = named.filter(function(f){ return f.ev < sg.ev; }).reverse(), aft = named.filter(function(f){ return f.ev > sg.ev; });
      if(bef[0]) bef[0].near = true; if(aft[0]) aft[0].near = true;
      bef.forEach(function(f){ ordered.push(f); }); aft.forEach(function(f){ ordered.push(f); });
    }else named.forEach(function(f){ ordered.push(f); });
    l.forEach(function(f){ if(f.ll) ordered.push(f); });
    // the short list: the best fix, the possible ones, and named fixes within an hour of it
    var close = function(f){ var d = Math.abs(f.est - sg.est); return Math.min(d, 1440 - d) <= 60; };
    var shortL = sg ? ordered.filter(function(f){ return f.ev === sg.ev || (!f.ll && (f.near || f.afterFir || close(f))); }) : null;
    if(shortL && shortL.length >= ordered.length) shortL = null;
    function draw(showAll){
      ov.textContent = "";
      var sh = el("div", "rclsheet"); sh.appendChild(el("h3", null, "Pick the entry fix")); sh.appendChild(el("p", null, "From the Nav Log. ETAs follow your ATAs."));
      var box = el("div", "rclfx"), list = showAll || !shortL ? ordered : shortL;
      list.forEach(function(f){
        var best = sg && f.ev === sg.ev, why = "";
        if(!best && !f.ll){ if(f.afterFir) why = "after the " + f.afterFir + " FIR line"; else if(f.near) why = "next to the rule fix"; }
        var bt = el("button", "rclf" + (best ? " pick" : why ? " poss" : "") + (f.ll ? " ll" : "")); bt.type = "button";
        var d = el("span", "rclfn"); d.appendChild(el("b", null, f.name)); d.appendChild(el("small", null, best ? "matches the WOM rule" : why ? "possible: " + why : f.ll ? "lat-long fix" : "named fix"));
        bt.appendChild(d);
        if(best) bt.appendChild(el("i", "rclfg", "BEST")); else if(why) bt.appendChild(el("i", "rclfg p", "POSSIBLE"));
        bt.appendChild(el("span", "rclfz", hhmm(f.est) + "Z"));
        bt.addEventListener("click", function(){ S.auth = a.k; S.mode = "fix"; S.fix = f.name; save(); ov.hidden = true; paint(); });
        box.appendChild(bt);
      });
      if(!list.length) box.appendChild(el("p", null, "No fixes in the Nav Log."));
      if(shortL && !showAll){
        var more = el("button", "rclbtn rclmore", "Show all " + ordered.length + " fixes"); more.type = "button";
        more.addEventListener("click", function(){ draw(true); }); box.appendChild(more);
      }
      sh.appendChild(box);
      var fin = el("div", "rclfin"), tb = el("button", "rclbtn", "Type a time instead"), cb = el("button", "rclbtn", "Cancel"); tb.type = cb.type = "button";
      tb.addEventListener("click", function(){ ov.hidden = true; S.auth = a.k; S.mode = "typed"; save(); tIn.focus(); tIn.click(); });
      cb.addEventListener("click", function(){ ov.hidden = true; });
      fin.appendChild(tb); fin.appendChild(cb); sh.appendChild(fin); ov.appendChild(sh); ov.hidden = false;
    }
    draw(false);
  }
  ov.addEventListener("click", function(e){ if(e.target === ov) ov.hidden = true; });
  chgB.addEventListener("click", openPick);
  useB.addEventListener("click", function(){ var au = auto(), k = S.auth || (au && au.auth) || "gander", sg = suggest(k); if(!sg) return; S.auth = k; S.mode = "fix"; S.fix = sg.name; save(); paint(); });
  // typing (custom keypad fires input events on the readonly box)
  tIn.addEventListener("input", function(){ S.auth = curAuth().k; S.mode = "typed"; S.fix = ""; S.time = tIn.value.replace(/\D/g, "").slice(0, 4); save(); if(S.time.length === 4) paint(); else { rBig.textContent = "--"; } });
  ["navlogloaded", "navlogparse", "apsync"].forEach(function(n){ window.addEventListener(n, function(){ setTimeout(paint, 50); }); });
  setInterval(function(){ if(!document.hidden) paint(); }, 20000);
  FP.resetters.push(function(){ S = {}; lsDel(RK); setTimeout(paint, 0); });
  paint();
})();

paintAp();
})();
