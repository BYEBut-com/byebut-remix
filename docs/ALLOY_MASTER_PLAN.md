# ALLOY MASTER PLAN — Programa end-to-end de aleaciones minadas

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Fusión de `ALLOY_ANALYSIS_FAMILIA_{A..I}.md` + `ALLOY_ANALYSIS_FAMILIAS_E_F_G_H.md`.
> Estado: **EN EJECUCIÓN**. Este doc es la fuente de verdad del programa; los análisis por familia son el detalle.
> Última actualización: Fases 1-5 completas + batch JKL-M verificado. **Wiring de consumers ejecutado 2026-11-28 (squad)**: agent-task FSM trace (`agent_fsm_traces.jsonl`), deps reales entre agentes (`agent_dependencies()` + validación en init + `depends_on` en /contracts), FailurePropagator en pipelines/misiones, LeaseRenewal file-lease en ServiceGuardian, calibration suite en :8087 (`GET /api/v1/predictions/calibration`), BetaBernoulli en agent-performance, pull consumer canonical (`npm run sync:canonical`). Pendientes: DirtyGraph consumer (4a/4b), consumidor de CodeArtifact, vector_clock/saga sin fit honesto aún, NormalNormal.

---

## 1. Qué es esto

Se minaron ~150 snippets de Rust std-only de LLMs externos (DeepSeek/AI Studio) en 9 familias (A-I). Cada snippet fue verificado contra el disco y clasificado. Los snippets que resultaron **NUEVA** o **COMPONE** se agruparon en **19 clusters de cohesión** — grupos de primitivas que juntas forman capacidades que el sistema no tiene.

Este plan convierte esos clusters en un programa de implementación por fases, con dependencias explícitas, archivos target, y un loop de iteración que alimenta al squad (orquestador + predictor + loops de aprendizaje).

**Regla del programa**: nada se implementa aislado. Cada aleación se inserta en el cluster del que forma parte, y cada fase cierra con verificación + destilación a la battery RAG para que el predictor aprenda el patrón.

---

## 2. Los 19 clusters (mapa de cohesión completo)

| #   | Cluster                                               | Familias     | Estado en repo                                                                                                             | Fase  |
| --- | ----------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------- | ----- |
| 5   | Presupuesto de tiempo divisible                       | A+B          | `wall_budget` plano, sin split                                                                                             | 3     |
| 8   | Generational handles (slot+generation)                | A+C          | Handles stale posibles en task graphs                                                                                      | 2     |
| 9   | Fencing tokens en leases/locks                        | C+H          | **CERRADO**: `fencing.rs` + `auto_renew.rs` en shared-modules + epoch wired en ServiceGuardian lease file                  | 2     |
| 11  | Gobierno del tiempo (schedule+deadline+lease)         | B+C+D        | schedulers sin misfire policy; timeouts sin propagación                                                                    | **1** |
| 12  | Degradación en cascada (rate→CB→DLQ)                  | B+D          | **WIRED opt-in**: `common/resilience/` (HierLimiter+CB+DLQ/poison) como capa middleware (`BYEBUT_AGENT_RESILIENCE`)        | 3     |
| 14  | Estado incremental (DAG dirty + revisions)            | E+A          | **Primitiva lista**: `common/dirty_graph.rs` (DirtyGraph, Kahn+revisions salsa-lite); wiring pendiente                     | 4     |
| 15  | Confianza verificable (hash-chain + keyring)          | G            | **HashChain ✅ wired** en evolution_traces + nervio events; **KeyRing ✅ wired** en crypto_envelope (rotación verify-only) | 4     |
| 16  | Supervisión completa (árbol + restart budget + lease) | A+C+F+H      | **restart_budget + supervisor wired** + ServiceGuardian breaker/backoff + lease epoch; árbol unificado parcial             | 3     |
| 17  | Provenance/lineage de datos                           | G+E          | **WIRED en RAG**: `common/provenance.rs` + `CanonicalExample.provenance` + columna FTS; battery pendiente                  | 4     |
| 18  | **Todo es dato interpretable** (FSM+Rule+deps+dirty)  | A+E+I+ledger | Evolution ledger emite texto; no código-como-dato                                                                          | 5     |
| 19  | **Agente como middleware stack**                      | I+D+G+B      | **WIRED**: `subagents/middleware.rs` (timing→audit-chain→retry→core) en execute_for_agent                                  | 3     |
| —   | Cache/TTL/LRU/single-flight                           | E            | LRU+TTL existen; single-flight NO                                                                                          | **1** |
| —   | Jittered scheduling                                   | D            | **IMPLEMENTADO** (ver §4)                                                                                                  | **1** |

---

## 3. Fases de implementación

### FASE 1 — Quick wins (problemas reales, <1 día c/u)

| #   | Aleación                                                                             | Origen    | Target                                                                                      | Estado               |
| --- | ------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------- | -------------------- |
| 1a  | **JitteredInterval** (LCG determinista, ±10% default, `BYEBUT_SCHEDULER_JITTER_PCT`) | D1.4      | `rust-autonomous-sidecar/src/jitter.rs` + 10 schedulers en `main.rs`                        | ✅ HECHO             |
| 1b  | **SingleFlight** (dedup de computaciones concurrentes por key)                       | E3.4      | `rust-shared-modules/src/common/single_flight.rs` (canónico; autonomous-sidecar re-exporta) | ✅ HECHO             |
| 1c  | Misfire policies (Skip/CatchUp/Burst) en JitteredInterval                            | D1.1      | `jitter.rs` extensión                                                                       | ✅ HECHO             |
| 1d  | RetryBudget + full_jitter                                                            | D4.1/D4.2 | `rust-autonomous-sidecar/src/retry.rs`                                                      | ✅ HECHO (primitiva) |
| 1e  | Wiring SingleFlight → Ollama `/api/generate`                                         | E3.4      | `rust-shared-modules/src/llm/ollama.rs`                                                     | ✅ HECHO             |

### FASE 2 — Fundaciones de coordinación

| #   | Aleación                                                             | Origen         | Target                                                                                                                  | Depende de |
| --- | -------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------- |
| 2a  | **Slab generacional** (slot+generation, handles que no quedan stale) | C4.3+A7.1      | **WIRED**: `AsyncTaskStore` (GenerationalSlab+índice) en async tasks de main.rs — stale-handle fix                      | ✅         |
| 2b  | **Fencing tokens** en leases                                         | C3.3+H3.1/H3.3 | `common/fencing.rs` ✅ + **WIRED**: epoch en lease file de ServiceGuardian                                              | 2a         |
| 2c  | AutoRenewLock (lease auto-renovado mientras holder vive)             | H3.2           | `common/auto_renew.rs` ✅ primitiva sobre `fencing.rs`                                                                  | 2b         |
| 2d  | Phantom-type DI builder para orchestrator wiring                     | I4.2           | `common/di_builder.rs` ✅ primitiva (`define_di_builder!` macro); migración de SubagentOrchestrator diseñada, pendiente | —          |

### FASE 3 — Resiliencia y supervisión unificada

