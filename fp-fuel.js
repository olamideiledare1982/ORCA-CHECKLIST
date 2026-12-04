/* Flight Plan app, part: fuel. Loaded by index.html in order; shares helpers through window.FP. */
(function(){
"use strict";
var FP = window.FP;
var mkCard = FP.mkCard, lsJSON = FP.lsJSON, LADDER_KEY = FP.LADDER_KEY, el = FP.el, inp = FP.inp, addStale = FP.addStale, resetters = FP.resetters, lsDel = FP.lsDel, lsSet = FP.lsSet, setEdited = FP.setEdited, refreshStale = FP.refreshStale, viewFuel = FP.viewFuel, BINGO_KEY = FP.BINGO_KEY, field = FP.field, tile = FP.tile, lsGet = FP.lsGet;
  // ═══════════ FUEL: LADDER + BINGO ═══════════
  function kNum(x){
    x = String(x).trim().replace(",", ".");
    return /^(\d+(\.\d*)?|\.\d+)$/.test(x) ? parseFloat(x) : null;
  }

  // Ladder values are shared so Bingo can default to the ladder ALT and REMF.
  var ladderRef = { v: ["", "", "", "", ""], on: [] };

  // Fuel ladder: a copy of the OFP fuel block (label, time, fuel in k lb). Filled from the OFP on load; every field stays editable.
  (function(){
    var C = mkCard("Fuel Ladder");
    var DEF = ["INTENDED DEST", "FAR", "ACF90", "ALTN", "ADD", "CF", "UNSBL", "MIN T/O", "EXTRA", "CAPT", "PLAN T/O", "TAXI", "PLAN GATE", "REMF"];
    var KEYROW = /^(MIN T\/O|PLAN T\/O|PLAN GATE|REMF)$/;
    var rows = DEF.map(function(l){ return { l: l, t: "", f: "" }; }), t = 0;
    (function load(){
      var o = lsJSON(LADDER_KEY);
      if(o && typeof o === "object" && Array.isArray(o.rows) && o.rows.length){
        rows = o.rows.map(function(r){ return { l: String(r.l || ""), t: String(r.t || ""), f: String(r.f || "") }; });
        if(typeof o.t === "number") t = o.t;
      }
    })();
    var ladder = el("div", "ladder");
    ladder.style.gap = "6px";
    var head = el("div", "rung");
    head.style.cssText = "grid-template-columns:1fr 84px 84px;gap:8px";
    head.appendChild(el("span", "hint", ""));
    var h1 = el("span", "hint", "TIME"), h2 = el("span", "hint", "FUEL");
    h1.style.textAlign = h2.style.textAlign = "center";
    head.appendChild(h1); head.appendChild(h2); ladder.appendChild(head);
    var body = el("div"); body.style.cssText = "display:flex;flex-direction:column;gap:6px";
    ladder.appendChild(body);
    C.body.appendChild(ladder);
    var edited = el("div", "edited"); C.body.appendChild(edited);
    var clr = el("button", "dbtn", "Clear ladder"); C.body.appendChild(clr);
    C.body.appendChild(el("div", "hint", "Copied from the OFP when it loads. Fuel in thousands of pounds. Check against the paper. The OFP governs."));
    addStale(C.warn, function(){ return t; }, "fuel ladder entries");
    resetters.push(function(){ clr.click(); });

    function draw(){
      body.innerHTML = "";
      rows.forEach(function(r, i){
        var row = el("div", "rung");
        row.style.cssText = "grid-template-columns:1fr 84px 84px;gap:8px";
        var lab = el("span", "rl", r.l || "---");
        if(!KEYROW.test(r.l)) lab.style.color = "var(--dim)";
        lab.style.overflowWrap = "anywhere";
        row.appendChild(lab);
        var ft = inp({ placeholder: "--:--", "aria-label": r.l + " time" });
        var ff = inp({ inputmode: "decimal", placeholder: "---", "aria-label": r.l + " fuel, k lb" });
        ft.value = r.t; ff.value = r.f;
        ft.style.textAlign = ff.style.textAlign = "center";
        ft.addEventListener("input", function(){ r.t = ft.value; persist(); });
        ff.addEventListener("input", function(){ r.f = ff.value; persist(); });
        row.appendChild(ft); row.appendChild(ff); body.appendChild(row);
      });
    }
    function persist(){
      var empty = rows.every(function(r){ return !r.t.trim() && !r.f.trim(); });
      var isDef = rows.length === DEF.length && rows.every(function(r, i){ return r.l === DEF[i]; });
      if(empty && isDef){ lsDel(LADDER_KEY); t = 0; }
      else{ t = Date.now(); lsSet(LADDER_KEY, JSON.stringify({ rows: rows, t: t })); }
      setEdited(edited, t); refreshStale(); ladderRef.on.forEach(function(fn){ fn(); });
    }
    clr.addEventListener("click", function(){
      rows = DEF.map(function(l){ return { l: l, t: "", f: "" }; });
      draw(); lsDel(LADDER_KEY); t = 0; setEdited(edited, 0); refreshStale(); ladderRef.on.forEach(function(fn){ fn(); });
    });
    // OFP load: copy every ladder row (label, time, fuel) as printed, leaving out the cost-index rows.
    window.ofpApplyLadder = function(lad){
      var src = (lad || []).filter(function(r){ return !/^CI (120|0)$|^PER 1K$/.test(r.label); });
      if(!src.length) return;
      rows = src.map(function(r){
        return { l: String(r.label), t: String(r.time || ""), f: r.fuel == null ? "" : (r.fuel / 1000).toFixed(1) };
      });
      draw(); persist();
    };
    draw(); setEdited(edited, t);
    viewFuel.appendChild(C.wrap);
  })();

  // Bingo fuel calculator.
  // FOM 4.40.15: Bingo = (FOB - predicted fuel at destination) + fuel to ALT + REMF (not less than FAR 00:45)
  (function(){
    var C = mkCard("Bingo Fuel");
    var KEYS = ["fob", "dst", "alt", "min"];
    var LABELS = ["FOB", "Dest", "Alt", "Rsv"];
    var d = { fob: "", dst: "", alt: "", min: "" }, t = 0;
    (function load(){
      var o = lsJSON(BINGO_KEY);
      if(o && typeof o === "object"){
        KEYS.forEach(function(k){ if(o[k] != null) d[k] = String(o[k]); });
        if(typeof o.t === "number") t = o.t;
      }
    })();
    var ins = {};
    // Formula row: ( ( FOB - Dest ) + Alt + Rsv )
    var grid = el("div", "bfx");
    grid.style.cssText = "display:flex;flex-wrap:nowrap;align-items:flex-end;justify-content:center;gap:3px";
    function sym(txt, big){
      var s = el("span", null, txt);
      s.style.cssText = "font-size:" + (big ? 26 : 20) + "px;line-height:1;padding-bottom:10px;color:var(--dim);flex:none";
      grid.appendChild(s);
    }
    function cell(i){
      var k = KEYS[i];
      var f = inp({ inputmode: "decimal", placeholder: "---" });
      f.value = d[k]; ins[k] = f;
      var w = field(LABELS[i], f);
      w.style.cssText = "flex:1 1 0;min-width:0;max-width:72px;text-align:center";
      f.style.cssText += ";text-align:center;width:100%;min-width:0;padding-left:2px;padding-right:2px";
      grid.appendChild(w);
    }
    sym("(", 1); sym("(", 1); cell(0); sym("\u2212"); cell(1); sym(")", 1); sym("+"); cell(2); sym("+"); cell(3); sym(")", 1);
    C.body.appendChild(grid);
    var out = tile("neg", "= Bingo fuel");
    C.body.appendChild(out);
    C.body.appendChild(el("div", "hint", "Dest = predicted fuel at destination (FMC/HOWGOZIT/OFP). Alt = ALTN line of the OFP fuel ladder. Rsv = REMF, not less than FAR 00:45 (international: FAR 30 \u00d7 1.5). All in k lb, typed by you."));
    var edited = el("div", "edited"); C.body.appendChild(edited);
    var clr = el("button", "dbtn", "Clear bingo"); C.body.appendChild(clr);
    addStale(C.warn, function(){ return t; }, "bingo fuel entries");
    resetters.push(function(){ clr.click(); });

    function eff(k){ return kNum(d[k]); }
    function show(){
      out.v.className = "tv neg";
      var n = ["fob", "dst", "alt", "min"].map(eff);
      if(n.some(function(x){ return x === null; })){ out.v.textContent = "--"; return; }
      var b = Math.round(((n[0] - n[1]) + n[2] + n[3]) * 10) / 10;
      out.v.textContent = b.toFixed(1) + "k lb";
    }
    ladderRef.on.push(show);
    function persist(){
      if(KEYS.every(function(k){ return !d[k].trim(); })){ lsDel(BINGO_KEY); t = 0; }
      else{
        t = Date.now();
        lsSet(BINGO_KEY, JSON.stringify({ fob: d.fob, dst: d.dst, alt: d.alt, min: d.min, t: t }));
      }
      setEdited(edited, t); refreshStale();
    }
    KEYS.forEach(function(k){
      ins[k].addEventListener("input", function(){ d[k] = ins[k].value; show(); persist(); });
    });
    clr.addEventListener("click", function(){
      KEYS.forEach(function(k){ d[k] = ""; ins[k].value = ""; });
      show(); lsDel(BINGO_KEY); t = 0; setEdited(edited, 0); refreshStale();
    });
    window.ofpApplyBingo = function(dst){
      d.fob = ""; ins.fob.value = ""; d.alt = ""; ins.alt.value = ""; d.min = ""; ins.min.value = "";
      d.dst = dst || ""; ins.dst.value = d.dst;
      show(); persist();
    };
    show(); setEdited(edited, t);
    viewFuel.appendChild(C.wrap);
  })();

  // Fuel page: buttons switch between the fuel ladder and the Bingo calculator.
  (function(){
    var wraps = [].slice.call(viewFuel.children).filter(function(n){ return n.classList.contains("wrap"); });
    if(wraps.length < 2) return;
    var PG_KEY = "orca_fuelpg", pg = lsGet(PG_KEY) === "bingo" ? 1 : 0;
    var seg = el("div", "preseg full");
    var bL = el("button", "btn big", "Fuel Ladder"), bB = el("button", "btn big", "Bingo");
    seg.appendChild(bL); seg.appendChild(bB);
    viewFuel.insertBefore(seg, wraps[0]);
    function draw(){
      wraps[0].hidden = pg !== 0; wraps[1].hidden = pg !== 1;
      bL.setAttribute("aria-pressed", pg === 0 ? "true" : "false"); bB.setAttribute("aria-pressed", pg === 1 ? "true" : "false");
    }
    bL.addEventListener("click", function(){ pg = 0; lsSet(PG_KEY, "ladder"); draw(); });
    bB.addEventListener("click", function(){ pg = 1; lsSet(PG_KEY, "bingo"); draw(); });
    draw();
  })();

})();
