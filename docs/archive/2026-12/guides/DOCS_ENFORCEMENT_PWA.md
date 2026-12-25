> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# PWA + Service Worker para Enforcement en Dispositivo del Menor

## 📋 Overview

Este sistema implementa enforcement de curfew en el dispositivo del menor mediante una arquitectura PWA (Progressive Web App) con Service Worker. El sistema incluye:

- **Heartbeat cada 30 segundos**: El Service Worker envía latidos al backend para verificar el estado de enforcement
- **Screen overlay para curfew**: Pantalla de bloqueo que se activa cuando el curfew está activo
- **Offline-first**: Funciona incluso sin conexión temporal gracias al Service Worker
- **JWT Authentication**: Token-based security para heartbeat requests
- **Graceful degradation**: Si falla la conexión, mantiene el último estado conocido de curfew

## 🏗️ Arquitectura

```
┌─────────────────┐         30s heartbeat         ┌─────────────────┐
│  Dispositivo    │ ─────────────────────────────> │  Rust Backend   │
│   del Menor     │ <────────────────────────────  │   (Actix Web)  │
│                 │    curfew status response      │                 │
└─────────────────┘                                └─────────────────┘
        │
        │ Service Worker (sw.js)
        │ - Heartbeat timer
        │ - Curfew state management
        │ - Offline caching
        │
        ▼
┌─────────────────┐
│  React App      │
│  (App.tsx)      │
│  - CurfewOverlay│
│  - Message      │
│    handling     │
└─────────────────┘
```

## 🚀 Instalación

### 1. Preparar el Frontend

El PWA ya está configurado en el proyecto. Los archivos clave son:

- `public/manifest.json` - Manifiesto PWA
- `public/sw.js` - Service Worker con heartbeat y enforcement
- `src/components/CurfewOverlay.tsx` - Componente de overlay de curfew
- `src/App.tsx` - Integración del overlay y manejo de mensajes del SW

### 2. Build del Frontend

```bash
cd "ByeBut Remix"
npm run build
```

Esto generará los archivos en `dist/` incluyendo el Service Worker y el manifiesto.

### 3. Configurar Variables de Entorno

Crear o actualizar `.env` en el directorio raíz:

```env
# URL del backend Rust para heartbeat
VITE_API_URL=http://localhost:8080

# Opcional: URL de WebSocket para otras features
VITE_WS_URL=ws://localhost:8080/ws
```

### 4. Preparar el Backend Rust

El endpoint de heartbeat ya está implementado en `rust-sidecar/src/api/heartbeat.rs`.

Asegurarse de que las dependencias estén configuradas en `rust-sidecar/src/main.rs`:

```rust
.service(api::heartbeat::heartbeat_routes())
```

### 5. Build y Ejecutar el Backend

```bash
cd rust-sidecar
cargo build --release
cargo run
```

El backend estará disponible en `http://localhost:8080`.

### 6. Servir el Frontend

Para desarrollo con Vite:

```bash
cd "ByeBut Remix"
npm run dev
```

Para producción con el build:

```bash
cd "ByeBut Remix"
npm run preview
```

O usar un servidor web como nginx:

```nginx
server {
    listen 80;
    server_name localhost;

    root /path/to/ByeBut Remix/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## 📱 Instalación como PWA en el Dispositivo

### Android (Chrome)

1. Abrir Chrome y navegar a la URL de la aplicación
2. Tocar el menú (⋮) y seleccionar "Instalar aplicación" o "Agregar a pantalla de inicio"
3. Confirmar la instalación
4. La aplicación aparecerá en el launcher como una app nativa

### iOS (Safari)

1. Abrir Safari y navegar a la URL de la aplicación
2. Tocar el botón de compartir (↑)
3. Seleccionar "Agregar a inicio"
4. Confirmar el nombre y agregar
5. La aplicación aparecerá en la pantalla de inicio

### Desktop (Chrome/Edge)

1. Navegar a la URL de la aplicación
2. Hacer clic en el icono de instalación en la barra de direcciones (⊕)
3. Confirmar la instalación
4. La aplicación se instalará como una app de escritorio

## 🔧 Configuración del Heartbeat

### Intervalo de Heartbeat

El intervalo está configurado en `public/sw.js`:

```javascript
const HEARTBEAT_INTERVAL = 30000; // 30 segundos
```

Para cambiar el intervalo, modificar este valor y reconstruir el frontend.

### Backend URL

El Service Worker obtiene la URL del backend de dos formas:

1. Desde la variable de entorno `VITE_API_URL`
2. Fallback a `http://localhost:8080`