| #   | Aleación                                                                              | Origen                   | Target                                                                                                   | Depende de |
| --- | ------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------- | ---------- |
| 3a  | **Supervisor con restart budget + backoff**                                           | F3.2+A2.3/A2.4           | `common/restart_budget.rs` ✅ + **WIRED**: `subagents/supervisor.rs` + ServiceGuardian backoff           | 1d         |
| 3b  | **Agente como middleware stack** (Chain CPS)                                          | I1.4+D2.4+D4.4+G1        | **WIRED**: `subagents/middleware.rs` en `execute_for_agent`                                              | 1d, 3a     |
| 3c  | **Degradación en cascada** (HierLimiter + watermark + retry budget + CB + DLQ/poison) | D2.4+B4.4+D4.2+D5.1/D5.3 | `common/resilience/` ✅ + **WIRED** capa middleware (opt-in)                                             | 3b         |
| 3d  | Deadline propagation (presupuesto divisible en chains)                                | B6                       | **WIRED**: `subagents/deadline.rs` en orchestrator + middleware                                          | 3b         |
| 3e  | Plugin lifecycle FSM + dep-graph topo sort para arranque                              | I2.2/I2.3+E1.4           | `common/fsm.rs` + `common/dep_graph.rs` + `common/plugin_lifecycle.rs` ✅ (primitivas); wiring pendiente | 2a         |

### FASE 4 — Estado e integridad

| #   | Aleación                                                | Origen    | Target                                                                                        | Depende de |
| --- | ------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------- | ---------- |
| 4a  | **DAG dirty propagation** (invalidación selectiva)      | E1.2+E1.4 | `common/dirty_graph.rs` ✅ (primitiva); wiring pendiente                                      | 2a         |
| 4b  | Salsa-lite revisions (invalidación por versión de deps) | E1.3      | misma primitiva (`revision`+`verified_deps` snapshot) ✅                                      | 4a         |
| 4c  | **Hash-chained audit log** (tamper-evident)             | G1.1-G1.3 | evolution ledger + agent action logs + nervio events                                          | 4a         |
| 4d  | KeyRing rotación para envelopes                         | G2.3      | **WIRED**: `KeyRing` en `rust-sidecar-core::crypto_envelope` + API `/api/v1/crypto/keyring/*` | 4c         |
| 4e  | Provenanced\<T\> + lineage hops                         | G3.1/G3.2 | **WIRED**: `common/provenance.rs` + `CanonicalExample.provenance` + columna FTS `provenance`  | 4a         |
| 4f  | IdempotencyStore + run-once wrapper                     | G4.1/G4.2 | **WIRED opt-in**: `common/idempotency.rs` + capa middleware (`BYEBUT_AGENT_IDEMPOTENCY`)      | 3b         |

### FASE 5 — Arquitectura de datos evolutiva (la dirección grande)

| #   | Aleación                                                                          | Origen             | Target                                                                                          | Depende de |
| --- | --------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------- | ---------- |
| 5a  | **Rule-as-data** (policy enum serializable + eval intérprete)                     | I3.4+I3.3          | **Primitiva lista**: `rules/` module (Condition/Policy/RuleEngine/combine)                      | 4c         |
| 5b  | **Evolution ledger emite código-como-dato** (proposals = Rule/Transition/DepEdge) | Cluster 18         | **WIRED**: `common/code_as_data.rs` + `EvolutionProposal.artifact`                              | 5a, 4c, 1c |
| 5c  | FSMs data-driven unificadas (agent lifecycle + plugin lifecycle + mission states) | A1.3+I2.2          | **WIRED mission**: `common/lifecycle.rs` (SpecMachine+3 specs) + `fsm` trace en execute_mission | 2a, 3e     |
| 5d  | Snapshot+delta sync entre sidecars                                                | E5.2+E5.1+A6 CRDTs | **MVP WIRED**: `GET /api/v1/state/canonical/{snapshot,delta}` en :8087 (pull por byte-offset)   | 4a         |

---

## 4. Registro de implementación

### ✅ FASE 1a — JitteredInterval (D1.4) — COMPLETADO

- **Nuevo**: `rust-autonomous-sidecar/src/jitter.rs` — `JitteredInterval` con LCG determinista (Numerical Recipes), `seed_for(name)` FNV-1a, dos modos: `new()` (primer tick duerme period±jitter) e `immediate_first()` (preserva semántica interval para baseline post-boot).
- **Wiring**: `lib.rs` registra `pub mod jitter`; `main.rs` helper `jittered_interval(name, secs, immediate_first)` con env `BYEBUT_SCHEDULER_JITTER_PCT` (default 10%, cap 50%).
- **Schedulers migrados** (10): smoke, rag_eval, mission, maintenance, swarm_self_audit (warmup+consume → `new()`); dataset_refresh, battery_verifier, envmesh_drift, doc_freshness, guardian_briefing (immediate-first → `immediate_first()`).
- **Tests**: 5/5 en `jitter::tests` — determinismo por seed, divergencia entre seeds, bounds ±jitter, jitter=0 exacto.
- **Verificación**: `cargo check --bins` exit 0; `cargo test --lib jitter` 5 passed.
- **Pendiente conocido**: los 6 schedulers `immediate_first` aún disparan su primer tick a t≈0 post-boot (herd de una sola vez); jitter de primer fire queda para Fase 1c (misfire policies).

### ✅ FASE 1b — SingleFlight (E3.4) — COMPLETADO (primitiva)

- **Nuevo**: `rust-autonomous-sidecar/src/single_flight.rs` — `SingleFlight<K,V>` async sobre `Mutex<HashMap<K, Arc<OnceCell<V>>>>`; `call(key, f)` deduplica computaciones concurrentes por key (N callers → 1 ejecución, resto await el mismo `V`).
- **Tests**: 3/3 — 8 callers concurrentes → 1 ejecución; secuencial recomputa; keys distintas independientes.
- **Verificación**: `cargo test --lib single_flight` 3 passed.
- **Pendiente (wiring)**: canonical_rag retrieve / dataset reload — ver 1e para el wiring LLM ya hecho.

### ✅ FASE 1c — Misfire policies (D1.1) — COMPLETADO

- **Extensión**: `jitter.rs` pasó a scheduling absoluto (`next_fire` + `tick() -> usize` count). MisfirePolicy: `Skip` (drop ticks perdidos, default), `CatchUp` (un burst acotado), `Burst` (todos los pendientes).
- **Env**: `BYEBUT_SCHEDULER_MISFIRE` = `skip|catchup|burst` (default `skip`).
- **Wiring**: los 10 loops de `main.rs` envueltos en `for _ in 0..ticker.tick().await { ... }` — un proceso suspendido (laptop sleep, pm2 stop prolongado) ya no ejecuta rafagas de catch-up silenciosas.
- **Tests**: 6/6 — incluye misfire skip/catchup/burst con tiempo lógico simulado.
- **Verificación**: `cargo check` exit 0; `cargo test --lib jitter` 6 passed.

### ✅ FASE 1d — RetryBudget + full_jitter (D4.x) — COMPLETADO (primitiva)

- **Nuevo**: `rust-autonomous-sidecar/src/retry.rs` — `RetryBudget` (ventana deslizante requests/retries con `min_retries` + `max_ratio`, `allow(now)` evicta ambas colas — bug del diseño original corregido: la ventana nunca expiraba del lado retries), `full_jitter(seed, attempt, cap)`, `RetryPolicy` (constant/exponential con backoff+full jitter, `double_cut` opcional).
- **Tests**: 6/6 — budget permite/bloquea por ratio, ventana expira, jitter determinista y acotado, double-cut.
- **Verificación**: `cargo test --lib retry` 6 passed.
- **Pendiente (wiring)**: aplicar RetryBudget a los call sites de error (LLM failures, agent retries en orchestrator) — candidato natural junto a Fase 3b (middleware stack).

### ✅ FASE 1e — SingleFlight canónico + wiring Ollama — COMPLETADO

