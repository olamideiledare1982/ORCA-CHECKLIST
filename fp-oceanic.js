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
  var after = FP.etpRings && FP.etpRings.parentNode === dw.parentNode ? FP.etpRings : dw;   // order: Differences, ETOPS Rings, Oceanic areas
  after.parentNode.insertBefore(w, after.nextSibling);
  function sync(){ w.hidden = dw.hidden; }
  new MutationObserver(sync).observe(dw, { attributes: true, attributeFilter: ["hidden"] }); sync();
})();

// ───────── 2) HF Frequencies (ORCA tab card, and a sheet opened from the chip in the Nav Log and the checklist) ─────────
// One saved set of rows feeds every place. window.OrcaHF.summary() gives the NOW / NEXT lines for the chips; the "orcahf" event fires on every change.
var HFKEY = "orca_hf2";
var HS = { rows: [], now: 0, t: 0 };
function hfBlank(){ return { s: "", p: "", q: "" }; }
(function load(){
  var o = lsJSON(HFKEY);
  if(o && Array.isArray(o.rows) && o.rows.length){
    o.rows.slice(0, 20).forEach(function(r){
      r = r && typeof r === "object" ? r : {};
      HS.rows.push({ s: STATIONS.indexOf(r.s) >= 0 ? r.s : "", p: r.p == null ? "" : String(r.p), q: r.q == null ? "" : String(r.q) });
    });
    HS.now = Math.max(0, Math.min(HS.rows.length - 1, +o.now || 0));
    if(typeof o.t === "number") HS.t = o.t;
  }
  if(!HS.rows.length){ HS.rows.push(hfBlank(), hfBlank()); }
})();
function hfPersist(){
  var empty = HS.rows.every(function(r){ return !r.s && !r.p.trim() && !r.q.trim(); });
  if(empty && HS.now === 0 && HS.rows.length <= 2){ lsDel(HFKEY); HS.t = 0; }
  else{ HS.t = Date.now(); lsSet(HFKEY, JSON.stringify({ rows: HS.rows, now: HS.now, t: HS.t })); }
  refreshStale();
  try{ window.dispatchEvent(new Event("orcahf")); }catch(e){}
}
function hfLine(r){
  if(!r) return null;
  var f = (r.p.trim() || "---") + " / " + (r.q.trim() || "---");
  return (r.s || "Select station") + " " + f;
}
function hfSummary(){
  var n = HS.rows[HS.now], x = HS.rows[HS.now + 1];
  var emptyNow = !n || (!n.s && !n.p.trim() && !n.q.trim());
  var emptyNext = !x || (!x.s && !x.p.trim() && !x.q.trim());
  return { now: emptyNow ? null : hfLine(n), next: emptyNext ? null : hfLine(x) };
}

// Builds the editable rows and buttons into `body`. Returns { build, edited } (build redraws from the saved rows).
function hfEditor(body, withClear){
  var list = el("div", "hfxl");
  var edited = el("div", "edited");
  var bBack = el("button", "btn hfxb", "\u21b6 Back"); bBack.type = "button";
  var bNext = el("button", "btn hfxb hfxn", "Next station"); bNext.type = "button";
  var bAdd = el("button", "btn hfxb hfxa", "+ Add station"); bAdd.type = "button";
  var bar = el("div", "hfxbar"); bar.appendChild(bBack); bar.appendChild(bNext);
  body.appendChild(list); body.appendChild(bar); body.appendChild(bAdd); body.appendChild(edited);
  var clr = null;
  if(withClear){
    clr = el("button", "dbtn", "Clear all HF"); clr.type = "button"; body.appendChild(clr);
  }
  body.appendChild(el("div", "hint", "kHz. Saved on this device. Next station moves NOW down one row; Back moves it up. Earlier rows stay for fallback." + (withClear ? " Clear between flights." : "")));
  function tags(){
    Array.prototype.forEach.call(list.children, function(n, i){
      var c = i === HS.now ? "now" : (i < HS.now ? "past" : "");
      n.className = "hfxr" + (c ? " " + c : "");
      n.firstChild.firstChild.textContent = i === HS.now ? "NOW" : (i === HS.now + 1 ? "NEXT" : (i < HS.now ? "PAST" : ""));
    });
    bBack.classList.toggle("dim", HS.now === 0);
  }
  function build(){
    list.textContent = "";
    HS.rows.forEach(function(r, i){
      var n = el("div", "hfxr");
      var top = el("div", "hfxt");
      top.appendChild(el("span", "hfxg", ""));
      var s = el("select", "in"); s.setAttribute("aria-label", "HF station " + (i + 1));
      var o0 = el("option", null, "Select station"); o0.value = ""; s.appendChild(o0);
      STATIONS.forEach(function(nm){ var o = el("option", null, nm); o.value = nm; s.appendChild(o); });
      s.value = r.s;
      s.addEventListener("change", function(){ r.s = s.value; hfPersist(); setEdited(edited, HS.t); });
      top.appendChild(s);
      var x = el("button", "hfxx", "\u00d7"); x.type = "button"; x.setAttribute("aria-label", "Remove HF station " + (i + 1));
      x.addEventListener("click", function(){
        if(HS.rows.length <= 1){ HS.rows[0] = hfBlank(); HS.now = 0; }
        else{ HS.rows.splice(i, 1); if(i < HS.now) HS.now--; if(HS.now > HS.rows.length - 1) HS.now = HS.rows.length - 1; }
        build(); hfPersist(); setEdited(edited, HS.t);
      });
      top.appendChild(x);
      n.appendChild(top);
      var f = el("div", "hfxf");
      var p = inp({ inputmode: "numeric", maxlength: "5", placeholder: "---", "aria-label": "HF " + (i + 1) + " primary kHz" });
      var q = inp({ inputmode: "numeric", maxlength: "5", placeholder: "---", "aria-label": "HF " + (i + 1) + " secondary kHz" });
      p.value = r.p; q.value = r.q;
      p.addEventListener("input", function(){ r.p = p.value; hfPersist(); setEdited(edited, HS.t); });
      q.addEventListener("input", function(){ r.q = q.value; hfPersist(); setEdited(edited, HS.t); });
      var lp = el("label", "fl"); lp.appendChild(el("span", null, "PRI")); lp.appendChild(p);
      var lq = el("label", "fl"); lq.appendChild(el("span", null, "SEC")); lq.appendChild(q);
      f.appendChild(lp); f.appendChild(lq); n.appendChild(f);
      list.appendChild(n);
    });
    tags(); setEdited(edited, HS.t);
  }
  bAdd.addEventListener("click", function(){ if(HS.rows.length < 20){ HS.rows.push(hfBlank()); build(); hfPersist(); setEdited(edited, HS.t); } });
  bNext.addEventListener("click", function(){ if(HS.now >= HS.rows.length - 1){ if(HS.rows.length >= 20) return; HS.rows.push(hfBlank()); build(); } HS.now++; tags(); hfPersist(); setEdited(edited, HS.t); });
  bBack.addEventListener("click", function(){ if(HS.now > 0){ HS.now--; tags(); hfPersist(); setEdited(edited, HS.t); } });
  if(clr) clr.addEventListener("click", function(){ HS.rows = [hfBlank(), hfBlank()]; HS.now = 0; build(); lsDel(HFKEY); HS.t = 0; setEdited(edited, 0); refreshStale(); try{ window.dispatchEvent(new Event("orcahf")); }catch(e){} });
  return { build: build, clear: clr };
}