Para producción, asegurarse de configurar `VITE_API_URL` correctamente.

## 🔒 Authentication

El heartbeat usa JWT tokens para autenticación:

1. El usuario debe estar autenticado en la aplicación React
2. El Service Worker solicita el token al cliente via Message Channel
3. El token se incluye en el header `Authorization: Bearer <token>`
4. El backend valida el token usando `AuthEngine`

## 🚨 Curfew Enforcement

### Activación del Overlay

Cuando el backend responde con `curfew_active: true`:

1. El Service Worker envía un mensaje `CURFEW_ACTIVATED` al cliente
2. El React App muestra el `CurfewOverlay`
3. El overlay cubre toda la pantalla con z-index 9999
4. No puede cerrarse manualmente

### Desactivación del Overlay

Cuando el backend responde con `curfew_active: false`:

1. El Service Worker envía un mensaje `CURFEW_DEACTIVATED` al cliente
2. El React App oculta el `CurfewOverlay`
3. La aplicación vuelve a funcionar normalmente

### Modo Estricto vs Flexible

El modo de curfew se configura en la base de datos:

- **Modo Estricto**: Todas las aplicaciones bloqueadas
- **Modo Flexible**: Llamadas de emergencia permitidas

El overlay muestra visualmente el modo activo.

## 🛠️ Troubleshooting

### El Service Worker no se registra

**Síntoma**: No aparece "Service Worker registered" en la consola

**Soluciones**:

1. Verificar que el navegador soporta Service Workers
2. Asegurarse de que la aplicación se sirve por HTTPS (o localhost para desarrollo)
3. Verificar que `sw.js` está en la carpeta `public/` y se copia a `dist/`
4. Limpiar el cache del Service Worker en DevTools > Application > Service Workers

### El heartbeat no funciona

**Síntoma**: No aparecen logs de heartbeat en la consola

**Soluciones**:

1. Verificar que el usuario está autenticado
2. Verificar que `VITE_API_URL` está configurado correctamente
3. Verificar que el backend está corriendo y accesible
4. Verificar logs del backend para errores de autenticación
5. Usar DevTools > Application > Service Workers para ver mensajes

### El overlay no aparece

**Síntoma**: El heartbeat funciona pero el overlay no se muestra

**Soluciones**:

1. Verificar que el componente `CurfewOverlay` está importado en `App.tsx`
2. Verificar que el event listener para mensajes del SW está configurado
3. Verificar en DevTools que el mensaje `CURFEW_ACTIVATED` se recibe
4. Verificar que el z-index del overlay es suficientemente alto (9999)

### El overlay no desaparece

**Símtoma**: El overlay permanece después de que el curfew debería terminar

**Soluciones**:

1. Verificar que el backend está respondiendo correctamente al heartbeat
2. Verificar que la hora del servidor y del cliente están sincronizadas
3. Verificar que el mensaje `CURFEW_DEACTIVATED` se envía y recibe
4. Forzar un heartbeat manual desde DevTools

### Problemas de Offline

**Síntoma**: La aplicación no funciona sin conexión

**Soluciones**:

1. Verificar que las URLs están cacheadas en `sw.js`
2. Verificar que el cache no está siendo limpiado
3. Verificar que las solicitudes de API no están siendo interceptadas incorrectamente
4. Usar DevTools > Application > Cache Storage para verificar el cache

## 📊 Monitoreo

### Logs del Service Worker