- **Movido**: implementación canónica ahora en `rust-shared-modules/src/common/single_flight.rs` (disponible para TODOS los sidecars); `rust-autonomous-sidecar/src/single_flight.rs` re-exporta (`pub use rust_shared_modules::common::SingleFlight`).
- **Wiring**: `ollama.rs` — nuevo `post_generate_flighted(system, prompt, max_tokens)` unifica el POST `/api/generate` (antes `generate_response` y `generate_with_system` tenían HTTP duplicado; ahora comparten `post_generate` con lectura chunked + cap de bytes). SingleFlight estático keyed por hash u64 de (model, system, prompt, max_tokens). Cubre `generate`, `generate_with_max_tokens`, `generate_with_system`, `generate_with_rag*` y `generate_batch`.
- **Verificación**: `cargo check -p rust-shared-modules` y `-p rust-autonomous-sidecar` exit 0; `cargo test -p rust-shared-modules --lib single_flight` (3 tests en su nuevo hogar).
- **Nota honesta**: dedup real solo cuando prompts son idénticos y concurrentes (p.ej. batch con duplicados, retries simultáneos de agentes). El grueso del valor es la primitiva lista para canonical_rag retrieve y dataset reload.

### ✅ FASE 2a — GenerationalSlab (C4.3 + A7.1) — COMPLETADO (primitiva)

- **Nuevo**: `rust-shared-modules/src/common/generational.rs` — `GenerationalSlab<T>` (arena Vec de slots `Occupied{value,generation}`/`Vacant{generation}` + free-list LIFO) y `GenerationalHandle{index,generation}` (Copy+Eq+Hash, accessors `index()`/`generation()`). Regla clave: un handle con generation vieja NUNCA accede al slot reciclado — `get`/`get_mut`/`remove` con generation stale devuelven `None`. Slots agotados: crecimiento sin cap (high-water mark); `clear()` preserva generations para que ni un handle `(0,0)` colisione post-clear.
- **API**: `insert/get/get_mut/remove/iter/len/is_empty/capacity_slots/clear`, `new`/`with_capacity`, `Default`. `Send + Sync` si `T` lo es (estado plano sin locks; para ownership compartido se envuelve en `Mutex` — patrón `slab` crate, documentado en el módulo).
- **Tests**: 8/8 en `generational::tests` — roundtrip, stale handle rechazado tras reuse (get/get_mut/remove), get_mut in-place, handles independientes, iter sólo válidos, 1000 ciclos remove+insert verificando generation monótona (+1 por reuse, 1 solo slot físico), clear invalida todo incluido gen 0, y smoke Send+Sync vía `Mutex<GenerationalSlab>`.
- **Verificación**: `cargo check -p rust-shared-modules` exit 0; `cargo test -p rust-shared-modules --lib generational` 8 passed.
- **Wiring EJECUTADO** (`main.rs` async task registry): `AsyncTaskStore` = `GenerationalSlab<AsyncTaskRecord>` + índice `task_id→handle`. `register_async_task` devuelve handle que viaja en el `tokio::spawn`; `complete_async_task(handle,…)` con handle stale/vacío = no-op — cierra el bug de clase "stale write": task evictada por prune (cap 256) o `task_id` reusado por el cliente ya no puede ser pisada por el future viejo. Contrato HTTP/JSON intacto (task_id String afuera). `subagents/mod.rs` `Task.task_id` queda String a propósito: ahí no hay slots reusados (task_ids son efímeros por ejecución, no hay store con reuse) — el valor sería cosmético.
- **Pendiente (wiring)**: task graphs con handles persistentes entre reintentos (si aparecen); perf records/entity tracking del swarm (fit A7.1).

### ✅ FASE 4c — HashChain audit log (G1) — COMPLETADO (primitiva)

- **Nuevo**: `rust-shared-modules/src/common/hash_chain.rs` — `HashChain` append-only tamper-evident: `hash_i = BLAKE3(domain || seq || prev_hash || payload_hash)`; genésis con hash de dominio. `verify()` detecta mutación de payload, reorden, borrado y alteración de campos; `verify_to_head(head)` cubre truncado de cola si el head se ancla externamente. JSONL por línea con reconstrucción validada incremental.
- **Hash**: BLAKE3 (workspace dep, ~GB/s, domain separation). **NO FNV** — el demo DeepSeek G1 era inseguro para esto.
- **Tests**: 10/10 — payload mutado, reorden, borrado, truncado vía head, JSONL tampered rechazado, 1000 appends.
- **Verificación**: `cargo test -p rust-shared-modules --lib hash_chain` 10 passed.
- **Wiring EJECUTADO** (`subagents/evolution/mod.rs` → `evolution_traces.jsonl`): cada línea de traza lleva `chain_seq`/`chain_prev`/`chain_hash` embebidos (payload = JSON sin campos chain, misma transformación en append y verify). Estado en `static TRACE_CHAINS: OnceLock<Mutex<HashMap<PathBuf,HashChain>>>` — cadena lazy por path, staging+commit solo si el `writeln!` salió. Backward compat: líneas legacy sin chain se saltan, la sección chainada arranca con genésis propio. `verify_traces()` público + `status_report()` expone `traces_chain{verify,entries,head}`.
- **Tests**: 6 nuevos en evolution (append+verify, payload mutado, reorden, mixto legacy+chainado, rebuild post-restart) — 10/10 total.
- **Wiring 2 EJECUTADO** (`rust-sidecar/crates/nervio` → `events.jsonl`): `hashchain.rs` réplica mínima del HashChain compartido (**mismo dominio/tags → hashes idénticos, verificables cruzadamente**) + `event_chain.rs` con el mismo patrón evolution (campos `chain_*` embebidos, legacy con genésis propio). nervio no depende de shared-modules (crate leaf — blake3 solo pesa lo suyo). `System::verify_events()` + `event_chain_status()`. 24/24 tests en nervio.
- **Anclaje de head EJECUTADO** (`evolution_traces.jsonl.head`): cada append confirmado escribe sidecar `{head, seq, at}`; `verify_traces()` lo contrasta con la cadena recomputada → **truncado de cola ahora detectable** (test `tail_truncation_detected_by_head_anchor`). `trace_chain_status()` expone `head_anchor: ok|mismatch`. Límite residual: `.head` same-dir (reescribir ambos sigue posible — anclar el `.head` fuera, p.ej. git/notarización, lo cierra); firma Ed25519 del head queda como upgrade opcional.
- **Pendiente**: agent action logs como siguiente consumidor del HashChain; KeyRing rotación ya hecha (4d).

### ✅ FASE 2b — FencingLease/FencingToken (C3.3+H3.1/H3.3) — COMPLETADO (primitiva)

