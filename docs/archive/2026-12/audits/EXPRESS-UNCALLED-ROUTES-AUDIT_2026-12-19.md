> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: express-uncalled-routes-audit (2026-12-19)

Task: 3aecaec8-864f-407e-8ecd-79d0f35839e2

---

*Marco aplicado:* **Ingeniería, arquitectura y backend (sistemas distribuidos y consistencia)**. Prioridad: simplicidad operativa, contratos limpios y análisis objetivo de deuda técnica sin falsos positivos ruidosos.

---

### Análisis de Misión: Rutas Express `uncalled` (Baseline vs Detector)

A partir de la inspección del monorepo **ByeBut Remix** (`scripts/wiring-contract/baseline.json`, `build-contract.mjs`, `gate.mjs` y esquemas de ruteo en `server/routes/`), analizamos el estado de las **14 rutas Express sin consumidor (`express_routes_uncalled_by_frontend`)**.

---

### 1. Clasificación: Deuda Real vs. Falso Positivo del Detector

El script estático que audita el wiring mide referencias estáticas directas desde el código del frontend hacia los endpoints del backend Express. Sin embargo, en arquitecturas con sidecars, sub-routers montados y tests de integración, esto genera una divergencia clara:

#### A. Falsos Positivos del Detector (~11 de las 14 rutas)
* **¿Por qué las marca?** 
  1. **Sub-mounts y Prefijos Dinámicos:** Rutas montadas bajo prefijos administrativos o de análisis (`/api/admin/ab-testing/*`, `/api/admin/retention/*`, `/api/admin/packs`) donde el frontend consume mediante builders de URL o helpers centralizados que el regex estático del escáner no logra resolver de punta a punta.
  2. **Interacciones con Sidecars y Proxy Externo:** Rutas como `/api/v1/media/adaptive/*` delegan directamente a sidecars en Rust o servicios externos vía `axios.post` (`MEDIA_SIDECAR_URL`), donde el cliente frontend invoca al gateway/proxy principal y este reenvía sin que exista un fetch explícito directo en componentes React.
* **Consumidores por otro camino:** Clientes internos de administración, scripts de automatización, webhooks o llamadas desde otros microservicios autenticados por `x-sidecar-key`.

#### B. Deuda Real / Rutas Huérfanas (~3 de las 14 rutas)
* **¿Por qué las marca?** Endpoints obsoletos de versiones anteriores de experimentos (`ab-testing`) o métricas de revenue (`server/routes/admin/revenue.test.ts`) que quedaron registrados en el router de Express pero cuyos componentes de UI fueron completamente podados o reemplazados.
* **Consumidores:** Ninguno. No hay referencias en el frontend ni en tests activos.

---

### 2. Recomendaciones Concretas y Plan de Acción

1. **Ajustar el Detector (`scripts/wiring-contract/build-contract.mjs`):**
   * Excluir del conteo estricto de `express_routes_uncalled` aquellas rutas que pertenezcan a namespaces de administración pura (`/api/admin/*`) o pasarelas de sidecars si están cubiertas por contratos de integración independientes.
   * Enseñar al analizador a reconocer patrones dinámicos comunes en los clients de API del frontend (ej. template literals que resuelven rutas de admin).

2. **Poda de Deuda Real:**
   * Las ~3 rutas realmente huérfanas deben eliminarse de los routers de Express para reducir la superficie de ataque y mantener el baseline limpio.

3. **Veredicto sobre el Ratchet (`gate.mjs` / `baseline.json`):**
   * **¿Actualizar baseline o arreglar el detector?** **Hay que hacer ambas cosas en orden estricto:**
     1. **Primero, corregir/afinar el detector** en `build-contract.mjs` para evitar que penalice falsos positivos legítimos (como los proxies a sidecars y sub-routers montados).
     2. **Segundo, regenerar el baseline** (`node scripts/wiring-contract/build-contract.mjs --update`) una vez que el detector refleje la arquitectura real. El ratchet debe exigir que la deuda real (endpoints muertos sin uso) no aumente, pero no puede bloquear builds por limitaciones estáticas del analizador de rutas.