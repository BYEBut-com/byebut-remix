/**
 * Service Worker para ByeBut - Agente del Menor (PWA)
 * 
 * Proporciona funcionalidad offline básica, caching y enforcement de curfew
 * para que el agente funcione incluso sin conexión temporal
 */

const CACHE_NAME = 'byebut-child-agent-v3';
const urlsToCache = [
  '/',
  '/manifest.json'
];

// Heartbeat configuration
const HEARTBEAT_INTERVAL = 15000; // 15 seconds (reduced from 30s for more aggressive monitoring)
let heartbeatIntervalId = null;
let isCurfewActive = false;
let curfewData = null;
let consecutiveHeartbeatFailures = 0;
let lastSuccessfulHeartbeat = null;

// Instalación del service worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(urlsToCache))
  );
  // Iniciar heartbeat inmediatamente
  startHeartbeat();
});

// Activación del service worker
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  // Asegurar que el heartbeat esté corriendo
  startHeartbeat();
});

// ─── HEARTBEAT SYSTEM ────────────────────────────────────────────────

function startHeartbeat() {
  if (heartbeatIntervalId) {
    clearInterval(heartbeatIntervalId);
  }
  
  // Heartbeat inmediato al iniciar
  sendHeartbeat();
  
  // Heartbeat cada 30 segundos
  heartbeatIntervalId = setInterval(() => {
    sendHeartbeat();
  }, HEARTBEAT_INTERVAL);
  
  console.log('[SW] Heartbeat iniciado - intervalo:', HEARTBEAT_INTERVAL, 'ms');
}

async function sendHeartbeat() {
    try {
    // Obtener datos del usuario del localStorage vía clients
    const clients = await self.clients.matchAll();
    if (clients.length === 0) {
      console.log('[SW] No hay clientes activos, heartbeat en pausa');
      return;
    }
    
    const client = clients[0];
    
    // Enviar mensaje al cliente para obtener datos de autenticación
    const authData = await sendMessageToClient(client, {
      type: 'GET_AUTH_DATA'
    });
    
    if (!authData || !authData.token) {
      console.log('[SW] No hay autenticación, heartbeat omitido');
      return;
    }
    
    // Determinar la URL del backend
    const backendUrl = await getBackendUrl();
    
    // Enviar heartbeat al backend
    const response = await fetch(`${backendUrl}/api/heartbeat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authData.token}`
      },
      body: JSON.stringify({
        device_id: authData.deviceId || 'unknown',
        timestamp: Date.now(),
        user_id: authData.userId
      })
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('[SW] Heartbeat exitoso:', data);
      
      // Reset failure counter on success
      consecutiveHeartbeatFailures = 0;
      lastSuccessfulHeartbeat = new Date();
      
      // Verificar si hay curfew activo
      if (data.curfew_active) {
        if (!isCurfewActive) {
          // Curfew acaba de activarse
          isCurfewActive = true;
          curfewData = data.curfew_data;
          await activateCurfewOverlay(data.curfew_data);
        }
      } else {
        if (isCurfewActive) {
          // Curfew acaba de desactivarse
          isCurfewActive = false;
          curfewData = null;
          await deactivateCurfewOverlay();
        }
      }
    } else if (response.status === 404) {
      // El endpoint de heartbeat no existe - desactivar heartbeat para evitar errores
      console.warn('[SW] Endpoint de heartbeat no encontrado (404), desactivando heartbeat');
      if (heartbeatIntervalId) {
        clearInterval(heartbeatIntervalId);
        heartbeatIntervalId = null;
      }
      return;
    } else {
      console.error('[SW] Heartbeat falló:', response.status);
      consecutiveHeartbeatFailures++;
      
      // If multiple consecutive failures, notify parent
      if (consecutiveHeartbeatFailures >= 3) {
        console.warn('[SW] Múltiples fallos de heartbeat consecutivos:', consecutiveHeartbeatFailures);
        await notifyParentAboutHeartbeatFailure(authData.deviceId, consecutiveHeartbeatFailures);
      }
    }
  } catch (error) {
    console.error('[SW] Error en heartbeat:', error);
    consecutiveHeartbeatFailures++;
    
    // If multiple consecutive failures, notify parent
    if (consecutiveHeartbeatFailures >= 3) {
      console.warn('[SW] Múltiples errores de heartbeat consecutivos:', consecutiveHeartbeatFailures);
      // Try to notify parent even if we don't have auth data
      const clients = await self.clients.matchAll();
      if (clients.length > 0) {
        const authData = await sendMessageToClient(clients[0], {
          type: 'GET_AUTH_DATA'
        });
        if (authData?.deviceId) {
          await notifyParentAboutHeartbeatFailure(authData.deviceId, consecutiveHeartbeatFailures);
        }
      }
    }
    
    // Si falla el heartbeat, mantener el estado actual de curfew
    // para evitar que el menor pueda saltarse el bloqueo por desconexión
  }
}

