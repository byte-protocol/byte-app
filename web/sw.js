/* BYTE web app: keeps the app shell for offline start; calls to the gateway (/api) always go to the network. */
const CACHE = "byte-web-2";
const SHELL = ["./", "index.html", "app.css", "app.js", "ed25519.js", "manifest.webmanifest", "icons/logomark-free.svg", "icons/icon-180.png",
               "icons/icon-192.png", "icons/icon-512.png", "fonts/spacegrotesk.ttf", "fonts/ibmplexsans.ttf"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/api/")) return;
  // network first (new versions arrive at once), the cache only when offline
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
