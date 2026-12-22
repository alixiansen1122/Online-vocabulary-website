const CACHE = "ielts-offline-v5";
const ART = "reader-public-art-v1";
const OFFLINE = "/offline.html";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE, { cache: "reload" }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key === "reader-kokoro-v1" || (key.startsWith("ielts-offline-") && key !== CACHE)).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
// Never cache account pages, OAuth redirects, API responses or user data.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "GET" && url.origin === self.location.origin && !url.search &&
      /^\/memory-images\/[a-z0-9_-]+-[0-9a-f]{12}\.webp$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(ART).catch(() => null);
      const cached = await cache?.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (cache && response.status === 200 && response.headers.get("content-type")?.startsWith("image/webp")) {
        try {
          await cache.put(event.request, response.clone());
          const keys = await cache.keys();
          for (const old of keys.slice(0, Math.max(0,keys.length - 100))) await cache.delete(old);
        } catch { /* A full device can still display the network image. */ }
      }
      return response;
    })());
    return;
  }
  if (event.request.method !== "GET" || event.request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname !== "/") return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(OFFLINE)) || new Response("当前离线，请连接网络后重试。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })));
});
