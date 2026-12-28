/* Flight Plan app, part: nav. Loaded by index.html in order; shares helpers through window.FP. */
(function(){
"use strict";
var FP = window.FP;
var $ = FP.$, viewPre = FP.viewPre, viewIn = FP.viewIn, viewFuel = FP.viewFuel, viewNew = FP.viewNew, lsJSON = FP.lsJSON, AOA_KEY = FP.AOA_KEY, flt = FP.flt, FM = FP.FM, refreshStale = FP.refreshStale, lsSet = FP.lsSet, NAV_KEY = FP.NAV_KEY, lsGet = FP.lsGet, lsDel = FP.lsDel, resetters = FP.resetters, el = FP.el, PLAN_KEY = FP.PLAN_KEY, flightRef = FP.flightRef, ofpSt = FP.ofpSt, etpNav = FP.etpNav, etpFuel = FP.etpFuel, etpRings = FP.etpRings;
  // ═══════════ NAVIGATION ═══════════
  var views = { orca: $("view-orca"), now: $("view-now"), pre: viewPre, nav: $("view-nav"), "in": viewIn, fuel: viewFuel, "new": viewNew };
  var btns = { now: $("nav-now"), pre: $("nav-pre"), nav: $("nav-nav"), fuel: $("nav-fuel"), "new": $("nav-new") };

  // The Nav Log is built into this page (navlog-ui.js, in its own shadow root so styles never mix).
  var navHost = $("view-nav"), navMounted = false;
  function ensureNav(){
    if(navMounted) return;
    navMounted = true;
    try{ window.NavLog.mount(navHost); }
    catch(e){ navMounted = false; window.dispatchEvent(new CustomEvent("navlogerror", { detail: "Nav Log could not start (" + (e && e.message ? e.message : e) + ")" })); }
  }
  ensureNav(); if(window.mountPreBrief) window.mountPreBrief(); if(window.mountFuelLadder) window.mountFuelLadder();
  window.nlLoadFile = function(file){ ensureNav(); window.NavLog.loadFile(file); };

  function updFbar(){
    var r = lsJSON("orca_route") || {}, a = lsJSON(AOA_KEY) || {};
    function set(id, v){ var n = $(id); var ok = v && String(v).trim(); n.textContent = ok ? v : "----"; n.className = ok ? "" : "dim"; }
    set("fbNo", flt.value.trim());
    $("fbRt").textContent = (r.dep || "----") + " \u2192 " + (r.arr || "----");
    var ap = FM.airplanes.filter(function(x){ return x.id === a.ap; })[0];
    $("fbAc").textContent = ap ? ap.name : "--";
    set("fbOut", r.out); set("fbOff", r.off); set("fbOn", r.on); set("fbIn", r.inn);
  }
  setTimeout(ensureNav, 1500);
  window.addEventListener("fltsync", updFbar); window.addEventListener("fbsync", updFbar); window.addEventListener("apsync", updFbar);
  var foot = $("foot"), ref = $("ref");
  var footOrca = foot.textContent;
  var footNew = "Reference aid only. The Flight Manual and OFP govern.";
  var REF = { now: "NOW", pre: "PREFLIGHT", nav: "NAV LOG", fuel: "CALC", "new": "ORCA" };

  var cur = "", ret = null;
  function retEvent(){ try{ window.dispatchEvent(new CustomEvent("orcaretchange", { detail: { label: ret ? ret.label : "" } })); }catch(e){} }
  function showView(v, persist){
    if(window.OrcaHF) window.OrcaHF.close();
    if(v !== "orca" && ret){ ret = null; retEvent(); }
    cur = v;
    Object.keys(views).forEach(function(k){
      views[k].hidden = (k !== v);
    });
    Object.keys(btns).forEach(function(k){
      btns[k].setAttribute("aria-selected", (k === v || (v === "orca" && k === "new")) ? "true" : "false");
    });
    $("orcatools").hidden = (v !== "orca");
    document.body.classList.toggle("onnav", v === "nav");
    if(v === "nav") ensureNav();
    if(v === "now" && window.FPNow) window.FPNow.render();
    updFbar();
    foot.textContent = (v === "orca") ? footOrca : footNew;
    if(v === "orca"){ window.dispatchEvent(new Event("orcashown")); }
    else{ ref.textContent = REF[v]; refreshStale(); }
    if(persist) lsSet(NAV_KEY, v);
  }
  Object.keys(btns).forEach(function(k){
    btns[k].addEventListener("click", function(){ showView(k, true); });
  });
  // Jump to the ORCA Checklist from another page and come back to the same spot (Nav Log "ORCA" button; "Back" on the checklist).
  var NAMES = { now: "Now", pre: "Preflight", nav: "Nav Log", fuel: "Calc", "new": "ORCA" };
  window.OrcaNav = {
    toChecklist: function(){
      if(cur === "orca") return;
      var from = cur, y = window.pageYOffset || 0, hn = $("view-nav"), hy = hn ? hn.scrollTop : 0;
      showView("orca", true);
      ret = { v: from, y: y, hy: hy, label: NAMES[from] || "Back" }; retEvent();
    },
    back: function(){
      if(!ret) return;
      var r = ret; ret = null; retEvent();
      showView(r.v, true);
      setTimeout(function(){ try{ window.scrollTo(0, r.y); var hn = $("view-nav"); if(hn && r.hy) hn.scrollTop = r.hy; }catch(e){} }, 0);
    }
  };
  document.addEventListener("visibilitychange", function(){ if(!document.hidden) refreshStale(); });

  // Flight number: one field in the header, shared by every view, saved on the device.
  var FLT_KEY = "orca_flt";
  flt.value = lsGet(FLT_KEY) || "";
  flt.addEventListener("input", function(){
    flt.value = flt.value.toUpperCase();
    if(flt.value.trim()) lsSet(FLT_KEY, flt.value); else lsDel(FLT_KEY);
    window.dispatchEvent(new Event("fltsync"));
  });
  window.dispatchEvent(new Event("fltsync"));

  resetters.push(function(){ flt.value = ""; lsDel(FLT_KEY); window.dispatchEvent(new Event("fltsync")); });

  // Global Reset All: new flight. Clears ORCA checks, flight number, critical fuel,
  // FMC EO values, HF frequencies and the time fields. Airplane / ETOPS selections stay.
  var newFlt = el("div", "full newflt");
  newFlt.appendChild(el("div", "hint", "Starting a new flight? This clears the loaded flight plan and everything pulled from it or entered."));
  var resetBtn = el("button", "dbtn", "Clear flight plan"); resetBtn.id = "resetAll";
  newFlt.appendChild(resetBtn);
  // "Clear ALL data" and the storage status now live in the Index sheet (index.html calls these).
  window.orcaStorageStatus = function(cb){
    try{
      if(!(navigator.storage && navigator.storage.persisted)){ cb(""); return; }
      navigator.storage.persisted().then(function(ok){
        if(ok) return true;
        return navigator.storage.persist ? navigator.storage.persist() : false;
      }).then(function(ok){
        cb(ok ? "Storage: protected. This device will keep your entries." : "Storage: not guaranteed. Add the app to your Home Screen so the device keeps your entries.");
      }).catch(function(){});
    }catch(e){}
  };
  window.orcaWipeAll = function(){
    if(!window.confirm("Clear ALL data on this device?\n\nThis deletes every entry, the saved flight plan PDFs, recent flights and settings (including airplane, ETOPS and theme). It cannot be undone. The app itself stays installed and works offline.")) return;
    try{ localStorage.clear(); }catch(e){}
    try{ sessionStorage.clear(); }catch(e){}
    var done = function(){ location.reload(); };
    try{
      var rq = indexedDB.deleteDatabase("navlog-pdf");
      rq.onsuccess = rq.onerror = rq.onblocked = done;
      setTimeout(done, 1500);
    }catch(e){ done(); }
  };
  viewPre.appendChild(newFlt);
  resetBtn.addEventListener("click", function(){
    if(!window.confirm("Clear the flight plan?\n\nThis clears the ORCA checks, flight number, route and times, FMS data, critical fuel, FMC EO values, HF frequencies, fuel ladder, bingo fuel, time fields, Perf Init and reserve edits, the ETOPS dispatched time and diversion speed, so the screen is empty for the next OFP.\n\nYour recent flights, their PDFs and the times and fuel you entered on them stay on this device, so reopening one brings its entries back. The airplane selection is kept.")) return;
    if(window.orcaResetChecks) window.orcaResetChecks();
    resetters.forEach(function(f){ try{ f(); }catch(e){} });
    try{ if(navMounted) window.NavLog.reset(); }catch(e){}
    try{ Object.keys(localStorage).forEach(function(k){ if(k === "navlog:pinit" || k === "navlog:rsv") localStorage.removeItem(k); }); localStorage.setItem("navlog:blank", "1"); }catch(e){}
    try{ localStorage.removeItem(PLAN_KEY); }catch(e){} flightRef.planDist = ""; flightRef.planTime = ""; if(window.preRenderRoute) window.preRenderRoute();
    ofpSt.className = "ofps"; ofpSt.textContent = "Load the United OFP PDF here. It is read on this device and never uploaded. Flight, times, fuel ladder and ETOPS fill in here;";
    refreshStale();
  });

  (function(){
    // The typed "Fuel Analysis" page is no longer shown (the Nav Log ETOPS tab covers it); its code stays, hidden.
    // The ETOPS Rings card now lives on the Preflight page under Differences (fp-preflight.js).
    var bO = el("button", "btn big", "ORCA Checklist"); bO.setAttribute("aria-pressed", "false");
    etpNav.appendChild(bO);
    viewNew.appendChild(etpNav); viewNew.appendChild(etpFuel);
    etpFuel.hidden = true;
    bO.addEventListener("click", function(){ showView("orca", true); });
  })();

  var start = lsGet(NAV_KEY);
  if(start === "in") start = "fuel";
  start = "now";   // the app opens on the Now view
  showView(start, false);
})();
