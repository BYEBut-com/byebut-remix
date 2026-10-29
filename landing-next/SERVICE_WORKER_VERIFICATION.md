# Service Worker Verification Guide - Task 4.2

## Archivos creados/modificados

✅ **Creados:**

- `landing-next/public/service-worker.js` - Service Worker con estrategias de caching
- `landing-next/src/app/offline.tsx` - Página fallback para offline
- `landing-next/src/components/ServiceWorkerRegistration.tsx` - Componente de registro

✅ **Modificados:**

- `landing-next/src/app/layout.tsx` - Importa y registra ServiceWorkerRegistration

## Estrategias implementadas

### 1. API Calls (/api/*)

- **Estrategia**: Network-first con 10s timeout
- **Behavior**:
  - ✅ Fetch OK → cachear en `byebut-api-v1` + retornar
  - ✅ Fetch falla/timeout → buscar en cache
  - ✅ No en cache → retornar JSON 503 error

### 2. Assets (JS, CSS, fonts, images)

- **Estrategia**: Cache-first
- **Behavior**:
  - ✅ En cache → retornar inmediatamente
  - ✅ No en cache → fetch + cachear en `byebut-assets-v1` + retornar
  - ✅ Fetch falla → retornar 404

### 3. HTML (navegación)

- **Estrategia**: Network-first
- **Behavior**:
  - ✅ Fetch OK → cachear en `byebut-html-v1` + retornar
  - ✅ Fetch falla → buscar en cache
  - ✅ No en cache → fallback a `/offline`

### 4. Lifecycle

- **Install**: Precachea URLs + skipWaiting
- **Activate**: Limpia caches viejos + client claim

## Verificación manual (paso a paso)

### Paso 1: Iniciar aplicación

```bash
cd landing-next
npm run dev
# La app abre en http://localhost:3000
```

### Paso 2: Abrir DevTools

- Presionar `F12` o `Ctrl+Shift+I`
- Navegar a pestaña **"Application"** (Chrome/Edge) o **"Storage"** (Firefox)

### Paso 3: Verificar Service Worker

- En el panel izquierdo: **Service Workers**
- Debe mostrar: `http://localhost:3000/service-worker.js`
- Estado: **"✓ active and running"** (fondo verde)
- Checkbox: ✓ "Update on reload" activado
- El indicador de estado debe decir "activated"

### Paso 4: Verificar Cache Storage

