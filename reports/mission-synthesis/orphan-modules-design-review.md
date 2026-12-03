# Mission synthesis: orphan-modules-design-review

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: 31ecc665-2a1e-413f-9593-92e6e0d182da — 2026-12-02T02:50:55.616Z

---

### Veredicto de Arquitectura: Módulos Huérfanos en `rust-sidecar`

Basado en la inspección estática del repositorio y el contexto canónico de ByeBut, aquí se presenta el análisis de veredicto (**wire**, **\_attic** o **diseño nuevo**) para los módulos detectados en `rust-sidecar/src/modules/`:

---

### 1. Veredicto por Módulo

| Módulo                        | Estado Actual / Evidencia                                 | Veredicto         | Justificación                                                                                                                                |
| :---------------------------- | :-------------------------------------------------------- | :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| `webhook_system`              | Manager singleton + endpoint registro + usuario sistema.  | **WIRE**          | Existe afinidad directa con `WebhookEvent::SecurityAlert` desde el motor de alertas (`alerting_engine`). Debe conectarse al bus de eventos.  |
| `task_health_monitor`         | Monitoreo de salud de tareas asíncronas.                  | **DISEÑO NUEVO**  | Requiere un sistema de tareas activo del cual alimentarse. El productor natural es `learning_queue`.                                         |
| `learning_queue`              | Sistema de cola batch eficiente.                          | **WIRE / DISEÑO** | Clave para desacoplar el procesamiento de aprendizaje asíncrono. Necesita definir productores en los pipelines de predicción.                |
| `hybrid_knowledge_storage`    | Persistencia híbrida SQLite + Supabase sync.              | **WIRE**          | Infraestructura crítica ya construida; requiere cablear las rutas de sincronización en el arranque del monolito.                             |
| `event_sourcing`              | Immutable event log / audit trail.                        | **WIRE**          | Requerido para la auditoría L1 y trazabilidad de agentes. Debe activarse como middleware en el router principal.                             |
| `model_persistence`           | Checkpoint & recovery para modelos ML + dynamic batching. | **WIRE**          | Vital para los sidecars de predicción y ML. Sus tests internos (`test_model_persistence_creation`) validan su operatividad.                  |
| `security_middleware`         | Middleware de seguridad transversal.                      | **WIRE**          | Debe integrarse obligatoriamente en la pila HTTP de los routers axum/express para validar headers y tokens.                                  |
| `test_generator`              | Módulo referenciado pero ausente o incompleto.            | **\_ATTIC**       | No existe implementación robusta en disco (mencionado como _"No existe"_ en `code_clone_army.rs`). Archivar o remover referencias huerfanas. |
| `activation_report_generator` | Fusión de PredictionEngine + Subagents + DocGen.          | **WIRE**          | Su endpoint principal en `imperial_intelligence.rs` está comentado a la espera de estabilización. Debe reactivarse.                          |
| `agent_prompt_generator`      | Generadores de prompts maestros parametrizados.           | **WIRE**          | Utilizado por los subagentes autónomos. Debe exponerse vía API interna para consumo del swarm.                                               |
| `modality_ml_model`           | Decisiones óptimas de modalidad de inferencia.            | **WIRE**          | Componente activo del pipeline de IA híbrida. Mantener y asegurar wiring con el orquestador.                                                 |

---

### 2. Superficie Mínima para Módulos sin Cablear (`DISEÑO NUEVO`)

Para los subsistemas que requieren definición de arquitectura (según el requerimiento de la misión):

#### A. `webhook_system`

- **Producer:** `alerting_engine` (emite eventos de severidad alta/crítica) y `event_sourcing` (auditoría).
- **Consumer:** Cola de despacho HTTP externa con reintentos exponenciales.
- **Persistencia:** Tabla transitoria en SQLite (`hybrid_knowledge_storage`) para reintentos de entrega.
- **Endpoint / Evento:** `POST /api/v1/webhooks/dispatch` o emisión interna vía `tokio::sync::broadcast`.

#### B. `task_health_monitor`

- **Producer:** `learning_queue` y el despachador de subtareas del swarm autónomo.
- **Consumer:** Loop de monitoreo en segundo plano (`tokio::spawn`) con intervalo configurable (ej. cada 30s).
- **Persistencia:** Métricas en memoria con volcado periódico a SQLite.
- **Endpoint / Evento:** `GET /api/v1/tasks/health` (retorna estado, latencia p99 y tareas muertas).

#### C. `learning_queue`

- **Producer:** Endpoints de inferencia, generadores de contenido y motores de feedback de usuario.
- **Consumer:** Workers asíncronos en background procesando lotes (`batch sizing dynamic`).
- **Persistencia:** Tabla `learning_queue` con estados `PENDING`, `PROCESSING`, `FAILED`, `COMPLETED`.
- **Endpoint / Evento:** `POST /api/v1/learning/enqueue` y worker interno por lotes.

---

### 3. Recomendaciones de Priorización (Valor vs. Esfuerzo)

1. **Prioridad 1 (Alto Valor / Bajo Esfuerzo):** Cablear `security_middleware`, `event_sourcing` y `model_persistence`. Son componentes maduros con tests existentes que fortalecen la seguridad y persistencia del monolito sin requerir código nuevo.
2. **Prioridad 2 (Medio Valor / Medio Esfuerzo):** Reactivar `activation_report_generator` y `webhook_system` utilizando los stubs ya presentes en `imperial_intelligence.rs`.
3. **Prioridad 3 (Bajo Esfuerzo):** Mover referencias rotas de `test_generator` a `_attic/` para limpiar los avisos de compilación.
