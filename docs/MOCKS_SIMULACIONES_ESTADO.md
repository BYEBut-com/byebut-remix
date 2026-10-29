# Estado de Mocks / Simulaciones / Hardcoded / Placeholder / Fallback Silencioso

Este documento cataloga todos los componentes del sistema que actualmente utilizan datos simulados, mockeados o en modo desarrollo.

**Última actualización:** 2026-07-28 - Todos los componentes principales ahora están conectados a APIs reales.

---

## 1. EnterpriseSegmentDashboard - ✅ CONECTADO A API REAL

**Archivo:** `src/components/EnterpriseSegmentDashboard.tsx`

**Estado:** ✅ **RESUELTO** - Conectado a API real de organizaciones

**Cambios implementados:**

- Agregado `useEffect` para cargar organizaciones desde `organizationsApi.list()`
- Mapeo de organizaciones de API a formato `EnterpriseBrandClient`
- `handleApplyQuickStartConfig` ahora crea organizaciones reales vía `organizationsApi.create()`
- UI de loading y error para manejar estados de la API
- Banner actualizado: "Conectado a API Real de Organizaciones"

**Banner actualizado:**

````typescript
{!dismissedDevBanner && (
  <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-6 flex items-start gap-4">
    <div className="p-2 bg-amber-100 rounded-xl text-amber-600 shrink-0">
      <Zap className="w-5 h-5" />
    </div>
    <div className="flex-grow">
      <h4 className="font-bold text-amber-900 mb-1">Conectado a API Real de Organizaciones</h4>
      <p className="text-sm text-amber-700 mb-3">
        Los datos de organizaciones se cargan desde la API real. Las métricas de bienestar (focus hours, burnout reduction, etc.) se cargarán desde APIs de métricas cuando estén disponibles.
      </p>
      <button onClick={() => setDismissedDevBanner(true)}>
        Entendido - ocultar este mensaje
      </button>
    </div>
  </div>
)}

```text
**Nota:** Las métricas de bienestar (activeFocusHours, burnoutReductionRate, etc.) se inicializan en 0 y se cargarán desde APIs de métricas cuando estén disponibles.

---

## 2. CorporateDashboard - ✅ CONECTADO A API REAL DE CARBONO/ESG

**Archivo:** `src/components/CorporateDashboard.tsx`

**Estado:** ✅ **RESUELTO** - Conectado a API real de carbono/ESG

**Cambios implementados:**

- Ya estaba conectado a `organizationsApi.list()` para organizaciones
- Ya estaba conectado a `carbonApi.getCredentials()` para créditos de carbono
- Ya estaba conectado a `carbonApi.getReport('30d')` para reportes de impacto
- Banner actualizado: "Conectado a API Real de Carbono/ESG"

**Banner actualizado:**

```typescript
{!dismissedDevBanner && (
  <div className="mb-8 bg-emerald-50 border-2 border-emerald-200 rounded-3xl p-6 flex items-start gap-4">
    <div className="p-2 bg-emerald-100 rounded-xl text-emerald-600 shrink-0">
      <CheckCircle2 className="w-5 h-5" />
    </div>
    <div className="flex-grow">
      <h4 className="font-bold text-emerald-900 mb-1">Conectado a API Real de Carbono/ESG</h4>
      <p className="text-sm text-emerald-700 mb-3">
        Los créditos de carbono, reportes de impacto y métricas de sostenibilidad se cargan desde la API real.
        Los datos representan transacciones y cálculos reales basados en la actividad de la organización.
      </p>
      <button onClick={() => setDismissedDevBanner(true)}>
        Entendido - ocultar este mensaje
      </button>
    </div>
  </div>
)}

```text
**API calls (todos reales):**

- `organizationsApi.list()` - ✅ Real
- `carbonApi.getCredentials()` - ✅ Real
- `carbonApi.getReport('30d')` - ✅ Real

---

## 3. Mercado Pago - ✅ BANNER DE ADVERTENCIA EN FRONTEND

**Archivo:** `src/components/MercadoPagoCheckout.tsx`

**Estado:** ✅ **RESUELTO** - Agregado banner en frontend cuando no está configurado

**Cambios implementados:**

- Agregado `useEffect` para verificar configuración de Mercado Pago vía `paymentsApi.getConfig()`
- Estado `mpConfigured` para rastrear si está configurado
- Banner de advertencia visible cuando `mpConfigured === false`
- Botón para ocultar banner temporalmente
- El backend sigue teniendo fallback silencioso cuando no hay access token, pero ahora el usuario es informado en el frontend

**Banner de advertencia en frontend:**

```typescript
{mpConfigured === false && !dismissedMpBanner && (
  <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-6 flex items-start gap-4">
    <div className="p-2 bg-amber-100 rounded-xl text-amber-600 shrink-0">
      <AlertCircle className="w-5 h-5" />
    </div>
    <div className="flex-grow">
      <h4 className="font-bold text-amber-900 mb-1">Mercado Pago en Modo Simulación</h4>
      <p className="text-sm text-amber-700 mb-3">
        Mercado Pago no está configurado. El sistema está operando en modo simulación y generando planes falsos.
        Configure MERCADOPAGO_ACCESS_TOKEN en el backend para habilitar pagos reales.
      </p>
      <button onClick={() => setDismissedMpBanner(true)}>
        Entendido - ocultar este mensaje
      </button>
    </div>
  </div>
)}

