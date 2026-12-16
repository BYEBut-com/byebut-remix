# Capacidades Faltantes — catálogo evidence-based (2026-12-04)

> Generado a partir de: contratos vivos `:8084/api/v1/subagents/contracts` (53 agentes),
> `reports/improvement-pattern-stats.json`, `docs/PENDIENTES.md`, `docs/STATE.md`,
> y fallos reales observados en sesiones 2026-12-04 (delegación codegen, capability system).
> Regla: cada ítem tiene evidencia concreta. Nada especulativo.

## Cómo leer

- **Dueño**: qué agente/sidecar/sistema debería ganar la capacidad.
- **Gap**: qué no puede hacer hoy que sí debería.
- **Evidencia**: dato verificable (stats, error real, pendiente conocido).
- **Build**: forma concreta de construirla (determinista, sin LLM salvo indicación).

---

## A. Capacidades de SISTEMA (cross-cutting)

### A1. Loop verify→repair→re-verify para código delegado

- **Dueño**: sistema de delegación (`scripts/strategy/` + orchestrator).
- **Gap**: cuando CodeGenerationAgent escribe un archivo con bugs, nadie itera:
  detecta el error (post-write verify, `node --check`) y falla, pero no hay
  reintento con el error como feedback.
- **Evidencia**: sesión 2026-12-04 — `capability-ledger.mjs` generado con marker
  `###FILE` literal + output truncado; `capability-loop.mjs` generado con
  `cap.type`/`cap.agent`/`cap.name` inexistentes en el ledger real, env vars
  `SIDECAR_KEY`/`AGENT_VC` inventadas, task_type `'verify'` genérico.
- **Build**: `delegate-verify-loop.mjs` — dispatch → verificación mecánica
  (syntax, JSON.parse, dry-run, greps de contratos: env vars reales del `.env`,
  field names del schema productor) → instrucción de reparación con el ERROR REAL
  → PatchAgent (quirúrgico) o re-codegen → máx N rondas → outcome honesto →
  `record_outcome`. El que corrige es el swarm, no el orquestador humano.

### A2. Digestión de specs >2048 bytes para codegen

- **Dueño**: CodeGenerationAgent / orquestador.
- **Gap**: `instruction` cap ~2048 bytes. Specs reales (como la del capability
  system, 11KB) no entran → el agente alucina estructura plausible en vez de
  seguir la spec.
- **Evidencia**: `code_generation_agent.rs` `max_instruction_bytes()`; fallo real
  de hoy (stub inventado vs spec leída).
- **Build**: (a) compresión determinista de spec a bullet points ≤2048B, o
  (b) `parameters.evidence_files[]` con paths que el agente LEE antes de generar
  (verificar si el agente ya soporta lectura de contexto — si no, agregarla),
  o (c) delegación por archivo con spec autocontenida (lo que hicimos a mano —
  convertirlo en herramienta).

### A3. Self-check de supuestos contra contratos antes de actuar

- **Dueño**: todos los agentes que consumen schemas ajenos.
- **Gap**: los agentes no verifican que los field names/env vars/task_types que
  usan existan realmente en la fuente productora → inventan (`cap.type`,
  `SIDECAR_KEY`, `'verify'`).
- **Evidencia**: bugs del capability-loop generado (ver A1).
- **Build**: helper determinista `contract_check` — dado un payload/params,
  valida contra `/api/v1/subagents/contracts` (task_types, write_scope) y contra
  schemas JSON conocidos (`capability-ledger/v1`, etc.). Podría ser un
  middleware del orchestrator o una herramienta pre-flight por agente.

### A4. Smoke probes para TODOS los agentes del registry

- **Dueño**: orchestrator (`MAINTENANCE_PROBES` existe pero es parcial).
- **Gap**: 2 agentes tienen `stats` vacío (nunca ejecutados):
  `AssetDiscoveryAgent`, `RevenueValidatorAgent`. El registry declara 53 pero
  la flota real probada es menor.
