// Service worker: makes the app installable and keeps your labels readable, and printable, offline.
const VERSION = 'v8';
const SHELL = `shell-${VERSION}`;
const DATA = 'data-v1';
const SHELL_FILES = ['/', '/app.js', '/util.js', '/labels.js', '/steps.js', '/icons.js', '/starter.js', '/qr-lib.js', '/styles.css', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/fonts/poppins-latin-500-normal.woff2', '/fonts/poppins-latin-700-normal.woff2'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL, DATA]);
    for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith('/android/')) return; // the Android app's file: large, and always wanted fresh
  if (url.pathname.startsWith('/api/')) return event.respondWith(networkFirst(req, DATA));
  if (req.mode === 'navigate') return event.respondWith(navigation(req));
  event.respondWith(shellFile(req));
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req);
    return hit || new Response(JSON.stringify({ error: "You're offline and this hasn't been opened before" }), {
      status: 503, headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Network first, so the page, scripts and styles always come from the same version.
async function shellFile(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(new URL(req.url).pathname, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || new Response('Offline', { status: 503 });
  }
}

async function navigation(req) {
  try {
    return await fetch(req);
  } catch {
    const cache = await caches.open(SHELL);
    return (await cache.match('/')) || new Response('Offline', { status: 503 });
  }
}
