# ANÁLISIS ALLOY MINING — FAMILIA B (Concurrencia y ejecución)

> Input: output de DeepSeek para FAMILIA B de `docs/ALLOY_MINING_PROMPTS.md` (21 snippets, B1.1–B7.3).
> Verificado contra disco: `rust-sidecar`, `rust-autonomous-sidecar`, `rust-game-dev-sidecar`, `rust-sidecar-core`, `rust-shared-modules`.

---

## 1. Hallazgos meta

### 1.1 El contexto real es tokio, no std threads

Los snippets son std-only (como pedí), pero los sidecars corren sobre **tokio**. Esto produce veredictos "YA EXISTE" honestos: lo que DeepSeek implementó a mano con `std::thread` + `mpsc` ya está en la biblioteca estándar async que el repo usa. El valor de la familia no está en re-implementar primitivas tokio, sino en lo que tokio **no** da: scheduling con prioridad/aging, work-stealing explícito, deadline propagation con presupuesto fraccionado, y semánticas de backpressure no estándar (drop-oldest, latest, watermark).

### 1.2 Ya existe un circuit breaker real

`rust-sidecar/src/swarm/circuit_breaker.rs` (~450 líneas, 35 refs) — Closed/Open/HalfOpen con tests. El snippet B5.1 es una versión simplificada del mismo patrón. **No es aleación nueva**: es confirmación de que el patrón correcto ya está en producción.

### 1.3 Otras piezas existentes detectadas

| Pieza                                     | Dónde                                    | Cubre a                                |
| ----------------------------------------- | ---------------------------------------- | -------------------------------------- |
| `parallel_executor.rs`                    | `rust-sidecar/src/modules/blockchain/`   | B7 divide & conquer parcial            |
| `adaptive_batching.rs`                    | `rust-sidecar/src/modules/`              | B4 backpressure adaptativo parcial     |
| `subagents/concurrency.rs`                | `rust-sidecar/src/autonomous/subagents/` | B1/B3 conceptual                       |
| `concurrency_patterns.rs`                 | `rust-autonomous-sidecar/src/`           | knowledge base (no ejecutable)         |
| `wall_budget_ms` + `tokio::time::timeout` | `subagents/mod.rs`                       | B5.3, B6 timeouts (flat, no propagado) |
| `staging_validator.rs`                    | `rust-sidecar-core/src/`                 | prioridad/validación de staging        |

---

## 2. Veredictos por snippet

### B1 — Structured concurrency (4)

| ID   | Variante                                | Veredicto        | Fit ByeBut                                                                                                                                   |
| ---- | --------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| B1.1 | `thread::scope` par_sum                 | YA EXISTE        | `tokio::spawn` + `JoinSet` cubre esto async; `spawn_blocking` para CPU                                                                       |
| B1.2 | CancelToken con recv_timeout            | DEMO — enroscado | Emula `select!` con threads+timeouts; tokio tiene cancelación nativa. Versión std solo sirve en contextos sin runtime                        |
| B1.3 | JoinSet-like std                        | YA EXISTE        | `tokio::task::JoinSet` es exactamente esto, ya en uso                                                                                        |
| B1.4 | **Cancelación como máquina de estados** | **NUEVA**        | Running→Cancelling→Cancelled con ack del task — cancelación VERIFICABLE. Complementa `wall_budget_ms` (que es timeout ciego, no cooperativo) |

### B2 — Lock-free (3)

| ID   | Variante                | Veredicto                                    | Fit ByeBut                                                                                                                            |
| ---- | ----------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| B2.1 | Treiber stack CAS       | NUEVA (nicho)                                | Hot paths sin async; ABA documentado. tokio mpsc cubre el 95% de los casos                                                            |
| B2.2 | PhaseFlag atómico       | YA EXISTE (patrón)                           | Flags `AtomicBool`/`AtomicU8` de shutdown están por todo el código; el enum tipado es formalización menor                             |
| B2.3 | **MPSC bounded Vyukov** | **NUEVA — la pieza más seria de la familia** | Lock-free real con sequence numbers, unsafe justificado. Candidata para event bus / métricas si profiling muestra contención de Mutex |

