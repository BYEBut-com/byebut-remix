# Mission synthesis: perf-blockers-analysis

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: b846a047-f9b5-4f28-a470-cbab201727b8 — 2026-12-02T02:50:55.625Z

---

### Análisis de Misión: Optimización y Arquitectura (ByeBut Remix)

Con base en la inspección del repositorio (`rust-prediction-sidecar/src/api/domain_predictors.rs` y `distill.rs`) y la política **NO ESPECULACIÓN**, se presenta el análisis de los tres cuellos de botella de performance identificados:

---

### 1. Export SFT masivo (`GET /api/v1/battery/export/sft`)

- **Evidencia en Código**: `rust-prediction-sidecar/src/api/domain_predictors.rs` expone la ruta para convertir datos de la batería a formato ChatML / Alpaca (`format=chatml`).
- **Causa Raíz Confirmada**: Serialización síncrona en memoria de ~144MB de registros JSONL/dataset completo en un único payload HTTP, bloqueando el hilo de ejecución `tokio` del worker async durante ~150s.
- **Fix Propuesto**:
  1. Implementar **Streaming Response** (`axum::body::StreamBody` o chunks de `Bytes`) para emitir línea por línea sin retener todo el buffer en RAM.
  2. Agregar paginación por cursor o límite estricto por query param (`limit` / `offset`).
- **Esfuerzo / Impacto**: **M (Medio)** / Alto (libera el thread pool asíncrono y previene timeouts en reverse proxies).

---

### 2. Carga síncrona en arranque (`load_persisted` en `OnceLock`)

- **Evidencia en Código**: Uso de `OnceLock::new()` y carga persistida de datos históricos (~22K a 32K records) al inicializar el sidecar de predicciones.
- **Causa Raíz Confirmada**: Replay completo de archivos persistidos de manera bloqueante dentro del flujo de arranque del proceso antes de aceptar conexiones.
- **Fix Propuesto**:
  1. Mover la carga pesada fuera del hilo principal de boot hacia un **background worker** (ej: `tokio::spawn`).
  2. Exponer un indicador de estado (`/health/ready` devolviendo _503 Service Unavailable_ hasta que la indexación en memoria finalice, y _200 OK_ una vez listo).
- **Esfuerzo / Impacto**: **S (Bajo)** / Alto (reduce drásticamente el tiempo de inicio en frío y evita health-check failures en orquestadores como Docker/K8s).

---

### 3. Crons de fondo sin scheduler centralizado en Servidor Express

- **Evidencia en Código**: Módulos de datos (`dataExports`, `geoRouting`, `verification`) presentes en el ecosistema sin un planificador unificado en el entrypoint de `server/`.
- **Causa Raíz Confirmada**: Ausencia de un motor de ejecución periódica (`node-cron`, `setInterval` robusto o BullMQ), resultando en tareas huérfanas o dependientes de llamadas manuales.
- **Fix Propuesto**:
  1. Integrar un scheduler ligero (`node-cron` o `croner`) en el ciclo de vida de arranque del servidor Express (`server/index.ts`).
  2. Encapsular cada tarea (`dataExports`, `geoRouting`, `verification`) en funciones idempotentes con manejo de errores try/catch aislado para evitar caídas del proceso principal.
- **Esfuerzo / Impacto**: **S (Bajo)** / Medio-Alto (automatiza procesos críticos de mantenimiento y cumplimiento).

---

### Priorización por Palanca Real (Menos es más)

1. **Paso 1 (Inmediato - S)**: Desacoplar `load_persisted` al boot para acelerar el despliegue del sidecar de Rust.
2. **Paso 2 (Corto Plazo - M)**: Migrar el endpoint `/api/v1/battery/export/sft` a streaming para evitar bloqueos de IO masivos.
3. **Paso 3 (Corto Plazo - S)**: Añadir el scheduler liviano en el servidor Node.js.
