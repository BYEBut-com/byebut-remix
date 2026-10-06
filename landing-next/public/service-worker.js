// Service Worker con estrategias de caching para ByeBut PWA
// Implementa: network-first para APIs, cache-first para assets, network-first para HTML

const CACHE_VERSION = 'v3';
const CACHE_NAMES = {
  html: `byebut-html-${CACHE_VERSION}`,
  api: `byebut-api-${CACHE_VERSION}`,
  assets: `byebut-assets-${CACHE_VERSION}`,
};

const PRECACHE_URLS = ['/', '/dashboard', '/offline', '/manifest.webmanifest'];

const API_TIMEOUT = 10000; // 10 segundos

// Función auxiliar: timeout para fetch
function fetchWithTimeout(request, timeout = API_TIMEOUT) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Request timeout')), timeout)),
  ]);
}

// EVENT: INSTALL
self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker...');
  event.waitUntil(
    caches
      .open(CACHE_NAMES.html)
      .then((cache) => {
        console.log('[SW] Precaching HTML resources');
        return cache.addAll(PRECACHE_URLS).catch((err) => {
          console.warn('[SW] Precache error (non-blocking):', err);
          // No lanzar error si algún precache falla
          return Promise.resolve();
        });
      })
      .then(() => {
        console.log('[SW] Skipping waiting');
        return self.skipWaiting();
      })
  );
});

// EVENT: ACTIVATE
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker...');
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        console.log('[SW] Available caches:', cacheNames);
        return Promise.all(
          cacheNames.map((cacheName) => {
            // Limpiar caches viejos
            if (!Object.values(CACHE_NAMES).includes(cacheName)) {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('[SW] Claiming clients');
        return self.clients.claim();
      })
  );
});

// EVENT: FETCH
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // No cachear requests que no sean GET o no sean http(s)
  if (request.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // Estrategia 1: API calls (/api/*) → NETWORK-FIRST con timeout
  // EXCEPT: /api/agent/ routes go to external Rust sidecar (port 8080)
  if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/agent/')) {
    console.log('[SW] Network-first (API):', url.pathname);
    event.respondWith(
      fetchWithTimeout(request, API_TIMEOUT)
        .then((response) => {
          // Si OK, cachear + retornar
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAMES.api).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Si fetch falla, buscar en cache
          return caches
            .match(request)
            .then((cachedResponse) => {
              if (cachedResponse) {
                console.log('[SW] Serving from API cache:', url.pathname);
                return cachedResponse;
              }
              // Si no en cache, retornar JSON de error 503
              return new Response(JSON.stringify({ error: 'Service Unavailable' }), {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'application/json' },
              });
            })
            .catch(
              () =>
                new Response(JSON.stringify({ error: 'Service Unavailable' }), {
                  status: 503,
                  headers: { 'Content-Type': 'application/json' },
                })
            );
        })
    );
    return;
  }

  // /api/agent/ routes go directly to network (external Rust sidecar)
  if (url.pathname.startsWith('/api/agent/')) {
    console.log('[SW] Bypass cache for external agent API:', url.pathname);
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(JSON.stringify({ error: 'Agent unavailable' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );
    return;
  }

  // Estrategia 2: Assets (JS, CSS, fonts, images) → CACHE-FIRST
  if (
    url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|gif|woff|woff2|ttf|eot|ico)(\?.*)?$/) ||
    url.pathname.includes('/fonts/') ||
    url.pathname.includes('/assets/')
  ) {
    console.log('[SW] Cache-first (asset):', url.pathname);
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          console.log('[SW] Serving from asset cache:', url.pathname);
          return cachedResponse;
        }
        // Si no en cache, fetch + cache + retornar
        return fetch(request)
          .then((response) => {
            if (!response.ok) {
              return response;
            }
            const responseClone = response.clone();
            caches.open(CACHE_NAMES.assets).then((cache) => {
              cache.put(request, responseClone);
            });
            return response;
          })
          .catch(() => {
            // Si fetch falla y no hay cache, retornar error
            console.warn('[SW] Asset not available:', url.pathname);
            return new Response('Asset not available', { status: 404 });
          })
          .catch(() => new Response('Asset not available', { status: 404 }));
      })
    );
    return;
  }

  // Estrategia 3: HTML (navegación) → NETWORK-FIRST
  if (request.headers.get('accept')?.includes('text/html') || url.pathname === '/') {
    console.log('[SW] Network-first (HTML):', url.pathname);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAMES.html).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Si fetch falla, buscar en cache
          return caches
            .match(request)
            .then((cachedResponse) => {
              if (cachedResponse) {
                console.log('[SW] Serving from HTML cache:', url.pathname);
                return cachedResponse;
              }
              // Si no en cache, servir página offline
              console.log('[SW] Fallback to offline page');
              return caches
                .match('/offline')
                .then((offlineResponse) => {
                  if (offlineResponse) {
                    return offlineResponse;
                  }
                  // Último recurso: respuesta genérica
                  return new Response('Offline', { status: 503 });
                })
                .catch(() => new Response('Offline', { status: 503 }));
            })
            .catch(() => new Response('Offline', { status: 503 }));
        })
    );
    return;
  }

  // Para otros tipos de requests, usar network-first genérico
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && request.method === 'GET') {
          const responseClone = response.clone();
          caches.open(CACHE_NAMES.assets).then((cache) => {
            cache.put(request, responseClone);
          });
        }
        return response;
      })
      .catch((error) => {
        console.warn('[SW] Fetch failed for:', request.url, error);
        return caches
          .match(request)
          .then(
            (cachedResponse) => cachedResponse || new Response('Not available', { status: 503 })
          )
          .catch(() => new Response('Not available', { status: 503 }));
      })
  );
});