- **Nuevo**: `rust-shared-modules/src/common/fencing.rs` — `LeaseManager<K>` std-only (Mutex, ni tokio): epoch global monótono por acquire; `acquire/renew/release/release_token/check/is_current/current_epoch`. `FencingLease<K>` guard RAII (Drop=release best-effort). `Clock` trait + `SystemClock` → tests deterministas sin sleeps. Errores: `AlreadyHeld`, `NotHeld`, `StaleFencingToken`, `Expired`.
- **Semántica clave**: acquire fallido NO bumpa epoch (nunca invalida al holder legítimo); `check` exige vigente Y no expirado; `release` = compare-and-delete (procede aunque expirado si sigue siendo tuyo).
- **Tests**: 12/12 — steal tras expiración invalida al primero, zombie guard no tumba al nuevo holder, carrera secuencial, Send+Sync.
- **Verificación**: `cargo test -p rust-shared-modules --lib fencing` 12 passed.
- **Wiring EJECUTADO** (`service_guardian_agent.rs`, cross-process): lease file ahora `pid|rfc3339|epoch` (epoch al final → backward compat con locks legacy). `acquire_lease` devuelve `Lease{path,pid,epoch}`; epoch = prev+1 si legible, si no nanos-desde-epoch (nunca colisiona, incluso si el archivo desaparece). `lease_still_ours` re-lee y compara pid+epoch; `release_lease` = compare-and-delete; `restart_execute` tiene **2 fencing checks**: antes de pm2_stop/kill y después del build antes de restart (TTL pudo expirar durante build largo) → aborta con `{"result":"lease_lost"}` honesto. TOCTOU residual documentado (read-verify→remove_file).
- **Tests**: 10/10 en `service_guardian_agent::tests` (6 nuevos de epoch/fencing) — verificado independientemente.
- **Pendiente**: aplicar AutoRenewLock (2c) sobre este lease para renovaciones durante operaciones largas; evaluar mismo patrón epoch-file en otros locks cross-process del repo.

### ✅ FASE 2d — Phantom-type DI builder (I4.2) — COMPLETADO (primitiva)

- **Nuevo**: `rust-shared-modules/src/common/di_builder.rs` — macro `#[macro_export] define_di_builder!` + `Present<T>`/`Missing`/`DiPresent` (trait sellado). Un type param por dep; `.build()` solo existe cuando TODOS los slots están `Present` (E0599 si falta alguno — compile-time); `.with_x()` no existe dos veces sobre el mismo slot. `build(campos...) -> Tipo` recibe bindings desenvueltos (self no atraviesa higiene de macro_rules — hallazgo documentado).
- **Tests**: 4/4 — wiring completo, orden libre, estados intermedios como tipos distintos, basics. Compile-fail verificado manual (E0599 en ambos casos).
- **Verificación**: `cargo test -p rust-shared-modules --lib di_builder` 4 passed.
- **Migración diseñada (pendiente)**: `SubagentOrchestrator` tiene 7 slots (`registry`, `carbon_engine` requeridos; `prediction_bridge`, `predictor`, `cache`, `strategy_gate` Option). Hoy `Self{...}` puede omitir campos y compila; con el builder, faltantes = error de compilación. Sketch en el código del subagente; `agents` HashMap queda en build body (~200 líneas de inserts) o `default_agents()`.

### ✅ FASE 2c — AutoRenewLock (H3.2) — COMPLETADO (primitiva)

- **Nuevo**: `rust-shared-modules/src/common/auto_renew.rs` — `AutoRenewLock<K>` spawnea task tokio que renueva el `FencingLease` cada `renew_interval ± jitter LCG` (seed=epoch). `spawn`/`spawn_with(jitter, on_lost)`. Pérdida de lease = terminal: `lost_reason` + `on_lost` una vez + task muere (lease expirado requiere re-acquire, no retry). `is_valid()` cacheado vs `is_current()` en vivo. Drop → abort + release compare-and-delete. Invariante `ttl > renew_interval`.
- **Extensión a fencing.rs**: `LeaseManager` ahora `Clone` (Arc interno) + `renew_token(&FencingToken, ttl)`.
- **Tests**: 8/8 auto_renew + 12/12 fencing sin regresión.
- **Nota de wiring**: aplica a leases in-memory del `LeaseManager`; para el file-lease de ServiceGuardian haría falta renew-epoch-in-file (pendiente, mismo patrón). Candidatos: tasks largas del orchestrator con `on_lost` → cancelación cooperativa.

### ✅ FASE 3a — Supervisor restart budget + backoff (F3.2+A2.3/A2.4) — COMPLETADO (primitiva + wiring)

- **Bugs reales corregidos** (disco > docs): (1) circuit breaker de ServiceGuardian era **ciego a fallos** — `record_restart` solo corría si `/health` verificaba post-restart → servicio roto en loop se reiniciaba infinito; (2) TOCTOU en `circuit_check` (check antes del lease → exceso de conteo); (3) orchestrator ejecutaba `agent.execute()` inline — panic del agente tumbaba el request entero sin budget.
- **Primitiva**: `rust-shared-modules/src/common/restart_budget.rs` — `RestartBudget` (ventana por clave, conteo plano, tiempo lógico inyectado) + `RestartPolicy` (backoff exponencial capeado + `delay_jittered` full-jitter + `required_gap`). Self-contained (shared-modules no puede depender de retry.rs del sidecar).
- **Wiring ServiceGuardian**: `RESTART_BACKOFF` (120s base/1800s cap, determinista cross-process) — `circuit_check` rechaza con `backoff_active`+`retry_after_secs`; intentos registrados ANTES de mutar (post lease+fencing+re-check → cierra TOCTOU); fallos de verify/spawn también consumen presupuesto.
- **Wiring Orchestrator**: nuevo `subagents/supervisor.rs` — `execute_guarded` corre cada agente en `tokio::spawn` (panic→JoinError), reintenta con RestartBudget por agente (`BYEBUT_AGENT_RESTART_MAX`/`_WINDOW_SECS`, default 3/10min) + backoff 250ms→8s; budget agotado → `restart_budget_exhausted`; éxito resetea racha; `wall_budget` por intento vía `handle.abort()`. Aplica a tasks directas, chains y dúos vía `execute_for_agent`.
- **Tests**: 7/7 restart_budget + 16/16 supervisor/guardian (panic→éxito, agotamiento sin loop, wall_budget abort, reset racha, backoff gap).
- **Quedó afuera**: A2.4 blast-radius entre agentes acoplados (no hay acoplamiento formal aún); supervision tree persistido cross-proceso (equivalente = lease+breaker del guardian).
- **Verificación**: `cargo check` ambos crates exit 0; tests verdes.

### ✅ FASE 3b — Agente middleware stack (Cluster 19) — COMPLETADO (wired)

- **Nuevo**: `rust-autonomous-sidecar/src/subagents/middleware.rs` (~930 líneas) — diseño CPS: `AgentHandler = Arc<dyn Fn(ExecCtx)->AgentFuture>`, cada capa envuelve al handler interior. Stack en `run_agent()`: **timing** (wall-clock+tracing) → **audit** (JSONL por ejecución en `.agents/data/agent_audit.jsonl` con `chain_seq/prev/hash` BLAKE3 — mismo patrón evolution; `verify_audit()` público) → **retry** (solo fallos transitorios: doble corte RetryPolicy 2 attempts/120s + RetryBudget global 60s/min4/ratio0.5 + full_jitter; NO reintenta wall_budget/restart_budget/business-failure) → **core** (`execute_guarded` intacto).
- **Wiring**: `execute_for_agent` (~mod.rs:1661) → `middleware::run_agent` — cubre tasks directas, chains y dúos. Contrato `SubagentResult` sin cambios.
- **Descartado documentado**: auth/capability (ya validado upstream), rate-limit QPS (no resuelve problema real — tasks serializadas), budget layer duplicado (wall_budget reusado).
- **Env**: `BYEBUT_AGENT_MIDDLEWARE` (kill-switch), `BYEBUT_AGENT_RETRY*`, `BYEBUT_AGENT_AUDIT*`.
- **Tests**: 12/12 middleware + 5/5 supervisor sin regresión.
- **Nota**: audit es el 3er consumidor del hash-chain (agent_audit.jsonl) — mismo límite: head no anclado.

### ✅ FASE 4f — IdempotencyStore run-once (G4.1/G4.2) — COMPLETADO (primitiva + wiring opt-in)