- **Evidencia**: contracts dump 2026-12-04 — `executions` undefined para ambos.
- **Build**: extender `MAINTENANCE_PROBES` para cubrir los 53 (o justificar
  exclusiones), correr rotativo, y reportar agentes sin stats al ledger
  (capability `agent-fleet` ya lo mide parcialmente).

### A5. Ejecución de tests con scope real en monorepo

- **Dueño**: UnitTestAgent, WarningCleanerAgent.
- **Gap**: timeouts sistemáticos en crates grandes (rust-sidecar ~35K líneas):
  `cargo test` completo >90s, `clippy --fix` >300s. El budget del orquestador
  mata la verificación → outcomes `failed` honestos pero el trabajo se pierde.
- **Evidencia**: `improvement-pattern-stats.json` — `missing_tests` failed=6
  implemented=0 (circuit abierto), `deprecated_module_referenced` failed=4.
- **Build**: (a) scoping por subdirectorio/módulo (`cargo test -p <crate>
<module>::`), (b) presupuesto de tiempo adaptativo por tamaño de crate,
  (c) ejecutar en background task + poll (ya existe `submit_async_task`) en vez
  de sync con timeout, (d) WarningCleanerAgent: `cargo clippy --fix` por crate
  chico solamente, skip rust-sidecar monolito o split por módulo.

### A6. Capability Ledger + Loop (PARCIAL — actualizado 2026-12-06)

- **Dueño**: sistema.
- **Estado**: `config/capabilities.seed.json` + `scripts/strategy/capability-ledger.mjs`
  - Ledger: 58 capabilities (53 agentes + 5 sistema), scores y ranking real.
  - `proposal-params.mjs` centraliza mapeo de proposal/params/outcome; sus tests
    pasan 5/5. Dry-run OK.
  - Cuatro corridas reales no completaron el discovery. El gate rechazó el
    writer porque `ImprovementDiscoveryAgent` tiene `workspace_write` pero los
    callers no declaraban `allowed_files`; el rechazo persistió después de
    cerrar la intención amplia de esta fase. Los callers ahora declaran paths
    exactos y el agente fuente respeta la allowlist, preservando el modo legacy
    cuando no se suministra. Falta rebuild/deploy del sidecar; no reintentar con
    el binario viejo, que aún escribiría el snapshot timestamped no declarado.
  - El último reporte, `reports/strategy/capability-loop-2026-12-06T03-08-32.json`,
    tiene `scan.ok=false`, cero propuestas y un probe de E2ETestAgent rechazado
    por `policy_denied`; WiringAuditAgent pasó verificación, pero el probe de
    ImprovementDiscoveryAgent encontró el mismo gate. No se debe relajar la
    política para forzar probes.
  - `delegate-verify-loop.mjs` se intentó con scope Rust; no escribió cambios:
    CodeGenerationAgent rechazó el evidence file por superar 16 KiB y el
    `record_outcome` del harness también fue bloqueado por Nervio.
- **Pendiente**: resolver la coordinación del commitment y completar un scan con
  proposals ejecutadas + outcomes honestos; solo entonces evaluar A1 y declarar
  checkpoint operativo.

---

## B. Capacidades por AGENTE (stats reales <80% success_rate o nunca probados)

Umbral: `success_rate < 0.8` o `executions < 10` o `stats` ausente.

### B1. Agentes nunca ejecutados (sin stats)

| Agente                  | Propósito                               | Gap                                     |
| ----------------------- | --------------------------------------- | --------------------------------------- |
| `AssetDiscoveryAgent`   | descubre rutas/subagentes no trackeados | nunca corrió — sin smoke probe ni datos |
| `RevenueValidatorAgent` | valida revenue readiness                | nunca corrió                            |

**Capacidad faltante**: probes de mantenimiento que los ejecute periódicamente
(A4) + verificar que el registry los rutea bien (task_types correctos).

### B2. success_rate crítico (<50%)