```javascript
// En la consola del navegador
console.log('[SW] Heartbeat iniciado - intervalo:', HEARTBEAT_INTERVAL, 'ms');
console.log('[SW] Heartbeat exitoso:', data);
console.log('[SW] Activando overlay de curfew:', curfewData);
```

### Logs del Backend

```rust
info!("Heartbeat received from device {} (user {})", device_id, user_id);
info!("Found curfew config for device {}", device_id);
warn!("Heartbeat: Invalid JWT token: {}", e);
```

### Métricas a Monitorear

- Frecuencia de heartbeat exitosos
- Latencia de respuesta del heartbeat
- Frecuencia de activación/desactivación de curfew
- Errores de autenticación
- Errores de conexión

## 🔐 Seguridad

### Best Practices

1. **HTTPS obligatorio**: Los Service Workers solo funcionan en HTTPS (o localhost)
2. **JWT validation**: Siempre validar tokens en el backend
3. **Token storage**: No almacenar tokens en localStorage para producción (usar httpOnly cookies)
4. **Rate limiting**: Implementar rate limiting en el endpoint de heartbeat
5. **Device validation**: Validar que el device_id pertenezca al usuario autenticado

### Consideraciones de Seguridad

- El Service Worker tiene acceso limitado al DOM (por diseño)
- El heartbeat no debe enviar información sensible
- El overlay no debe poder cerrarse manipulando el DOM
- El estado de curfew debe validarse en el backend, no solo en el cliente

## 🧪 Testing

### Testing Manual

1. **Test de Heartbeat**:

   ```javascript
   // En DevTools
   navigator.serviceWorker.controller.postMessage({
     type: 'FORCE_HEARTBEAT',
   });
   ```

2. **Test de Overlay**:

   ```javascript
   // En DevTools
   navigator.serviceWorker.controller.postMessage({
     type: 'CURFEW_ACTIVATED',
     data: {
       start_time: '21:00',
       end_time: '07:00',
       remaining_minutes: 120,
       strict_mode: true,
       nudge_message: 'Hora de descansar',
       user_id: 'test-user',
       device_id: 'test-device',
     },
   });
   ```

3. **Test de Offline**:
   - Abrir DevTools > Network
   - Seleccionar "Offline"
   - Verificar que la aplicación sigue funcionando

### Testing Automatizado

Recomendado usar Playwright para testing E2E del PWA:

```typescript
// e2e/pwa.spec.ts
test('PWA installs and heartbeat works', async ({ page }) => {
  await page.goto('/');

  // Verificar que el Service Worker se registra
  const swRegistered = await page.evaluate(() => {
    return navigator.serviceWorker.getRegistration();
  });
  expect(swRegistered).toBeTruthy();

  // Verificar heartbeat
  // ... más tests
});
```

## 📦 Deployment

### Build de Producción

```bash
# Frontend
cd "ByeBut Remix"
npm run build

# Backend
cd rust-sidecar
cargo build --release
```

### Variables de Entorno de Producción

```env
VITE_API_URL=https://api.byebut.com
VITE_WS_URL=wss://api.byebut.com/ws
```

### Configuración de Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name app.byebut.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    root /var/www/byebut/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 🔄 Actualizaciones

### Actualizar el Service Worker

1. Modificar `public/sw.js`
2. Cambiar `CACHE_NAME` a una nueva versión (ej: `byebut-child-agent-v3`)
3. Reconstruir el frontend
4. El nuevo SW se instalará y activará en la próxima navegación

### Forzar Actualización

```javascript
// En el cliente
navigator.serviceWorker.getRegistration().then((registration) => {
  registration.update();
});
```

## 📞 Soporte

Para problemas o preguntas:

1. Revisar los logs del Service Worker en DevTools
2. Revisar los logs del backend
3. Consultar el troubleshooting section
4. Contactar al equipo de desarrollo

## 📝 Referencias

- [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [PWA Best Practices](https://web.dev/progressive-web-apps/)
- [JWT Authentication](https://jwt.io/)
- [Actix Web Documentation](https://actix.rs/docs/)
