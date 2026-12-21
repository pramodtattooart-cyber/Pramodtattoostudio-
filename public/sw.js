// JobConnect Pro Service Worker — Safe App Shell & Offline Fallback
// Strictly never caches private user/admin/worker data, Firebase auth, or API responses.

const CACHE_VERSION = 'jcp-pwa-v3';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

const PRECACHE_URLS = [
  '/offline',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/icon.svg',
  '/favicon.ico',
];

const PRIVATE_OR_SENSITIVE_PREFIXES = [
  '/api/',
  '/admin',
  '/candidate',
  '/login',
  '/admin-login',
  '/signup',
  '/__/',
];

const BLOCKED_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebasestorage.googleapis.com',
  'googleapis.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isPrivateOrApiRequest(url) {
  if (BLOCKED_HOSTS.some((host) => url.hostname.endsWith(host))) return true;
  return PRIVATE_OR_SENSITIVE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

function isStaticAsset(url) {
  if (url.pathname.startsWith('/_next/')) return false;
  return (
    url.pathname.startsWith('/images/') ||
    /\.(png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept or cache Firebase, Auth, API, or private dashboard requests
  if (isPrivateOrApiRequest(url)) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(() => caches.match('/offline'))
      );
    }
    return;
  }

  // Only handle same-origin requests for caching
  if (url.origin !== self.location.origin) return;

  // Navigation requests: Network-first, fallback to branded /offline page (never stale private HTML)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const offlineResp = await caches.match('/offline');
        if (offlineResp) return offlineResp;
        return new Response(
          '<!doctype html><html><head><meta charset="utf-8"/><title>Offline — JobConnect Pro</title></head><body style="font-family:sans-serif;text-align:center;padding:48px;"><h1>You are offline</h1><p>Please reconnect to continue using JobConnect Pro.</p></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      })
    );
    return;
  }

  // Static public assets: Stale-While-Revalidate
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
