import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync("public/sw.js", "utf8");
const listeners = new Map();
const entries = new Map();
const deletedCaches = [];
let cacheWrites = 0;
let networkFails = false;

const keyOf = value => typeof value === "string" ? value : value.url;
const cache = {
  async addAll(urls) {
    for (const url of urls) entries.set(url, { ok: true, url, clone() { return this; } });
  },
  async put(request, response) {
    cacheWrites += 1;
    entries.set(keyOf(request), response);
  },
  async match(request) {
    return entries.get(keyOf(request));
  }
};
const cachesMock = {
  async open() { return cache; },
  async keys() { return ["whipsub-shell-v8", "unrelated-cache"]; },
  async delete(name) { deletedCaches.push(name); return name === "whipsub-shell-v8"; },
  async match(request) { return cache.match(request); }
};
const selfMock = {
  location: { origin: "https://whipsub.test" },
  registration: { scope: "https://whipsub.test/" },
  clients: { async claim() {} },
  async skipWaiting() {},
  addEventListener(name, callback) { listeners.set(name, callback); }
};
const context = {
  self: selfMock,
  caches: cachesMock,
  URL,
  fetch: async request => {
    if (networkFails) throw new Error("offline");
    return { ok: true, url: keyOf(request), clone() { return this; } };
  }
};
vm.runInNewContext(source, context, { filename: "public/sw.js" });

let installPromise;
listeners.get("install")({ waitUntil(promise) { installPromise = promise; } });
await installPromise;
assert.ok(entries.has("https://whipsub.test/"), "install must precache the public app shell");

let activatePromise;
listeners.get("activate")({ waitUntil(promise) { activatePromise = promise; } });
await activatePromise;
assert.ok(deletedCaches.includes("whipsub-shell-v8"), "activation must remove outdated WhipSub shell caches");
assert.ok(!deletedCaches.includes("unrelated-cache"), "activation must preserve caches owned by other applications");

const writesBeforePrivateRequest = cacheWrites;
let interceptedPost = false;
listeners.get("fetch")({
  request: { method: "POST", url: "https://whipsub.test/api/order", mode: "same-origin" },
  respondWith() { interceptedPost = true; }
});
assert.equal(interceptedPost, false, "non-GET requests must bypass service-worker caching and interception");

let interceptedCrossOrigin = false;
listeners.get("fetch")({
  request: { method: "GET", url: "https://payments.example.test/session", mode: "cors" },
  respondWith() { interceptedCrossOrigin = true; }
});
assert.equal(interceptedCrossOrigin, false, "cross-origin requests must bypass the same-origin app cache");

let privateResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/api/private-profile", mode: "same-origin" },
  respondWith(promise) { privateResponse = promise; }
});
await privateResponse;
assert.equal(cacheWrites, writesBeforePrivateRequest, "private same-origin API responses must never be cached");
assert.equal((await privateResponse).url, "https://whipsub.test/api/private-profile",
  "private same-origin requests must receive their network response rather than the cached app shell");

let appResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/app.js", mode: "same-origin" },
  respondWith(promise) { appResponse = promise; }
});
await appResponse;
assert.ok(cacheWrites > writesBeforePrivateRequest, "public app-shell assets should refresh the cache");

let versionedAssetResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/app.js?v=run20", mode: "same-origin" },
  respondWith(promise) { versionedAssetResponse = promise; }
});
await versionedAssetResponse;
let versionedCssResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/whipsub-compat.css?v=run17", mode: "same-origin" },
  respondWith(promise) { versionedCssResponse = promise; }
});
await versionedCssResponse;
networkFails = true;
let versionedOfflineResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/app.js?v=run20", mode: "same-origin" },
  respondWith(promise) { versionedOfflineResponse = promise; }
});
assert.equal((await versionedOfflineResponse).url, "https://whipsub.test/app.js?v=run20",
  "versioned public assets must resolve from their normalized offline cache entry");
let versionedCssOfflineResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/whipsub-compat.css?v=run17", mode: "same-origin" },
  respondWith(promise) { versionedCssOfflineResponse = promise; }
});
assert.equal((await versionedCssOfflineResponse).url, "https://whipsub.test/whipsub-compat.css?v=run17",
  "versioned stylesheet URLs must resolve from their normalized offline cache entry");


let offlineResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/", mode: "navigate" },
  respondWith(promise) { offlineResponse = promise; }
});
const fallback = await offlineResponse;
assert.equal(fallback.url, "https://whipsub.test/", "offline root navigation must fall back to the cached public shell");

let privateOfflineResponse;
listeners.get("fetch")({
  request: { method: "GET", url: "https://whipsub.test/api/private-account", mode: "same-origin" },
  respondWith(promise) { privateOfflineResponse = promise; }
});
await assert.rejects(privateOfflineResponse, /offline/,
  "offline private API requests must fail closed instead of returning cached application content");
assert.equal(cacheWrites, writesBeforePrivateRequest + 3,
  "offline private requests must not write application-shell or private data into Cache Storage");

console.log("WhipSub service-worker privacy, network isolation and offline contract passed.");
