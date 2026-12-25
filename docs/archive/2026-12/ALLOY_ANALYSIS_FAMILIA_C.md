> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ANÁLISIS ALLOY MINING — FAMILIA C (Recursos y ciclo de vida)

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Input: output de DeepSeek para FAMILIA C de `docs/ALLOY_MINING_PROMPTS.md` (15 snippets, C1.1–C4.3).
> Verificado contra disco: `rust-sidecar`, `rust-autonomous-sidecar`, `rust-sidecar-core`, `rust-shared-modules`.

---

## 1. Hallazgos meta

### 1.1 Familia con mayor cobertura existente

A diferencia de A (casi todo nuevo) y B (mitad tokio), Familia C toca terreno donde ByeBut **ya tiene implementaciones de producción**, y en algunos casos **mejores que los snippets**:

| Pieza existente                                                   | Dónde                                                                 | Nivel                                                          |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| Lease cross-process con `create_new` + TTL + ruptura de huérfanos | `service_guardian_agent.rs` (`acquire_lease`, líneas 145-205)         | **Mejor que C1.2/C3.x** — es cross-process, no solo in-memory  |
| Task health con heartbeat + stale detection + timeout             | `rust-sidecar/src/modules/task_health_monitor.rs`                     | Equivalente a C3.2, más completo (registro, monitor, timeouts) |
| Heartbeat client + agent mesh + auto-healing + deadlock resolver  | `rust-shared-modules/src/nexus/`                                      | C3.2 a nivel distributed                                       |
| File locks / stale locks cleanup                                  | `service_guardian_agent.rs` (`clear_stale_locks`), `repair_policy.rs` | C1.2 cubierto y superado                                       |

### 1.2 El gap real: RAII guards y generational handles

Lo que NO existe como primitiva formal:

- **Guards RAII** (C1.x): el código mide tiempos y cuenta gauges **manualmente** (`Instant::now()` / `elapsed()` dispersos, contadores incrementados/decrementados a mano). El patrón existe implícito; la primitiva no.
- **Generational handles** (C4.2/C4.3 + A7.1): aparece por SEGUNDA FAMILIA consecutiva — es la señal más fuerte de aleación real hasta ahora.
- **Fencing tokens explícitos** (C3.3): el lease de ServiceGuardian usa `pid|timestamp` pero NO hay token monotónico que invalidar holders viejos al USAR el recurso — solo al adquirir.

---

## 2. Veredictos por snippet

### C1 — RAII guards (5)

| ID   | Variante                 | Veredicto                | Fit ByeBut                                                                                                                                                          |
| ---- | ------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1.1 | InFlightGuard (gauge ±1) | NUEVA como primitiva     | `event_hub`/`agent_perf` cuentan ejecuciones manualmente; el guard eliminaría fugas de decremento en paths de error/panic                                           |
| C1.2 | FileLock `create_new`    | YA EXISTE — **superado** | `acquire_lease()` en ServiceGuardian hace esto + TTL + orphan breaking. El snippet es la versión ingenua (sin stale detection)                                      |
| C1.3 | TempDir RAII             | NUEVA-lite               | `temp_dir()` se usa ad-hoc; el guard formaliza limpieza determinista (útil para exports, media temp files)                                                          |
| C1.4 | TimingGuard              | **NUEVA — alto valor**   | `Instant::now()`/`elapsed()` está disperso en TODO el codebase (agent_perf, p50/p95/p99, health checks). Un guard convierte medición manual en imposible-de-olvidar |
| C1.5 | ScopeGuard + `defer!`    | NUEVA                    | No hay equivalente a `defer` en std; útil para cleanup en funciones largas (spawn, locks, transacciones)                                                            |

### C2 — Pools (3)

| ID   | Variante                                   | Veredicto            | Fit ByeBut                                                                                                                                            |
| ---- | ------------------------------------------ | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| C2.1 | ObjectPool single-thread                   | NUEVA                | Pools genéricos no existen; usos actuales son ad-hoc (scrapping_engine, database_service)                                                             |
| C2.2 | TimedPool con idle eviction                | NUEVA                | Conexiones LLM/Ollama, HTTP clients — reusar con TTL evita sockets muertos                                                                            |
| C2.3 | **SharedPool cross-thread + backpressure** | **NUEVA — aleación** | Pool con max_size que BLOQUEA al saturar = bulkhead natural para workers de media generation / LLM calls. Conecta con B5.2 (Semaphore) pero con reuse |

### C3 — Leases/heartbeat/fencing (3)

| ID   | Variante                        | Veredicto            | Fit ByeBut                                                                                                                                                                                  |
| ---- | ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C3.1 | Lease\<T\> in-memory con TTL    | COMPONE              | El concepto existe cross-process (ServiceGuardian); la versión in-memory typed es más liviana para recursos internos                                                                        |
| C3.2 | Heartbeat con beat()/is_alive() | YA EXISTE            | `task_health_monitor.rs` + `nexus/heartbeat_client.rs` — mismo patrón, más completo                                                                                                         |
| C3.3 | **Fencing token monótono**      | **NUEVA — gap real** | ServiceGuardian lease valida frescura por TTL pero NO hay fencing: un holder viejo que despierte tarde puede escribir igual. Token monótono + `is_current()` al escribir cierra split-brain |