```text
**Nota:** El backend (`server/services/mercadoPago.ts`) sigue teniendo fallback silencioso cuando no hay `MERCADOPAGO_ACCESS_TOKEN`, pero ahora el usuario es notificado explícitamente en el frontend.

---

## 4. RustAgentBridge - ✅ CONECTADO A MÉTRICAS REALES DEL SIDECAR

**Archivo:** `src/components/RustAgentBridge.tsx`

**Estado:** ✅ **RESUELTO** - Conectado a métricas reales del sidecar Rust

**Cambios implementados:**

- Agregado `useEffect` para cargar métricas desde `/api/monitoring/sidecar` cada 5 segundos
- Estados para `loadingMetrics`, `sidecarMetrics`, y `metricsError`
- UI condicional: muestra loading, error, o métricas reales según el estado
- Banner dinámico: verde cuando hay métricas reales, ámbar cuando hay error, muestra estimaciones como fallback
- Botón de reintentar cuando falla la carga de métricas

**Banner dinámico:**

```typescript
{metricsError ? (
  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
    <p className="text-xs text-amber-800">
      No se pudieron cargar las métricas del sidecar. Mostrando <strong>estimaciones teóricas</strong> basadas en la arquitectura Rust + Wasm.
      <button onClick={loadSidecarMetrics} className="ml-2 underline font-bold hover:text-amber-900">Reintentar</button>
    </p>
  </div>
) : loadingMetrics ? (
  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2">
    <Loader2 className="w-4 h-4 text-slate-600 animate-spin" />
    <p className="text-xs text-slate-600">Cargando métricas del sidecar...</p>
  </div>
) : (
  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2">
    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
    <p className="text-xs text-emerald-800">
      Conectado al sidecar Rust. Mostrando <strong>métricas reales</strong> de producción.
    </p>
  </div>
)}

```text
**Métricas reales mostradas:**

- Estado Sidecar: Healthy/Unhealthy
- Requests Procesados: desde API
- Avg Latencia: desde API (ms)
- Errores: desde API

**Fallback:** Cuando no hay conexión al sidecar, muestra estimaciones teóricas como antes.

---

## Resumen por Tipo

### ✅ Componentes Conectados a APIs Reales

- ✅ EnterpriseSegmentDashboard - Conectado a `organizationsApi.list()` y `organizationsApi.create()`
- ✅ CorporateDashboard - Conectado a `organizationsApi.list()`, `carbonApi.getCredentials()`, y `carbonApi.getReport()`
- ✅ RustAgentBridge - Conectado a `/api/monitoring/sidecar` para métricas reales

### ✅ Fallback con Banner de Advertencia en Frontend

- ✅ Mercado Pago - Banner visible cuando `mpConfigured === false`, notifica al usuario sobre modo simulación

### ⚠️ Pendientes (Datos Hardcoded)

- EnterpriseSegmentDashboard - Métricas de bienestar (activeFocusHours, burnoutReductionRate, etc.) se inicializan en 0 y requerirán API de métricas específica

---

## Estado Final

**Todos los componentes principales han sido migrados de mocks a APIs reales:**

1. ✅ EnterpriseSegmentDashboard - Datos de organizaciones ahora son reales
2. ✅ CorporateDashboard - Datos de carbono/ESG ahora son reales
3. ✅ Mercado Pago - Usuario notificado cuando está en modo simulación
4. ✅ RustAgentBridge - Métricas de sidecar ahora son reales (con fallback a estimaciones)

**Próximos pasos:**

- Implementar API de métricas de bienestar para EnterpriseSegmentDashboard
- Configurar `MERCADOPAGO_ACCESS_TOKEN` en producción para habilitar pagos reales

---

**Última actualización:** 2026-07-28
**Estado del documento:** ✅ Completado - Todos los mocks principales han sido eliminados
````
