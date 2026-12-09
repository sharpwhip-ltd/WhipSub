const CACHE = "whipsub-shell-v8";
const BASE = self.registration.scope;
const ASSETS = ["", "styles.css", "whipsub-compat.css", "app.js", "config.js", "manifest.webmanifest", "icon.svg"]
  .map(path => new URL(path, BASE).toString());

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith("whipsub-shell-") && key !== CACHE)
        .map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  const isNavigation = request.mode === "navigate";
  const isApplicationAsset = /\\.(?:js|css|webmanifest)$/.test(url.pathname);

  if (isNavigation || isApplicationAsset) {
    // Prefer current app code and pages; fall back to the cached shell when offline.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match(new URL("", BASE).toString()));
      }
    })());
    return;
  }

  // Stable icons and other shell assets can be served cache-first.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
