/* Flight Plan app, part: oceanic reference. Loaded after fp-nav.js; shares helpers through window.FP.
   1) Oceanic areas card (under the Differences card on Preflight and under the HF box on the ORCA tab, collapsed): HF radio callsign and RCL timing per OCA.
      Source: WOM NAT.30.13 to NAT.30.17 (RCL), GLO.30.43 to GLO.30.45 (GP radio), PAC.30.12 (Pacific clearance), 17 APR 26.
   2) HF Frequencies box (ORCA tab, under the ORCA Checklist button): station rows with PRI/SEC, a NOW marker, Back / Next station. */
(function(){
"use strict";
var FP = window.FP;
if(!FP) return;
var el = FP.el, mkCard = FP.mkCard, inp = FP.inp, lsJSON = FP.lsJSON, lsSet = FP.lsSet, lsDel = FP.lsDel,
    setEdited = FP.setEdited, addStale = FP.addStale, refreshStale = FP.refreshStale, resetters = FP.resetters;

var STATIONS = ["Gander Radio", "Shanwick Radio", "Santa Maria Radio", "Bodo Radio", "Iceland Radio", "New York Radio", "San Francisco Radio"];

var AREAS = [
  { grp: "North Atlantic" },
  { n: "Gander", fir: "CZQX", radio: "Gander Radio", rcl: "90\u201360 min before OEP" },
  { n: "Shanwick", fir: "EGGX", radio: "Shanwick Radio", rcl: "90\u201330 min before OEP" },
  { n: "New York", fir: "KZWY", radio: "New York Radio", rcl: "Not required" },
  { n: "Santa Maria", fir: "LPPO", radio: "Santa Maria Radio", rcl: "At least 40 min before OEP" },
  { n: "Reykjavik", fir: "BIRD", radio: "Iceland Radio", rcl: "Not required" },
  { n: "Bod\u00f8", fir: "ENOB", radio: "Bodo Radio", rcl: "At least 20 min before OEP" },
  { grp: "Pacific" },
  { n: "Oakland Oceanic", fir: "KZAK", radio: "San Francisco Radio", clr: "With domestic clearance" }
];

// ───────── 1) Oceanic areas card (Preflight and ORCA tab; one list feeds both) ─────────
function areasCard(){
  var C = mkCard("Oceanic areas");
  var ch = C.card.querySelector(".ch");
  ch.classList.add("ocx"); ch.setAttribute("role", "button"); ch.setAttribute("tabindex", "0"); ch.setAttribute("aria-expanded", "false");
  var arrow = el("span", "ocar", "\u25b8"); ch.appendChild(arrow);
  C.body.hidden = true;
  AREAS.forEach(function(a){
    if(a.grp){ C.body.appendChild(el("div", "ocg", a.grp)); return; }
    var r = el("div", "ocr");
    var h = el("div", "och"); h.appendChild(el("b", null, a.n)); h.appendChild(el("span", null, a.fir)); r.appendChild(h);
    var l1 = el("div", "ocl"); l1.appendChild(el("span", null, "HF radio")); l1.appendChild(el("b", null, a.radio)); r.appendChild(l1);
    var l2 = el("div", "ocl"); l2.appendChild(el("span", null, a.rcl ? "Send RCL" : "Oceanic clearance")); l2.appendChild(el("b", null, a.rcl || a.clr)); r.appendChild(l2);
    C.body.appendChild(r);
  });
  C.body.appendChild(el("div", "hint", "RCL goes to the first NAT OCA only. No RCL RECEIVED after 15 min: use voice RCL. RCL RECEIVED is not a clearance. Radio operators relay ATC; they are not ATC. WOM NAT.30.13\u201317, GLO.30.43\u201345, PAC.30.12 (17 APR 26). The WOM and OFP govern."));
  function tog(){ var o = C.body.hidden; C.body.hidden = !o; ch.setAttribute("aria-expanded", o ? "true" : "false"); arrow.textContent = o ? "\u25be" : "\u25b8"; }
  ch.addEventListener("click", tog);
  ch.addEventListener("keydown", function(e){ if(e.key === "Enter" || e.key === " "){ e.preventDefault(); tog(); } });
  return C.wrap;
}
// Preflight: its own card under the Differences card, shown with it
(function(){
  var w = areasCard(), dw = FP.diffWrap;
  if(!dw){ FP.viewPre.appendChild(w); return; }
  w.classList.add("full");
  dw.parentNode.insertBefore(w, dw.nextSibling);
  function sync(){ w.hidden = dw.hidden; }
  new MutationObserver(sync).observe(dw, { attributes: true, attributeFilter: ["hidden"] }); sync();
})();

// ───────── 2) HF Frequencies box (ORCA tab) ─────────
(function(){
  var KEY = "orca_hf2";
  var C = mkCard("HF Frequencies");
  C.card.classList.add("hfx");
  var rows = [], now = 0, t = 0;
  function blank(){ return { s: "", p: "", q: "" }; }
  (function load(){
    var o = lsJSON(KEY);
    if(o && Array.isArray(o.rows) && o.rows.length){
      o.rows.slice(0, 20).forEach(function(r){
        r = r && typeof r === "object" ? r : {};
        rows.push({ s: STATIONS.indexOf(r.s) >= 0 ? r.s : "", p: r.p == null ? "" : String(r.p), q: r.q == null ? "" : String(r.q) });
      });
      now = Math.max(0, Math.min(rows.length - 1, +o.now || 0));
      if(typeof o.t === "number") t = o.t;
    }
    if(!rows.length){ rows.push(blank(), blank()); }
  })();

  var list = el("div", "hfxl");
  var edited = el("div", "edited");
  var bBack = el("button", "btn hfxb", "\u21b6 Back"); bBack.type = "button";
  var bNext = el("button", "btn hfxb hfxn", "Next station"); bNext.type = "button";
  var bAdd = el("button", "btn hfxb hfxa", "+ Add station"); bAdd.type = "button";
  var bar = el("div", "hfxbar"); bar.appendChild(bBack); bar.appendChild(bNext);
  var clr = el("button", "dbtn", "Clear all HF"); clr.type = "button";
  C.body.appendChild(list); C.body.appendChild(bar); C.body.appendChild(bAdd); C.body.appendChild(edited); C.body.appendChild(clr);
  C.body.appendChild(el("div", "hint", "kHz. Saved on this device. Next station moves NOW down one row; Back moves it up. Earlier rows stay for fallback. Clear between flights."));
  addStale(C.warn, function(){ return t; }, "HF frequencies");

  function empty(){ return rows.every(function(r){ return !r.s && !r.p.trim() && !r.q.trim(); }); }
  function persist(){
    if(empty() && now === 0 && rows.length <= 2){ lsDel(KEY); t = 0; }
    else{ t = Date.now(); lsSet(KEY, JSON.stringify({ rows: rows, now: now, t: t })); }
    setEdited(edited, t); refreshStale();
  }
  function tags(){
    Array.prototype.forEach.call(list.children, function(n, i){
      var c = i === now ? "now" : (i < now ? "past" : "");
      n.className = "hfxr" + (c ? " " + c : "");
      n.firstChild.firstChild.textContent = i === now ? "NOW" : (i === now + 1 ? "NEXT" : (i < now ? "PAST" : ""));
    });
    bBack.classList.toggle("dim", now === 0);
  }
  function build(){
    list.textContent = "";
    rows.forEach(function(r, i){
      var n = el("div", "hfxr");
      var top = el("div", "hfxt");
      top.appendChild(el("span", "hfxg", ""));
      var s = el("select", "in"); s.setAttribute("aria-label", "HF station " + (i + 1));
      var o0 = el("option", null, "Select station"); o0.value = ""; s.appendChild(o0);
      STATIONS.forEach(function(nm){ var o = el("option", null, nm); o.value = nm; s.appendChild(o); });
      s.value = r.s;
      s.addEventListener("change", function(){ r.s = s.value; persist(); });
      top.appendChild(s);
      var x = el("button", "hfxx", "\u00d7"); x.type = "button"; x.setAttribute("aria-label", "Remove HF station " + (i + 1));
      x.addEventListener("click", function(){
        if(rows.length <= 1){ rows[0] = blank(); now = 0; }
        else{ rows.splice(i, 1); if(i < now) now--; if(now > rows.length - 1) now = rows.length - 1; }
        build(); persist();
      });
      top.appendChild(x);
      n.appendChild(top);
      var f = el("div", "hfxf");
      var p = inp({ inputmode: "numeric", placeholder: "---", "aria-label": "HF " + (i + 1) + " primary kHz" });
      var q = inp({ inputmode: "numeric", placeholder: "---", "aria-label": "HF " + (i + 1) + " secondary kHz" });
      p.value = r.p; q.value = r.q;
      p.addEventListener("input", function(){ r.p = p.value; persist(); });
      q.addEventListener("input", function(){ r.q = q.value; persist(); });
      var lp = el("label", "fl"); lp.appendChild(el("span", null, "PRI")); lp.appendChild(p);
      var lq = el("label", "fl"); lq.appendChild(el("span", null, "SEC")); lq.appendChild(q);
      f.appendChild(lp); f.appendChild(lq); n.appendChild(f);
      list.appendChild(n);
    });
    tags();
  }
  bAdd.addEventListener("click", function(){ if(rows.length < 20){ rows.push(blank()); build(); persist(); } });
  bNext.addEventListener("click", function(){ if(now >= rows.length - 1){ if(rows.length >= 20) return; rows.push(blank()); build(); } now++; tags(); persist(); });
  bBack.addEventListener("click", function(){ if(now > 0){ now--; tags(); persist(); } });
  clr.addEventListener("click", function(){ rows = [blank(), blank()]; now = 0; build(); lsDel(KEY); t = 0; setEdited(edited, 0); refreshStale(); });
  resetters.push(function(){ clr.click(); });
  build(); setEdited(edited, t);
  // under the ORCA Checklist button
  FP.viewNew.insertBefore(C.wrap, FP.etpFuel);
  // Oceanic areas card: its own card under the HF box
  FP.viewNew.insertBefore(areasCard(), FP.etpFuel);
})();
})();