- **Nuevo**: `rust-shared-modules/src/common/idempotency.rs` — `IdempotencyStore<K,V>` (`begin`→Execute/AlreadyDone/InProgress, `finish`, `wait`, `run_once`, TTL lazy+sweep>1024). Concurrentes misma key = 1 ejecución vía canal `watch` (elegido sobre OnceCell porque permite awaitar el valor del ejecutor sin missed wakeups). Fallos también se cachean (run-once estricto, documentado).
- **Wiring**: capa `idempotency` en `middleware.rs` entre audit y retry (stack ahora timing→audit→idempotency→retry→core); key=`agent:task_id`; store global TTL `BYEBUT_AGENT_IDEMPOTENCY_TTL_SECS` (default 3600). **OPT-IN**: `BYEBUT_AGENT_IDEMPOTENCY` default OFF — cachea fallos y un task_id re-usado puede ser retry legítimo.
- **Sin persistencia** (justificado): V genérico no serializable; crash degrada a at-least-once (seguro para side-effects; exactly-once real requiere outbox).
- **Tests**: 7/7 idempotency + check ambos crates exit 0.
- **Pendiente**: evaluar opt-in en producción tras observar falsos AlreadyDone; wiring a side-effects puntuales (nervio posts, battery writes) si se justifica.

### ✅ FASE 3d — Deadline propagation (B6) — COMPLETADO (wired)

- **Nuevo**: `rust-autonomous-sidecar/src/subagents/deadline.rs` — `Deadline` (Copy, unix-ms): `deadline_ms`→`deadline_at_ms` una vez en `execute()`; `propagate` a chains/dúos; `effective_wall_budget = min(contrato, restante)` **re-evaluado por intento de retry** dentro del core del middleware. Fast-fail O(1) `deadline_exceeded` antes de routing/predictor/cache.
- **División por consumo** (no split equitativo): cada hijo recibe min(su_budget, restante) — chains heterogéneas, documentado.
- **Cobertura**: chains, dúos (rondas + herencia vía `deadline_at_ms` en `stripped_parameters`), ejecución directa, fallback `deadline_ms` en callers directos. `META_KEYS` strippea las keys para no llegar al schema del agente.
- **Quedó afuera** (documentado): `goal_pipeline` (construye tasks sin heredar deadline raíz), `execute_pipeline` (deadline por step, no compartido entre steps). Opt-in: sin deadline configurado, comportamiento idéntico.
- **Tests**: 9/9 deadline + 45/45 filtros deadline|middleware|duo|supervisor.
- **Nota**: usuario editó `mod.rs` durante el trabajo (removió `let mut chained_task` redundante) — estado final compila y tests verdes.

### ✅ FASE 3c — Degradación en cascada (D2.4+B4.4+D5.x) — COMPLETADO (primitiva + wiring opt-in)

- **Primitivas** (`rust-shared-modules/src/common/resilience/`): `HierarchicalLimiter` (global + por-agente, watermark de histéresis B4.4 — banda `[low,high)` degrada cuota por-cliente a la mitad, `≥high` corta todo), `CircuitBreaker` genérico (Closed/Open/HalfOpen, cooldown, probes acotados, tiempo lógico inyectado — NO copia el CB de swarm), `DeadLetterQueue` + `PoisonTracker` (reason codes D5.1, cuarentena por clave tras N fallos en ventana D5.3).
- **Wiring**: capa `resilience` en `middleware.rs` entre idempotency y retry (stack: timing→audit→idempotency→resilience→retry→core). CircuitBreaker por `agent_name` proceso-wide; limiter y DLQ opt-in. DLQ persiste JSONL en `.agents/data/agent_dlq.jsonl` (mismo patrón que agent_audit). Poison marca `poisoned` en el result — el caller decide skip.
- **Env**: `BYEBUT_AGENT_RESILIENCE` (kill-switch, default on), `BYEBUT_AGENT_LIMITER` (OPT-IN default off — tasks ya serializadas), `BYEBUT_AGENT_DLQ`/`_PATH`/`_CAPACITY`, `BYEBUT_AGENT_CB_*`.
- **Tests**: 18 primitivos (7 CB + 6 DLQ + 5 limiter) + 6 middleware (cb_open fast-fail, cb_success closed, dlq_records+jsonl, poison tras threshold, dlq_skips_success, limiter_denies).
- **Quedó afuera** (documentado en `resilience/mod.rs`): watermark productor/consumidor standalone (no hay cola intra-proceso entre sidecars); RetryBudget ya existía en `retry.rs` (1d).

### ✅ FASE 4d — KeyRing rotación para envelopes (G2.3) — COMPLETADO (wired)

- **Implementado** en `rust-sidecar-core/src/modules/crypto_envelope.rs` (re-exportado por `rust-sidecar/src/modules/crypto_envelope.rs`): `KeyRing` con entradas por `key_id` — signing keys Ed25519 (private+public), verifying keys importadas, data keys AES-256 [u8;32]. `retire_key` = verify-only (firma vieja verifica, no firma nueva). `key_id: Option<String>` en `ZeroKnowledgeEnvelope` — `None` = legacy (verifica contra `sender_public_key_hex`), `Some` = resuelve en el ring.
- **API** (`rust-sidecar/src/api/crypto.rs`): gestión del ring — generate signing key, import verifying key, retire, list entries metadata (sin material privado).
- **Verificación**: `cargo test -p rust-sidecar-core crypto_envelope` (tests del módulo incluidos en el archivo).

### ✅ FASE 3e — Plugin lifecycle FSM + dep-graph topo sort — COMPLETADO (primitivas)

- **Nuevos** (`rust-shared-modules/src/common/`):
  - `fsm.rs` — `Fsm<S,E>` data-driven: `FsmSpec{initial, transitions: Vec<Transition{from,on,to,guard?}>}` + índice HashMap O(1); guards opcionales `Arc<dyn Fn(&S,&E)->bool>`; `fire` atómico (guard evaluado antes de mutar), `can_fire`, `reset`. Base para 5c (FSMs unificadas).
  - `dep_graph.rs` — `DependencyGraph<N>`: Kahn determinista (desempate por orden de inserción), `topo_order() -> Result<_, TopoError>` con `MissingDependencies` (deps a nodos no registrados — typo de wiring, NO auto-crea) y `Cycle` (nodos no resolubles). Deps forward-declaradas se resuelven al `add_node`.
  - `plugin_lifecycle.rs` — `PluginLifecycle` (wrapper tipado sobre Fsm): `Registered→Ready→Running→Stopping→Stopped`, `Fail` desde todo estado no terminal, `Reinstall` desde terminales. `PluginDescriptor{name,version,deps}` + `boot_order()` = topo sort de manifests → orden de Initialize; errores tipados.
- **Tests**: 20/20 — dep_graph 11 (topo, determinismo, missing, forward-decl, ciclo, self-dep, diamond, deps_of) + plugin_lifecycle 9 (happy path, fail-from-any, atomicidad, boot_order deps/determinismo/missing/ciclo/forward/empty).
- **Verificación**: `cargo test -p rust-shared-modules --lib -- dep_graph fsm plugin_lifecycle` 20 passed.
- **Pendiente (wiring)**: consumidor real de `boot_order` — candidatos: init de sidecars en `dev.mjs`/ecosystem.config (lado JS, no aplica directo), validación de deps entre agentes del orchestrator (hoy no hay deps declaradas — habría que declarar las reales primero), o plugin manifests cuando el marketplace deje de ser inert.

### ✅ FASE 4e — Provenanced\<T\> + lineage hops (G3.1/G3.2) — COMPLETADO (primitiva + wiring)

