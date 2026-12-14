# Spec — Motor de Universos Paralelos (simulador determinista de eventos discretos)

> Estado: **fases 0-4 implementadas** (2026-12-13). Crate `rust-sim-engine`
> con core + dominio infra (`infra.rs`: Gateway/Sidecar entities, codecs
> fork-safe, `infra_scenario()` con 4 ramas, 2 invariantes,
> `infra_initial_blob` para sembrar health real) — 24/24 tests.
> `rust-prediction-sidecar` consume la dep y expone
> `POST /api/v1/simulations/scenarios` (+ `consult_ensemble` por rama +
> `live_health` con probe real de los 9 sidecars) y el outcome loop.
> `rust-autonomous-sidecar` expone `SimScenarioAgent` (:8084,
> task_types `sim_scenario`/`sim_outcome`/`what_if`).
> Origen: diseño conversado con Gemini (DES con forks de estado) pedido por el
> humano — "universo paralelo en software donde las reglas del hardware las
> definís vos; consultar al oráculo/predictor para resultados de innovación".
> Consumidor primario: `rust-prediction-sidecar` (:8087) — el oráculo.
> Filosofía madre: `.agents/rules/oracle-first-design.md` — antes de decidir
> diseño, el oráculo puede correr el escenario en N realidades y devolver la
> rama ganadora con evidencia.
> Patrón de crate: `docs/MATH_PRIMITIVES_ENGINE_SPEC.md` (misma doctrina:
> determinismo, seed obligatorio, límites enforceados, consumidor :8087).

## 1. Qué es y qué NO es

Un **motor de simulación de eventos discretos (DES) determinista con
ramificación de estado**: definís una línea base (snapshot inicial), la
bifurcás en universos paralelos con leyes de entorno distintas (red,
recursos, fallos), avanzás un reloj virtual por eventos — no por wall-clock —
y comparás qué pasó en cada realidad.

- **Es**: una librería Rust pura (`rust-sim-engine`, lib-only) que :8087
  consume para responder preguntas what-if de infraestructura/agentes:
  "¿qué pasa si cae :8087?", "¿el swarm converge si hay partición de red?",
  "¿cuánto tarda la recuperación si se satura la RAM de 24 GB?".
- **Es**: la respuesta honesta a "no tengo hardware infinito" — el cuello de
  botella físico se convierte en variables declarativas del mundo simulado.
- **NO es**: el `quantum_speculative_engine` ni `multiverse_router` de
  `rust-sidecar` — esos módulos (ver §8) son stores en memoria con nombres
  cuánticos, sin reloj, sin leyes, sin eventos: **no simulan nada**. El
  nombre "multiverse" ya está tomado por ellos; este motor se llama
  **UniverseSim** para no colisionar ni heredar la confusión.
- **NO es**: un sidecar (sin puerto, sin DB, sin red), ni time-travel de
  producción (los forks viven solo dentro del proceso que corre el scenario).
- **NO es**: un reemplazo del ensemble — es la capa que genera los mundos
  sobre los que el oráculo predice.

## 2. Arquitectura de módulos

```text
                    ┌──────────────────────────────────────────┐
                    │ Consumidor PRIMARIO:                     │
                    │ rust-prediction-sidecar (:8087)           │
                    │  POST /api/v1/simulations/scenarios       │
                    │  (futuro — fase 3)                        │
                    └───────────────────┬──────────────────────┘
                                        │ dependencia de crate
        ┌───────────────────────────────▼───────────────────────┐
        │ rust-sim-engine/  (crate nuevo, lib only)               │
        │                                                      │
        │  types ── clock ── laws ──┐                          │
        │    │           │      │   │                          │
        │    └───────────┴──────┴───▼──────────┐               │
        │                  world (fork/snapshot)│               │
        │                        │             │               │
        │                  entities ◄── bridge ─┤               │
        │                        │             │               │
        │                  telemetry ── runner ┘               │
        │                                                      │
        │  rng (xorshift64* seeded — mismo patrón que          │
        │  rust-math-engine/src/rng.rs)                         │
        └──────────────────────────────────────────────────────┘
```

