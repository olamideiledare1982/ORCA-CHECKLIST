// ORCA Checklist service worker
// Bump VERSION whenever you change any file so devices pick up the update.
const VERSION = "orca-v284";
const ASSETS = [
  "./",
  "./index.html",
  "./navlog-calc.js",
  "./fm-calc.js",
  "./navlog.css",
  "./fmc-load.js",
  "./navlog-ui.js",
  "./routechart.js", "./routechart-data.js",
  "./ofp-highlight.js", "./notam-decode.js",
  "./fp-keypad.js",
  "./fp-core.js",
  "./fp-preflight.js",
  "./fp-etops.js",
  "./fp-inflight.js",
  "./fp-fuel.js",
  "./fp-calc.js",
  "./fp-nav.js",
  "./fp-oceanic.js",
  "./told-card.js",
  "./navlog-parser.js",
  "./selftest.html",
  "./vendor/pdf.min.js",
  "./vendor/pdf.worker.min.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    // cache:"reload" skips the browser's HTTP cache, so a new version can never be filled with stale copies of the old files
    caches.open(VERSION).then((c) => Promise.all(ASSETS.map((a) =>
      fetch(new Request(a, { cache: "reload" })).then((r) => { if (!r.ok) throw new Error(a + " " + r.status); return c.put(a, r); })
    ))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-first so the app opens instantly and works with no signal.
// Falls back to the network (and caches the result) for anything not precached.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(e.request)
        .then((res) => {
          if (res && res.ok && new URL(e.request.url).origin === location.origin) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => (e.request.mode === "navigate" ? caches.match("./index.html") : undefined));
    })
  );
});
