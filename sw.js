/* 오프라인 캐시 — 한 번 열면 인터넷 없이도 열린다. 파일을 바꾸면 VERSION 을 올릴 것. */
var VERSION = 'lk-v4';
var FILES = [
  './', 'index.html', 'css/app.css', 'js/data.js', 'js/core.js', 'js/render.js', 'js/app.js',
  'vendor/mathjax/tex-svg-full.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
/* 네트워크 우선, 안 되면 캐시 — 고친 내용이 바로 보이고, 오프라인에서도 열린다. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone();
    caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true });
  }));
});