### 2.1 `types` — vocabulario del mundo

IDs fuertemente tipados (newtypes `u64`, `Copy + Ord + Hash`):

```rust
pub type SimTime = u64;          // ticks lógicos, NO wall-clock
pub type Seed = u64;

pub struct UniverseId(pub u64);
pub struct SnapshotId(pub u64);
pub struct EntityId(pub u64);
pub struct EventId(pub u64);

pub enum Payload {
    Message  { topic: String, data: Vec<u8> },
    Command  { name: String, data: Vec<u8> },
    EnvironmentSignal { kind: String, detail: String }, // "link_down", "node_crash", "heal_partition"
}

pub struct SimEvent {
    pub id: EventId,
    pub at: SimTime,
    pub universe: UniverseId,
    pub source: Option<EntityId>,
    pub target: Option<EntityId>,
    pub payload: Payload,
}
```

Regla: los eventos se ordenan por `(at, id)` — `EventId` desempata para que
la cola sea determinista incluso con timestamps iguales.

### 2.2 `clock` — tiempo virtual

- Cola priorizada (`BTreeMap<(SimTime, EventId), SimEvent>` o heap
  equivalente) **por universo**.
- Modos: `Paused`, `StepByStep`, `Running` (el runner decide cuándo avanzar;
  el clock nunca lee `SystemTime`).
- API: `now()`, `schedule_at/schedule_after`, `advance_next() ->
  Option<(SimTime, Vec<SimEvent>)>`, `advance_to(t)`, `pending_count()`.

### 2.3 `laws` — las reglas del mundo

```rust
pub struct UniverseLaws {
    pub network: NetworkLaw,    // latencia base, jitter, drop_probability, partitioned_pairs
    pub resources: ResourceLaw, // max_virtual_cpu_units, max_virtual_memory_bytes, max_bandwidth_bps
    pub seed: Seed,
}

pub enum LawDecision {
    DeliverAt { deliver_at: SimTime, event: SimEvent },
    Drop     { reason: String },
    Throttle { retry_at: SimTime, reason: String },
}
```

`LawsEngine::evaluate_event(now, event, rng_roll)` es **pura respecto del
mundo**: la misma seed + mismo evento + mismas leyes → misma decisión, bit a
bit. Para el dominio infra (§4) las leyes modelan: latencia LAN/Wi-Fi,
particiones entre sidecars, pérdida de paquetes, saturación de CPU/RAM
virtual, caída de nodo.

### 2.4 `world` — estado ramificable

```rust
pub struct WorldState {
    pub universe_id: UniverseId,
    pub parent_snapshot: Option<SnapshotId>,
    pub time: SimTime,
    pub state_blob: Vec<u8>,   // serializado por el bridge — opaco para el core
    pub revision: u64,
}
```

- `create_universe(laws, initial_blob)` — raíz.
- `take_snapshot(universe) -> SnapshotId` — exporta `state_blob` vía bridge.
- `fork_universe(source, new_laws)` — snapshot + copia de cola de eventos +
  nuevo `UniverseId`; **la rama origen no se muta** (invariante de test).
- `diff_universes(a, b)` — reporte de divergencia para telemetry/runner.

### 2.5 `entities` — actores del mundo

```rust
pub trait SimEntity {
    fn id(&self) -> EntityId;
    fn role(&self) -> &str;                       // "sidecar", "agent", "link", "probe"
    fn on_event(&mut self, ctx: &EntityContext, event: &SimEvent)
        -> EntityStepOutput;                      // emitted_events + state_patch + notes
    fn snapshot_state(&self) -> Vec<u8>;
    fn load_state(&mut self, data: &[u8]) -> Result<(), String>;
}
```

