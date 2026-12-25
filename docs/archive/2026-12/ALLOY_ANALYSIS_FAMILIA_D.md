> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ANÁLISIS ALLOY MINING — FAMILIA D (Tiempo y scheduling)

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Input: output de DeepSeek para FAMILIA D de `docs/ALLOY_MINING_PROMPTS.md` (21 snippets, D1.1–D5.3).
> Verificado contra disco: `rust-sidecar`, `rust-autonomous-sidecar`, `rust-sidecar-core`, `rust-shared-modules`.
> Nota de calidad: DeepSeek mejoró el formato — tiempo lógico inyectado (`now: Duration`), tests deterministas sin `sleep`. Adoptar como estándar para futuras tandas.

---

## 1. Hallazgos meta

### 1.1 Lo que existe hoy es naive en tiempo

| Pieza existente                         | Estado                                                                                    | vs snippets                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------ |
| `RateLimiter` en `web_search_client.rs` | Sliding-window Vec por minuto — sin burst, sin sostenido, sin jerarquía, solo async Mutex | D2.1/D2.3/D2.4 son upgrades reales         |
| `spawn_*_scheduler` × ~6 en `main.rs`   | `tokio::time::interval` fijo — sin misfire policy, sin jitter                             | D1.1 + D1.4 llenan huecos reales           |
| `error.rs` ErrorContext                 | Ya tiene `retryable`/`not_retryable` + suggestions                                        | Solapa con D4.3/D4.4 y F1 (error taxonomy) |
| `tick_scheduler.rs`                     | Scheduler de ticks del sidecar                                                            | Base para D1                               |

### 1.2 El insight de producción: thundering herd post-boot

pm2 levanta los 9 sidecars **al mismo tiempo** (`pm2 resurrect`). Todos los schedulers (`maintenance`, `mission`, `rag_eval`, `self_audit`, `uptime_sentry`) disparan su primer tick juntos → pico sincronizado contra Ollama y Postgres. **D1.4 (jittered schedule) resuelve un problema real y medible**, no teórico.

### 1.3 No hay DLQ ni delayed queue formal

Las tasks de agentes que fallan mueren ahí — no hay reason codes, no hay requeue con backoff, no hay poison quarantine. D5 formaliza lo que hoy es `tracing::warn!` + olvido.

---

## 2. Veredictos por snippet

### D1 — Schedulers (4)

| ID   | Variante                                 | Veredicto                        | Fit ByeBut                                                                                                                                                           |
| ---- | ---------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1.1 | Interval con Skip/CatchUp/Burst          | **NUEVA**                        | Los `tokio::interval` actuales no definen qué pasa si el proceso estuvo dormido (laptop suspendida, pm2 restart). Misfire policy explícita = comportamiento definido |
| D1.2 | DelayedQueue heap min-at                 | NUEVA                            | Base para retry queues (D5.2 la extiende) y schedulers de tasks diferidas                                                                                            |
| D1.3 | Cron-lite HH:MM                          | DEMO                             | Parser mínimo; si se necesita cron real hay crates maduros. Fit bajo                                                                                                 |
| D1.4 | **Jittered next_run (LCG reproducible)** | **NUEVA — aplicación inmediata** | Desincronizar los ~6 schedulers post-boot. LCG sembrado = tests deterministas + auditabilidad del jitter                                                             |

### D2 — Rate limiters (4)

| ID   | Variante                           | Veredicto                   | Fit ByeBut                                                                                                                                |
| ---- | ---------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| D2.1 | TokenBucket burst+sostenido        | **NUEVA — upgrade directo** | Reemplaza el `RateLimiter` naive de web_search; burst permite picos legítimos, sostenido evita abuso                                      |
| D2.2 | LeakyBucket                        | NUEVA                       | Alternativa: suaviza picos mejor que token bucket (encola en vez de rechazar)                                                             |
| D2.3 | GCRA                               | NUEVA                       | El más eficiente (1 timestamp de estado) — para hot paths con muchos clientes                                                             |
| D2.4 | **HierLimiter global+por-cliente** | **NUEVA — capacidad nueva** | Límite global de Ollama + límite por agente/vertical. Hoy no hay control de cuota por agente — un agente en loop puede ahogar a los demás |

### D3 — Debounce/throttle (4)

| ID   | Variante                     | Veredicto | Fit ByeBut                                                                                                   |
| ---- | ---------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| D3.1 | Debounce leading             | NUEVA     | Primer evento dispara, resto ignora — para triggers de agentes                                               |
| D3.2 | Debounce trailing            | NUEVA     | Dispara tras silencio — para metrics batching, writes coalesced                                              |
| D3.3 | Debounce both                | NUEVA     | Leading+trailing combinados — la forma completa del patrón                                                   |
| D3.4 | SlidingThrottle ventana real | NUEVA     | N eventos por ventana deslizante — más preciso que fixed-window (el RateLimiter actual tiene boundary burst) |

**Fit transversal**: `event_hub` graba cada evento crudo; debounce/throttle permitiría coalescer eventos redundantes (ej: 50 capacity updates en 1s → 1). También websocket broadcasts.

### D4 — Retry (4)

| ID   | Variante                              | Veredicto            | Fit ByeBut                                                                                                                                                    |
| ---- | ------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D4.1 | Full jitter (AWS-style)               | NUEVA                | Estándar de la industria para retry storms; hoy los retries son ad-hoc por agente                                                                             |
| D4.2 | **RetryBudget (ratio sobre ventana)** | **NUEVA — aleación** | Presupuesto de retries: si >X% de requests están reintentando, para. Evita que un servicio degradado genere tormenta de retries — complementa circuit breaker |
| D4.3 | Max attempts + max_elapsed            | COMPONE              | `error.rs` ya marca retryable; esto formaliza los límites duales (cantidad Y tiempo)                                                                          |
| D4.4 | Retry circuit-breaker aware           | COMPONE              | Conecta retry con `swarm/circuit_breaker.rs` existente — retry no debe cruzar un CB Open. Integración natural                                                 |

