const PREFIX = `kapital-${self.registration.scope}-`;
const CACHE = PREFIX + 'v14';
const FILES = ['./', './index.html', './style.css', './startup.js', './app.js', './engine.js', './personal.js', './operations.js', './ui.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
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
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // Serve a coherent cached app shell, including navigation. New builds activate together.
  event.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
      // iOS can evict cached files while retaining the worker and local save.
      // A missing shell must reach the network instead of returning undefined.
      try {
        // Restore the whole shell atomically, including modules, for the next
        // offline launch. Do not fill a damaged cache one file at a time.
        await cache.addAll(appRequests());
        return await cache.match('./index.html');
      }
      catch {
        try { return await fetch(req); } catch {}
        return new Response('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KAPITAL</title><body style="margin:40px 24px;background:#f6f7f2;color:#1c3028;font:16px/1.6 -apple-system,sans-serif"><h1>KAPITAL</h1><p>Die Offline-Dateien fehlen. Bitte mit Internetverbindung erneut öffnen.</p><p>Bitte keine App- oder Websitedaten löschen. Dort liegt dein Spielstand.</p><button onclick="location.reload()" style="font:inherit;padding:12px">Erneut laden</button></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 });
      }
    }
    return fetch(req);
  }));
});
