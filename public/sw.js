// Keeps a copy of the app's own files so Fairshare opens with no connection.
//
// Network first: while online a person always gets the latest build, and every
// successful same-origin GET is copied into the cache. When the network fails,
// the cache answers. Data never passes through here; it lives in localStorage.
//
// Bump VERSION to drop every file cached by an older worker.
const VERSION = "v1";
const CACHE = `fairshare-${VERSION}`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("fairshare-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});