Para infra/agentes (§4): `SidecarEntity` (health, uptime, cola de tasks),
`AgentEntity` (rol, task actual, retries), `LinkEntity` (latencia/pérdida
efectiva del par).

### 2.6 `bridge` — la frontera con la realidad

```rust
pub trait SystemBridge {
    fn dispatch_to_system(&mut self, universe: UniverseId, now: SimTime,
                          event: &SimEvent) -> Result<Vec<SimEvent>, String>;
    fn export_world_state(&self, universe: UniverseId, now: SimTime)
        -> Result<Vec<u8>, String>;
    fn import_world_state(&mut self, universe: UniverseId, now: SimTime,
                          state_blob: &[u8]) -> Result<(), String>;
}
```

- **`StubBridge`** (fase 2): entidades puramente simuladas — la "realidad"
  es el propio stub. Es el hola-mundo del motor.
- **`AgentProbeBridge`** (fase 4, opcional): traduce eventos del mundo a
  observaciones de health real de sidecars (vía traits/HTTP inyectados —
  **el núcleo nunca hace I/O**; el bridge vive en el consumidor). Puede
  también ejecutar stubs de comportamiento de agente con latencia virtual.
- Regla dura: producción y simulación comparten el mismo trait — el código
  de dominio recibe `&mut dyn SystemBridge`/`EffectSink`, no `reqwest` ni
  `TcpStream` directos.

### 2.7 `telemetry` — observador e invariantes

```rust
pub trait Invariant {
    fn name(&self) -> &str;
    fn check(&self, time: SimTime, world: &WorldState)
        -> Option<InvariantViolation>;
}
```

- `TraceRecord` por evento (deliver/drop/throttle + razón).
- `UniverseReport { universe, final_time, delivered, dropped, throttled,
  violations[] }`.
- `compare(a, b)` — diff textual/estructurado entre ramas.
- Invariantes de infra (§4): `swarm_converges_after_partition`,
  `no_duplicate_leader`, `task_completes_despite_node_loss`,
  `recovery_time_under_threshold`.

### 2.8 `runner` — orquestador de escenarios

```rust
pub struct ScenarioBranch {
    pub name: String,
    pub laws_override: Option<UniverseLaws>,
    pub scripted_events: Vec<SimEvent>,   // estímulos de la rama
}
pub struct ScenarioSpec {
    pub name: String,
    pub seed: Seed,
    pub until_time: SimTime,
    pub root_snapshot: Option<SnapshotId>,
    pub branches: Vec<ScenarioBranch>,
}
pub struct ScenarioResult {
    pub scenario_name: String,
    pub seed: Seed,
    pub reports: Vec<UniverseReport>,
    pub diffs: Vec<UniverseDiff>,
}
```

`ScenarioRunner::run(spec)` — crea el universo raíz (o restaura snapshot),
una rama por `ScenarioBranch`, ejecuta `step_universe` hasta `until_time`,
consolida reports + diffs + violaciones. Reproducible: mismo spec + seed →
mismo `ScenarioResult`.

### 2.9 `rng` — determinismo

xorshift64* (o el PRNG ya usado en `rust-math-engine/src/rng.rs` — evaluar
reuso vía dependencia de crate vs copia del patrón de ~30 líneas). Todo lo
aleatorio del mundo (drop, jitter, fallos) sale de `DeterministicRng`
instanciado por universo con `laws.seed` + `UniverseId` — dos ramas con la
misma seed base no comparten stream.

## 3. Contrato de determinismo (regla dura, igual que math-engine)

1. Mismo `ScenarioSpec` + mismo `seed` → `ScenarioResult` **idéntico**,
   incluyendo orden de eventos, traces y violaciones. Test de regresión por
   escenario con vectors fijos.
2. **Todo el estado mutable vive dentro del mundo o del bridge** — prohibido
   estado global, `static mut`, caches ocultos, o lectura de reloj/sistema
   dentro del crate. Si un módulo necesita estado, va en `WorldState` o en
   la entidad.
