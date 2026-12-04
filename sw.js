/* App del Inspector BOOM · service worker: funciona sin señal en patio */
const CACHE = 'boom-inspector-1.2.a93f3b83';
const FILES = ["./", "index.html", "app.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png", "logo-white.png", "jspdf.umd.min.js", "libheif-bundle.js", "heic2any.min.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('boom-inspector-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // GitHub API y otros: siempre directo a la red
  if (req.mode === 'navigate') {
    // páginas: red primero (para recibir actualizaciones), copia guardada si no hay señal
    e.respondWith(
      fetch(req).then(r => {
        if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(url.pathname.endsWith('admin.html') ? req : './', cp)); }
        return r;
      }).catch(() => caches.match(url.pathname.endsWith('admin.html') ? req : './').then(r => r || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
      if (r.ok && r.type === 'basic') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return r;
    }))
  );
});
