# Arquitectura de Silicio — las 7 ideas del microchip aplicadas al swarm

> Origen: análisis del documental sobre microchips (transcript
> `knowledge/audio-transcripts/grabacion-2026-12-16.*`) cruzado con la
> arquitectura real de ByeBut. Tesis: *"Un microchip no es poderoso
> por el tamaño del transistor sino por la organización de billones de
> decisiones binarias simples en patrones."* Los agentes son los
> transistores; este documento es el floorplan.

## Mapa físico → digital (lo que ya existía)

| Silicio | ByeBut | Estado |
| --- | --- | --- |
| Power gating | Power governor: sidecars asleep on-demand | ✅ |
| Branch prediction | Oracle-first-design + prediction bridge | ✅ |
| Apoptosis | `smoke_quarantine` en containment | ✅ |
| Cleanroom | typecheck/lint/wiring-gate | ✅ |
| ISA | `AGENT_CONTRACTS.md` + protocolo Nervio | ✅ |
| Chiplets / interposer | 9 sidecars especializados tras Express | ✅ |

## Las 7 segundas derivadas — implementación

### 1. Binning de agentes (yield del silicio) — `rust-autonomous-sidecar/src/silicon.rs`

`smoke_quarantine` era binario (pasa/falla). Ahora cada agente acumula
`AgentStats` (tasks_ok/fail, EWMA de fallos, latencia) en
`.agents/data/agent_bins.json` y recibe un **grade A/B/C**:

- `A` ≥90% éxito · `B` ≥70% · `C` resto · `X` senescente · `?` sin datos
- Decaimiento por recencia: datos >7 días bajan un grado.
- `required_grade(task_type)`: billing/wallet/migraciones/security → A;
  smoke/health → C; resto → B.
- `precheck()` corre en el hot path antes de ejecutar. **Modo `report`**
  por defecto: cuenta `would_reject` en `/api/v1/silicon/status` sin
  rechazar. `BYEBUT_BINNING_MODE=enforce` lo vuelve vinculante.
- Las sondas (`smoke-*`, `maintenance-smoke-*`) bypassean siempre —
  si no, un agente mal-calificado jamás podría re-probarse.

**Binning 2D (v3)**: cada `AgentStats` lleva `by_family`
(HashMap familia→FamilyStats). La familia es el primer token
alfanumérico del task_type (`doc_verify`→`doc`, `billing_charge`→
`billing`) — mismo criterio que `energy.by_type`. Si la celda
(agente × familia) tiene ≥`BYEBUT_BINNING_MIN_SAMPLES` muestras, **su
grade manda sobre el global** en `precheck` y en `failover_candidates`:
un agente puede ser i9 para docs y i3 para billing. La misma señal 2D
alimenta el risk gate (riesgo de celda si maduró, si no el global).

Beneficio: convierte fallos en inventario — un agente "i5" trabaja en
su nicho en vez de quedar en cuarentena binaria.

### 2. Presupuesto energético ($BYE-wattage) — `silicon.rs` + energy budget

`wattage(task_type)`: costo termodinámico estimado por familia de task
(smoke=1, predict/oracle=20, codegen=40, mission/duo=60). Override por
env `BYEBUT_WATTAGE_<TASK_TYPE>`.

Gasto diario → `energy_budget.json`. Umbrales: ≥50% `warm`, ≥90%
`throttle` (`BYEBUT_ENERGY_DAILY_CAP`, default 100k unidades).

**DVFS real**: bajo `throttle`, `speculate_wake` se apaga y `precheck`
sheddea primero las tareas triviales (grado C) — el trabajo crítico
(A/B) sigue pasando. Estado visible en `/api/v1/silicon/status`.

### 3. Speculative wake-up (prefetch a través de clock domains)

`speculate_wake()` corre en `subagents/mod.rs` ANTES del prediction
bridge: resuelve un hint barato (`requested_agent` o
`resolve_agent(task)`) y dispara `power::ensure(service)` en una task
aparte — el wake del sidecar dormido se **solapa** con la latencia del
predictor en vez de pagarse en el camino crítico.

Solo prefetch si: agente delegable (`agent_delegate_ports` — espejo de
`delegate_probe_ports`), service dormible (`power::is_asleep`), y
confianza suficiente (`speculation_confident`: hint explícito o agente
con ≥3 samples históricos). Fire-and-forget: nunca bloquea ni falla.

### 4. NoC — la interconexión es el cuello de botella

Fase 1 = **medición** (decisión correcta: no construir mesh sin datos).
`note_route()` registra latencia de routing por task_type (entrada →
agente resuelto); `status()` expone `avg_route_ms`,
`max_route_ms` y top-20 por tipo, junto al `event_bus` stats existente.

**Persistencia (v2)**: las métricas viven en `.agents/data/noc_metrics.json`
— sobreviven blue-green deploys (antes reseteaban a 0 en cada restart).
También persiste `would_reject`, `thermal_sheds` y `senescence_events`.

