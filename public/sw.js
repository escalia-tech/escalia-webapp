/*
 * Escalia service worker (FR-TEN-01 BR-9, AC-7). Keeps the tenant's own lease pages for offline reading and the
 * app's built files; nothing else. Pages: network first, the last copy when offline. Built files: cache first.
 * The page cache is emptied by the app at sign-in, sign-out and whenever the signed-in session changes.
 * Keep the names and rules in sync with src/lib/pwa/offline.ts.
 */
const PAGES_CACHE = "escalia-tenant-pages-v1";
const ASSETS_CACHE = "escalia-assets-v1";
const LOCALE_PREFIX = /^\/(fr-CA|en-CA)(?=\/|$)/;

function isOfflinePage(pathname) {
  const path = pathname.replace(LOCALE_PREFIX, "") || "/";
  return /^\/tenant(\/[0-9a-f-]{36})?\/?$/.test(path);
}

function isBuildAsset(pathname) {
  return pathname.startsWith("/_next/static/") || pathname.startsWith("/branding/");
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => ![PAGES_CACHE, ASSETS_CACHE].includes(name)).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-pages") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && isOfflinePage(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected) {
            const copy = response.clone();
            event.waitUntil(caches.open(PAGES_CACHE).then((cache) => cache.put(url.pathname, copy)));
          }
          return response;
        })
        .catch(() => caches.match(url.pathname, { cacheName: PAGES_CACHE }).then((hit) => hit || Response.error())),
    );
    return;
  }

  if (isBuildAsset(url.pathname)) {
    event.respondWith(
      caches.match(request, { cacheName: ASSETS_CACHE }).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(caches.open(ASSETS_CACHE).then((cache) => cache.put(request, copy)));
            }
            return response;
          }),
      ),
    );
  }
});

/* Web push (FR-COM-02 BR-4). The message carries a title and a generic line only: no amounts, no addresses. */
self.addEventListener("push", (event) => {
  let message = { title: "Escalia", body: "" };
  try {
    message = { ...message, ...event.data.json() };
  } catch {
    // An unreadable payload still shows the generic title.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, { body: message.body, icon: "/branding/icons/icon-192.png" }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});