// ORCA tab card
var hfCard = (function(){
  var C = mkCard("HF Frequencies");
  C.card.classList.add("hfx");
  var ed = hfEditor(C.body, true);
  addStale(C.warn, function(){ return HS.t; }, "HF frequencies");
  resetters.push(function(){ ed.clear.click(); });
  ed.build();
  window.addEventListener("orcahfclose", ed.build);
  FP.viewNew.insertBefore(C.wrap, FP.etpFuel);     // under the ORCA Checklist button
  FP.viewNew.insertBefore(areasCard(), FP.etpFuel); // Oceanic areas: its own card under the HF box
  return C;
})();

// Sheet: opened from the HF chips. Built in the page body (like the number pad) so it sits above whichever page is showing.
var sheet = null, sheetEd = null;
function openSheet(){
  if(!sheet){
    sheet = el("div", "hfsh"); sheet.hidden = true; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "HF Frequencies");
    var bd = el("div", "hfsbd"); var pn = el("div", "hfsp");
    var hd = el("div", "hfsh2"); hd.appendChild(el("span", "ct", "HF Frequencies"));
    var cl = el("button", "btn", "Close"); cl.type = "button"; hd.appendChild(cl);
    var bdy = el("div", "hfsb");
    pn.appendChild(hd); pn.appendChild(bdy); sheet.appendChild(bd); sheet.appendChild(pn);
    document.body.appendChild(sheet);
    sheetEd = hfEditor(bdy, false);
    function close(){ sheet.hidden = true; window.dispatchEvent(new Event("orcahfclose")); }
    cl.addEventListener("click", close); bd.addEventListener("click", close);
    sheet.close = close;
  }
  sheetEd.build(); sheet.hidden = false;
}
function closeSheet(){ if(sheet && !sheet.hidden) sheet.close(); }

// Checklist pages: chip under the progress bar, plus a way back to where you came from
(function(){
  var host = document.getElementById("orcatools"); if(!host) return;
  var row = el("div", "hfcr");
  var chip = el("button", "hfchip"); chip.type = "button";
  var back = el("button", "hfback", "Back \u2197"); back.type = "button"; back.hidden = true;
  row.appendChild(chip); row.appendChild(back); host.appendChild(row);
  function draw(){
    var s = hfSummary();
    chip.textContent = "";
    var a = el("span", "hfk", "HF"), b = el("b", null, s.now || "tap to set"), c = el("span", "hfnx", s.next ? "Next: " + s.next : "");
    chip.appendChild(a); chip.appendChild(b); if(s.next) chip.appendChild(c);
  }
  draw(); window.addEventListener("orcahf", draw);
  chip.addEventListener("click", openSheet);
  back.addEventListener("click", function(){ if(window.OrcaNav) window.OrcaNav.back(); });
  window.addEventListener("orcaretchange", function(e){ back.hidden = !(e.detail && e.detail.label); back.textContent = (e.detail && e.detail.label ? e.detail.label : "Back") + " \u2197"; try{ window.dispatchEvent(new Event("resize")); }catch(x){} });
})();

window.OrcaHF = { summary: hfSummary, open: openSheet, close: closeSheet };
})();