| Agente                    | exec | sr       | Hipótesis del gap                                             |
| ------------------------- | ---- | -------- | ------------------------------------------------------------- |
| `E2ETestAgent`            | 21   | **0.0**  | agente roto o contrato caller incorrecto — 21 fallos seguidos |
| `DiffReviewAgent`         | 7    | **0.29** | params/contrato frágil o reviewer determinista insuficiente   |
| `SecurityAgent`           | 16   | **0.38** | findings sin remediación o falsos positivos                   |
| `MigrationValidatorAgent` | 14   | **0.57** | validación de migraciones SQL vs schema real                  |
| `IntegrationTestAgent`    | 16   | **0.63** | integración real necesita servicios levantados (dependencia)  |

**Capacidad faltante transversal**: `caller_error` ya clasifica fallos del
caller vs del agente (:8084 `is_caller_error`) — falta **reporte por agente**
de qué % de fails son caller vs agente, para distinguir "agente roto" de
"contrato mal usado". Hoy el accuracy mezcla ambos.

> ✅ **Implementado (2026-12-14)**: scope de observador en el event bus.
> `publish_agent_outcome` sella `payload.failure_kind`
> (`agent_error`/`caller_error`/`infra_error`/`unclassified`) y
> `AgentStats` acumula `failure_scopes` + expone
> `success_rate_attributable`/`capacity_pct_attributable`/`agent_faults`
> en `/capacity` y `/events`. Además se dejó de contar eventos que no
> son ejecuciones (`agent.failed` duplicaba `agent.completed`;
> `verification.rejected`/`handoff` contaminaban failures). Inspiración:
> `docs/QUANTUM_INSPIRATIONS_BYEBUT.md` §1 (hechos relacionales).

### B3. success_rate bajo-medio (50-80%)

| Agente                | exec             | sr    | Gap probable                                              |
| --------------------- | ---------------- | ----- | --------------------------------------------------------- |
| `CompilerFixAgent`    | 8                | 0.75  | fixes que no compilan después (falta verify loop A1)      |
| `WarningCleanerAgent` | 8                | 0.75  | timeouts en crates grandes (A5)                           |
| `UnitTestAgent`       | (ver PENDIENTES) | ~0.89 | timeouts suite completa (A5)                              |
| `WiringAuditAgent`    | n=2484           | ~0.81 | infra-errors (Express caído) cuentan como fail del agente |

**Capacidad faltante**: exclusión de `infra_error`/`caller_error` del accuracy
score (el dato ya viaja como `failure_kind` — falta que el agente lo use para
no autocastigarse ni autoelogiarse).

### B4. Agentes con pocas ejecuciones (<10) — cobertura no probada

`GapAnalyzerAgent`(2), `GroundTruthAgent`(6), `OutputTransformerAgent`(6),
`AutoDiscoveryAgent`(7), `PerformanceTestAgent`(7), `CompilerFixAgent`(8),
`WarningCleanerAgent`(8), `TestExecutionAgent`(9).

**Capacidad faltante**: benchmark/sonda periódica por agente (no solo smoke
probe sino task real representativo) → stats significativas.

---

## C. Capacidades por SIDECAR

