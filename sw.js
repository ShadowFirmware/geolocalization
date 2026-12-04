// sw.js - Service Worker (App Shell con rutas relativas)
// Sin async/await: se usan Promesas encadenadas con .then()

const CACHE_NOMBRE = 'geo-pwa-v3';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './geo-helper.js',
  './app.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NOMBRE)
      // cache: 'reload' evita que el precaché tome copias viejas de la caché HTTP
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres
          .filter((nombre) => nombre !== CACHE_NOMBRE)
          .map((nombre) => caches.delete(nombre))
      ))
      .then(() => self.clients.claim())
  );
});

// Network First: con conexión siempre se sirve la versión más reciente
// (y se actualiza la caché); sin conexión se responde desde el App Shell.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // p. ej. enlaces a OpenStreetMap

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((respuestaRed) => {
        if (respuestaRed && respuestaRed.ok) {
          const copia = respuestaRed.clone();
          caches.open(CACHE_NOMBRE).then((cache) => cache.put(event.request, copia));
        }
        return respuestaRed;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true })
          .then((respuestaCache) => {
            if (respuestaCache) return respuestaCache;
            if (event.request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return new Response('', { status: 503, statusText: 'Sin conexión' });
          })
      )
  );
});