Si `avg_route_ms` crece con N agentes, el siguiente paso es jerarquía
de buses (dominio local por sidecar + backbone global). Hasta entonces
el bus único aguanta (avg real medido: ~2-9ms).

**Auto-NoC (v3)**: `interconnect_mode()` convierte la decisión en
regla cerrada — si `route_count ≥ BYEBUT_NOC_MIN_ROUTES` (200) y
`avg_route_ms > BYEBUT_NOC_HIER_MS` (50ms), el modo pasa de `flat` a
`hierarchical`. Se expone en `status().noc.interconnect` con sus
umbrales. Es la señal para activar buses por dominio cuando los datos
lo justifiquen — el chip se rediseña a sí mismo, no a ojo humano.

### 4b. Predicción de fallos y cuellos de botella (v2)

`failure_risk(agent)` = `0.65·ewma_fail + 0.35·(1−success_rate)` —
mezcla fallos recientes (EWMA α=0.1) con tasa histórica. Detecta
degradación **antes** de que el fail-streak binario de containment o la
senescencia entren en acción.

`status().predictions` expone tres señales accionables:

- `at_risk_agents` — top-10 por failure_risk ≥0.18 (low/medium/high).
- `bottleneck_routes` — task_types con ≥3 rutas ordenadas por
  `avg_route_ms` (el "cuello de botella" del NoC, medido no supuesto).
- `slowest_agents` — top-5 por `avg_ms` (detectó UnitTestAgent ~110s,
  PlanningAgent ~96s, SecurityTestAgent ~76s).

`record()` emite `silicon.grade_change` al event bus en cada
transición de grade (incluida la rehabilitación C→B por éxitos) —
eventos y decisiones del silicio quedan en el flujo Nervio.

### 4c. Las 7 mejoras disruptivas (v3)

Segunda derivada sobre la capa — las 7 piezas que convirtieron el
silicio en sistema completo:

1. **Binning 2D** (§1): grade por celda (agente × familia) — el yield
   real por bin, no el promedio del die.
2. **Failover automático** (`subagents/mod.rs`): un rechazo
   `bin_grade:`/`bin_risk:` con routing implícito ya no mata la task —
   `silicon::failover_candidates()` propone el siguiente mejor die
   (grade de celda → global → success_rate), se re-validan
   containment + precheck del candidato, y recién si ninguno sirve
   vuelve el `SILICON REJECTED`. `thermal_shed` y routing explícito
   (`agent_name` pedido) sí rechazan: son decisiones, no debilidad
   estadística. Branch-to-fallback del CPU, aplicado al swarm.
3. **Speculative transactional** (`BYEBUT_TX_WRITES`, default ON):
   un write `workspace_write` que caería en la cola de aprobación
   humana escala a **transacción de dúo** — el proposer muta
   especulativamente, el verifier decide commit (converged → los
   cambios quedan) o abort (rollback por backups, maquinaria ya
   existente). El marker `tx_commit` bypasea el capability gate a
   nivel dúo: el veredicto ES la aprobación. `service_control` sigue
   gated — sus efectos no son reversibles por backup de archivos.
4. **Compose superscalar** (`execute_chain`): los pasos del chain sin
   `context_from_previous` ya no corren en serie — se agrupan en
   batches y ejecutan con `join_all` (ILP real). Un paso con
   `context_from_previous` es barrera: espera al resultado previo.
   Los handoffs Nervio y el orden de `chain_results` se preservan;
   `parallel_batches` en el resultado reporta cuántos batches
   paralelos corrieron.
5. **LLM wattage** (`rust-llm-sidecar/src/api.rs`): cada modelo tiene
   `wattage` (costo: lite=10, flash=20, qwen=30, sonnet=100) y
   `quality` (tier 1-3). `required_model_quality(task_type)` fija el
   piso (critical→3, trivial→1, resto→2) y `wattage_adjust()` elige
   el modelo más barato que lo cumple — el GPU/NPU/ASIC por dominio
   del LLM. `BYEBUT_LLM_WATTAGE=report` (default: anota en la
   respuesta sin cambiar) | `enforce` | `off`. Overrides env/explicit
   siempre ganan; solo aplica a decisiones automáticas (tabla/UCB).
6. **Auto-NoC** (§4): umbral cerrado `flat`→`hierarchical`.
7. **Priority preemption** (`main.rs`): semaphore con prioridades para
   tasks async — `BYEBUT_ASYNC_CONCURRENCY` permits (default 16); la
   prioridad sale de `priority` explícita (0-9) o del grado requerido
   del task_type (A→7, B→5, C→3). Las críticas no hacen cola detrás
   del backlog trivial; las que corren no se abortan (sus writes no
   son seguros de matar). Permit con RAII: un abort no fuga slots.

### 5. Senescencia celular (Hayflick limit) — `silicon.rs`

`record()` acumula "divisiones celulares" por agente. Dos gatillos
(env-tunables): `BYEBUT_SENESCENCE_MAX_TASKS` (default 50k) y
`BYEBUT_SENESCENCE_ERR_RATE` (EWMA >0.5 con ≥20 samples).