| Sidecar                   | Puerto | Rol                                  | Gap detectado                                                                                                                                                                   |
| ------------------------- | ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar`            | :8080  | monolito L1 blockchain (~35K líneas) | timeout sistemático de UnitTest/WarningCleaner (suite >10min); canonical snapshot/delta sin consumidor pull-side (PENDIENTES)                                                   |
| `rust-autonomous-sidecar` | :8084  | orquestador 53 agentes               | sin loop verify→repair (A1); sin digestión de specs (A2); sin contract self-check (A3); maintenance probes parciales (A4)                                                       |
| `rust-prediction-sidecar` | :8087  | prediction engine + factcheck        | `mode:"llm"` research ya async (resuelto); embeddings gemini rotos por cuota → fallback nomic (PENDIENTES); dirty_graph nivel-2 cache sin consumidor (diseño listo, no wireado) |
| `rust-llm-sidecar`        | :8092  | LLM routing/billing                  | routing UCB1 ya wired; residual: medir si route-via-sidecar mejora hit-rate vs fallback                                                                                         |
| `rust-sidecar-core`       | :8091  | 5 Superpoderes + DRP + ESG           | DRP/ESG sin métricas de uso en ledger (candidatos a system capabilities)                                                                                                        |
| `rust-media-sidecar`      | :8083  | image/video gen                      | `media_data` bytes → `storage_url` real pendiente (PENDIENTES)                                                                                                                  |
| `rust-game-dev-sidecar`   | :8090  | casino/assets/plugins                | `/dashboard/casino` 503 honesto sin instrumentación de floor; feature buy slots sin endpoint (decisión producto)                                                                |
| `rust-dev-core-gateway`   | :4040  | gateway dev                          | upstreams documentados; sin capability gap detectado esta sesión                                                                                                                |
| `rust-ws-server`          | :8085  | websocket                            | sin gap detectado esta sesión                                                                                                                                                   |

**Capacidad transversal sidecars**: `pre-warm predictivo por patrones de uso`
(implementación fuente en `rust-autonomous-sidecar/src/power.rs`; pendiente
compilación, despliegue y medición de latencia), `DirtyGraph` consumer real (diseño propuesto:
invalidate `domain_metrics`/`ensemble_weights` en prediction-sidecar),
`canonical snapshot/delta` consumer pull-side (:8087).

---

## D. Capacidades de PRODUCTO (verticales) — de PENDIENTES.md

- IDE Fase 2: pestaña Código (Monaco + `/api/ide/file`), SSE live, pipeline builder.
- Policy engine enforce mode (hoy audit: log warn, no bloquea).
- ACP completo: `session/load`, `session/update`, MCP hosting, filesystem methods.
- BrowserAgent: sesión persistente entre prompts, parallel tabs, network interception.
- CLI `byebut` standalone binario + `pack install` remoto + `--json` output.
- Pack signing con AgentCredential real (hoy `unsigned`).
- Marketplace UI para packs.
- Storage/CDN para assets generados (media-sidecar).
- Casino floor instrumentation (`/dashboard/casino` 503 → funcional).
- `media_data` → `storage_url` real en image-generation.
- Migration `billing_ledger_rls` sin aplicar + `auth.role()` deprecado en ~15 migraciones.
- e2e specs payments/pricing fallando contra landing viva.
- Trial auto-charge (decisión producto pendiente).
- `predictions` dashboard con ≥5 sweeps de historia.

---

## Priorización sugerida (impacto × esfuerzo × evidencia)

| #   | Capacidad                             | Por qué primero                                             |
| --- | ------------------------------------- | ----------------------------------------------------------- |
| 1   | **A1 delegate-verify-loop**           | desbloquea TODA delegación futura; ya duele en producción   |
| 2   | **A2 spec digestion**                 | sin esto codegen sigue alucinando en specs reales           |
| 3   | **A5 test scoping**                   | UnitTest/WarningCleaner circuit-open = agentes inútiles hoy |
| 4   | **A4 smoke probes 53/53**             | 2 agentes fantasma + stats incompletas contaminan el ledger |
| 5   | **B2 caller-vs-agent failure report** | sin esto no se sabe qué agente está realmente roto          |
| 6   | **A3 contract self-check**            | previene la clase de bugs que acabamos de ver               |
| 7   | **A6 capability-loop real run**       | el sistema que estamos construyendo, operado por sí mismo   |
| 8   | B1-B4 coverage                        | stats significativas para ranking honesto del ledger        |

---

## Notas honestas

- Este catálogo es del 2026-12-04; las stats de agentes se mueven con cada ejecución.
- "success_rate" del contracts endpoint mezcla caller_error + agent_error + infra_error
  (clasificación `failure_kind` existe pero no está desagregada en el contrato).
- Varias capacidades de producto (D) son decisiones de negocio, no bugs técnicos.