3. Forks no contaminan: mutar la rama B no puede alterar la rama A (el
   snapshot es profundo — `state_blob` clonado, cola clonada).
4. Nada de `f64` en decisiones de orden o identidad — timestamps e IDs son
   `u64`. Los `f64` solo aparecen dentro de payloads/laws (drop_probability)
   y su uso debe ser bit-determinista en la plataforma target.
5. Sin I/O: el crate no abre sockets, no lee disco, no toca DB, no usa
   `tokio`. Si una primitiva necesita async, el async vive en el consumidor.

## 4. Dominio inicial: infraestructura/agentes

Caso de uso v1 (el que justifica el motor): **resiliencia del swarm/sidecars**.

Entidades del escenario base:

| Entidad         | Rol en el mundo                                          |
| --------------- | -------------------------------------------------------- |
| `SidecarEntity` | health (up/degraded/down), uptime, cola de tasks pending |
| `AgentEntity`   | rol (executor/verifier), task actual, retry_count        |
| `LinkEntity`    | latencia efectiva + drop rate entre pares de nodos       |
| `ProbeEntity`   | inyecta `EnvironmentSignal`s (crash, heal, saturación)   |

Escenario raíz (snapshot inicial): swarm sano — N sidecars up, Express :3102
como gateway, Postgres/Redis como dependencia declarada.

Ramas del primer escenario (matriz de realidades):

- **Rama `healthy`**: leyes base (latencia baja, sin pérdidas).
- **Rama `partition`**: `partitioned_pairs` corta Express↔sidecars por
  ventana T1..T2 → mide tasks encoladas/perdidas, tiempo de reconvergencia.
- **Rama `saturation`**: `ResourceLaw` con CPU/RAM virtual reducidos →
  `Throttle` masivo → mide backlog y recuperación.
- **Rama `node_loss`**: `EnvironmentSignal node_crash` sobre :8087 a mitad de
  escenario → mide failover del ensemble/oráculo.

Invariantes automáticas (jueces, no revisión manual de logs):

- `swarm_converges_after_partition` — tras `heal_partition`, todos los
  sidecars reportan el mismo estado lógico antes de T2 + grace.
- `no_duplicate_leader` — nunca dos agentes creen ser líder del mismo scope.
- `task_completes_despite_node_loss` — toda task encolada termina o falla
  explícita (nunca queda en limbo).
- `recovery_time_under_threshold` — tiempo simulado entre fallo y healthy
  < umbral declarado (calibrable con datos reales de pm2).

Salida: `ScenarioResult` con un `UniverseReport` por rama + `diffs` — la
respuesta "en la realidad sana pasa X, en la particionada pasa Y, en la
saturada Z" que hoy no existe en ningún lado del sistema.

**Caso secundario** (fase posterior): sync local-first entre dos nodos con
outbox — el ejemplo `NodeSyncBridge`/`LocalFirstBridge` de la conversación
de diseño, adaptado a los traits de este spec.

## 5. Integración con el oráculo (:8087)

La pieza que conecta el motor con "consultar al predictor":

- **Fase 3 — endpoint**: `POST /api/v1/simulations/scenarios` en
  `rust-prediction-sidecar` (bajo `x-sidecar-key`, mismo guard que el resto
  de `api/v1`). Body = `ScenarioSpec` serializado. Corre el runner, devuelve
  `ScenarioResult` (reports + diffs + violaciones por universo).
- **Fase 3 — consulta al ensemble (opcional por request)**:
  `consult_ensemble: true` → por cada universo, el handler construye un
  `PredictionContext` con features del mundo simulado (`sim_*`: nodos
  up/total/crashed, tasks submitted/completed/failed/limbo, delivered/
  dropped/throttled, violations, recovery_ticks_max) y llama a
  `EnsembleForecaster::predict` → `FusedPrediction` por rama.
