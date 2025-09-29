// sw.js — MEGA STORE 360
const SW_VERSION = 'v4-2025-09-29';
const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SW_VERSION).then(cache => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.map(k => (k !== SW_VERSION ? caches.delete(k) : Promise.resolve())))
    ).then(() => self.clients.claim())
  );
});

const isImage = (url) => /\.(png|jpg|jpeg|gif|webp|avif|svg)(\?.*)?$/i.test(url);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle GET
  if (req.method !== 'GET') return;

  // Network-first for images and dynamic data (Firestore/gstatic)
  const networkFirstHosts = ['firestore.googleapis.com', 'www.googleapis.com', 'gstatic.com', 'firebaseio.com'];
  const isDynamic = networkFirstHosts.some(h => url.hostname.includes(h)) || isImage(url.pathname);

  if (isDynamic) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        const cache = await caches.open(SW_VERSION);
        cache.put(req, fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(SW_VERSION);
        const cached = await cache.match(req);
        if (cached) return cached;
        // Fallback to app shell
        return caches.match('/index.html');
      }
    })());
    return;
  }

  // Cache-first for app shell
  event.respondWith((async () => {
    const cache = await caches.open(SW_VERSION);
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const fresh = await fetch(req);
      cache.put(req, fresh.clone());
      return fresh;
    } catch (e) {
      return caches.match('/index.html');
    }
  })());
});