- **Primitiva** (`rust-shared-modules/src/common/provenance.rs`): `Provenance{origin, hops}` + `ProvenanceHop{step, detail?, at?}` serde + `Provenanced<T>` wrapper (`derive`/`record_hop` acumulan linaje sin boilerplate). Tests: 4/4 (roundtrip serde, JSON mínimo, accumulación A→B→C, builders).
- **Wiring RAG**: `CanonicalExample.provenance: Provenance` (no-opcional — siempre hay origin). `parse_record_line` lo puebla: `metadata.provenance` (objeto completo, precedencia) o `metadata.lineage` (array strings/hops) del JSONL; default `origin=source`. Docs markdown: `origin="doc:<rel>"` + hop `chunk_markdown`.
- **Wiring FTS**: columna `examples.provenance TEXT` (JSON, nullable) — CREATE TABLE + `migrate()` ALTER idempotente (sin rebuild: no la indexa FTS, filas viejas quedan NULL = provenance desconocida honesta). `IndexRow`/`FtsHit`/`into_example` la transportan; `retrieve_match` y `fetch_by_ids` la devuelven parseada (fail-open a None).
- **Compat**: records sin lineage → `Provenance{origin: source, hops: []}`; el campo es aditivo, schemas JSONL intactos (metadata es Value libre).
- **Verificación**: `cargo test -p rust-shared-modules --lib` — 31/31 incl. `fts_backend_parity_with_memory`, `loads_canonical_dataset`, `load_repo_indexes_docs` (provenance no rompe paridad memory↔FTS).
- **Productores ✅**: `battery_hook.rs` (toda ejecución de subagente: origin=source, hops=subagent_execute+verified|self_reported), `curriculum.rs` (hops=gap_analysis+llm_answer|duo_verify), `distill.mjs` (hops=knowledge_distill+verified+grounded_in), y **fallback sistémico** en `POST /api/v1/battery/record` (:8087) — si el productor no declara `metadata.provenance`, el endpoint sintetiza `{origin: source, hops:[battery_record]}`. Todo record nuevo del flywheel lleva linaje; los viejos quedan origin-only (compat).

### ✅ FASE 4a/4b — DAG dirty propagation + salsa-lite revisions (E1.2/E1.4/E1.3) — COMPLETADO (primitiva)

- **Nuevo** (`rust-shared-modules/src/common/dirty_graph.rs`): `DirtyGraph<N>` — compone `DependencyGraph` (una sola verdad del grafo/topo) + por nodo `revision` (bump en `mark_changed`), `self_dirty`, y `verified_deps` (snapshot de revisions de deps al último `verify`).
- **Semántica salsa-lite**: `is_dirty(n)` = self_dirty || ∃dep con revision ≠ snapshot || dep is_dirty (recursivo, memo+visited-set por llamada — ciclo-safe). `verify(n)` post-recompute snapshot+clear. `dirty_in_order()` = lista exacta de recomputo en orden topológico. Deps declaradas post-verify nacen "al día" (snapshot=revision actual).
- **Decisión documentada**: invalidación por REVISION de deps, no por firma de archivo — `cached_report` de battery ya rechazó firma size/mtime porque los appends JSONL son constantes (TTL 60s sigue siendo lo correcto ahí). DirtyGraph aplica donde el cambio se conoce por evento (reload de dataset, mark_changed explícito), no por polling de FS.
- **Tests**: 9/9 — propagación transitiva, diamond (rama limpia no se dirtya), verify limpia hasta próximo cambio, dep-added-post-change, dirty-dep-hasta-verify, ciclo no cuelga (topo_order lo reporta), revision monótona.
- **Verificación**: `cargo test -p rust-shared-modules --lib -- dirty_graph` 9 passed.
- **Pendiente (wiring)**: consumidor real — candidatos: `CanonicalDataset` (revision bump en reload → invalidar caches derivados), prediction sidecar dependency graph, o task graphs del orchestrator. El valor aparece cuando haya ≥2 niveles de derivación cacheada.

### ✅ FASE 5a — Rule-as-data (I3.3/I3.4, cluster 18) — COMPLETADO (primitiva)

- **Nuevo** (`rust-shared-modules/src/rules/mod.rs`): motor de reglas genérico donde reglas Y contexto son datos — `Condition` (árbol `And`/`Or`/`Not` + `Eq`/`Ne`/`Gt`/`Gte`/`Lt`/`Lte`/`Contains`/`Exists`/`Matches` sobre path dotted en `serde_json::Value`), `Policy` serializable (`Allow`/`Deny`/`Throttle{retry_after_secs}`/`Log`/`Ask`), `Rule{id,priority,when,then}`, `RuleEngine::evaluate` (first-match por prioridad desc, desempate estable por declaración, `default_policy`), `combine()` con `CombineMode::{DenyOverrides,AllowOverrides,First}`.
- **Decisiones**: (1) sin regex crate — `Matches` es glob `*`/`?` DP propio; (2) números comparan como f64 en Eq y ordenados (`1 == 1.0`); (3) field ausente → predicados false salvo bajo `Not`; (4) keys con `.` no direccionables por path (documentado); (5) NO reemplaza al rule engine de dominio (`rust-sidecar::intelligence_engine`, campos tipados wellness/DPI) — lo complementa para policies de agentes/billing/evolución.
- **Tests**: 9/9 — path anidado, prioridad>orden, default, comparaciones numéricas+bool, Contains array/glob, Not+missing, combine DenyOverrides/AllowOverrides/First, roundtrip serde (el formato ES el contrato para 5b), edge cases de glob.
- **Verificación**: `cargo test -p rust-shared-modules rules::` 9 passed.
- **Pendiente (wiring/5b)**: evolution ledger emite proposals como `Rule`/`Transition`/`DepEdge` serializados — el schema de proposal es el siguiente paso; consumidores naturales: gates de billing, policies de subagentes, validación de propuestas evolutivas.

### ✅ FASE 5b — Evolution ledger código-como-dato (cluster 18) — COMPLETADO (primitiva + wiring)

- **Nuevo** (`rust-shared-modules/src/common/code_as_data.rs`): `CodeArtifact` — payload tipado serializable que una propuesta puede portar: `RulePatch{op,rule}` (add/replace/remove sobre `rules::Rule`), `FsmTransition{op,machine,from,on,to,guard}` (transición FSM 100% datos — estados/eventos `String`, guard = `rules::Condition` interpretable; análoga a `fsm::Transition` pero serializable), `DepEdge{op,node,depends_on}` (dirección = `DependencyGraph::depends_on`), `Opaque{data}` escape hatch. `PatchOp{Add,Replace,Remove}`, `TransitionSpec::guard_allows(ctx)`, `suggested_kind()` orientativo.
- **Puente rules↔FSM**: `Condition::eval(&Value)` ahora es `pub` — los guards de `TransitionSpec` reusan el motor de 5a (una sola verdad del eval de condiciones).
- **Wiring**: `EvolutionProposal.artifact: Option<CodeArtifact>` + `CreateProposalRequest.artifact` — `#[serde(default)]` backward-compat con propuestas viejas; fluye por save/load/GET sin tocar debate/decision. `create_proposal`, swarm self-audit feed y tests actualizados.
- **Decisión**: el ledger GOBIERNA, no ejecuta — no hay validación semántica de aplicabilidad (¿el RuleEngine existe? ¿la máquina acepta esa transición?); eso es del consumidor al aplicar. `suggested_kind()` es orientativo, no forzado.
- **Tests**: 7/7 code_as_data (roundtrips serde, guard Condition allow/deny, sin-guard always-allow, dirección dep documentada, backward-compat Option, equivalencia spec↔fsm::Transition) + 10/10 evolution existentes.
- **Verificación**: `cargo test -p rust-shared-modules --lib code_as_data` 7 passed; `cargo test -p rust-autonomous-sidecar --lib evolution` 10 passed.
- **Pendiente**: consumidor que APLIQUE artifacts (ej. endpoint que parchee un RuleEngine real, o mission FSM loader desde specs persistidas) — hoy el artifact es dato gobernado, no todavía ejecutable end-to-end.

