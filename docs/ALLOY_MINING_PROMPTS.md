# ALLOY MINING — Catálogo de prompts para DeepSeek

> **Propósito**: minar "aleaciones" — mecanismos de programación de propósito general que cambian cómo se construye el software. NO buscás features de verticales ni código de negocio: buscás **primitivas reutilizables**.
>
> **Flujo**: vos copiás un prompt → DeepSeek devuelve snippets → me los traés → yo extraigo `{patrón, estado, regla, efecto, tradeoffs, dónde aplica en ByeBut}` y los comparo contra el código existente.
>
> **Regla de oro**: cada snippet debe ser autocontenido, compilable (`cargo build`) e idiomático. Nada de pseudocódigo ni contexto de negocio.

---

## Instrucciones globales (pegar antes de cualquier prompt)

```text
Respondé siempre en Rust estable, sin crates externos salvo std.
Cada snippet debe: compilar standalone (cargo new + cargo build),
incluir un #[cfg(test)] mod tests con al menos 2 tests que prueben
el comportamiento central, y tener nombres idiomáticos en inglés.
Sin explicaciones largas: código + 1 línea de doc por ítem.
Si el patrón admite variantes con tradeoffs distintos, mostrá las 2-3
variantes (ej: sync vs async, lock vs lock-free, eager vs lazy).
```

---

## FAMILIA A — Estado y mutación

Extiende la tanda "reglas + estado mutable + retroalimentación" ya minada.

### A1. Máquinas de estado finitas con guards y acciones

**Qué mina**: FSMs declarativos donde las transiciones son datos, no if/else.
**Prompt**: `Generá 5 snippets Rust de FSM con tabla de transiciones (estado, trigger) -> estado, guards evaluables y acciones post-transición. Estado mutable interno, sin dependencias. Variá: tabla HashMap, match exhaustivo, e interpreter sobre Vec<Transition>.`

### A2. Actor systems con supervision

**Qué mina**: procesos aislados por actor + árbol de supervisión (quién reinicia a quién).
**Prompt**: `Generá 4 snippets Rust de un actor system mínimo: mailbox mpsc, loop de mensajes, y un supervisor que reinicia actores caídos con backoff. Sin frameworks (no actix/tokio actors), solo std::sync::mpsc + threads.`

### A3. Event sourcing + projections

**Qué mina**: log append-only como fuente de verdad + proyecciones reconstruibles.
**Prompt**: `Generá 3 snippets Rust de event sourcing: EventStore append-only en memoria, replay, y una proyección que materializa estado actual. Incluí snapshotting cada N eventos.`

### A4. Reactive / FRP (signals y streams)

**Qué mina**: valores que notifican a sus dependientes automáticamente (push vs pull).
**Prompt**: `Generá 4 snippets Rust de programación reactiva: un signal<T> con subscribers, un stream con operadores map/filter/scan implementados a mano sobre canales, y una versión con dirty-checking lazy.`

### A5. Undo/Redo con Command pattern

**Qué mina**: operaciones como objetos con execute()/undo() — base de edición, replay y time-travel debugging.
**Prompt**: `Generá 4 snippets Rust de undo/redo: trait Command { execute, undo }, un History con cursor, y coalescing de comandos consecutivos del mismo tipo.`

### A6. CRDTs y merge semantics

**Qué mina**: estructuras que se fusionan sin coordinación (contadores, sets, registers).
**Prompt**: `Generá 4 snippets Rust de CRDTs: G-Counter, PN-Counter, OR-Set y LWW-Register. Cada uno con merge() conmutativo/asociativo y tests que verifiquen convergencia con merges en distinto orden.`

### A7. Entity-Component-System con handles

**Qué mina**: estado como datos en arenas + handles generacionales (sin punteros, sin GC).
**Prompt**: `Generá 3 snippets Rust de ECS minimalista: World con Vec de componentes por tipo, Entity = índice + generación, y queries por composición. Sin dependencias.`

### A8. Type-state pattern (estados en el tipo)

**Qué mina**: máquinas de estado verificadas en compile-time, no runtime.
**Prompt**: `Generá 3 snippets Rust del type-state pattern: ej. un builder de conexión que solo permite .send() después de .connect(), usando tipos fantasma. Mostrá cómo un estado inválido NO compila.`

---