### C4 — Arenas (3)

| ID   | Variante                                 | Veredicto                             | Fit ByeBut                                                                                                                                   |
| ---- | ---------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| C4.1 | BumpArena con reset                      | NUEVA                                 | Frame/tick processing en game-dev, batch processing en battery — alloc masivo + liberación en bloque                                         |
| C4.2 | **ScopedArena con generación por frame** | **NUEVA — conecta con A7.1**          | Handles que expiran solos al reset del frame — para game loops y procesamiento por ticks                                                     |
| C4.3 | **Slab free-list + generación**          | **NUEVA — la aleación de la familia** | Key = (idx, gen): reciclaje de slots SIN stale handles. Es A7.1 (arena genérica) + free-list — la versión más pulida del patrón generacional |

---

## 3. Clusters de cohesión

### Cluster 8: "Generational safety" — A7.1 + C4.2 + C4.3 ⭐ (confirmado por 2 familias)

Tercera aparición del patrón en dos familias distintas = **señal más fuerte del mining hasta ahora**. Handles con generación que invalidan solos:

```text
A7.1 (Arena<T> genérica) + C4.2 (ScopedArena frame) + C4.3 (Slab free-list)
→ Cualquier referencia que pueda quedar stale: entity IDs, task IDs,
  session handles, agent execution IDs, perf records
```

Hoy el swarm usa `String` task_ids y `usize` índices — todos pueden quedar stale silenciosamente. Un `GenHandle` unificado sería la primitiva.

### Cluster 9: "Posesión en el tiempo" — C3 + B6

Lease (C3.1) + Heartbeat (C3.2) + Fencing (C3.3) + Deadline (B6) = ciclo de vida completo de un recurso prestado: adquisición, mantenimiento, expiración, protección contra holders zombis. ServiceGuardian tiene 3 de las 4 piezas; fencing es el gap.

### Cluster 10: "Cleanup imposible de olvidar" — C1.x

RAII guards como upgrade transversal: TimingGuard (C1.4) para métricas, ScopeGuard (C1.5) para cleanup en funciones largas, InFlightGuard (C1.1) para gauges. No es una feature — es una **mejora de higiene** que toca decenas de call sites.

---

## 4. Notas de calidad del output de DeepSeek

- **C1.2 es la versión ingenua**: sin stale detection — si el proceso muere, el `.lock` queda huérfano para siempre. ServiceGuardian ya resolvió esto con TTL + orphan breaking. DeepSeek no sabía que el problema ya estaba resuelto mejor.
- **C3.3 tiene un race real**: `Fence::acquire()` hace `fetch_add` + `store` — dos acquires concurrentes pueden dejar `current` apuntando al epoch VIEJO si el store del más nuevo llega primero. Necesita CAS loop o `fetch_max`. Bug sutil de memory ordering.
- **C2.3 factory serializado**: `factory: Mutex<F>` significa que crear objetos nuevos está serializado — aceptable pero limita throughput en cold start.
- **C4.3 es correcto**: free-list LIFO + gen es la implementación estándar (así lo hace `slab` crate). Bien.
- **C3.2 heartbeat manual**: `beat()` requiere que el dueño llame — si el task cuelga sin latir, `is_alive()` detecta (correcto), pero no hay heartbeat pasivo automático.

---

## 5. Ranking de la familia

| #   | Aleación                         | Veredicto                     | Razón                                                         |
| --- | -------------------------------- | ----------------------------- | ------------------------------------------------------------- |
| 1   | **C4.3 Slab + C4.2 ScopedArena** | NUEVA, conecta Cluster 8      | Generational handles = patrón confirmado por 2 familias       |
| 2   | **C3.3 Fencing token**           | NUEVA, gap real               | Cierra split-brain en leases de ServiceGuardian               |
| 3   | **C1.4 TimingGuard**             | NUEVA, alto valor transversal | Elimina `Instant::now()` manual disperso en todo el repo      |
| 4   | **C2.3 SharedPool**              | NUEVA, medio-alto             | Bulkhead con reuse para workers LLM/media                     |
| 5   | C1.5 ScopeGuard/defer            | NUEVA, medio                  | Cleanup ergonomics                                            |
| 6   | C1.1 InFlightGuard               | NUEVA, medio                  | Gauge sin fugas                                               |
| —   | C1.2, C3.1, C3.2                 | YA EXISTE (superado)          | ServiceGuardian lease + task_health_monitor + nexus heartbeat |

**Comparación entre familias**:

- **A**: primitivas de estado — casi todo NUEVO, alta densidad de aleaciones.
- **B**: primitivas de ejecución — mitad YA EXISTE (tokio), valor en políticas.
- **C**: primitivas de ciclo de vida — mejor cobertura existente, pero **C4.x + A7.1 confirman el primer cluster cross-familia real** (generational handles).

**Patrón emergente**: los clusters se forman cuando el MISMO mecanismo aparece en familias distintas. Generational handles (A+C), deadline+lease (B+C), backpressure policies (B) + batched signal (A) — la minería está encontrando estructura, no solo piezas sueltas.

**Siguiente sugerido**: FAMILIA I (composición) — la predicción de "más aleación pura" sigue en pie, y completaría el mapa de clusters antes de las familias más aplicadas (G, J, K).
