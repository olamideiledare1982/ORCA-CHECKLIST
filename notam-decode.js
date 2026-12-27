/* Plain-language reading of NOTAM text. A fixed abbreviation list (ICAO / FAA contractions); anything not in the list stays as printed.
   Reference aid only: the NOTAM itself governs. */
(function () {
  "use strict";
  var PHRASES = [
    ["U/S", "unserviceable"], ["NOT AVBL", "not available"], ["NOT MNT", "not monitored"], ["NOT STD", "not standard"],
    ["N/A", "not applicable"], ["AD AP", "aerodrome"], ["IN PAVEMENT", "in pavement"]
  ];
  var WORDS = {
    AD: "aerodrome", AP: "airport", ARPT: "airport", ACFT: "aircraft", ACT: "active", ALS: "approach lighting system", AMDT: "amendment",
    AMSL: "above mean sea level", AGL: "above ground level", APCH: "approach", APN: "apron", ARR: "arrival", ATC: "air traffic control",
    ATIS: "automatic terminal information service", AVBL: "available", AWY: "airway", BTN: "between", BLW: "below", ABV: "above",
    CLSD: "closed", CTC: "contact", COMMS: "communications", DEP: "departure", DIST: "distance", DME: "distance measuring equipment",
    EXC: "except", EST: "estimated", FREQ: "frequency", FLT: "flight", FLTCK: "flight check", FM: "from", GND: "ground", GP: "glide path",
    HGT: "height", HR: "hour", HRS: "hours", IAP: "instrument approach procedure", ILS: "instrument landing system", INT: "intersection",
    INOP: "inoperative", LDG: "landing", LGT: "light", LGTD: "lighted", LOC: "localizer", LCTD: "located", MAINT: "maintenance", MAX: "maximum",
    MDA: "minimum descent altitude", DA: "decision altitude", HAT: "height above touchdown", HAA: "height above airport", MIN: "minimum",
    MSL: "mean sea level", NA: "not authorized", NAV: "navigation", OBST: "obstacle", OPS: "operations", ORIG: "original", PAPI: "precision approach path indicator",
    PERM: "permanent", PPR: "prior permission required", PROC: "procedure", RCL: "runway centre line", RVR: "runway visual range", RWY: "runway",
    SFC: "surface", SID: "standard instrument departure", STAR: "standard terminal arrival", SVC: "service", TAR: "terminal area radar",
    TEMPO: "temporary", THR: "threshold", TWR: "tower", TWY: "taxiway", UNL: "unlimited", UNUSABLE: "unusable", VDP: "visual descent point",
    VIS: "visibility", WI: "within", WIP: "work in progress", WX: "weather", WEF: "with effect from", FLG: "following", PRKG: "parking",
    SKED: "scheduled", GA: "general aviation", PAEW: "personnel and equipment working", UFN: "until further notice", DLA: "delay",
    NE: "northeast", NW: "northwest", SE: "southeast", SW: "southwest", NNE: "north-northeast", NNW: "north-northwest", SSE: "south-southeast", SSW: "south-southwest",
    MHZ: "MHz", KHZ: "kHz", ILS_: "ILS"
  };
  delete WORDS.ILS_;
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }
  var phraseRe = new RegExp("(?<![A-Z0-9\\/\\-.])(" + PHRASES.map(function (p) { return esc(p[0]); }).join("|") + ")(?![A-Z0-9\\/\\-])", "g");
  var wordRe = /(?<![A-Z0-9\/\-.])[A-Z]{2,8}(?![A-Z0-9\/\-])/g;
  function decode(text) {
    var out = String(text);
    out = out.replace(/(\d(?:\.\d+)?)\s?NM\b/g, "$1 nautical miles").replace(/(\d)\s?FT\b/g, "$1 feet").replace(/(\d)\s?(MHZ|KHZ)\b/g, function (m, d, u) { return d + " " + (u === "MHZ" ? "MHz" : "kHz"); });
    out = out.replace(phraseRe, function (m) { for (var i = 0; i < PHRASES.length; i++) if (PHRASES[i][0] === m) return PHRASES[i][1]; return m; });
    out = out.replace(wordRe, function (w) { return Object.prototype.hasOwnProperty.call(WORDS, w) ? WORDS[w] : w; });
    return out;
  }
  var api = { decode: decode };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.NotamPlain = api;
})();
