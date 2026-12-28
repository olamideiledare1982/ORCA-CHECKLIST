/* Flight Plan app, part: Now. The home view: where the flight is (preflight, climb, oceanic, descent), one big button for the
   next thing to do, and four shortcuts for that phase. The phase is worked out from the Nav Log (what you have passed, the FIR
   you are in, top of descent); tap the strip to force a phase, tap it again to go back to automatic. Reference aid only. */
(function(){
"use strict";
var KEY = "orca_now_phase";
var PH = [["pre", "PRE"], ["climb", "CLIMB"], ["oceanic", "OCEANIC"], ["descent", "DESCENT"]];
var NAMES = { pre: "Preflight", climb: "Climb / cruise", oceanic: "Oceanic", descent: "Descent" };
function lget(){ try{ return localStorage.getItem(KEY) || ""; }catch(e){ return ""; } }
function lset(v){ try{ if(v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); }catch(e){} }
function el(t, c, x){ var n = document.createElement(t); if(c) n.className = c; if(x != null) n.textContent = x; return n; }
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
function fk(n){ return n == null ? "---" : (Math.round(n / 100) / 10).toFixed(1); }

// ── moving around the app: the real buttons are clicked, so every view behaves exactly as when you open it yourself ──
function navRoot(){ var h = document.getElementById("view-nav"); return h && h.shadowRoot; }
function navTab(k){ var r = navRoot(); return r && r.querySelector('#tabs button[data-tab="' + k + '"]'); }
function goView(id){ var b = document.getElementById(id); if(b) b.click(); }
function goNavTab(k){ goView("nav-nav"); setTimeout(function(){ var b = navTab(k); if(b) b.click(); }, 60); }
function goPre(mode){
  goView("nav-pre");
  setTimeout(function(){
    if(mode === "fmc"){ window.dispatchEvent(new Event("fmcopen")); return; }
    var seg = document.querySelector("#view-pre .preseg"); if(!seg) return;
    var want = mode === "diff" ? /differences/i : /flight/i;
    Array.prototype.forEach.call(seg.querySelectorAll("button"), function(b){ if(want.test(b.textContent)) b.click(); });
  }, 60);
}

function info(){ try{ return window.NavLog && window.NavLog.nowInfo ? window.NavLog.nowInfo() : { loaded: false }; }catch(e){ return { loaded: false }; } }

function render(){
  var host = document.getElementById("view-now"); if(!host) return;
  var I = info(), forced = lget(), phase = forced || (I.loaded ? I.phase : "pre");
  host.innerHTML = "";
  var wrap = el("div", "nowv");
  // header line
  var top = el("div", "nwk", "NOW \u00b7 " + (forced ? "MANUAL" : "AUTO")); wrap.appendChild(top);
  var h = el("div", "nwh", NAMES[phase]); wrap.appendChild(h);
  var sub = el("div", "nws");
  if(!I.loaded) sub.textContent = "No OFP loaded yet";
  else if(I.arrived) sub.textContent = I.callsign + " \u00b7 " + I.dep + " \u2192 " + I.arr + " \u00b7 all fixes passed";
  else if(!I.airborne) sub.textContent = I.callsign + " \u00b7 " + I.dep + " \u2192 " + I.arr + " \u00b7 plan off " + I.offZ + "Z";
  else sub.textContent = (I.last ? "Last " + I.last + (I.lastAta ? " " + I.lastAta + "Z" : "") + " \u00b7 " : "") + "next " + I.next;
  wrap.appendChild(sub);
  // phase strip
  var seg = el("div", "nwseg");
  PH.forEach(function(p){
    var b = el("button", p[0] === phase ? "on" : "", p[1]); b.type = "button";
    b.addEventListener("click", function(){ lset(forced === p[0] ? "" : p[0]); render(); });
    seg.appendChild(b);
  });
  wrap.appendChild(seg);
  // the one big button
  var big = el("button", "nwbig"); big.type = "button";
  var bt = el("span", null), bs = el("small", null);
  if(!I.loaded){ bt.textContent = "Load OFP"; bs.textContent = "Opens Preflight"; big.addEventListener("click", function(){ goPre("flight"); }); }
  else if(phase === "pre"){ bt.textContent = "FMC LOAD"; bs.textContent = "Steps in FM 5.40 order"; big.addEventListener("click", function(){ goPre("fmc"); }); }
  else if(I.arrived){ bt.textContent = "Position report"; bs.textContent = "All fixes passed"; big.addEventListener("click", function(){ goNavTab("nav"); }); }
  else {
    bt.textContent = (I.nextIsDep ? "Airborne " : "Pass ") + I.next; bs.textContent = "ATA now \u00b7 fuel optional";
    big.addEventListener("click", function(){ if(window.NavLog && window.NavLog.passNext) window.NavLog.passNext(); render(); });
  }
  big.appendChild(bt); big.appendChild(bs); wrap.appendChild(big);
  // facts for the phase
  var facts = [];
  if(I.loaded && I.airborne){
    if(I.destEta) facts.push("DEST " + esc(I.arr) + " " + esc(I.destEta) + " \u00b7 fuel " + fk(I.destFuel) + (I.noFuel ? " plan" : " est") + (I.minArr != null ? " \u00b7 min " + fk(I.minArr) : ""));
    if(phase === "oceanic"){
      var hf = window.OrcaHF ? window.OrcaHF.summary() : null;
      facts.push("HF " + (hf && hf.now ? esc(hf.now) : "not set") + (hf && hf.next ? " \u00b7 next " + esc(hf.next) : ""));
      if(I.nextCp) facts.push("Next CP-" + esc(I.nextCp.n) + " ET " + esc(I.nextCp.et) + (I.nextCp.alts.length ? " \u00b7 " + I.nextCp.alts.map(esc).join(" / ") : ""));
      if(I.fir) facts.push("FIR " + esc(I.fir));
    }
  } else if(I.loaded){ facts.push(esc(I.type) + " \u00b7 " + esc(I.tail)); }
  if(facts.length){ var f = el("div", "nwf"); f.innerHTML = facts.map(function(x){ return "<div>" + x + "</div>"; }).join(""); wrap.appendChild(f); }
  // four shortcuts
  var S = [];
  function sc(t, s, fn, off){ S.push({ t: t, s: s, fn: fn, off: !!off }); }
  var etops = I.loaded && I.hasEtops, alt = I.loaded && I.hasAlt, wx = I.loaded && I.hasWx, ld = I.loaded;
  if(phase === "pre"){
    sc("Differences", "757/767", function(){ goPre("diff"); });
    sc("Route Chart", "rings \u00b7 route", function(){ goNavTab("chart"); }, !ld);
    sc("Wx & NOTAMs", "dep \u00b7 arr \u00b7 alt", function(){ goNavTab("wx"); }, !wx);
    sc("Nav Log", "fix by fix", function(){ goView("nav-nav"); }, !ld);
  } else if(phase === "climb"){
    sc("Position report", "Nav Log", function(){ goNavTab("nav"); }, !ld);
    sc("Fuel", "ladder \u00b7 reserves", function(){ goNavTab("fuel"); }, !ld);
    sc("Wx & NOTAMs", "enroute", function(){ goNavTab("wx"); }, !wx);
    sc("ORCA", "checklist", function(){ goView("nav-new"); });
  } else if(phase === "oceanic"){
    sc("HF frequencies", "PRI / SEC", function(){ if(window.OrcaHF) window.OrcaHF.open(); });
    sc("ETOPS", "CPs \u00b7 alternates", function(){ goNavTab("etops"); }, !etops);
    sc("ORCA", "checklist", function(){ goView("nav-new"); });
    sc("Route Chart", "rings \u00b7 route", function(){ goNavTab("chart"); }, !ld);
  } else {
    sc("Arrival Wx", "ATIS \u00b7 TAF", function(){ goNavTab("wx"); }, !wx);
    sc("Alternate", "log", function(){ goNavTab("alt"); }, !alt);
    sc("Calc", "speeds \u00b7 fuel", function(){ goView("nav-fuel"); });
    sc("Differences", "speeds", function(){ goPre("diff"); });
  }
  var g = el("div", "nwg");
  S.forEach(function(x){
    var b = el("button", "nwt"); b.type = "button"; b.disabled = x.off;
    b.innerHTML = "<b>" + esc(x.t) + "</b><small>" + esc(x.s) + "</small>";
    b.addEventListener("click", x.fn); g.appendChild(b);
  });
  wrap.appendChild(g);
  host.appendChild(wrap);
}
window.FPNow = { render: render };
window.addEventListener("navlogloaded", function(){ var h = document.getElementById("view-now"); if(h && !h.hidden) render(); });
setInterval(function(){ var h = document.getElementById("view-now"); if(h && !h.hidden) render(); }, 30000);
})();
