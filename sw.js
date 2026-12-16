const PREFIX = `kapital-${self.registration.scope}-`;
const CACHE = PREFIX + 'v20';
const FILES = ['./', './index.html', './style.css', './startup.js', './app.js', './engine.js', './accounting.js', './personal.js', './operations.js', './ui.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const appRequests = () => FILES.map(file => new Request(new URL(file, self.registration.scope), { cache: 'reload' }));
self.addEventListener('install', event => {
  // Bypass the HTTP cache too, so a new worker never installs stale app files.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(appRequests())));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))),
    self.clients.claim(),
  ]));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
function offlineResponse() {
  return new Response('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KAPITAL</title><body style="margin:40px 24px;background:#f6f7f2;color:#1c3028;font:16px/1.6 -apple-system,sans-serif"><h1>KAPITAL</h1><p>Die Offline-Dateien fehlen. Bitte mit Internetverbindung erneut öffnen.</p><p>Bitte keine App- oder Websitedaten löschen. Dort liegt dein Spielstand.</p><button onclick="location.reload()" style="font:inherit;padding:12px">Erneut laden</button></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 });
}
async function appResponse(req) {
  try {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      // Check the entire shell: iOS may remove only some cached files. Serving
      // old HTML with freshly fetched modules could mix incompatible releases.
      const files = await Promise.all(FILES.map(file => cache.match(new URL(file, self.registration.scope))));
      const shell = files[0] || files[1];
      if (files.every(Boolean)) return shell;
      try {
        await cache.addAll(appRequests());
        const restored = await cache.match(new URL('./index.html', self.registration.scope));
        if (restored) return restored;
      } catch {
        // An intact HTML file still provides backup/export controls offline.
        if (shell) return shell;
      }
    } else {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
  } catch {
    // Cache Storage itself may be unavailable. The online app must still open.
  }
  try { return await fetch(req); }
  catch { return req.mode === 'navigate' ? offlineResponse() : Response.error(); }
}
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(appResponse(req));
});