### B3 — Schedulers (4)

| ID   | Variante                              | Veredicto                   | Fit ByeBut                                                                                                                                       |
| ---- | ------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| B3.1 | Executor FIFO workers                 | YA EXISTE                   | El orchestrator + tokio runtime ya es esto                                                                                                       |
| B3.2 | **Priority executor (heap+condvar)**  | **NUEVA**                   | Priorización real de tasks: smoke probes vs agentes pesados vs maintenance. Hoy todo compite igual                                               |
| B3.3 | **Work-stealing pool**                | **NUEVA — aleación fuerte** | CPU-bound real: sims RTP (50k spins), battery compaction, FTS indexing, media processing. Hoy serial o `spawn_blocking` sin balanceo             |
| B3.4 | **Aging scheduler (anti-starvation)** | **NUEVA**                   | Par natural de B3.2: prioridad + promoción por espera. Evita que agentes low-priority mueran de hambre — relevante con 41 agentes + sweep probes |

### B4 — Backpressure (4)

| ID   | Variante                        | Veredicto               | Fit ByeBut                                                                                                                                                      |
| ---- | ------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B4.1 | sync_channel bounded            | YA EXISTE               | `tokio::sync::mpsc::channel(n)` + battery streaming mpsc(8) ya hacen esto                                                                                       |
| B4.2 | **DropOldest**                  | **NUEVA**               | Semántica "lo viejo no importa" para telemetría/métricas bajo overload — `capacity_snapshot`, event counters                                                    |
| B4.3 | **Latest/sample (último gana)** | **NUEVA**               | Gauges: el consumidor siempre ve el valor más fresco, nunca backlog. Encaja con `capacity_snapshot` y dashboards                                                |
| B4.4 | **Watermark con histéresis**    | **NUEVA — sofisticada** | Flow control high/low watermark entre productores/consumidores de sidecars. OJO: el snippet es single-producer (varios producers rompen el invariante del flag) |

### B5 — Resiliencia (3)

| ID   | Variante                             | Veredicto         | Fit ByeBut                                                                                                                                                                                                |
| ---- | ------------------------------------ | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B5.1 | Circuit breaker Closed/Open/HalfOpen | YA EXISTE         | `swarm/circuit_breaker.rs` — mismo patrón, más completo                                                                                                                                                   |
| B5.2 | Semaphore bulkhead                   | YA EXISTE         | `tokio::sync::Semaphore` ya en uso (29 refs en autonomous)                                                                                                                                                |
| B5.3 | Timeout + retry                      | YA EXISTE parcial | `wall_budget_ms` cubre timeout; retry existe ad-hoc en agents. **OJO**: la técnica de "thread abandonado" FILA threads si el trabajo cuelga — en sidecars es una leak. Tokio timeout es la forma correcta |

### B6 — Deadline propagation (3)

| ID   | Variante                      | Veredicto                                | Fit ByeBut                                                                                                                                      |
| ---- | ----------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| B6.1 | Deadline + `sub(fraction)`    | **NUEVA — de las mejores de la familia** | Presupuesto de tiempo que se REPARTE entre subtareas. `wall_budget_ms` hoy es un timeout plano por agente — no se divide en chains multi-agente |
| B6.2 | Deadline en recursión (árbol) | NUEVA                                    | Verifica antes/después de hijos — para chains y pipelines de agentes                                                                            |
| B6.3 | Rechazo O(1) si expirado      | NUEVA (detalle)                          | Chequeo pre-invocación gratis — complemento de B6.1                                                                                             |

### B7 — Divide & conquer (3)

| ID   | Variante                          | Veredicto | Fit ByeBut                                                                           |
| ---- | --------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| B7.1 | par_map con scope                 | COMPONE   | `parallel_executor.rs` existe en blockchain; versión scope es más limpia para slices |
| B7.2 | par_reduce árbol                  | NUEVA     | Agregación paralela de stats (battery, métricas) — fit medio                         |
| B7.3 | Pipeline producer-consumer chunks | YA EXISTE | Battery streaming hace exactamente esto (producer→mpsc batches→worker)               |

---

## 3. Clusters de cohesión actualizados