## FAMILIA B — Concurrencia y ejecución

### B1. Structured concurrency con scopes y cancelación

**Qué mina**: hilos/tasks con lifetime acotado y cancelación cooperativa real.
**Prompt**: `Generá 4 snippets Rust de structured concurrency: thread::scope con tasks, un CancellationToken con select! manual, y un JoinSet-like sobre std threads. Cancelación debe ser cooperativa y verificable.`

### B2. Lock-free data structures

**Qué mina**: estructuras sin Mutex usando compare_exchange (cola, stack, flag).
**Prompt**: `Generá 3 snippets Rust lock-free con std::sync::atomic: Treiber stack (pop/push con CAS), un flag atómico con estados, y una cola MPSC lock-free simple. Comentá los invariantes ABA.`

### B3. Schedulers / work stealing

**Qué mina**: cómo se decide QUÉ corre y CUÁNDO — la pieza más reutilizable de un sidecar.
**Prompt**: `Generá 4 snippets Rust de schedulers: un executor FIFO con workers, uno con prioridades, y uno con work-stealing entre colas locales. std only.`

### B4. Backpressure y canales acotados

**Qué mina**: qué pasa cuando el productor supera al consumidor (block, drop, sample, buffer).
**Prompt**: `Generá 4 snippets Rust de canales con política de backpressure: bounded que bloquea, bounded que dropea el más viejo, sample (último gana), y un híbrido con watermark.`

### B5. Bulkhead + circuit breaker

**Qué mina**: aislamiento de fallos — un servicio caído no tumba todo.
**Prompt**: `Generá 3 snippets Rust de resilience: circuit breaker (closed/open/half-open con contador de fallos), bulkhead por semáforo, y timeout+retry combinados.`

### B6. Deadline/timeout propagation

**Qué mina**: presupuestos de tiempo que se propagan de padre a hijo (como el wall_budget de agentes).
**Prompt**: `Generá 3 snippets Rust de deadline propagation: un Deadline que se pasa a subtasks, remaining() decreciente, y rechazo inmediato si ya expiró.`

### B7. Divide & conquer paralelo

**Qué mina**: paralelismo estructural sobre iteradores/recursión.
**Prompt**: `Generá 3 snippets Rust de paralelismo: un par_map sobre slices con threads, un reduce jerárquico, y un pipeline producer-consumer con chunks.`

---

## FAMILIA C — Recursos y ciclo de vida

### C1. RAII guards

**Qué mina**: cleanup garantizado por Drop (locks de archivo, timers, métricas, transacciones).
**Prompt**: `Generá 5 snippets Rust de RAII: guard de "métrica en curso" que registra al caer, FileLock guard, TempDir-like, un guard de sección crítica con timing, y un scope guard genérico defer!().`

### C2. Pools (objetos y conexiones)

**Qué mina**: reusar recursos caros en vez de crear/destruir.
**Prompt**: `Generá 3 snippets Rust de pools: ObjectPool genérico con checkout/checkin, Pool con idle timeout, y Pool con max_size + espera.`

### C3. Leases con TTL y heartbeat

**Qué mina**: posesión temporal de recursos con renovación y expiración.
**Prompt**: `Generá 3 snippets Rust de leases: Lease<T> con expiry, heartbeat que renueva, y fencing token monótono para detectar holders viejos.`

### C4. Arenas y allocators por scope

**Qué mina**: asignación masiva con liberación en bloque (ideal para ECS/ticks).
**Prompt**: `Generá 3 snippets Rust de arena allocation: Arena<T> bump allocator simple, ScopedArena que se resetea por frame, y Slab con free-list.`

---

## FAMILIA D — Tiempo y scheduling

### D1. Cron/interval schedulers

**Qué mina**: ejecución diferida y periódica con jitter y catch-up policy.
**Prompt**: `Generá 4 snippets Rust de schedulers temporales: Interval con skip/misfire policy, DelayedQueue por heap, cron-like con expresión simple, y next_run computation.`

### D2. Rate limiters

**Qué mina**: token bucket, leaky bucket, GCRA — la pieza de cualquier API pública.
**Prompt**: `Generá 4 snippets Rust de rate limiting: TokenBucket, LeakyBucket, GCRA, y un limiter jerárquico (global + por-cliente). Con acquire()->wait time.`

