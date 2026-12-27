// Unit tests for the TAF period logic of ofp-highlight.js. All values are made up.
global.window = {}; global.document = { createElement: function () { return {}; }, head: { appendChild: function () {} } };
require("../ofp-highlight.js");
var P = window.OFPHL._pure, fails = 0, n = 0;
function check(ok, msg) { n++; if (!ok) { fails++; console.log("FAIL: " + msg); } }
var ref = Date.UTC(2026, 10, 16, 23, 50), z = function (d, h, m) { return Date.UTC(2026, 10, d, h, m || 0); };

var t1 = P.tafGroups("TAF 162300Z 1700/1724 24009KT 9999 SCT040 TX22/1713Z TN14/1707Z TEMPO 1712/1716 24015KT=", ref);
check(t1 && t1.groups.length === 2 && t1.groups[0].kind === "BASE" && t1.groups[1].kind === "TEMPO", "t1 groups: " + JSON.stringify(t1 && t1.groups.map(function (g) { return g.kind; })));
var r1 = P.relevant(t1, [{ a: z(17, 6, 55), b: z(17, 8, 55) }]);
check(r1.length === 1 && r1[0].kind === "BASE", "t1: only the base group is in force at 0655Z to 0855Z");
check(P.relevant(t1, [{ a: z(17, 12, 30), b: z(17, 13, 30) }]).length === 2, "t1: base and TEMPO are both in force at 1230Z to 1330Z");

var s2 = "TAF 162340Z 1700/1724 29008KT P6SM SKC BECMG 1700/1702 26005KT FM170700 23005KT P6SM SKC PROB30 1709/1712 1SM BR FM171500 26010KT P6SM SKC RMK NXT FCST BY 170300Z=";
var t2 = P.tafGroups(s2, ref);
check(t2 && t2.groups.map(function (g) { return g.kind; }).join() === "BASE,BECMG,FM,PROB,FM", "t2 kinds: " + (t2 && t2.groups.map(function (g) { return g.kind; }).join()));
var r2 = P.relevant(t2, [{ a: z(17, 6, 0), b: z(17, 9, 0) }]).map(function (g) { return g.kind; }).join();
check(r2 === "BECMG,FM", "t2 at 0600Z to 0900Z: " + r2);
check(P.relevant(t2, [{ a: z(17, 9, 30), b: z(17, 11, 0) }]).map(function (g) { return g.kind; }).join() === "FM,PROB", "t2 at 0930Z to 1100Z");
check(s2.slice(t2.groups[4].s0, t2.groups[4].s1).trim() === "FM171500 26010KT P6SM SKC", "t2: the last group stops before RMK");
check(t2.to === z(18, 0), "t2 validity end is 0000Z on the 18th, got " + new Date(t2.to).toISOString());

var t3 = P.tafGroups("TAF AMD KXXX 162300Z 1700/1724 24009KT 9999 SCT040 TX22/1713Z", ref);
check(t3 && t3.groups.length === 1, "t3: amended TAF with an airport code");
check(P.tafGroups("no forecast here", ref) === null, "t4: text with no TAF gives null");
// a TAF that crosses the end of the month
var t5 = P.tafGroups("TAF 302300Z 3100/0106 24009KT 9999 SCT040=", Date.UTC(2026, 10, 30, 23, 50));
check(t5 && t5.to === Date.UTC(2026, 11, 1, 6), "t5: month end rolls to December 1 0600Z, got " + (t5 && new Date(t5.to).toISOString()));
console.log(n + " TAF checks, " + fails + " failure(s)");
process.exit(fails ? 1 : 0);
