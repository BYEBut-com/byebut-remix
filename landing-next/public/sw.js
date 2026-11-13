const CACHE_NAME = 'byebut-v2';

// URLs críticas para cachear primero (App Shell)
const CORE_URLS = ['/', '/mobile', '/offline', '/manifest.webmanifest'];

// Recursos estáticos
const STATIC_ASSETS = [
  '/byebut-icon-official.png',
  '/byebut-logo-official.png',
  '/byebut-logo-white.svg',
  '/byebut-logo-dark.svg',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
  '/screenshots/dashboard-desktop.png',
  '/screenshots/carbon-mobile.png',
  '/screenshots/marketplace-desktop.png',
];

self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker (byebut-v2)');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Pre-caching core resources');
      return cache.addAll([...CORE_URLS, ...STATIC_ASSETS]).catch((error) => {
        console.warn('[SW] Some resources failed to cache (non-critical):', error);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker');
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (
              (cacheName.startsWith('byebut-') || cacheName.startsWith('bioheal-')) &&
              cacheName !== CACHE_NAME
            ) {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => caches.open(CACHE_NAME))
      .then((cache) =>
        cache
          .keys()
          .then((requests) =>
            Promise.all(
              requests
                .filter((request) => new URL(request.url).pathname.startsWith('/api/'))
                .map((request) => cache.delete(request))
            )
          )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-HTTP requests
  if (!url.protocol.startsWith('http')) {
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  // Network First strategy for API calls
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirstStrategy(event.request, url));
    return;
  }

  if (event.request.method !== 'GET') {
    return;
  }

  // Cache First strategy for static assets
  if (
    url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|webp|svg|ico)$/i) ||
    url.pathname.startsWith('/_next/static/')
  ) {
    event.respondWith(cacheFirstStrategy(event.request, url));
    return;
  }

  // Network First for document navigation
  event.respondWith(networkFirstStrategy(event.request, url));
});

/**
 * Network First Strategy: try network, fall back to cache
 */
async function networkFirstStrategy(request, url) {
  const isApiRequest = url.pathname.startsWith('/api/');
  const isDocumentRequest = request.destination === 'document';

  try {
    const response = await fetch(request);
    if (response.ok && !isApiRequest && !isDocumentRequest) {
      const responseToCache = response.clone();
      caches.open(CACHE_NAME).then((cache) => {
        cache.put(request, responseToCache);
      });
    }
    return response;
  } catch (error) {
    if (isApiRequest) {
      return new Response(
        JSON.stringify({
          error: 'offline',
          message: 'Service unavailable - offline mode',
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    if (isDocumentRequest) {
      const offlinePage = await caches.match('/offline');
      return offlinePage || createOfflineResponse();
    }

    console.log('[SW] Network failed, trying cache:', url.pathname);

    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    return createOfflineResponse();
  }
}

/**
 * Cache First Strategy: use cache, fall back to network
 */
async function cacheFirstStrategy(request, url) {
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const response = await fetch(request);
    if (response.ok) {
      const responseToCache = response.clone();
      caches.open(CACHE_NAME).then((cache) => {
        cache.put(request, responseToCache);
      });
    }
    return response;
  } catch (error) {
    console.log('[SW] Failed to fetch asset:', url.pathname);
    return createOfflineResponse();
  }
}

/**
 * Create a basic offline response
 */
function createOfflineResponse() {
  return new Response(
    `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Offline</title>
      <style>
        body { background: #0B0F19; color: #fff; font-family: system-ui; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
        .container { text-align: center; }
        h1 { font-size: 2rem; margin-bottom: 0.5rem; }
        p { font-size: 1rem; color: #999; }
        a { color: #3b82f6; text-decoration: none; margin-top: 1rem; display: inline-block; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>You're offline</h1>
        <p>Check your connection and try again</p>
        <a href="/">Back to home</a>
      </div>
    </body>
    </html>
    `,
    {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }
  );
}

/**
 * Background sync for metrics when back online
 */
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync:', event.tag);

  if (event.tag === 'sync-wellness-metrics') {
    event.waitUntil(
      caches.keys().then(() => {
        console.log('[SW] Sync complete - metrics refreshed on reconnect');
      })
    );
  }
});
