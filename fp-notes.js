/* Flight Plan app, part: Notes. Loaded after fp-oceanic.js; shares helpers through window.FP.
   One running page: typed text (with a time-stamp button) and a handwriting layer (Apple Pencil or finger), saved on the device.
   Opens as a sheet from the Notes button in the header (every page) and in the Nav Log chip row. Cleared with "Clear flight plan" (new flight). */
(function(){
"use strict";
var FP = window.FP;
if(!FP) return;
var el = FP.el, lsJSON = FP.lsJSON, lsSet = FP.lsSet, lsDel = FP.lsDel, resetters = FP.resetters;

var KEY = "orca_notes", MAXPTS = 20000, CW = 700, CH = 360;
var N = { text: "", strokes: [], t: 0 };
// Input: "auto" = finger draws until an Apple Pencil / pen is detected, then only the pen draws (palm rejection); "pen" = pen only; "both" = pen and finger.
var PKEY = "orca_notes_input", IN = { mode: "auto", pen: false };
(function(){ var o = lsJSON(PKEY); if(o && typeof o === "object"){ if(o.mode === "pen" || o.mode === "both" || o.mode === "auto") IN.mode = o.mode; IN.pen = !!o.pen; } })();
function savePrefs(){ lsSet(PKEY, JSON.stringify(IN)); }
function fingerOK(){ return IN.mode === "both" || (IN.mode === "auto" && !IN.pen); }
var eraser = false;
(function load(){
  var o = lsJSON(KEY);
  if(!o || typeof o !== "object") return;
  if(typeof o.text === "string") N.text = o.text.slice(0, 20000);
  if(Array.isArray(o.strokes)){
    var n = 0;
    o.strokes.forEach(function(s){
      if(!Array.isArray(s) || n > MAXPTS) return;
      var c = s.filter(function(p){ return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).map(function(p){ var w = +p[2]; return [+p[0], +p[1], w >= 1 && w <= 9 ? Math.round(w) : 3]; });
      if(c.length){ N.strokes.push(c); n += c.length; }
    });
  }
  if(typeof o.t === "number") N.t = o.t;
})();
function count(){ var n = 0; N.strokes.forEach(function(s){ n += s.length; }); return n; }
function isEmpty(){ return !N.text.trim() && !N.strokes.length; }
var saveTimer = 0;
function saveNow(){
  clearTimeout(saveTimer); saveTimer = 0;
  if(isEmpty()){ lsDel(KEY); N.t = 0; return; }
  N.t = Date.now();
  lsSet(KEY, JSON.stringify({ text: N.text, strokes: N.strokes, t: N.t }));
}
function save(){ if(!saveTimer) saveTimer = setTimeout(saveNow, 400); }
window.addEventListener("pagehide", saveNow);
document.addEventListener("visibilitychange", function(){ if(document.hidden) saveNow(); });

var erasing = null, setInBtn = function(){}, sheet = null, ta = null, cv = null, cx = null, mode = "type", msg = null, cur = null, clrTxt = null, clrDrw = null, armT = 0;
function ink(){ try{ return getComputedStyle(cv).color || "#e7eef6"; }catch(e){ return "#e7eef6"; } }
function lw(w){ return 1 + w * 0.7; }
function redraw(){
  if(!cv) return;
  cx.clearRect(0, 0, CW, CH);
  cx.lineCap = "round"; cx.lineJoin = "round"; cx.strokeStyle = ink();
  N.strokes.forEach(function(s){
    if(s.length === 1){ cx.fillStyle = ink(); cx.beginPath(); cx.arc(s[0][0], s[0][1], lw(s[0][2] || 3) / 2, 0, 6.2832); cx.fill(); return; }
    for(var i = 1; i < s.length; i++){
      cx.lineWidth = lw(((s[i - 1][2] || 3) + (s[i][2] || 3)) / 2);
      cx.beginPath(); cx.moveTo(s[i - 1][0], s[i - 1][1]); cx.lineTo(s[i][0], s[i][1]); cx.stroke();
    }
  });
}
function status(){
  if(!msg) return;
  var full = count() >= MAXPTS;
  msg.textContent = full ? "Drawing is full. Undo or clear to keep writing." : "Saved on this device. Cleared with Clear flight plan.";
  msg.className = "ntm" + (full ? " warn" : "");
}
function pt(e){
  var r = cv.getBoundingClientRect();
  var w = e.pointerType === "pen" && e.pressure > 0 ? Math.max(1, Math.min(9, Math.round(e.pressure * 6 + 0.5))) : 3;   // Apple Pencil pressure sets the line width
  return [Math.round((e.clientX - r.left) * CW / r.width), Math.round((e.clientY - r.top) * CH / r.height), w];
}
function eraseAt(p){
  // stroke eraser: remove any stroke that passes within 14 px of the point
  var keep = N.strokes.filter(function(s){ return !s.some(function(q){ return Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 14; }); });
  if(keep.length !== N.strokes.length){ N.strokes = keep; redraw(); return true; }
  return false;
}
var lastPen = 0, penId = null;
function allowed(e){
  // palm rejection: a pen event always draws; touch is ignored once a pen has been seen (Auto), while the pen is down or just lifted, or when set to pen only
  if(e.pointerType === "pen") return true;
  if(e.pointerType === "touch"){
    if(penId !== null || Date.now() - lastPen < 700) return false;
    return fingerOK();
  }
  return true;   // mouse
}
function arm(btn, label, run){
  // two taps to clear: first tap asks, second does it (no pop-up dialogs)
  btn.addEventListener("click", function(){
    if(btn.dataset.armed === "1"){ btn.dataset.armed = ""; btn.textContent = label; btn.classList.remove("armed"); run(); return; }
    btn.dataset.armed = "1"; btn.textContent = "Tap again to clear"; btn.classList.add("armed");
    clearTimeout(armT); armT = setTimeout(function(){ btn.dataset.armed = ""; btn.textContent = label; btn.classList.remove("armed"); }, 3000);
  });
}
function setMode(m){
  mode = m;
  sheet.querySelector(".nttw").hidden = m !== "type"; sheet.querySelector(".ntdw").hidden = m !== "draw";
  sheet.querySelector("[data-ntm=type]").classList.toggle("on", m === "type"); sheet.querySelector("[data-ntm=draw]").classList.toggle("on", m === "draw");
  if(m === "draw") redraw();
}
function build(){
  sheet = el("div", "ntsh"); sheet.hidden = true; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "Notes");
  var bd = el("div", "hfsbd"); var pn = el("div", "ntp");
  var hd = el("div", "hfsh2"); hd.appendChild(el("span", "ct", "Notes"));
  var cl = el("button", "btn", "Close"); cl.type = "button"; hd.appendChild(cl);
  var body = el("div", "ntb");
  var seg = el("div", "ntseg");
  ["type", "draw"].forEach(function(m){ var b = el("button", "btn", m === "type" ? "Type" : "Draw"); b.type = "button"; b.dataset.ntm = m; b.addEventListener("click", function(){ setMode(m); }); seg.appendChild(b); });
  body.appendChild(seg);
  var tw = el("div", "nttw");
  ta = document.createElement("textarea"); ta.className = "in ntta"; ta.setAttribute("aria-label", "Notes"); ta.setAttribute("autocomplete", "off"); ta.setAttribute("autocorrect", "off"); ta.setAttribute("spellcheck", "false");
  ta.value = N.text;
  ta.addEventListener("input", function(){ N.text = ta.value; save(); });
  tw.appendChild(ta);
  var ta1 = el("div", "ntac");
  var bt = el("button", "btn", "+ Time (Z)"); bt.type = "button";
  bt.addEventListener("click", function(){
    var d = new Date(), z = (d.getUTCHours() < 10 ? "0" : "") + d.getUTCHours() + (d.getUTCMinutes() < 10 ? "0" : "") + d.getUTCMinutes() + "Z ";
    var s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, e2 = ta.selectionEnd == null ? s : ta.selectionEnd;
    var pre = s > 0 && ta.value.charAt(s - 1) !== "\n" ? "\n" : "";
    ta.value = ta.value.slice(0, s) + pre + z + ta.value.slice(e2);
    var p = s + pre.length + z.length; ta.focus(); try{ ta.setSelectionRange(p, p); }catch(x){}
    N.text = ta.value; save();
  });
  clrTxt = el("button", "btn", "Clear text"); clrTxt.type = "button";
  arm(clrTxt, "Clear text", function(){ N.text = ""; ta.value = ""; saveNow(); });
  ta1.appendChild(bt); ta1.appendChild(clrTxt); tw.appendChild(ta1); body.appendChild(tw);
  var dw = el("div", "ntdw"); dw.hidden = true;
  cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; cv.className = "ntcv"; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Handwriting area");
  cx = cv.getContext("2d");
  function seePen(e){
    if(e.pointerType !== "pen") return;
    lastPen = Date.now();
    if(!IN.pen){ IN.pen = true; savePrefs(); setInBtn(); }
  }
  cv.addEventListener("pointerenter", seePen);
  cv.addEventListener("pointerdown", function(e){
    seePen(e);
    if(!allowed(e)){ return; }
    if(count() >= MAXPTS && !eraser){ status(); return; }
    e.preventDefault(); try{ cv.setPointerCapture(e.pointerId); }catch(x){}
    if(e.pointerType === "pen") penId = e.pointerId;
    var useEraser = eraser || (e.buttons & 32) === 32;   // eraser mode, or the pen's eraser end/button
    if(useEraser){ cur = null; erasing = e.pointerId; if(eraseAt(pt(e))) save(); return; }
    cur = [pt(e)]; N.strokes.push(cur); redraw();
  });
  cv.addEventListener("pointermove", function(e){
    seePen(e);
    if(erasing === e.pointerId){ if(eraseAt(pt(e))) save(); return; }
    if(!cur) return;
    if(count() >= MAXPTS){ cur = null; status(); save(); return; }
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if(!evs || !evs.length) evs = [e];
    evs.forEach(function(ev){
      var p = pt(ev), l = cur[cur.length - 1]; if(Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 2) return;
      cur.push(p);
    });
    redraw();
  });
  function end(e){
    if(e && e.pointerType === "pen"){ lastPen = Date.now(); if(penId === e.pointerId) penId = null; }
    if(erasing !== null && e && erasing === e.pointerId){ erasing = null; saveNow(); status(); }
    if(cur && (!e || e.pointerType !== "touch" || penId === null)){ cur = null; saveNow(); status(); }
  }
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  dw.appendChild(cv);
  var da = el("div", "ntac");
  var un = el("button", "btn", "Undo stroke"); un.type = "button";
  un.addEventListener("click", function(){ N.strokes.pop(); redraw(); saveNow(); status(); });
  clrDrw = el("button", "btn", "Clear drawing"); clrDrw.type = "button";
  arm(clrDrw, "Clear drawing", function(){ N.strokes = []; redraw(); saveNow(); status(); });
  da.appendChild(un); da.appendChild(clrDrw); dw.appendChild(da);
  var db = el("div", "ntac");
  var er = el("button", "btn", "Eraser: off"); er.type = "button";
  er.addEventListener("click", function(){ eraser = !eraser; er.textContent = "Eraser: " + (eraser ? "on" : "off"); er.classList.toggle("on", eraser); });
  var ib = el("button", "btn", ""); ib.type = "button";
  var LAB = { auto: "Input: auto", pen: "Input: pen only", both: "Input: pen + finger" };
  setInBtn = function(){ ib.textContent = IN.mode === "auto" && IN.pen ? "Input: auto (pen found)" : LAB[IN.mode]; };
  ib.addEventListener("click", function(){ IN.mode = IN.mode === "auto" ? "pen" : (IN.mode === "pen" ? "both" : "auto"); savePrefs(); setInBtn(); });
  setInBtn();
  db.appendChild(er); db.appendChild(ib); dw.appendChild(db);
  body.appendChild(dw);
  msg = el("div", "ntm", ""); body.appendChild(msg);
  pn.appendChild(hd); pn.appendChild(body); sheet.appendChild(bd); sheet.appendChild(pn);
  document.body.appendChild(sheet);
  function close(){ saveNow(); sheet.hidden = true; }
  cl.addEventListener("click", close); bd.addEventListener("click", close);
  sheet.close = close;
}
function open(){
  if(!sheet) build();
  ta.value = N.text; status(); setMode(mode); sheet.hidden = false;
}
function close(){ if(sheet && !sheet.hidden) sheet.close(); }

resetters.push(function(){
  N = { text: "", strokes: [], t: 0 };
  lsDel(KEY);
  if(ta){ ta.value = ""; redraw(); status(); }
});

var hb = document.getElementById("notesBtn");
if(hb) hb.addEventListener("click", open);
window.OrcaNotes = { open: open, close: close, get: function(){ return { text: N.text, strokes: N.strokes.length, pen: IN.pen, mode: IN.mode, widths: N.strokes.map(function(s){ return s.map(function(p){ return p[2]; }); }) }; } };
})();