### D3. Debounce / throttle / leading-trailing

**Qué mina**: coalescing de eventos en el tiempo.
**Prompt**: `Generá 4 snippets Rust de debounce y throttle: leading, trailing, both, y una versión con window deslizante real.`

### D4. Retry con backoff + jitter + budget

**Qué mina**: reintentos inteligentes que no amplifican fallos (thundering herd).
**Prompt**: `Generá 4 snippets Rust de retry: exponential backoff con full jitter, retry budget (max % de requests), retry con max_elapsed, y circuit-breaker-aware retry.`

### D5. Dead-letter y delayed queues

**Qué mina**: qué hacer con lo que falló definitivamente.
**Prompt**: `Generá 3 snippets Rust de queues de fallo: DLQ con reason codes, delayed queue por heap con requeue, y poison message handling.`

---

## FAMILIA E — Datos y pipelines

### E1. DAG / evaluación incremental (salsa-style)

**Qué mina**: recomputar solo lo que cambió, con memoización y detección de ciclos.
**Prompt**: `Generá 4 snippets Rust de incremental computation: un memoize con invalidación por key, un DAG de dependencias con dirty propagation, y un sistema salsa-lite con revisions.`

### E2. Stream processing combinators

**Qué mina**: pipelines de datos componibles (map/filter/window/groupBy/reduce).
**Prompt**: `Generá 4 snippets Rust de stream combinators sobre iterators o canales: window deslizante, tumbling window, group_by con estado, y merge de streams.`

### E3. Memoization con invalidación inteligente

**Qué mina**: cache que sabe cuándo es stale (por tiempo, por dependencia, por versión).
**Prompt**: `Generá 4 snippets Rust de caches: TTL cache, versioned cache (invalidar por key), LRU con capacidad, y cache con single-flight (dedup de computaciones concurrentes).`

### E4. Schema evolution y migraciones

**Qué mina**: cómo evolucionar datos persistidos sin romper lo viejo.
**Prompt**: `Generá 4 snippets Rust de schema versioning: registros con version field + migrator chain, backward-compatible field addition, y un migrator que detecta y reporta campos desconocidos.`

### E5. Delta/snapshot sync

**Qué mina**: sincronización eficiente de estado entre copias (full state vs deltas).
**Prompt**: `Generá 3 snippets Rust de sync: delta encoding de Vec<T>, snapshot+deltas con vector clocks, y sync bidireccional con detección de conflictos.`

---

## FAMILIA F — Errores y resiliencia

### F1. Error taxonomy + recovery strategies

**Qué mina**: errores como DATOS que declaran cómo recuperarse (retry/skip/fallback/abort).
**Prompt**: `Generá 4 snippets Rust de error handling avanzado: un error enum con strategy() -> Retry/Skip/Fallback/Abort, un handler que ejecuta la estrategia, y validación con acumulación de errores (no fail-fast).`

### F2. Result/Option combinators avanzados

**Qué mina**: composición funcional de errores sin boilerplate.
**Prompt**: `Generá 4 snippets Rust de combinators: transpose para Result<Option>, inspect/inspect_err para logging, context() para error enrichment, y un try_join para múltiples Results.`

### F3. Panic isolation

**Qué mina**: barreras donde un panic no tumba el proceso.
**Prompt**: `Generá 3 snippets Rust de panic isolation: catch_unwind en threads con recovery, un supervisor que captura panics y reinicia, y AssertUnwindSafe patterns.`

---

## FAMILIA G — Identidad, confianza y auditoría

Directamente aplicable a crypto_envelope, security_sentry, audit trails.

### G1. Hash-chained audit logs

**Qué mina**: logs inmutables donde cada entrada prueba la anterior (tamper-evident).
**Prompt**: `Generá 3 snippets Rust de audit log: entrada con hash(prev_hash + payload), verificación de cadena completa, y append con detección de manipulación.`

### G2. Signed envelopes / capability tokens

**Qué mina**: objetos autocontenidos que prueban origen y permisos sin consultar base de datos.
**Prompt**: `Generá 3 snippets Rust de tokens: un envelope firmado (HMAC manual con std), un capability token con scope y expiry, y verificación con rotación de keys.`

### G3. Provenance tracking

