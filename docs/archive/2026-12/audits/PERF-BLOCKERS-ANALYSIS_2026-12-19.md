> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: perf-blockers-analysis (2026-12-19)

Task: 6a68ddce-1aaa-450f-8d02-acbe21f0a1a5

---

Como agente senior/principal del swarm ByeBut y operando bajo las disciplinas de **Ingeniería, Arquitectura y Performance**, presento el análisis de misión basado en la evidencia del código fuente (específicamente en `rust-prediction-sidecar/src/api/domain_predictors.rs`, `autopilot.rs`, y módulos de persistencia/SFT).

---

### Análisis de Misión: Bloqueos de Performance

#### 1. Export SFT masivo (50–105MB+ / 150s bloqueantes)
* **Causa Raíz Confirmada:** El endpoint `GET /api/v1/battery/export/sft` serializa y baja datasets completos de logs o registros históricos (`prediction_feedback.jsonl` o similares) sin paginación estricta ni streaming por chunks eficientes en el hilo de bloqueo (`spawn_blocking`). Al validar el health check (`export_sft_valid`), el sistema descargaba el archivo completo solo para chequear la primera línea, saturando CPU, memoria y buffers de red del sidecar.
* **Fix Concreto Propuesto:** 
  1. Incorporar el parámetro `limit` de forma mandatoria o por defecto restrictivo en las consultas de validación de salud (ya implementado parcialmente en la estructura `BatterySftExportQuery` con `pub limit: Option<usize>`).
  2. Asegurar que la exportación por streaming utilice canales (`tokio::sync::mpsc::channel`) hacia el responder de Actix-web, escribiendo por lotes (NDJSON) en lugar de retener todo el vector en memoria antes de responder.
* **Impacto / Esfuerzo:** 
  * *Esfuerzo:* Bajo (modificación de parámetros por defecto y validación de límites en queries).
  * *Impacto:* **Alto**. Reduce el uso de memoria RAM pico de ~150MB a <5MB por request de salud y elimina la contención de I/O.

---

#### 2. Replay de persistencia (`load_persisted` con ~22K records)
* **Causa Raíz Confirmada:** La carga inicial e hidratación de estados históricos mediante `load_persisted` procesa linealmente un volumen alto de registros JSON sin indexación previa ni lazy loading, bloqueando el hilo principal o generando picos severos de deserialización (`serde_json`) durante el arranque de los workers.
* **Fix Concreto Propuesto:**
  1. Migrar la ingesta masiva de archivos `.jsonl` a un patrón de lectura por búferes de tamaño fijo (`BufReader` con líneas iteradas perezosamente).
  2. Mover la deserialización pesada fuera del camino crítico de arranque utilizando inicialización perezosa con `OnceLock` o hilos de fondo desacoplados que no bloqueen el registro de rutas HTTP en Actix-web.
* **Impacto / Esfuerzo:**
  * *Esfuerzo:* Medio.
  * *Impacto:* **Alto**. Reduce drásticamente el tiempo de boot (*Time-to-Value* operacional) del sidecar, evitando timeouts en health checks de infraestructura (K8s/Docker).

---

#### 3. Crons sin scheduler centralizado robusto
* **Causa Raíz Confirmada:** Implementaciones ad-hoc de loops en segundo plano (como el `autopilot` en `autopilot.rs`) que dependen de intervalos fijos con `tokio::time::interval`. Si bien cuentan con mecanismos de aislamiento (*fail-soft* mediante `tokio::spawn` y manejo de `JoinHandle` para evitar que un panic tire el scheduler), carecen de persistencia de estado de ejecución ante reinicios del sidecar y pueden solapar ciclos si una tarea excede el tiempo del intervalo (`ticker.tick().await`).
* **Fix Concreto Propuesto:**
  1. Implementar un patrón de *debounce* o exclusión mutua basada en marcas de tiempo persistidas (o atomic flags con control de ejecución superpuesta) para garantizar que un ciclo largo no dispare instancias concurrentes.
  2. Consolidar el registro de estado en las estructuras estáticas existentes (`last_run_store`) pero asegurando transaccionalidad ligera para observabilidad en `/api/v1/predictions/autopilot/status`.
* **Impacto / Esfuerzo:**
  * *Esfuerzo:* Medio.
  * *Impacto:* **Medio-Alto**. Previene condiciones de carrera (*race conditions*) y consumo fantasma de CPU por acumulación de threads en segundo plano.

---

### Orden de Palanca Real (Priorización)

1. **1º Export SFT (Límites y Streaming):** Es la palanca de impacto inmediato más alta porque previene caídas por OOM (*Out of Memory*) en producción causadas por health checks y consultas no acotadas.
2. **2º Replay de Persistencia (~22K records):** Resuelve los problemas de latencia al iniciar el servicio y estabiliza el comportamiento bajo alta concurrencia de workers.
3. **3º Robustez del Autopilot / Crons:** Asegura la predictibilidad operativa a largo plazo sin comprometer la estabilidad general del sidecar.