### D5 — DLQ y delayed queues (3)

| ID   | Variante                 | Veredicto | Fit ByeBut                                                                                                                                             |
| ---- | ------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D5.1 | DLQ con reason codes     | **NUEVA** | Tasks fallidas con razón (timeout/validation/transport) — hoy se pierden en logs. Base para evolution ledger: proposals con evidencia de fallos reales |
| D5.2 | RequeueQueue con delay   | NUEVA     | Retry con backoff materializado en heap — para tasks que deben reintentarse más tarde sin ocupar workers                                               |
| D5.3 | PoisonGuard (cuarentena) | **NUEVA** | Mensaje que falla N veces va a poison, no vuelve a la cola — evita loops infinitos de retry sobre input venenoso                                       |

---

## 3. Clusters de cohesión

### Cluster 11: "Gobierno del tiempo" — D1 + B6 + C3 ⭐

Tercera familia consecutiva tocando tiempo, desde distintos ángulos:

```text
D1 (cuándo corre) + B6 (cuánto tiempo tiene) + C3 (cuándo expira)
→ Ciclo de vida temporal completo: schedule → deadline → lease/heartbeat
```

Hoy hay schedulers sin misfire policy, timeouts planos sin propagación, y leases sin fencing. Juntos forman un **sistema de tiempo coherente** — probablemente EL cluster más valioso del mining hasta ahora porque toca todo el runtime.

### Cluster 12: "Degradación en cascada" — D2 + B4 + D4 + D5

Pipeline completo de overload handling:

```text
D2.4 (rate limit por agente) → B4.4 (watermark backpressure)
→ D4.2 (retry budget) → B5.1 (circuit breaker existente) → D5.1/D5.3 (DLQ/poison)
```

Cada capa decide QUÉ hacer cuando la anterior se satura. Hoy cada pieza existe aislada o no existe; el cluster las convierte en **política de degradación declarativa**.

### Cluster 13: "Eventos coalescidos" — D3 + A4.4

Debounce/throttle + BatchedSignal = coalescing de eventos en dos dimensiones: tiempo (D3) y commit (A4.4). Para `event_hub`, métricas y websockets bajo ráfagas.

---

## 4. Notas de calidad del output de DeepSeek

- **D1.4 LCG propio**: correcto pero `rand` crate sería más estándar — el LCG es justificado por "std-only" del prompt. Determinismo logrado.
- **D1.3 cron-lite es ingenuo**: `next_after` escanea minuto a minuto hasta 1440 iteraciones — O(n) pero n=1440 es trivial. El parser no soporta días/meses (solo HH:MM) — documentado como "mínimo".
- **D2.2 LeakyBucket wait-time es aproximado**: devuelve cuánto falta para drenar, no agenda el drip real — suficiente para acquire-or-wait.
- **D4.4 estado duplicado**: reimplementa circuit breaker en vez de componer con `swarm/circuit_breaker.rs` — en producción se integraría, no se copiaría.
- **D5.1 drain_by_reason es O(n) con partition** — correcto pero para DLQs grandes convendría índice por reason. Aceptable.
- **Bug menor en D1.1**: `Policy::Skip` retorna 1 pero `next_fire` avanza `due` períodos — correcto, pero si `due` es enorme (proceso dormido días) el catch-up de Burst(0)? Burst(0) → fires=0 pero next_fire avanza — edge case no testeado.

---

## 5. Ranking de la familia

| #   | Aleación                    | Veredicto                   | Razón                                                                   |
| --- | --------------------------- | --------------------------- | ----------------------------------------------------------------------- |
| 1   | **D1.4 Jittered schedule**  | NUEVA, aplicación inmediata | Resuelve thundering herd post-boot real de pm2                          |
| 2   | **D1.1 Misfire policies**   | NUEVA, medio-alto           | Comportamiento definido tras suspensión/restart                         |
| 3   | **D2.4 HierLimiter**        | NUEVA, medio-alto           | Cuota por agente — no existe hoy, un loop de agente puede ahogar Ollama |
| 4   | **D2.1 TokenBucket**        | NUEVA, medio                | Upgrade del RateLimiter naive existente                                 |
| 5   | **D4.2 RetryBudget**        | NUEVA, medio                | Previene retry storms — conecta con CB existente                        |
| 6   | **D5.x DLQ/requeue/poison** | NUEVA, medio                | Formaliza el destino de tasks fallidas                                  |
| 7   | D3.x debounce/throttle      | NUEVA, medio                | Coalescing de eventos para event_hub/ws                                 |
| —   | D1.3 cron-lite              | DEMO                        | Fit bajo                                                                |

**Patrón de familias**: A=minería de estado (alto NUEVO), B=ejecución (tokio cubre), C=ciclo de vida (gaps concretos), D=tiempo (mezcla de upgrades + capacidades nuevas). La familia D tiene la **mejor relación valor/esfuerzo** hasta ahora: D1.4 jitter son ~30 líneas que resuelven un problema medible en producción.

**Acumulado de clusters confirmados**: 8 (generational handles, A+C), 5 (presupuesto de tiempo, A+B), 11 (gobierno del tiempo, B+C+D), 12 (degradación en cascada, B+D). La minería está convergiendo: tiempo y ciclo de vida son los dominios con más estructura reutilizable.

**Siguiente sugerido**: FAMILIA I (composición) — la predicción sigue en pie. O si preferís capitalizar: empezar a prototipar D1.4 + D1.1 en los schedulers de `main.rs` es el cambio con mejor ROI inmediato.