**Qué mina**: de dónde vino cada dato (para audit, ML, debugging).
**Prompt**: `Generá 3 snippets Rust de provenance: un valor con metadata de origen, tracking de transforms (A->B->C), y lineage queries.`

### G4. Idempotency keys

**Qué mina**: operaciones seguras de reintentar sin efectos duplicados.
**Prompt**: `Generá 3 snippets Rust de idempotencia: un store de keys procesadas con TTL, un wrapper idempotent(op, key), y dedup de eventos por key.`

---

## FAMILIA H — Coordinación

### H1. Barriers, latches y phasers

**Qué mina**: puntos de sincronización con semántica distinta (una vez, cíclica, por generación).
**Prompt**: `Generá 4 snippets Rust de primitivas de coordinación: CountDownLatch, CyclicBarrier, Phaser por generación, y una barrera con timeout.`

### H2. Quorum reads / leaderless

**Qué mina**: consistencia sin líder único (reads que esperan N copias).
**Prompt**: `Generá 3 snippets Rust de quorum: un register con N réplicas que lee con quorum, write con W+R>N, y detección de stale reads.`

### H3. Distributed locks con fencing

**Qué mina**: exclusión mutua entre procesos con protección contra holders zombis.
**Prompt**: `Generá 3 snippets Rust de locks distribuidos: lock con lease+fencing token, lock con auto-renew, y lock con compare-and-delete seguro.`

---

## FAMILIA I — Composición y extensión

La familia más "aleación pura" — cambia cómo se enchufan piezas.

### I1. Middleware stacks (tower-style)

**Qué mina**: capas componibles que envuelven un handler core (logging, auth, rate-limit, retry).
**Prompt**: `Generá 4 snippets Rust de middleware: un trait Layer/Service manual, composición de 3 capas (auth+rate-limit+logging), y un builder que arma el stack.`

### I2. Plugin registries / dynamic dispatch

**Qué mina**: extensión sin recompilar — registro, descubrimiento, ciclo de vida.
**Prompt**: `Generá 4 snippets Rust de plugin systems: un registry con register/get, plugins con lifecycle (init/start/stop), plugin con dependencias declaradas, y hot-reload conceptual.`

### I3. Strategy / Policy as data

**Qué mina**: comportamiento intercambiable seleccionado por configuración, no por código.
**Prompt**: `Generá 4 snippets Rust de policy engines: un trait Policy con variantes (Allow/Deny/Throttle), selección por config, y composition de policies (AND/OR/priority).`

### I4. Dependency injection

**Qué mina**: wiring de dependencias sin service locator global.
**Prompt**: `Generá 3 snippets Rust de DI: un container tipado con register/resolve, DI via generics/phatom types, y DI manual con builders.`

---

## FAMILIA J — Aprendizaje y adaptación

Conecta directo con el prediction sidecar y los learning loops.

### J1. Multi-armed bandits

**Qué mina**: exploración vs explotación con regret acotado (epsilon-greedy, UCB, Thompson).
**Prompt**: `Generá 4 snippets Rust de bandits: epsilon-greedy, UCB1, Thompson sampling con Beta, y un bandit contextual simple.`

### J2. Calibration tracking / prediction ledgers

**Qué mina**: registrar predicciones y medir accuracy real (Brier score, calibration curves).
**Prompt**: `Generá 4 snippets Rust de prediction tracking: un ledger de predicciones con outcome, Brier score incremental, calibration por bucket, y drift detection.`

### J3. Adaptive thresholds / anomaly scoring

**Qué mina**: umbrales que se ajustan solos según la distribución observada.
**Prompt**: `Generá 4 snippets Rust de anomaly detection: z-score rolling, percentile-based thresholds, EWMA con bands, y un scorer que se recalibra online.`

### J4. Bayesian online updates

**Qué mina**: creencias que se actualizan con evidencia (Beta-Bernoulli, conjugate priors).
**Prompt**: `Generá 4 snippets Rust de Bayesian updating: Beta-Bernoulli para tasas, Normal-Normal para medias, un prior que se fortalece con datos, y posterior predictive.`

---

## FAMILIA K — Workflow y orquestación

Conecta con el orchestrator del swarm.

### K1. Saga con compensaciones

**Qué mina**: transacciones distribuidas que se deshacen paso a paso si algo falla.
**Prompt**: `Generá 4 snippets Rust de saga: un paso con execute/compensate, un orchestrator que corre pasos en orden y compensa en reversa al fallar, y saga con retries por paso.`

