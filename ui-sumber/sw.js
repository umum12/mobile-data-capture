/* Service worker MOBILE DATA CAPTURE — cache offline untuk TAMPILAN (bukan data).
 * Strategi: halaman & config = jaringan dulu (maks 4 dtk) lalu cache -> perubahan dari runPublishToGithub() langsung terlihat.
 * Font/ikon/pustaka pihak ketiga = dari cache dulu, diperbarui di latar. Panggilan API (script.google.com) tidak pernah di-cache. */
const CACHE = 'mdc-shell-v1';
const SHELL = ['./', 'index.html', 'tabel.html', 'config.js', 'manifest.webmanifest', 'favicon.svg', 'favicon-32.png', 'favicon-192.png'];
const NET_TIMEOUT = 4000;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function timeout(ms) { return new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); }); }

function networkFirst(req) {
  return caches.open(CACHE).then(function (c) {
    const net = fetch(req).then(function (res) {
      if (res && res.ok) c.put(req, res.clone());
      return res;
    });
    return Promise.race([net, timeout(NET_TIMEOUT)]).catch(function () {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return net.catch(function () { return offlinePage(); }); // tunggu jaringan bila tak ada cache
      });
    });
  });
}

function staleWhileRevalidate(req) {
  return caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      const net = fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(function () { return hit; });
      return hit || net;
    });
  });
}

function offlinePage() {
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>' +
    '<body style="font-family:sans-serif;padding:32px;text-align:center"><h2>Tidak ada sinyal</h2><p>Halaman ini belum tersimpan di HP. Sambungkan internet lalu buka lagi.</p></body>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname === 'script.google.com' || /\.googleusercontent\.com$/.test(u.hostname)) return; // API: langsung ke jaringan
  if (u.origin === self.location.origin) {
    if (/\.(html|js)$/.test(u.pathname) || u.pathname.endsWith('/') || req.mode === 'navigate') { e.respondWith(networkFirst(req)); return; }
    e.respondWith(staleWhileRevalidate(req)); return;
  }
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(u.hostname)) { e.respondWith(staleWhileRevalidate(req)); }
});
