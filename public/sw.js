/* LANOS Progressive Web App Service Worker (v3 — deploy-safe, zero stale Next.js chunks) */

const CACHE_VERSION = "lanos-pwa-v4";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const USER_READ_CACHE = `${CACHE_VERSION}-read`;

/* Only precache version-independent static assets — NEVER HTML pages or _next/static chunks */
const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/brand/lanos-mark.png",
  "/brand/lanos-wordmark.png",
  "/brand/lanos-final-bg.jpg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon.svg",
];

const SAFE_OFFLINE_READ_PREFIXES = ["/api/study", "/api/history", "/api/think", "/api/exam"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== USER_READ_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (type === "CLEAR_USER_CACHE") {
    event.waitUntil(caches.delete(USER_READ_CACHE));
  } else if (type === "PURGE_ALL_CACHES") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // CRITICAL: Never intercept Next.js content-hashed JS/CSS chunks or RSC payloads —
  // Vercel CDN handles immutable chunk caching cleanly and prevents post-deploy ChunkLoadError.
  if (url.pathname.startsWith("/_next/") || url.searchParams.has("_rsc")) {
    return;
  }

  // Never cache authentication, OAuth callbacks, temporary chat, verification, waitlist, or GDPR export endpoints
  if (
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/api/auth") ||
    url.pathname.startsWith("/api/think/temp") ||
    url.pathname.startsWith("/api/profile") ||
    url.pathname.startsWith("/api/waitlist") ||
    url.pathname.startsWith("/api/feedback")
  ) {
    return;
  }

  // 1. Page navigations: Always fresh from network; only show /offline.html when genuinely offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match("/offline.html");
        return (
          offline ||
          new Response("Offline — please reconnect to use LANOS AI.", {
            status: 503,
            headers: { "Content-Type": "text/plain" },
          })
        );
      })
    );
    return;
  }

  // 2. Version-independent brand & PWA icon assets: Cache-First with background refresh
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // 3. Safe read-only GET API responses: Network-First with offline fallback
  if (SAFE_OFFLINE_READ_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(USER_READ_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({
              error: "You are offline. Reconnect to generate new AI challenges or exams.",
              offline: true,
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        })
    );
  }
});
