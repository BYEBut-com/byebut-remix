const CACHE_NAME = 'byebut-v3';
const RUST_SIDECAR_API = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

// URLs críticas para cachear primero
const CORE_URLS = ['/', '/auth', '/dashboard', '/privacy-center', '/manifest.json', '/offline'];

// URLs de API de Rust Sidecar para cachear
const API_URLS = ['/api/landing/metrics', '/api/landing/health'];

// Recursos estáticos
const STATIC_ASSETS = [
  '/byebut-icon-official.png',
  '/byebut-logo-official.png',
  '/byebut-logo-white.svg',
  '/byebut-logo-dark.svg',
  '/screenshots/dashboard-desktop.png',
  '/screenshots/carbon-mobile.png',
  '/screenshots/marketplace-desktop.png',
];

self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Caching core resources');
      return cache.addAll([...CORE_URLS, ...STATIC_ASSETS]);
    })
  );
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Solo cachear requests GET con protocolo http o https
        if (event.request.method === 'GET' && url.protocol.startsWith('http')) {
          // Cache la respuesta fresca para uso offline
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }

        return response;
      })
      .catch((error) => {
        console.log('[SW] Network failed, trying cache:', error);

        // Si la red falla, intentar caché
        return caches
          .match(event.request)
          .then((cachedResponse) => {
            if (cachedResponse) {
              console.log('[SW] Serving from cache:', event.request.url);
              return cachedResponse;
            }

            // Si no hay caché, servir página offline
            if (event.request.destination === 'document') {
              return caches
                .match('/offline')
                .then((offlineResponse) => {
                  return offlineResponse || new Response('Offline', { status: 503 });
                })
                .catch(() => new Response('Offline', { status: 503 }));
            }

            // Para requests de API, retornar error con indicador de offline
            if (url.pathname.startsWith('/api/')) {
              return new Response(
                JSON.stringify({
                  error: 'offline',
                  message: 'Rust Sidecar unavailable - serving cached data',
                }),
                {
                  status: 503,
                  headers: { 'Content-Type': 'application/json' },
                }
              );
            }

            return new Response('Not available', { status: 503 });
          })
          .catch(() => new Response('Not available', { status: 503 }));
      })
  );
});

// Background sync para datos con Rust Sidecar cuando vuelve online
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync event:', event.tag);

  if (event.tag === 'sync-metrics') {
    event.waitUntil(
      fetch(`${RUST_SIDECAR_API}/api/landing/metrics`)
        .then((response) => response.json())
        .then((data) => {
          // Actualizar caché con datos frescos
          return caches.open(CACHE_NAME).then((cache) => {
            return cache.put('/api/landing/metrics', new Response(JSON.stringify(data)));
          });
        })
        .catch((error) => {
          console.error('[SW] Failed to sync metrics:', error);
        })
    );
  }
});

// Periodic sync cada 5 minutos cuando online
setInterval(
  () => {
    if (navigator.onLine) {
      self.registration.sync.register('sync-metrics');
    }
  },
  5 * 60 * 1000
);