- **Backend `sim_infra_v1`** (`api/sim_backend.rs`, registrado en el
  forecaster global): es lo que hace que las predicciones **divirjan por
  realidad**. Los backends genéricos no leen `sim_*` y votaban idéntico
  en todas las ramas; `sim_infra_v1` convierte las métricas medidas del
  mundo en votos:
  - Triple: solo `impact` = degradación esperada (0-100%,
    `100*(1-success_rate)`); `cost`/`time_hours` = 0 → abstención honesta
    (la simulación no estima costo/tiempo de dominio).
  - Outcomes (dims extra `sim_*`): `sim_task_success_rate`,
    `sim_task_failure_rate`, `sim_tasks_limbo`, `sim_node_availability`,
    `sim_drop_rate`, `sim_violations`, `sim_recovery_ticks_max` — nadie
    más las emite → la fusión por dim las toma puras, sin dilución.
  - `predict` devuelve `None` sin el marker `sim_delivered_events` →
    costo cero en predicciones normales.
  - Verificado live: healthy impact≈0 / partition 21 / saturation 50 /
    node_loss 5.3, con outcomes distintos por rama.
- **Outcome loop** ✅ implementado: con `consult_ensemble:true` cada rama
  predicha queda persistida (members crudos + fused + features +
  `prediction_id`) en `./data/sim_scenario_pending.jsonl` (append-only,
  último estado por `scenario_id`, sobrevive restarts; cap
  `BYEBUT_SIM_MAX_PENDING` default 200, evict FIFO). La respuesta incluye
  `scenario_id` + `prediction_ids[]` alineados con `ensemble[]`.
  `POST /api/v1/simulations/scenarios/{scenario_id}/outcome` recibe la
  realidad observada de la rama elegida (`branch` por nombre o índice,
  `actual_*` del triple, `outcomes` dim→actual, `was_successful`) →
  `PredictionExecutionRecord` con los `ensemble_members` originales →
  `record_execution` → Hedge update por método×dim + EMAs + residuos.
  Solo la rama ejecutada reporta — las demás quedan counterfactuales.
  Dims reportados que la predicción no emitió → `ignored_dims` (no se
  fabrican outcomes). Doble reporte → 409; scenario/branch desconocido →
  404. Diseño → simulación → decisión → medición, cerrado.
- **Segunda superficie (fase 4) ✅ implementada**: `SimScenarioAgent` en
  `rust-autonomous-sidecar` (:8084) — task_types `sim_scenario`/`sim_run`/
  `what_if` → POST :8087 `/api/v1/simulations/scenarios`, y `sim_outcome`
  → POST `.../scenarios/{id}/outcome` para cerrar el loop desde un agente.
  Auth `x-sidecar-key` (+ VC gate del endpoint), wake-on-demand vía
  `power::ensure`. Defaults del agente: `consult_ensemble:true`,
  `live_health:true`.
- **AgentProbeBridge ✅ implementado**: `live_health:true` en el request
  probea `/health` de los 9 sidecars reales (espejo de `dev.mjs` SIDECARS,
  agrupados en los 5 nodos del sim por función — decisión declarada en
  `LIVE_NODE_GROUPS` de `simulations.rs`) y siembra `spec.initial_blob`
  con `infra_initial_blob()` (rust-sim-engine): los nodos caídos/degradados
  reales arrancan así en LAS 4 RAMAS — el what-if parte del mundo actual
  observado, no de un snapshot sano idealizado. `meta.live_health` declara
  el snapshot (probed_at + latencia + health por servicio) — freshness
  explícita. Verificado live: `pm2 stop byebut-llm-sidecar` → nodo 4 =
  Down en el sim → tasks a ese nodo fallan explícito → healthy impact
  sube de ~0 a 5.4 (degradación real del mundo observado).
  **Awake-aware (2026-12-13)**: el probe además consulta
  `GET :8084/api/v1/power/status` (`BYEBUT_POWER_STATUS_URL`, auth
  `x-sidecar-key`) y marca `asleep:true` por servicio — un sidecar
  dormido por el Power Governor (pm2 stop por idle, despierta
  on-demand) NO es una caída. Un nodo con TODOS sus servicios asleep
  cuenta como `Degraded` (capacidad dormida), no `Down`; `Down` queda
  reservado a fallas reales (proceso muerto/crash). Esto evita que el
  what-if parta de un "mundo caído" ficticio cuando el governor tiene
  servicios dormidos por diseño.
