// src/sw.js - Service Worker for offline caching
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
    caches.open(CACHE_NAME).then(cache => {
      // Add all assets to cache
      return cache.addAll(ASSETS).catch(error => {
        console.error('Cache addAll failed:', error);
        // Continue even if some assets fail to cache
      });
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME)
          .map(name => caches.delete(name))
      );
    })
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then(response => {
        // Don't cache non-successful responses or non-GET requests
        if (!response || response.status !== 200 || event.request.method !== 'GET') {
          return response;
        }
        // Clone the response before caching
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseClone);
        });
        return response;
      }).catch(() => {
        // Return cached fallback for failed fetches
        return cached;
      });
    })
  );
});