Al cruzar el límite: `senescent=true`, evento `silicon.senescence` al
event bus (Nervio), línea en `senescence_events.jsonl`, y un **forge
spec** en `.agents/data/forge_specs/<agent>.senescence.json` listo
para `scripts/agent-forge.mjs` — reemplazo con handoff, no borrado.
El agente grade pasa a `X` y deja de recibir tareas nuevas.

### 6. ECC scrub financiero — `server/services/byeLedgerScrub.ts` + `server/cron/byeLedgerScrubCron.ts`

La DRAM corre scrubbing periódico; el ledger $BYE ahora también.
`runByeLedgerScrub(windowHours)` compara `bye_spend_events` ↔
`wallet_transfers` (mismo `tx_id`, misma DB atómica):

- `orphan_spend` (spend sin transfer) · `duplicate_transfer` ·
  `amount_mismatch` · `wrong_destination` (≠ treasury) ·
  `incomplete_transfer` · `missing_spend_event` (warning — puede ser
  suscripción u otro flujo).

Cron `server/index.ts` → `startByeLedgerScrubCron()` — default
`17 * * * *` UTC, env `BYE_SCRUB_SCHEDULE`. **Read-only**: detecta y
reporta divergencias (logger.error + findings); la reparación de plata
es decisión humana (default-deny), no auto-fix.

### 7. Jerarquía de memoria formal — `server/lib/memoryTier.ts`

La escalera ya existía implícita; ahora es contrato:

| Tier | Qué | Costo/byte |
| --- | --- | --- |
| `registers` | contexto del prompt, hot state por request | very_high |
| `l1_cache` | Redis (power, circuit breaker, TTL caches) | high |
| `l2_cache` | `.agents/training` JSONL, knowledge hot | medium |
| `ram` | Postgres/Supabase (verdad autoritativa) | low |
| `disk` | docs/, reports/, recordings/ | very_low |

`classifyMemory({accesses_per_hour, size_bytes, authoritative,
ephemeral})` clasifica determinísticamente; `shouldPromote()` y
`evictionCandidates()` formalizan promoción/evicción (el "sacrificio
de contexto" viejo ahora es política declarada).

**Concatenación real**: `batteryStats.getBatteryStats()` etiqueta cada
archivo de la battery con su tier (`l2_cache` si <24h y <64MB, si no
`disk`) — el inventario RAG ahora reporta su posición en la escalera.

## Endpoints y knobs

- `GET /api/v1/silicon/status` — lectura completa (bins con
  `failure_risk`, energía, térmico, senescencia, NoC persistido,
  `predictions`, event_bus).
- `BYEBUT_SILICON_DISABLED=1` — apaga toda la capa.
- `BYEBUT_BINNING_MODE=report|enforce|off` (default `report`).
- `BYEBUT_ENERGY_DAILY_CAP`, `BYEBUT_WATTAGE_*`, `BYEBUT_BINNING_MIN_SAMPLES`.
- `BYEBUT_SENESCENCE_MAX_TASKS`, `BYEBUT_SENESCENCE_ERR_RATE`,
  `BYEBUT_SENESCENCE_MIN_SAMPLES`.
- `BYEBUT_RISK_GATE=report|enforce|off`, `BYEBUT_RISK_HIGH` (0.4).
- `BYEBUT_NOC_HIER_MS` (50), `BYEBUT_NOC_MIN_ROUTES` (200) — auto-NoC.
- `BYEBUT_TX_WRITES=on|off` (default on) — commit protocol del dúo.
- `BYEBUT_ASYNC_CONCURRENCY` (16) — permits del priority gate.
- `BYEBUT_LLM_WATTAGE=report|enforce|off` (rust-llm-sidecar, default
  report) + `BYEBUT_LLM_WATTAGE_<MODELO>` overrides.
- `BYE_SCRUB_SCHEDULE` (cron expr, UTC).

## Archivos

- `rust-autonomous-sidecar/src/silicon.rs` — módulo (bins, energía,
  térmico, speculate_wake, NoC metrics, senescencia, status).
- `rust-autonomous-sidecar/src/subagents/mod.rs` — wiring: speculate_wake
  (pre-routing), note_route, precheck + failover (gate), record
  (post-outcome), execute_chain superscalar.
- `rust-autonomous-sidecar/src/subagents/duo/{mod,orchestrator}.rs` —
  `tx_writes_enabled()` + bypass `tx_commit` del gate a nivel dúo.
- `rust-autonomous-sidecar/src/main.rs` — `GET /silicon/status` +
  priority gate (`PriorityGate`, `async_task_priority`).
- `rust-llm-sidecar/src/api.rs` — `model_wattage`/`model_quality`/
  `required_model_quality`/`wattage_adjust` en `route_model_internal`.
- `server/lib/memoryTier.ts`, `server/services/batteryStats.ts` (tier),
  `server/services/byeLedgerScrub.ts`, `server/cron/byeLedgerScrubCron.ts`,
  `server/index.ts` (registro del cron).