- **Nota de calibración (honesta)**: el peso Hedge de `sim_infra_v1` en el
  triple `impact` depende de outcomes reales reportados — tras el primer
  outcome su peso caía (perdía el "optimismo unseen" y los incumbentes
  como `recent_ema` acumulan miles de records). Los dims `sim_*` NO se
  ven afectados: al ser single-voter el peso se cancela en la fusión
  (`Σw·v/Σw` = v) y siguen divergendo por rama. Si `impact` converge entre
  ramas es Hedge diciendo "este método aún no demostró acertar impact en
  este dominio" — se corrige con outcomes reales, no inflando pesos.

## 6. Fases

| Fase | Alcance                                                                 | Verificación                                                        |
| ---- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 0    | ✅ Este spec                                                           | Revisión humana                                                     |
| 1    | ✅ Crate `rust-sim-engine`: types + rng + clock(queue en runtime) + laws + world + entities/StubEntity + bridges (LocalQueue, Entity) + telemetry + runner — 17/17 tests | `cargo test -p rust-sim-engine` 17/17: determinismo, fork no contamina, leis partition/drop/bandwidth/latency |
| 2    | ✅ `infra.rs`: `GatewayEntity`/`SidecarEntity` + codecs fork-safe + `infra_scenario()` (4 ramas: healthy/partition/saturation/node_loss) + `partition_windows` en NetworkLaw + invariantes `TaskLimboInvariant`/`NodeRecoveryInvariant` | `cargo test -p rust-sim-engine` **23/23**: determinismo bit a bit, partición→divergencia+limbo, node_loss→fallos explícitos, saturation→drops |
| 3    | ✅ Dep en `rust-prediction-sidecar` + `POST /api/v1/simulations/scenarios` (+ `consult_ensemble` opcional) + backend `sim_infra_v1` que hace divergir las predicciones por rama + **outcome loop** (`POST .../scenarios/{id}/outcome` → execution record con members → Hedge aprende) | Smoke live: POST → 200; `consult_ensemble` → FusedPrediction **distinto por rama** (impact 0/21/50/5.3); outcome → record grabado (sim_infra_v1 42.1 vs actual 18), doble reporte 409 |
| 4    | ✅ `AgentProbeBridge`: `live_health:true` probea los 9 sidecars reales → `initial_blob` con health observado (nodos caídos arrancan caídos en las 4 ramas) + `SimScenarioAgent` en :8084 (`sim_scenario`/`sim_outcome`/`what_if`, contrato en agent_contracts) | Verificado live: stop llm-sidecar → nodo 4 Down en sim → healthy impact 0→5.4; task :8084 → scenario_id → sim_outcome → recorded:true (Hedge update) |

## 7. Criterios de done (por fase)

- [ ] Test de determinismo: mismo spec+seed → resultado idéntico en dos corridas (y en `cargo test` repetido).
- [ ] Test de aislamiento de fork: mutar rama B no altera estado ni reportes de rama A.
- [ ] Límites enforceados en el crate: `until_time`, `n_universes`, tamaño de `state_blob`, `pending events` → error tipado, no panic.
- [ ] Cero I/O en el crate: `cargo tree`/`grep` sin `reqwest`/`tokio`/`std::fs` en `rust-sim-engine/src`.
- [ ] Env vars nuevas (si las hay en fase 3+, ej. `BYEBUT_SIM_MAX_UNIVERSES`) declaradas en `.env.example` el mismo commit (wiring-gate).
- [ ] `docs/STATE.md` actualizado cuando el endpoint/agente quede wireado; `docs/AGENT_CONTRACTS.md` si se agrega task_type.
- [ ] Honestidad: si una rama no puede responder (sin datos, límite excedido) el report lo declara — nunca un resultado inventado.