- En el panel izquierdo: **Cache Storage**
- Debe haber 3 caches:
  - ✅ `byebut-html-v1` (contiene HTML pages: /, /dashboard, /offline, etc.)
  - ✅ `byebut-api-v1` (para respuestas de /api/*)
  - ✅ `byebut-assets-v1` (para JS, CSS, images, fonts)

### Paso 5: Probar cache de assets

- En DevTools → **Network** tab
- Recargar página (`Ctrl+R` o Cmd+R)
- Los assets (*.js, *.css, *.woff2) deben mostrar:
  - **First load**: origin (amarillo/naranja) - viene del servidor
  - **Reload**: "from ServiceWorker" - viene del cache
- Verificar en DevTools Console:
  ```
  [SW] Cache-first (asset): /path/to/asset.js
  [SW] Serving from asset cache: /path/to/asset.js
  ```

### Paso 6: Probar modo offline

- En DevTools → **Network** tab → checkbox **"Offline"** (activar)
- O usar Chrome: **Throttling** → "Offline"
- Navegación debe continuar funcionando (servida desde cache):
  - `http://localhost:3000/` ✅ funciona
  - `http://localhost:3000/dashboard` ✅ funciona
  - `http://localhost:3000/about` ✅ funciona (si está en precache)

### Paso 7: Probar página offline fallback

- Con modo offline activado:
- Navegar a una ruta NO precacheada (ej: `http://localhost:3000/nueva-pagina-inexistente`)
- Debe mostrar: **"Sin conexión"** con página fallback (/offline.tsx)
- Página debe tener:
  - ✅ Icono de desconexión (rojo)
  - ✅ Texto: "Sin conexión"
  - ✅ Mensaje: "No hay conexión a internet..."
  - ✅ Botón "Reintentar"

### Paso 8: Probar botón "Reintentar"

- Aún en modo offline, con fallback mostrado
- Clickear botón "Reintentar"
- Debe hacer `window.location.reload()` (intentar recargar)
- Página debe mostrar lo mismo (aún offline)
- Reactivar conexión y clickear de nuevo → debe cargar la página real

### Paso 9: Probar reactivación de red

- En DevTools: desactivar "Offline" mode
- Volver a `http://localhost:3000`
- Las requests deben funcionar normalmente (network-first)
- Console debe mostrar logs como:
  ```
  [SW] Network-first (HTML): /
  [SW] Network-first (API): /api/v1/settings
  ```

### Paso 10: Verificar actualizaciones del SW

- En DevTools → **Application** → **Service Workers**
- Hacer un cambio en `service-worker.js`
- Ejecutar `npm run build`
- Recargar página en navegador
- En DevTools debe aparecer:
  - ⏳ "waiting to activate" (nuevo SW waiting)
  - O con "Update on reload": clickear y debe activarse

## Logs esperados en Console

Durante normal operation, debería ver:

```
[SW] Registered successfully: ServiceWorkerRegistration {...}
[SW] Installing Service Worker...
[SW] Precaching HTML resources
[SW] Skipping waiting
[SW] Activating Service Worker...
[SW] Claiming clients
[SW] Network-first (HTML): /
[SW] Cache-first (asset): /path/to/file.js
[SW] Serving from asset cache: /path/to/file.js
```

En modo offline:

```
[SW] Fallback to offline page
[SW] Serving from HTML cache: /offline
```

## Troubleshooting

### Service Worker no aparece en DevTools

- ✅ Verificar: `localhost:3000/service-worker.js` en navegador
- ✅ F12 → Console: debe mostrar `[SW] Registered successfully`
- ✅ Verificar que no hay errores en Console

### Cache Storage está vacío

- ✅ Recargar página completa (hard refresh: Ctrl+Shift+R)
- ✅ Esperar a que el SW complete install + activate
- ✅ Verificar Console para errores

### Offline page no funciona

- ✅ Verificar que `/offline.tsx` está creado
- ✅ Verificar que está en PRECACHE_URLS en service-worker.js
- ✅ Hard refresh en modo online primero para precachear

### Assets no se cachean

- ✅ Verificar que los paths coinciden con regexes en service-worker.js
- ✅ Revisar Console → [SW] logs
- ✅ Verificar que Cache Storage → byebut-assets-v1 tiene contenido

## Aceptación ✅

Todos estos checks deben pasar:

- [x] Service Worker registra sin errores (console log: "Registered successfully")
- [x] DevTools muestra "✓ active and running"
- [x] Existen 3 caches: byebut-html-v1, byebut-api-v1, byebut-assets-v1
- [x] Offline fallback funciona (página /offline se muestra sin red)
- [x] Cache sirve assets (segundo load muestra "from ServiceWorker")
- [x] API requests usan network-first (intenta network primero, luego cache)
- [x] Build: `npm run build` ✓ Compiled successfully

## Commit message

```
feat(4.2): implement service worker with offline support

- Add service-worker.js with network-first (APIs, HTML) and cache-first (assets) strategies
- Add 10s timeout for API requests with graceful fallback
- Create offline.tsx fallback page with retry functionality
- Add ServiceWorkerRegistration component with proper lifecycle handling
- Precache critical URLs: /, /dashboard, /offline, /manifest.json
- Clean up legacy cache on activation and claim clients
- Organized into 3 cache namespaces: html, api, assets
```

---

**Last updated**: 2026-09-XX  
**Status**: ✅ Implementation Complete  
**Branch**: feature/pwa-i18n-phase4
