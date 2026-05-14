// src/sw.js
/* src/sw.js - Service Worker for offline caching */
const CACHE_NAME = 'protocoller-v1';
const ASSETS = [
  './',
  'index.html',
  'css/styles.css',
  'js/db.js',
  'js/swipe.js',
  'js/utils.js',
  'js/app.js',
  'html/protocols-list.html',
  'html/protocol-edit.html',
  'html/history-list.html',
  'html/execution.html',
  'html/history-detail.html'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  );
});