### ✅ FASE 5c — FSMs data-driven unificadas (A1.3/I2.2, cluster 18) — COMPLETADO (primitiva + wiring mission)

- **Nuevo** (`rust-shared-modules/src/common/lifecycle.rs`): `SpecMachine` — runtime FSM sobre `TransitionSpec` serializables (states/events `String` + guard `rules::Condition` evaluada contra contexto JSON en `fire`). Valida machine correcto + `(from,on)` duplicados; `fire` atómico con `SpecFireError::{NoTransition,GuardRejected,Build}`; graba `trace` de transiciones y `snapshot_json()` para embeber en resultados.
- **Specs canónicas unificadas** (un solo formato para las 3 máquinas): `agent_task_specs()` (queued→running→succeeded/failed/cancelled + retry), `plugin_specs()` (espejo data de `PluginLifecycle` — que sigue siendo el runtime tipado), `mission_specs()` (created→planned→running→repairing→succeeded/failed/cancelled). `canonical_spec(name)`/`SpecMachine::canonical(name)`.
- **Wiring**: `mission_deducer::execute_mission` conduce su ciclo por la spec `mission` — `plan` tras steps válidos (plan_only queda en `planned`, estado de descanso válido), `execute` antes del pipeline, `repair`+`resume` si el repair loop intentó algo, `succeed`/`fail` final, `fail` en los 3 early-returns de error. Todo resultado JSON lleva `"fsm": {machine,state,trace[]}`.
- **Puente 5a↔5b↔5c**: guards de specs = `Condition` (5a); specs serializan como `TransitionSpec` → emitibles como `CodeArtifact::FsmTransition` (5b) → el evolution ledger puede proponer cambios de ciclo de vida como datos.
- **Tests**: 10/10 lifecycle (ciclos agent/plugin/mission, retry, guard Condition gate, dup/wrong-machine rechazados, serialización, reset) + mission_deducer 8/8 existentes.
- **Verificación**: `cargo test -p rust-shared-modules --lib lifecycle` 19 passed (incluye plugin_lifecycle); `cargo test -p rust-autonomous-sidecar --lib mission` 8 passed.
- **Pendiente**: wiring del `agent` lifecycle en `subagents/mod.rs` execute path (hoy las tareas son fire-and-forget sin FSM — el trace por task requeriría estado por task_id; el lugar natural es `AsyncTaskStore` de main.rs que ya da estado por task); mission cancel no tiene trigger externo aún.

### ✅ FASE 2a-wiring — GenerationalSlab en async task registry — COMPLETADO (wired)

- **Ver entrada FASE 2a arriba** (sección primitiva). Wiring: `AsyncTaskStore` en `main.rs` — `GenerationalSlab<AsyncTaskRecord>` + `by_id: HashMap<String, GenerationalHandle>`. Fix real: `complete_async_task` usaba lookup por String → un future de task evictada/reusada podía pisar el record nuevo; ahora handle stale = no-op.
- **Tests**: `task_store_stale_handle_cannot_overwrite_reused_task_id` (OJO: `#[test]` en main.rs resuelve al macro `actix_web::test` — usar forma calificada `#[actix_web::test] async fn`).
- **Verificación**: `cargo check --lib/--bins` exit 0; tests async_tasks+task_store verdes; generational 8/8.
- **Nota de scope**: `subagents/mod.rs` `Task.task_id` queda String a propósito — no hay slots reusados ahí (ids efímeros por ejecución); el slab pagó donde el reuse era real (registry persistido con cap+prune).

### ✅ FASE 5d — Snapshot+delta sync canonical dataset — COMPLETADO (MVP wired, pull-based)

- **Decisión de scope (exploración)**: el caso real NO es inter-sidecar (mismo FS ya converge; agent_perf ya se replica vía Redis stream `byebut:agent_events`; mission defs = git; evolution ledger = single-writer) sino **multi-deployment** (ByeBut Remix ↔ ssgrok-workspace). agent_perf/EventStats queda como duplicación conocida, no como sync nuevo.
- **Implementado** (`rust-prediction-sidecar/src/api/domain_predictors.rs`, :8087):
  - `GET /api/v1/state/canonical/snapshot` → manifest `{repo, files:[{file,bytes,mtime}]}` recursivo de `canonical_root()` (respeta `BYEBUT_CANONICAL_DIR`). Sin contenido — el consumidor decide qué pullear.
  - `GET /api/v1/state/canonical/delta?file=<rel>&since=<byte_offset>` → `{file,from_offset,to_offset,lines,eof,size}`; `lines` = JSON parseado (fallback string); última línea parcial NO se devuelve (to_offset queda antes — re-pedido). Anti path-traversal doble (componentes + canonicalize+starts_with). Errores 400/404/500.
  - Auth: ninguna — mismo patrón que `/api/v1/battery/*` (interno; si cruza red no confiable, evaluar después).
- **Tests**: 5/5 `canonical_sync_tests` (traversal, delta desde 0, línea parcial, offsets/bounds, fallback no-JSON).
- **Verificación**: `cargo check -p rust-prediction-sidecar` OK; `cargo test --lib canonical_sync` 5 passed.
- **Pendiente (consumidor)**: el deployment remoto hace pull (snapshot→comparar bytes→delta?since=offset_local→append→persistir to_offset). Merge NO contemplado (append-only estricto). CRDTs/vector_clock/dirty_graph quedan para cuando haya estado mutable compartido real — hoy no existe ninguno con dos escritores.

### ✅ FASE JKL-M — Batch familias J/K/L/M verificado + 5 clusters aleados — COMPLETADO (primitivas)

- **Verificación previa**: 47 snippets (J/K/L de DeepSeek + M generada local) volcados a crate temporal `.tmp-snippet-check` (std-only, módulos por snippet). Resultado inicial: 4 errores de compilación + 7 tests rotos → corregidos (detallado abajo). Estado final 108/108.
- **Bugs reales encontrados en snippets**: (1) doble borrow `self.buckets[i % len]` (E0502) en J1.4; (2) test `fn km_to_m()` sombreaba la función testeada (L3.2); (3) `Vec::new()` sin tipo en sagas K1.3/K1.4 (E0282); (4) **J4.3 EmpiricalBayes**: el re-anclaje del prior reseteaba α/β y descartaba evidencia — reescrito como prior re-anclado por ventana + conteos acumulados separados (NO promovido, quedó en temp crate); (5) tests con expectativas erróneas de DeepSeek (K1.4 fast_path, K3.2, J1.2 update al brazo equivocado, J3.3 σ=0 sin flaggeo posible).
- **Promovidos a `rust-shared-modules/src/common/`** (primitivas std-only, tests incluidos, re-exportados en `common/mod.rs`):
  - `calibration.rs` — **J2 completo**: `PredictionLedger` + `BrierIncremental` + `CalibrationBuckets` (curva mean_p vs mean_y) + `BrierDriftDetector` (Brier ventana reciente vs histórica). 5/5 tests. Complementa `calibration_monitor` (que solo consume métricas).
  - `posteriors.rs` — **J4.1/J4.2**: `BetaBernoulli` (posterior Beta, mean/var) + `NormalNormal` (conjugado exacto precision-weighted). 5/5 tests.
  - `saga.rs` — **K1.2+K1.3**: `Step{name,forward,backward}` + `Orchestrator` (compensación reversa) + `RetrySaga` (reintentos por step antes de compensar), genérico `<I,E=String>`. 5/5 tests.
  - `failure_propagator.rs` — **K2.4**: `FailurePropagator` DAG scheduler con `TaskState{Pending,Running,Done,Failed,Skipped}`; `fail()` cascada Skipped a descendientes. Contraste documentado con `execute_pipeline` (continúa tras error). 4/4 tests.
  - `vector_clock.rs` — **M4** (generada local, no DeepSeek): `VectorClock` (increment/merge/compare Before/After/Concurrent/Equal) + `CausalLog`/`CausalEvent` (happened_before, insert_remote topológico, since() para replicación incremental). 8/8 tests. Candidato wiring: Fase 5d snapshot+delta sync.
