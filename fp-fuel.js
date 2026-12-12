/* Flight Plan app, part: fuel. Loaded by index.html in order; shares helpers through window.FP. */
(function(){
"use strict";
var FP = window.FP;
var mkCard = FP.mkCard, lsJSON = FP.lsJSON, LADDER_KEY = FP.LADDER_KEY, el = FP.el, inp = FP.inp, addStale = FP.addStale, resetters = FP.resetters, lsDel = FP.lsDel, lsSet = FP.lsSet, setEdited = FP.setEdited, refreshStale = FP.refreshStale, viewFuel = FP.viewFuel, BINGO_KEY = FP.BINGO_KEY, field = FP.field, tile = FP.tile, lsGet = FP.lsGet;
  // ═══════════ FUEL LADDER (page) + BINGO (drawn on the Inflight page) ═══════════
  function kNum(x){
    x = String(x).trim().replace(",", ".");
    return /^(\d+(\.\d*)?|\.\d+)$/.test(x) ? parseFloat(x) : null;
  }

  // Ladder values are shared so Bingo can default to the ladder ALT and REMF.
  var ladderRef = { v: ["", "", "", "", ""], on: [] };

  // Fuel ladder: read-only copy of the OFP fuel block, drawn by the Nav Log module (same table as the Preflight fuel card).
  (function(){
    var C = mkCard(null);
    var host = el("div"); host.id = "ladderHost";
    C.card.style.cssText = "background:none;border:0";
    C.body.style.padding = "0";
    C.body.appendChild(host);
    // Not shown on the Calc tab (same table as the Preflight fuel card); host kept so the Nav Log module can still draw into it.
    window.mountFuelLadder = function(){ try{ if(window.NavLog && window.NavLog.mountLadder) window.NavLog.mountLadder(host); }catch(e){} };
    window.mountFuelLadder();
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
    // Bingo lives on the Inflight page, after Time Remaining and the FMC EO card (before HF).
    FP.calcCards.bingo = C.wrap;
  })();

})();
