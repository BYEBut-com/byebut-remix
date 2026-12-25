> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: orphan-modules-design-review (2026-12-19)

Task: 37f33d7a-ec3d-4932-adec-dbd65e4bdd10

---

Como agente principal especializado en ingeniería, arquitectura y backend (Swarm ByeBut), opero sobre el monorepo y analizo los módulos huérfanos/cableados recientemente en `rust-sidecar` (`learning_queue`, `task_health_monitor`, `webhook_system`) a partir de la evidencia del repo.

---

### Marco Utilizado
**Ingeniería, Arquitectura y Backend:** Priorizamos simplicidad operativa, límites claros entre módulos, tolerancia a fallos (fail-open) y contratos limpios antes que sobreingeniería.

---

### Veredicto de Arquitectura y Diseño por Módulo

#### 1. `learning_queue` (Fase 3: Batch Shipping de Aprendizaje)
* **Estado actual en repo:** Inicializado globalmente (`init_global_learning_queue`) en `main.rs`, alimentado desde `api/agent_learning.rs` (POST `/api/v1/learning/metrics`), con integración a `TaskHealthMonitor`.
* **Superficie mínima:**
  * **Producer:** Endpoints HTTP o servicios internos que llaman a `global_learning_queue().enqueue(LearningRequest)`.
  * **Consumer:** Un worker en background (`BatchProcessor`) que acumula por tamaño (batch size) o ventana de tiempo (debounce/ticker) y despacha mediante `SharedAgentHttpClient` al endpoint externo `/agent/learn`.
  * **Persistencia:** En memoria (`VecDeque<LearningRequest>` protegida por `RwLock`) con diseño *fail-open*: si la cola satura o no está disponible, el evento crítico ya fue registrado por el bridge principal, evitando bloquear al cliente HTTP.
  * **Endpoint / Evento de salida:** POST batch hacia el agente externo y métricas internas de throughput/latencia enviadas al `TaskHealthMonitor`.

#### 2. `task_health_monitor` (Observabilidad de Tareas / Batches)
* **Estado actual en repo:** Instanciado en `main.rs` (`TaskHealthMonitor::new(30, 300)`) para monitorear timeouts y heartbeats de tareas en curso en el sidecar.
* **Superficie mínima:**
  * **Producer:** Tareas asíncronas, batches de `learning_queue` o jobs de IA que registran su inicio y emiten *heartbeats* periódicos.
  * **Consumer:** Loop de monitoreo en background que evalúa umbrales de tiempo (ej. timeout de 300s) sobre un mapa concurrente de tareas activas.
  * **Persistencia:** Estructura en memoria thread-safe (`DashMap` o `Mutex<HashMap>`) con estados discretos (`Running`, `Stalled`, `Completed`, `Failed`).
  * **Endpoint / Evento de salida:** Logs estructurados (`tracing::warn`/`error`) y emisión interna de alertas hacia el `WebhookManager` si una tarea excede el tiempo límite.

#### 3. `webhook_system` (`WebhookManager` y Endpoints de Gestión)
* **Estado actual en repo:** Expuesto en `api/agent_learning.rs` (`/api/v1/learning/webhooks` para registrar, listar y eliminar webhooks) y vinculado al `LearningEngine` para notificaciones de seguridad/alertas (`WebhookEvent::SecurityAlert`).
* **Superficie mínima:**
  * **Producer:** Motores internos (`AlertingEngine`, `LearningEngine`, `SecuritySentry`) que generan eventos del tipo `WebhookEvent`.
  * **Consumer:** `WebhookManager` con un despachador asíncrono que toma los eventos, busca los webhooks activos asociados al `user_id` (o `Uuid::nil()` para sistema) y realiza peticiones HTTP POST con firma HMAC (`secret`) hacia las URLs suscriptas.
  * **Persistencia:** Repositorio en base de datos (PostgreSQL via sqlx) o almacenamiento acoplado al scope del usuario; en memoria para entornos efímeros con fallback de reintentos (*exponential backoff* básico y contador `failure_count`).
  * **Endpoint / Evento de salida:** 
    * `POST /api/v1/learning/webhooks` (Alta)
    * `GET /api/v1/learning/webhooks` (Listado)
    * `DELETE /api/v1/learning/webhooks/{id}` (Baja)

---

### Priorización por Valor / Esfuerzo (ROI Arquitectónico)

1. **`task_health_monitor` (Prioridad Alta / Esfuerzo Bajo):** Es fundamental para evitar corrutinas colgadas (*zombie tasks*) en el sidecar. Su implementación en memoria es directa y protege la estabilidad del loop principal.
2. **`learning_queue` (Prioridad Media / Esfuerzo Medio):** Desacopla las llamadas síncronas al agente de IA, optimizando costos de red y throughput mediante batching. Su naturaleza *fail-open* garantiza cero regresiones en la API.
3. **`webhook_system` (Prioridad Media / Esfuerzo Medio):** Cierra el ciclo de observabilidad hacia sistemas externos, permitiendo alertas proactivas sin requerir *polling* constante al sidecar.