- **Descartados documentados**: J1 bandits (agent_instinct ya existe), gran parte de L (type-state ya en di_builder/fsm/plugin_lifecycle), K3 pipelines (`execute_pipeline` existe), M1.2 rules (5a ya existe con JSON-path; el DSL numérico de M1.1 queda sin promover), M2 capability tokens (gate existe; atenuación delegable queda como idea, MAC era FNV demo-grade), J3.4 AdaptiveScorer (limitación de diseño: no flaggea level-shifts), J4.3 (bug de diseño, fix quedó en temp), M3 gossip (sin consumidor distribuido real aún).
- **Verificación**: `cargo test -p rust-shared-modules --lib -- calibration posteriors saga failure_propagator vector_clock` → 27/27; `cargo check -p rust-shared-modules` exit 0.
- **Pendiente (wiring)**: consumidores reales — calibration suite → prediction sidecar; saga/failure_propagator → task graphs del orchestrator; vector_clock → service_bridge sync (5d). `.tmp-snippet-check` eliminado tras la promoción (los tests viven en los módulos).

### ✅ SQUAD WIRING 2026-11-28 — consumers ejecutados

- **Agent-task FSM trace**: `agent_fsm_start`/`agent_fsm_finish` en `main.rs` (~3820) conducen `SpecMachine::canonical("agent")` por task_id → snapshot JSONL `.agents/data/agent_fsm_traces.jsonl`; kill-switch `BYEBUT_AGENT_FSM`. Fix colateral: `submit_async_task` movía `task_id` al closure (E0382) → clona para el spawn.
- **Deps reales entre agentes (3e)**: `agent_dependencies()` en `agent_contracts.rs` deriva aristas DUO_PAIRS (verifier→proposer) + `REPORT_DEPENDENCIES` (GuardianBriefing/ImprovementDiscovery ← reports de otros agentes); `agent_dependency_graph()` + `ensure_agent_dependencies_validated()` warn-only en `build_orchestrator`; `depends_on` expuesto en `GET /api/v1/subagents/contracts`.
- **FailurePropagator wired**: `PipelineStepRequest.depends_on` (`goal_pipeline.rs`) + propagación en `execute_pipeline_steps` y en el executor paralelo de `mission_deducer.rs` — step con dep fallida reporta `skipped:` honesto sin ejecutar. 5 tests nuevos.
- **LeaseRenewal** (`service_guardian_agent.rs`): task tokio que re-escribe `pid|ts|epoch` del file-lease durante `cargo_build` en `restart_execute` (build 900s > TTL 600s — antes otro proceso robaba el lease mid-build y el fencing check #2 abortaba). `BYEBUT_GUARDIAN_LEASE_RENEW=off`.
- **Calibration suite (JKL-M)**: `rust-prediction-sidecar/src/api/calibration.rs` — `CalibrationState` global+por dominio (PredictionLedger+BrierIncremental+Buckets+Drift) sembrado desde battery en boot + `register_feedback` en vivo; `GET /api/v1/predictions/calibration?domain=`. Envs `BYEBUT_CALIBRATION_{BUCKETS,DRIFT_WINDOW,DRIFT_THRESHOLD}`.
- **posteriors**: `BetaBernoulli` wireado en `agent_performance_predict` — success-rate = posterior mean (shrinkage a 0.5 con pocos samples) + `success_posterior` en response. `NormalNormal` sin consumidor.
- **Canonical pull consumer (5d)**: `scripts/canonical-sync/pull.mjs` + `npm run sync:canonical` — snapshot→diff→delta por byte-offset → mirror `.agents/data/canonical_mirror` + `.sync_state.json`; `--max-files/--max-bytes/--dry-run/--watch/--prune`; auth `X-Sidecar-Key`. Verificado EN VIVO contra :8087.
- **No-fit documentado**: vector_clock (single-process, sin capa de replicación — candidato: sync multi-nodo futuro); saga.rs (repair loop de misiones no mapea a Step forward/backward); NormalNormal (sin serie continua de observaciones).
- **Verificación**: `cargo test -p rust-autonomous-sidecar --lib` 329/329; `cargo test -p rust-prediction-sidecar --lib` 229/229 (fix test pre-existente `guardian_audits_security_and_compliance`: shape real `{report:{...}}` + engine_version=CARGO_PKG_VERSION).

---

## 5. Cómo itera el squad (learning loop del programa)

Cada fase cerrada ejecuta el ciclo:

```text
implementar aleación → cargo test/check → commit →
destilar patrón a battery RAG (byebut-knowledge-distill) →
actualizar docs/STATE.md → predictor registra el patrón como
knowledge record → próximas misiones pueden referenciarlo
```

**Para el predictor**: cada cluster implementado genera records `verified:agent:<name>` en la battery — el meta-learning loop detecta qué primitivas mejoran execution_time_ms y accuracy de los agentes que las usan.

**Para próximas iteraciones de mining**: las familias J/K/L/M del catálogo quedan como backlog; solo valen la pena si traen primitivas NUEVA que no estén ya en `algorithms.rs`/`data_structures.rs`/`design_patterns.rs` (archivos catálogo existentes).

---

## 6. Decisiones de diseño tomadas

1. **Jitter en lib, no en main**: `jitter.rs` es reusable — otros sidecars (prediction, game-dev) pueden adoptarlo vía rust-shared-modules después.
2. **LCG casero, no rand crate**: determinismo total para tests y auditoría (misma seed = misma secuencia). Documentado en el módulo.
3. **immediate_first preserva semántica**: no se cambió cuándo corre cada scheduler por primera vez — solo se desincronizaron los ticks subsiguientes. Misfire policies (D1.1) decidirán el comportamiento post-suspensión en Fase 1c.
4. **Orden de fases por dependencia, no por valor**: Fase 1 son quick wins independientes; Fases 2-5 construyen en orden (handles → locks → supervisión → estado → datos evolutivos).

---

## 7. Backlog mining restante

| Familia              | Predicción                                         | Decisión                                               |
| -------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| J — Algoritmos       | 80% ya en `algorithms.rs`/`data_structures.rs`     | Solo minar si hay estructura nueva (grafos, streaming) |
| K — Domain modeling  | Parcial en `design_patterns.rs`                    | Valor bajo                                             |
| L — Testing/property | PropTest-style puede complementar OMNI-TEST        | Candidato si Fases 1-3 avanzan                         |
| M — Observabilidad   | Tracing estructurado puede conectar con Cluster 19 | Candidato junto a 3b                                   |
