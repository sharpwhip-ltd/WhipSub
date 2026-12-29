const CACHE = "whipsub-shell-v21";
const BASE = self.registration.scope;
const SHELL_PATHS = [
  "", "styles.css", "whipsub-compat.css", "app.js",
  "config.js", "manifest.webmanifest", "icon.svg"
];
const SHELL_URLS = new Set(SHELL_PATHS.map(path => new URL(path, BASE).pathname));
const SHELL_ASSETS = SHELL_PATHS.map(path => new URL(path, BASE).toString());
const APP_SHELL_PATH = new URL("", BASE).pathname;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key.startsWith("whipsub-shell-") && key !== CACHE)
        .map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  const isShellNavigation = request.mode === "navigate" && url.pathname === APP_SHELL_PATH;
  const isShellAsset = SHELL_URLS.has(url.pathname);

  if (isShellNavigation || isShellAsset) {
    // Normalize query strings so versioned HTML asset URLs can use the
    // unversioned shell entries populated during install.
    const cacheKey = new URL(url.pathname, self.location.origin).toString();
    // Only the public application shell is cached. Always prefer the network.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(cacheKey, response.clone());
        return response;
      } catch {
        return (await cache.match(cacheKey)) ||
          (isShellNavigation ? await cache.match(new URL("", BASE).toString()) : undefined) ||
          Promise.reject(new Error("WhipSub application shell is unavailable offline."));
      }
    })());
    return;
  }

  // Dynamic same-origin pages and API responses may contain private data: never cache them.
  event.respondWith(fetch(request));
});
