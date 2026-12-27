const { decode } = require("../notam-decode.js");
let fails = 0, n = 0;
function eq(a, b) { n++; if (a !== b) { fails++; console.log("FAIL\n  got  " + a + "\n  want " + b); } }
eq(decode("RWY 22R ALS U/S"), "runway 22R approach lighting system unserviceable");
eq(decode("NAV ILS RWY 22L CAT II NA"), "navigation instrument landing system runway 22L CAT II not authorized");
eq(decode("TWY R BTN TWY Y AND RWY 11/29 CLSD"), "taxiway R between taxiway Y AND runway 11/29 closed");
eq(decode("VOR DCA/WASHINGTON 111MHZ NOT MNT"), "VOR DCA/WASHINGTON 111 MHz not monitored");
eq(decode("OBST CRANE 404055N0741123W (1.2NM SW EWR) 150FT (136FT AGL)"), "obstacle CRANE 404055N0741123W (1.2 nautical miles southwest EWR) 150 feet (136 feet above ground level)");
eq(decode("SVC MBST/WS DETECTION SYSTEM NOT AVBL"), "service MBST/WS DETECTION SYSTEM not available");
eq(decode("UNKNOWNWORD FOO"), "UNKNOWNWORD FOO");
console.log(n + " plain-language checks, " + fails + " failure(s)"); process.exit(fails ? 1 : 0);