Familia B conecta con Familia A y revela dos clusters nuevos:

### Cluster 5: "Presupuesto de tiempo como recurso" — B6 + A2 + wall_budget

Hoy cada agente tiene `wall_budget_ms` plano e independiente. Con `Deadline{sub(fraction)}` el presupuesto se **divide jerárquicamente**: un chain de 3 agentes reparte el tiempo total, cada uno sabe cuánto le queda y cuánto puede dar a sus hijos. Es la diferencia entre timeout y budget.

```text
B6.1/B6.2 (deadline propagado) + A2.4 (supervisión) + wall_budget_ms existente
→ Chains de agentes con presupuesto divisible y verificable
```

### Cluster 6: "Qué hacer bajo presión" — B4 + A4.4

Mismo espacio de decisión: cuando el sistema está saturado, ¿bloqueo (B4.1), descarto lo viejo (B4.2), me quedo con lo último (B4.3), o reduzco velocidad con histéresis (B4.4)? Son 4 políticas de backpressure + BatchedSignal de Familia A = un catálogo completo de degradación graceful para el event bus.

### Cluster 7: "Scheduling justo" — B3.2 + B3.4

Priority queue + aging = prioridad real sin starvation. Para el swarm: smoke probes (rápidos, frecuentes) vs agentes pesados (lentos, importantes) vs maintenance. Hoy no hay diferenciación — un sweep compite igual que un análisis profundo.

---

## 4. Notas de calidad del output de DeepSeek

- **B1.2 es enroscado**: un thread solo para chequear cancelación + `recv_timeout` para emular `select!`. Funciona pero es ruido — tokio lo resuelve con `select!` nativo. Solo vale si el target es std-puro.
- **B2.3 es serio**: el MPSC Vyukov está bien implementado (sequence numbers correctos, `assume_init_read` bien ubicado). Es unsafe real que necesita revisión cuidadosa antes de producción, pero es la pieza más "aleación" de la familia.
- **B4.4 single-producer**: el watermark asume UN productor — con varios, el flag `over_high` y el backlog counting se rompen. Documentado como limitación.
- **B5.3 thread leak**: timeout por abandono de thread funciona en el test pero filaría threads bajo cuelgues repetidos. En un sidecar de larga vida es inaceptable — hay que usar `tokio::time::timeout` (que cancela el future, no abandona el thread).
- **B3.3 work-stealing correcto**: LIFO local + FIFO remoto es la heurística estándar (reduce contención, mejora locality). Bien.

---

## 5. Ranking de la familia

| #   | Aleación                        | Veredicto             | Razón                                                                        |
| --- | ------------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| 1   | **B6 Deadline propagation**     | NUEVA, alto fit       | `wall_budget_ms` es plano; presupuesto divisible es upgrade real para chains |
| 2   | **B3.3 Work-stealing**          | NUEVA, alto fit       | CPU-bound real (sims, battery, FTS) hoy sin balanceo                         |
| 3   | **B3.2+B3.4 Priority+Aging**    | NUEVA, medio-alto     | Scheduling justo para 41 agentes + probes                                    |
| 4   | **B4.2/B4.3 DropOldest+Latest** | NUEVA, medio          | Degradación graceful para métricas/event bus                                 |
| 5   | **B2.3 MPSC lock-free**         | NUEVA, medio (unsafe) | Solo si profiling justifica; tokio mpsc probablemente alcanza                |
| 6   | B1.4 Cancelación verificable    | NUEVA, medio          | Complementa timeouts con ack cooperativo                                     |
| —   | B5.x, B7.x, B4.1, B1.x          | YA EXISTE             | tokio + circuit_breaker.rs + battery streaming ya cubren                     |

**Comparación con Familia A**: A tuvo más aleaciones NUEVAS puras (FSM data-driven, generational handles, undo/redo). B tuvo más "YA EXISTE" porque tokio ya es un framework de concurrencia maduro — el valor de B está en las **políticas** (prioridad, aging, watermark, deadline divisible) no en las **primitivas** (canales, timeouts, semáforos).

**Siguiente**: FAMILIA C (recursos/ciclo de vida) o FAMILIA I (composición — la que predije como más "aleación pura").