### K2. Task graphs con prioridades

**Qué mina**: dependencias entre tasks + prioridad + ejecución ordenada.
**Prompt**: `Generá 4 snippets Rust de task graphs: un DAG de tasks con deps, scheduler que ejecuta cuando deps están listas, prioridades entre tasks listas, y manejo de fallos (skip dependents).`

### K3. Pipelines con stages reordenables

**Qué mina**: procesamiento por etapas donde el orden es configurable.
**Prompt**: `Generá 3 snippets Rust de pipelines: un pipeline declarativo Vec<Stage>, pipeline con branches condicionales, y pipeline con fan-out/fan-in.`

---

## FAMILIA L — Modelado y tipos

Las "aleaciones" más sutiles — cambian cómo pensás el dominio.

### L1. Newtype IDs / phantom types

**Qué mina**: IDs que no se confunden entre dominios, unidades que el compilador verifica.
**Prompt**: `Generá 4 snippets Rust de newtype patterns: UserId vs OrderId que no compilan si se mezclan, un tipo Distance<M> con phantom units, Money con currency en el tipo, y un NonEmpty<T>.`

### L2. Builder con invariantes compile-time

**Qué mina**: objetos que no pueden existir en estados inválidos, garantizado por tipos.
**Prompt**: `Generá 4 snippets Rust de type-safe builders: un builder que exige campos obligatorios antes de .build(), transiciones de estado en el tipo, y un builder con validación en compile-time vs runtime.`

### L3. Units of measure

**Qué mina**: magnitudes que no se suman si las unidades no coinciden.
**Prompt**: `Generá 4 snippets Rust de units: un tipo genérico Quantity<V, U> con phantom unit, conversion factors, y operaciones que solo compilan entre unidades compatibles.`

---

## FAMILIA M — Casos especiales de ByeBut (opcional, si querés material ya aterrizado)

### M1. Rule engines con DSL

**Prompt**: `Generá 3 snippets Rust de rule engines: un motor que evalúa reglas expresadas como datos JSON-like, un DSL parser minimal para condiciones, y un engine híbrido (Rust rules + data rules).`

### M2. Capability-based security

**Prompt**: `Generá 4 snippets Rust de capability systems: un handle que otorga acceso a un recurso, capabilities con attenuación (restringir scope), y ambient authority vs capability comparison.`

### M3. Consensus-lite / gossip

**Prompt**: `Generá 3 snippets Rust de gossip protocols: un epidemic broadcast, un SWIM-like failure detector, y un rumor monger con fanout.`

### M4. Vector clocks / causal ordering

**Prompt**: `Generá 3 snippets Rust de causal tracking: vector clocks para ordenar eventos distribuidos, happened-before detection, y conflict detection con clocks.`

---

## Cómo usar este catálogo

1. **Empezá por una familia por día** — no pidas todo junto, la señal se diluye.
2. **Pedí variaciones explícitamente** — el prompt global ya lo pide, pero reforzalo si DeepSeek devuelve una sola versión.
3. **Traeme TODO el output crudo** — no filtres. Yo extraigo la aleación (patrón + tradeoffs + aplicabilidad), vos no necesitás entender el detalle técnico para que sirva.
4. **Si un snippet es malo, también sirve** — me dice qué NO funciona y afina la próxima tanda.
5. **El objetivo final**: un catálogo de ~20-30 primitivas evaluadas contra el código de `rust-sidecar`, `rust-autonomous-sidecar`, `rust-game-dev-sidecar` y `rust-sidecar-core`, cada una con veredicto: *ya existe / falta / reemplaza X / compone con Y*.

## Output esperado de mi análisis (por cada snippet)

```yaml
snippet_id: A1-03
pattern: "FSM declarativa con tabla de transiciones"
state_model: "HashMap<(State,Trigger),State> + guards Vec<fn>"
feedback: "acciones post-transición pueden disparar nuevos triggers"
tradeoffs: ["más verboso", "debuggable", "serializable a config"]
byeBut_fit:
  - "reemplaza if/else en agents state machines"
  - "candidate para evolution ledger states"
verdict: "NUEVA — no existe equivalente en rust-autonomous-sidecar"
```