async function getBackendUrl() {
  // Intentar obtener la URL del backend del cliente
  const clients = await self.clients.matchAll();
  if (clients.length > 0) {
    const urlInfo = await sendMessageToClient(clients[0], {
      type: 'GET_BACKEND_URL'
    });
    if (urlInfo && urlInfo.backendUrl) {
      return urlInfo.backendUrl;
    }
  }
  // Fallback a localhost
  return 'http://localhost:3001';
}

function sendMessageToClient(client, message) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      resolve(event.data);
    };
    client.postMessage(message, [channel.port2]);
  });
}

// ─── CURFEW ENFORCEMENT ────────────────────────────────────────────────

async function activateCurfewOverlay(curfewData) {
  console.log('[SW] Activando overlay de curfew:', curfewData);
  
  const clients = await self.clients.matchAll();
  for (const client of clients) {
    client.postMessage({
      type: 'CURFEW_ACTIVATED',
      data: curfewData
    });
  }
}

async function deactivateCurfewOverlay() {
  console.log('[SW] Desactivando overlay de curfew');
  
  const clients = await self.clients.matchAll();
  for (const client of clients) {
    client.postMessage({
      type: 'CURFEW_DEACTIVATED'
    });
  }
}

async function notifyParentAboutHeartbeatFailure(deviceId, failureCount) {
  console.log('[SW] Notificando al padre sobre fallos de heartbeat:', deviceId, failureCount);
  
  try {
    const backendUrl = await getBackendUrl();
    const clients = await self.clients.matchAll();
    
    if (clients.length === 0) return;
    
    const authData = await sendMessageToClient(clients[0], {
      type: 'GET_AUTH_DATA'
    });
    
    if (!authData?.token) return;
    
    // Send notification to backend about heartbeat failure
    await fetch(`${backendUrl}/api/heartbeat/failure`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authData.token}`
      },
      body: JSON.stringify({
        device_id: deviceId || 'unknown',
        failure_count: failureCount,
        last_successful_heartbeat: lastSuccessfulHeartbeat,
        timestamp: Date.now()
      })
    });
    
    console.log('[SW] Notificación de fallo enviada al backend');
  } catch (error) {
    console.error('[SW] Error al notificar fallo de heartbeat:', error);
  }
}

// Interceptación de requests
self.addEventListener('fetch', (event) => {
  // No interceptar solicitudes de API, WebSocket, Supabase o solicitudes externas
  // PERMITIR heartbeat API para el enforcement
  if (event.request.url.includes('/api/') && !event.request.url.includes('/api/heartbeat')) {
    return;
  }
  if (event.request.url.includes('ws://') || 
      event.request.url.includes('wss://') ||
      event.request.url.includes('supabase.co') ||
      event.request.url.includes('auth/v1') ||
      !event.request.url.startsWith('http://localhost')) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Cache hit - return response
        if (response) {
          return response;
        }

        // Clone the request
        const fetchRequest = event.request.clone();

        return fetch(fetchRequest).then((response) => {
          // Check if valid response
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }

          // Clone the response
          const responseToCache = response.clone();

          caches.open(CACHE_NAME)
            .then((cache) => {
              cache.put(event.request, responseToCache);
            });

          return response;
        }).catch(() => {
          // Si falla el fetch, retornar error en lugar de caché
          return new Response('Network error', { status: 503 });
        });
      })
  );
});

// Background sync para enforcement status (opcional - para futuro)
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-enforcement-status') {
    event.waitUntil(syncEnforcementStatus());
  }
});

async function syncEnforcementStatus() {
  // En el futuro, esto podría sincronizar el estado cuando vuelve la conexión
  console.log('[SW] Syncing enforcement status...');
}

// ─── MESSAGE HANDLING FROM CLIENT ──────────────────────────────────────

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'GET_HEARTBEAT_STATUS') {
    event.ports[0].postMessage({
      isActive: !!heartbeatIntervalId,
      isCurfewActive,
      curfewData
    });
  }
  
  if (event.data && event.data.type === 'FORCE_HEARTBEAT') {
    sendHeartbeat();
  }
  
  if (event.data && event.data.type === 'SET_BACKEND_URL') {
    console.log('[SW] Backend URL configurada:', event.data.backendUrl);
  }
});
