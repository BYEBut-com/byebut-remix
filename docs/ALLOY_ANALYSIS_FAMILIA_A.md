# ANÁLISIS ALLOY MINING — FAMILIA A (Estado y mutación)

> Input: output de DeepSeek para FAMILIA A de `docs/ALLOY_MINING_PROMPTS.md` (31 snippets, A1.1–A8.3).
> Verificado contra disco: `rust-sidecar`, `rust-autonomous-sidecar`, `rust-game-dev-sidecar`, `rust-prediction-sidecar`, `rust-sidecar-core`.

---

## 1. Hallazgos meta (los más importantes)

### 1.1 Ya existe una "biblioteca de patrones" — pero es conocimiento, no código

`rust-autonomous-sidecar/src/` tiene **19 archivos `*_patterns.rs`** (~9.600 líneas): `design_patterns`, `concurrency_patterns`, `architecture_patterns`, `distributed_patterns`, `cache_patterns`, etc.

Son **catálogos descriptivos para agentes** (structs `DesignPattern` con `description`, `sample_code` como texto, `known_uses`) — NO primitivas ejecutables. Esto define dos destinos posibles para las aleaciones minadas:

- **Capa ejecutable**: módulos Rust reales (lo que DeepSeek generó).
- **Capa conocimiento**: alimentar esos `*_patterns.rs` con patrones verificados.

Las dos capas hoy están desconectadas: los snippets minados son ejecutables pero no están catalogados; los catálogos existen pero no tienen implementación.

### 1.2 Event sourcing YA existe (parcial)

`rust-sidecar/src/modules/event_sourcing.rs` — `DomainEvent` enum, `replay()`, `replay_user()`, errores tipados. Es event sourcing de **actividad de usuario** (UserCreated, StateTransition stringly-typed), no genérico.

### 1.3 No hay FSMs ejecutables

Grep por `enum State|StateMachine|fsm` en autonomous y game-dev: **cero**. Los estados hoy son enums sueltos con `match` dispersos o strings (`from_state: String` en event_sourcing). A1.3 (transiciones como datos) llenaría un hueco real.

### 1.4 Supervisión de agentes: informal, no formal

`SubagentOrchestrator` gestiona 41 agentes pero NO hay supervision tree. `ServiceGuardianAgent` hace restart de sidecars con límites (8/día) y verificación post-restart — es la semilla de un supervisor, pero no hay backoff exponencial ni one-for-one/one-for-all.

---

## 2. Veredictos por snippet

Leyenda: **NUEVA** = no existe equivalente · **YA EXISTE** = equivalente funcional · **COMPONE** = se combina con algo existente · **DEMO** = snippet ilustrativo, no producción.

### A1 — FSMs (5 variantes)

| ID   | Variante                                       | Veredicto                          | Fit ByeBut                                                                                                             |
| ---- | ---------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A1.1 | HashMap + guards + actions                     | NUEVA                              | Estados de agentes, evolution ledger                                                                                   |
| A1.2 | match exhaustivo                               | NUEVA                              | FSMs chicos con coverage compile-time                                                                                  |
| A1.3 | **`Vec<Transition>` intérprete (data-driven)** | **NUEVA — la mejor de la familia** | Transiciones serializables → proposals del evolution ledger podrían SER tablas de transiciones; gates humanos intactos |
| A1.4 | Matriz densa O(1)                              | DEMO                               | Solo si hay FSMs calientes y chicos; estático                                                                          |
| A1.5 | on_enter/on_exit                               | COMPONE                            | Lifecycle hooks de agentes (init/cleanup) — hoy implícitos en spawn                                                    |

**Nota**: A1.3 es la aleación pura del grupo — convierte la máquina de estados en **dato**, no en código. Es la pieza que conecta con el evolution ledger: una proposal podría ser "agregar transición X→Y en agente Z" como JSON validado, no como código generado.

### A2 — Actores + supervisión (4)