## 8. Relación con lo que ya existe (declaración honesta)

- **`quantum_speculative_engine` / `multiverse_router`** (`rust-sidecar`):
  stores en memoria con CRUD y vocabulario cuántico — `create_timeline`,
  `create_branch`, `resonance_overlap` — pero **sin reloj, sin eventos, sin
  leyes, sin estado serializable**: no simulan nada, solo guardan structs.
  Están wireados (`api/quantum_swarm.rs`, `api/multiverse.rs`,
  `QuantumSpeculativePanel.tsx` del IDE). Este spec NO los reemplaza ni los
  toca — si el motor nuevo demuestra valor, la decisión de deprecar/
  reenfocar esos módulos es una tarea separada con su propia evaluación.
- **`rust-math-engine`**: primo directo — mismo patrón de crate. El DES no
  entra ahí porque math-engine es funciones puras sin estado; `SimulationLoop`
  es un engine con estado por universo. Comparten la doctrina (seed,
  determinismo, límites) y potencialmente el `rng`.
- **`ORACLE_INTELLIGENCE_SPEC.md` C2 (contrafactuales k-NN)**: primo
  conceptual — contrafactuales miran outcomes pasados; UniverseSim genera
  futuros posibles. Pueden coexistir: k-NN responde "qué pasó en casos
  parecidos", UniverseSim responde "qué pasaría si...".
- **`byebut-lab`**: sigue siendo el lugar para experimentos; el motor no
  vive ahí porque necesita ser consumido por :8087 en producción.

## 9. Riesgos

| Riesgo                                                        | Mitigación                                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Estado no serializable → forks corruptos                      | Regla dura §3.2: todo estado mutable vía `export_world_state`/entidad; test de fork con estado grande |
| `f64` no bit-determinista cross-platform                      | IDs/tiempos en `u64`; `f64` solo en leyes/payloads; tests de regresión en la plataforma target |
| Scope creep: "simular todo ByeBut"                            | v1 prohibido fuera de infra/agentes (§4); cada dominio nuevo = fase nueva con justificación |
| Confusión con `multiverse_router` (nombre parecido)           | Nombre distinto (UniverseSim), §8 declara la diferencia explícitamente     |
| Simulación diverge de la realidad (modelo incorrecto)         | Honestidad §7: calibrar leyes con datos reales (health de pm2, latencias medidas) en fase 4; declarar `model_fidelity` en el report |
| Costo de cómputo en :8087                                     | Límites duros (`BYEBUT_SIM_MAX_UNIVERSES`, `until_time` cap, `MAX_STEPS`); escenarios son batch, no online |

## 10. Glosario

- **DES** — Discrete Event Simulation: el mundo avanza por eventos
  ordenados en tiempo virtual, no por reloj real.
- **Fork / universo** — copia aislada del estado con sus propias leyes;
  muta independiente de la rama origen.
- **Ley (law)** — regla del entorno: qué le pasa a un evento según red,
  recursos y fallos declarados.
- **Bridge** — adaptador que traduce eventos del mundo a efectos sobre un
  sistema real (o stub) y viceversa, sin que el núcleo conozca I/O.
- **Invariante** — propiedad que no debe romperse nunca ("converge tras
  partición"); se evalúa automático y su violación es un hallazgo, no un bug.
- **Oracle-first aplicado** — antes de decidir arquitectura/operación, el
  oráculo corre el escenario en las realidades relevantes y devuelve la
  comparación con evidencia.