| ID   | Variante                     | Veredicto                                | Fit ByeBut                                         |
| ---- | ---------------------------- | ---------------------------------------- | -------------------------------------------------- |
| A2.1 | Actor contador mpsc          | YA EXISTE (conceptual)                   | SubagentOrchestrator ya es actor-system informal   |
| A2.2 | Supervisor con backoff       | DEMO — **no reinicia nada, solo cuenta** | La idea es buena; la implementación es decorativa  |
| A2.3 | SupervisionTree max_restarts | NUEVA                                    | Formaliza lo que ServiceGuardian hace ad-hoc       |
| A2.4 | One-for-one vs one-for-all   | NUEVA                                    | Estrategia de blast radius entre agentes acoplados |

### A3 — Event sourcing (3)

| ID   | Variante                              | Veredicto | Fit ByeBut                                                                      |
| ---- | ------------------------------------- | --------- | ------------------------------------------------------------------------------- |
| A3.1 | EventStore + replay                   | YA EXISTE | `modules/event_sourcing.rs` cubre replay; versión genérica sería reusable       |
| A3.2 | **Proyección con cursor incremental** | NUEVA     | El store actual solo tiene replay completo — catch_up() por last_seen no existe |
| A3.3 | **Snapshotting cada N**               | NUEVA     | Crítico para battery exports (146MB) y canonical RAG (22K records)              |

### A4 — Reactivo (4)

| ID   | Variante                             | Veredicto           | Fit ByeBut                                                       |
| ---- | ------------------------------------ | ------------------- | ---------------------------------------------------------------- |
| A4.1 | Signal push con subscribers          | NUEVA               | `event_hub`/`capacity_snapshot` podría empujar en vez de poll    |
| A4.2 | Stream ops sobre canales             | COMPONE             | Battery ya hace mpsc+batches manual; combinators formalizarían   |
| A4.3 | Lazy dirty-checking                  | NUEVA               | Métricas derivadas, caches inteligentes                          |
| A4.4 | **BatchedSignal (commit semantics)** | NUEVA — interesante | Coalescing de updates — útil para dashboards, capacity snapshots |

### A5 — Undo/Redo (4)

| ID   | Variante                             | Veredicto              | Fit ByeBut                                                |
| ---- | ------------------------------------ | ---------------------- | --------------------------------------------------------- |
| A5.1 | Command trait + target               | NUEVA                  | Rollback de acciones de agentes                           |
| A5.2 | History con cursor                   | NUEVA                  | Time-travel debugging del swarm                           |
| A5.3 | Coalescing de comandos               | NUEVA                  | Edición, logs densos                                      |
| A5.4 | **Macro reversible (orden inverso)** | NUEVA — conecta con K1 | Mini-transacción: base para saga de acciones multi-agente |

### A6 — CRDTs (4)

| ID   | Variante        | Veredicto | Fit ByeBut                                     |
| ---- | --------------- | --------- | ---------------------------------------------- |
| A6.1 | G-Counter       | NUEVA     | Métricas del swarm convergentes entre réplicas |
| A6.2 | PN-Counter      | NUEVA     | Contadores con decrementos (failures, debt)    |
| A6.3 | OR-Set add-wins | NUEVA     | Sets compartidos multi-sidecar                 |
| A6.4 | LWW-Register    | NUEVA     | Config distribuida simple                      |

**Nota**: el dedup union-find del compactador de battery es espiritualmente un merge-based convergence — los CRDTs formalizarían esa intuición.

### A7 — ECS (3)

| ID   | Variante                             | Veredicto                                     | Fit ByeBut                                                                           |
| ---- | ------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| A7.1 | **Arena con handles generacionales** | **NUEVA — aleación fuerte**                   | Entity tracking del swarm, perf records, cualquier referencia que pueda quedar stale |
| A7.2 | World con storages paralelos         | DEMO                                          | Overkill para game-dev (juegos usan estado propio)                                   |
| A7.3 | Query por composición                | DEMO — **bug: ignora generation en el check** | El Entity lleva generation pero `get()` no la compara                                |

### A8 — Type-state (3)

| ID   | Variante                              | Veredicto | Fit ByeBut                                       |
| ---- | ------------------------------------- | --------- | ------------------------------------------------ |
| A8.1 | Connection`<Disconnected/Connected>`  | NUEVA     | `rustBridge` a sidecars, lifecycle de conexiones |
| A8.2 | Request builder con campos requeridos | NUEVA     | Builders de requests a los 9 sidecars            |
| A8.3 | File`<Closed/Open>`                   | NUEVA     | Recursos con ciclo de vida estricto              |

---

## 3. Clusters de cohesión (el objetivo real de la minería)

Los snippets no valen solos — valen por cómo se **combinan**. Cuatro clusters emergen de Familia A:

### Cluster 1: "Todo es dato" — A1.3 + A3 + (futuro I3)

Transiciones, eventos y policies como estructuras serializables. Hoy los estados del swarm son código; con A1.3 serían **configuración validable**. El evolution ledger podría guardar proposals que SON tablas de transición, revisables por humano antes de aplicar.

```text
A1.3 (FSM data-driven) + A3.2/A3.3 (proyecciones+snapshots) + I3 (policy as data)
→ Estado del sistema como dato replayable y auditable
```

### Cluster 2: "Operaciones reversibles" — A5.4 + (futuro K1)

Command/Macro undo + Saga compensating transactions = acciones de agentes que se pueden deshacer o compensar. Hoy un agente que escribe mal deja deuda; con esto tendría rollback.

```text
A5.1-A5.4 (undo/redo/macro) + K1 (saga)
→ Transaccionalidad para acciones del swarm
```

### Cluster 3: "Convergencia sin coordinación" — A6 + (futuro E5)

CRDTs + delta sync = estado compartido entre sidecars/réplicas sin locks ni líderes. Fit para métricas, configs, capacity snapshots distribuidos.

### Cluster 4: "Seguridad en el tipo" — A8 + (futuro L1/L2)

Type-state + newtype IDs + builders = estados imposibles que no compilan. Fit para conexiones a sidecars, requests, y modelado de dominio del casino/game engines.

---

## 4. Notas de calidad del output de DeepSeek

Honestidad sobre la materia prima:

- **A2.2 es fake**: el "supervisor" cuenta crashes pero no reinicia hijos — la metáfora sin la mecánica.
- **A7.3 tiene bug real**: `Entity.generation` existe pero nunca se valida — stale handles pasarían.
- **A5.4 no es atómico**: si un hijo falla a mitad de `execute()`, `applied[]` queda inconsistente (no hay manejo de fallo parcial).
- **~70% es material sólido**, ~20% demo ilustrativo, ~10% con bugs sutiles.

**Valor de los bugs**: cada fallo encontrado refina el próximo prompt. Próxima iteración debería pedir "hardening" explícito: qué pasa si X falla a mitad, qué invariantes no están verificados.

---

## 5. Recomendación de corto plazo

| Prioridad | Aleación                    | Por qué                                            |
| --------- | --------------------------- | -------------------------------------------------- |
| 1         | A1.3 FSM data-driven        | Llena hueco real (no hay FSMs), habilita Cluster 1 |
| 2         | A7.1 Handles generacionales | Reusable en todo el swarm, aleación pura           |
| 3         | A3.2+A3.3 Cursor+snapshot   | Mejora directa de battery/RAG existentes           |
| 4         | A5.4 Macro + K1 saga        | Transaccionalidad para acciones de agentes         |
| 5         | A4.4 BatchedSignal          | Coalescing para dashboards/capacity                |

**Siguiente paso sugerido**: FAMILIA B (concurrencia) — es donde más probablemente haya duplicación con `concurrency_patterns.rs` y donde los snippets pueden compilar contra el código real del orchestrator.
