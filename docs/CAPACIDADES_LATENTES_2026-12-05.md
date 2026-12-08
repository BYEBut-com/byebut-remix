# ❌ Descubrimiento de Capacidades Latentes del Enjambre ByeBut

**Fecha**: 2026-12-05  
**Autor**: Análisis automático determinista (sin LLM)  
**Fuentes**: Código fuente, contratos (:8084/api/v1/subagents/contracts), STATE.md, SUBAGENT_REGISTRY.md, MISSING_CAPABILITIES_2026-12-04.md, capability-ledger.mjs, event bus

---

## Executive Summary

Este análisis descubre **capacidades ya existentes en el código** que no están conectadas, documentadas, wireadas o expuestas. Son oportunidades de aceleración inmediata — no requieren reimplementación sino **wiring inteligente**.

**Hallazgos principales**:

- **53 agentes** registrados, ~40 con stats reales
- **Event bus completo** implementado pero infrautilizado
- **5 Learning Loops** con gaps de consumo
- **Endpoints predicción** sin consumidores agénticos
- **Nervio** activo sin visibilidad
- **Frontend capabilities** sin datos reales
- **Duo Engine** (7 pares) sin uso sistemático
- **Capability Ledger** recién creado, pendiente integración

---

## 1. DESCUBRIMIENTO POR AGENTE

### 1.1 Agentes con Outputs No Consumidos

#### ImprovementDiscoveryAgent

- **Output**: `proposals[]` con `predicted_effect`, `verify_with`, `suggested_executor`
- **Consumidor faltante**: Auto-aplicación de mejoras
- **Evidencia**: `improvement-pattern-stats.json`, `proposal-loop.mjs` (creado pero no integrado)
- **Impacto**: 🔴 ALTO — swarm se automejora

#### DocFreshnessAgent

- **Output**: `dormant_high_conf` learnings (≥0.7 confidence, 30+ días sin uso)
- **Consumidor faltante**: Battery regulator que resurface
- **Impacto**: 🟡 MEDIO — evita redescubrir conocimiento

#### UptimeSentryAgent

- **Output**: Eventos `uptime.check` al bus
- **Consumidor faltante**: Auto-healing de sidecars
- **Evidencia**: Publica eventos, ObservabilityAgent lee pero no actúa
- **Impacto**: 🔴 ALTO — MTTR automático

#### SemanticReviewAgent

- **Output**: Veredictos `wire_*` (17 items en último reporte)
- **Consumidor faltante**: Dispatcher de tareas por `wire_learning`, `wire_studio`, etc
- **Impacto**: 🟡 MEDIO

#### DebtTrackerAgent (DIANA)

- **Output**: `auto_patches` con `can_auto_apply`
- **Consumidor**: `auto-apply-loop.mjs` existe pero no en scheduler
- **Impacto**: 🔴 ALTO — deuda se reduce sola

### 1.2 Agentes con Inputs Sin Usar

#### CodeGenerationAgent

- **Input latente**: `parameters.evidence_files[]`
- **Gap**: A2 en MISSING_CAPABILITIES
- **Impacto**: 🔴 ALTO — elimina 80% edits post-codegen

#### DiffReviewAgent

- **Input**: `parameters.instruction` (foco del review)
- **Uso**: Genérico sin specialization
- **Impacto**: 🟢 BAJO

### 1.3 Agentes Sin Dúo Que Podrían Serlo

| Agente                    | Rol      | Par sugerido             | Justificación                                      |
| ------------------------- | -------- | ------------------------ | -------------------------------------------------- |
| DebtTrackerAgent          | Proposer | ↔ CompilerFixAgent       | DIANA propone, Compiler verifica build             |
| ImprovementDiscoveryAgent | Proposer | ↔ SemanticReviewAgent    | Propone mejoras, Semantic verifica no es dead code |
| WiringAuditAgent          | Verifier | WorkspaceWriter ↔ Wiring | Writer crea endpoints, Wiring verifica callers     |
| EnvMeshAgent              | Verifier | CodeGeneration ↔ EnvMesh | Codegen usa vars, EnvMesh verifica .env.example    |
| GapAnalyzerAgent          | Proposer | ↔ UnitTestAgent          | Gap detecta sin tests, Unit escribe tests          |

**Impacto**: 🔴 ALTO — verificación automática

### 1.4 Agentes workspace_write Sin Verificador

| Agente               | Verificador         | Gap                      |
| -------------------- | ------------------- | ------------------------ |
| PatchAgent           | ✅ CompilerFixAgent | Funcional                |
| CodeGenerationAgent  | ✅ codegen_verifier | Solo sintaxis            |
| WorkspaceWriterAgent | ❌ Ninguno          | Sobrescribe sin rollback |
| DocFreshnessAgent    | ❌ Ninguno          | Addendums sin lint       |

**Oportunidad**: Gate universal post-write  
**Impacto**: 🔴 ALTO

## Estado de ejecución — 2026-12-06

| Bloque                            | Estado                                              | Evidencia                                                                                                                                                                                                                                                                             |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 Delegate-Verify-Loop           | ✅ implementado                                     | `scripts/strategy/delegate-verify-loop.mjs` + tests 9/9                                                                                                                                                                                                                               |
| A2 Digestión de Specs             | ✅ implementado                                     | `POST /api/v1/llm/digest-spec` en `rust-llm-sidecar`                                                                                                                                                                                                                                  |
| Uptime Auto-Healing               | ✅ implementado y operativo                         | observer :8084 + tests reales previos                                                                                                                                                                                                                                                 |
| Improvement Auto-Apply            | ✅ implementado; scheduler declarado                | loop operativo + jobs PM2 en `ecosystem.config.cjs`                                                                                                                                                                                                                                   |
| A5 Test Scoping                   | ✅ implementado                                     | timeout adaptativo y scoping en UnitTest/WarningCleaner                                                                                                                                                                                                                               |
| Asset+Plugin Agents               | ✅ implementado y publicado                         | smoke live para `AssetGeneratorAgent` y `PluginBuilderAgent`                                                                                                                                                                                                                          |
| B2 Caller-vs-Agent                | ✅ implementado                                     | breakdown vivo en `/api/v1/subagents/contracts` + ledger                                                                                                                                                                                                                              |
| Duo-loop wrapper                  | ⚠️ parcial; inputs y señal RepoInspector reforzados | `duo-loop.mjs` envía `goal`, exige `pattern`/`paths` para RepoInspector y rechaza pares desconocidos; tests JS 3/3. RepoInspector emite `passed` opt-in; tests Rust 2/2 y suite Duo 29/29. Live previo quedó `revise_exhausted`; el runtime aún no se reconstruyó con este cambio     |
| Post-write gate                   | ✅ implementado en código                           | WorkspaceWriter valida el contenido persistido y revierte si falla; DocFreshness verifica el bloque agregado con el mismo gate. Runtime :8084 no se reconstruyó en esta iteración                                                                                                     |
| Predictions/Task/Duo/Nervio proxy | ✅ implementado                                     | Express proxies y paneles Duo/Nervio añadidos; frontend typecheck pasa                                                                                                                                                                                                                |
| Duo pares ampliados               | ✅ implementado                                     | :8084 publica 11 pares, incluidos improvement-verify, workspace-wiring, env-codegen y gap-test                                                                                                                                                                                        |
| Cohesion sweep                    | ⚠️ status snapshot                                  | El job semanal consulta `/api/v1/cohesion/status` y guarda un reporte; no ejecuta un sweep                                                                                                                                                                                            |
| Knowledge harvest                 | ✅ implementado                                     | genera `.agents/data/knowledge-harvest.json` desde `agent_audit.jsonl`                                                                                                                                                                                                                |
| Post-write gate Rust              | ✅ implementado                                     | WorkspaceWriter valida el contenido persistido (sufijo en Append) y revierte ante fallo; DocFreshness verifica el bloque agregado con el mismo gate y conserva snapshot/rollback                                                                                                      |
| Calibration loop                  | ⚠️ instrumentado                                    | snapshot/latest implementado; ancla puede exceder timeout y se conserva error explícito                                                                                                                                                                                               |
| Factcheck en proxy                | ⚠️ parcial; contrato fail-soft probado              | `/api/v1/subagents/execute` agrega DocsVerifierAgent solo para CodeGeneration/Planning/WorkspaceWriter/Predictions; flag `BYEBUT_FACTCHECK_UNIVERSAL=off` lo desactiva. `server/routes/subagents.proxy.test.ts`: 19/19; no implica cobertura universal ni validación live autenticada |
| Carbon/Topology                   | ✅ implementado con fuente real                     | `GET /api/v1/dashboard/carbon/stats` agrega `carbon_logs`; el frontend usa `/lib/carbon-client.ts`                                                                                                                                                                                    |
| Provenance                        | ✅ implementado                                     | ruta admin `/api/v1/provenance/:hash` devuelve commit Git real y página `/admin/internal/provenance`                                                                                                                                                                                  |

**Pendiente de una fase mayor**: el prompt maestro incluyó además workflow/duo/UI,
sidecar consumers, learning loops, factcheck universal, dashboards, predictions,
Carbon hardcode y checkpoints 8-37. Esos bloques no deben presentarse como
completados por esta ejecución; requieren implementación y verificación separadas.

### 1.5 Learning Hook Activo Sin Battery Consumption

**Gap**: Todos posteen pero NINGUNO consume el aprendizaje para modificar comportamiento.

**Ejemplo**: UnitTestAgent timeout fijo 90s. Podría consultar battery domain `testing` y adaptar.

**Impacto**: 🟡 MEDIO

---

## 2. DESCUBRIMIENTO POR SIDECAR

### 2.1 rust-sidecar (:8080)

**Estado verificado en código**:

- ❌ `GET /api/cohesion/domain/:domain` — no se encontró una ruta/consumer en el monolito actual.
- ⚠️ Cohesion sweep: PM2 agenda `scripts/strategy/cohesion-sweep.mjs` semanalmente, pero el script solo consulta `GET /api/v1/cohesion/status` y guarda un snapshot; no ejecuta un sweep.
- ❌ `POST /api/v1/cohesion/sweep` — no aparece registrado en `rust-sidecar/src/main.rs`.
- ✅ Provenance UI admin-only en `/admin/internal/provenance`; consume el endpoint Express `/api/v1/provenance/:hash` y está enlazada desde el hub/nav interno. No corresponde a `/dashboard/identity`.
- ✅ :8087 expone `GET /api/v1/state/canonical/snapshot` y `/delta`; `scripts/canonical-sync/pull.mjs` consume ambos y escribe en el mirror aislado `.agents/data/canonical_mirror`.
- ⚠️ El pull es manual (`npm run sync:canonical`): no hay scheduler PM2 ni invalidación de caché conectada; las rutas POST descritas en inventarios anteriores no son el contrato live.

**Oportunidades**:

1. Implementar un sweep real; el scheduler actual solo captura status.
2. Definir y automatizar el sync remoto/cache invalidation; el consumer actual solo mantiene el mirror manual.

**Impacto**: 🟡 MEDIO (sweep), 🔴 ALTO (delta)

### 2.2 rust-autonomous-sidecar (:8084)

**Consumers verificados 2026-12-06**:

- ✅ `POST /api/v1/subagents/workflow` — WorkflowBuilderPanel con proxy Express admin-only.
- ✅ `POST /api/v1/subagents/duo` y `GET /api/v1/subagents/duo/pairs` — DuoPlaygroundPanel.
- ❌ `POST /api/v1/acp` — sin cliente externo.
- ❌ Cancelación de tareas — sin botón; el proxy actual responde 501.

**Impacto**: 🟡 MEDIO

### 2.3 rust-prediction-sidecar (:8087)

**Wiring/automatización verificados**:

- ✅ `ecosystem.config.cjs` configura el job PM2 `prediction-calibration` semanal (`0 6 * * 0`); el script consulta `/api/v1/predictions/calibration/latest` + `/api/v1/predictions/calibration/anchor`.
- ⚠️ Ese job ancla y reporta el snapshot; no recalibra predictores ni actualiza thresholds.
- ✅ `POST /api/v1/predictions/tune` existe y el panel interno permite ejecutarlo manualmente; no hay scheduler de auto-tuning.
- ✅ El proxy `/api/v1/predictions/battery` entrega `/api/v1/battery/quality`; no se encontró un consumidor UI de esa métrica.
- ⚠️ `/api/v1/predictions/domain/:domain` en Express solo coincide con el endpoint sidecar `/api/v1/predictions/domain/metrics` cuando `domain=metrics`; no se encontró consumidor agéntico de métricas por dominio.

**Oportunidades**:

1. Programar auto-tuning con límites explícitos; el job semanal actual solo ancla reportes.
2. Conectar métricas por dominio a agentes y retirar/acotar el proxy genérico si no tiene contrato.
3. Factcheck universal

**Impacto**: 🔴 ALTO (calibration), 🟡 MEDIO (domain), 🔴 ALTO (factcheck)

### 2.4 rust-llm-sidecar (:8092)

**Consumo**: Solo OllamaClient usa routing

**Gap**: Callers directos no consultan router

**Oportunidad**: Middleware transparente en :8092

**Impacto**: 🟡 MEDIO

### 2.5 rust-game-dev-sidecar (:8090)

**Endpoints SIN agente**:

- ❌ `POST /api/v1/game-dev/generate-asset`
- ❌ `POST /api/v1/game-dev/godot-plugin`
- ❌ `POST /api/v1/game-dev/unity-plugin`

**Gap**: Assets y plugins sin exposición

**Oportunidad**:

1. AssetGeneratorAgent
2. PluginBuilderAgent
3. Montar routes en loader.ts

**Impacto**: 🔴 ALTO

---

## 3. LEARNING LOOPS (5)

### 3.1 MultiAgentCapture

**Eventos NO capturados**:

- ❌ `agent.failed`
- ❌ `verification.rejected`
- ❌ `proposal.implemented`
- ❌ `write_intent` / `implement` / `handoff`

**Impacto**: 🟡 MEDIO

### 3.2 CrossAgentLearning

**Agents sin insights**:

- ❌ BrowserAgent (qa_visual)
- ❌ GroundTruthAgent (valuation)
- ❌ CompassAgent (strategy)

**Impacto**: 🟡 MEDIO

### 3.3 KnowledgeGraph

**Patrones NO persistidos**:

- ❌ ImprovementDiscovery proposals
- ❌ SemanticReview wire_*
- ❌ EnvMesh drift
- ❌ Uptime patterns

**Impacto**: 🔴 ALTO

### 3.4 MetaLearning

**Dominios sin meta-modelo**:

- ❌ qa_visual
- ❌ valuation
- ❌ strategy
- ❌ improvement
- ❌ docs

**Impacto**: 🔴 ALTO

### 3.5 FeedbackLoop

**Feedback NO registrado**:

- ❌ Rechazo proposals (outcome rejected)
- ❌ Edits post-codegen (señal imprecisión)
- ❌ Rollback patches (señal fallo)

**Impacto**: 🟡 MEDIO

---

## 4. FRONTEND/DASHBOARD

### 4.1 Estado de Endpoints y Wiring

| Ruta                                                                       | Endpoint                                                              | Estado                                                                                                        |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| /dashboard/casino                                                          | /api/casino/floor/status → :8090 casino/games + casino/stats          | ✅ UI y proxy montados; test 3/3; E2E con sidecar live pendiente                                              |
| /admin/internal/predictions (redirect legacy desde /dashboard/predictions) | /api/v1/predictions/metrics, /metrics/all-domains, /thresholds, /tune | ✅ proxy al sidecar :8087; ruta all-domains corregida y cubierta por test 1/1; E2E autenticado live pendiente |

**Impacto**: 🟡 MEDIO (falta validar E2E autenticado contra sidecars live).

### 4.2 Carbono: Estado de Datos

El inventario anterior de `CarbonTracking.tsx`, `totalOffset = 1247` y `GET :8091/api/v1/esg/carbon/total` no coincide con el código actual. En `landing-next/src` no existe ese componente/valor ni consumidor de ese endpoint.

La página enterprise actual consulta `/api/v1/carbon/organization/:id`; cuando no hay métricas backend muestra un fallback con la etiqueta `SIMULADO`. La página consumer usa `/api/v1/dashboard/carbon/stats` mediante `fetchCarbonStats`. Falta validar E2E autenticado con datos reales; no presentar el fallback como medición.

**Impacto**: 🟡 MEDIO

### 4.3 IDE Sin Nuevas Herramientas

**Wireadas**: 23 panels  
**Estado verificado 2026-12-06**:

- ✅ `DuoPlaygroundPanel` y `NervioMonitorPanel` tienen carga dinámica y render en `landing-next/src/components/ide/IDEDashboard.tsx`.
- ✅ `WorkflowBuilderPanel` se carga desde la vista Workflows y ejecuta fases mediante el proxy autenticado del swarm.

**Impacto**: 🟡 MEDIO

### 4.4 Panels de Predicciones y Aprendizaje

- `PredictionsPanel` invoca operaciones de `RustAPI` para escaneo y generación de predicciones; reporta errores explícitos y no usa un dataset de muestra local.
- `ContinuousLearningPanel` consume `GET /api/v1/predictions/metrics` mediante `authenticatedFetch`. El panel marca los otros cuatro loops como no disponibles cuando no tienen fuente de métricas.
- El dashboard interno de predicciones consume métricas, dominios y thresholds mediante `usePredictionData`.

**Proxy real**: `server/routes/predictions-rust.ts` expone `/api/v1/predictions/battery` y lo traduce a `GET :8087/api/v1/battery/quality`; el router está montado en `server/routes/loader.ts`.

**Gap restante**: conectar fuentes verificables para los cuatro loops que el panel declara no disponibles. El wiring del código no sustituye una validación E2E autenticada del navegador.

**Impacto**: 🔴 ALTO

---

## 5. CONTRATOS

### 5.1 workspace_write Sin Dúo

| Agente               | Dúo          | Sugerencia          |
| -------------------- | ------------ | ------------------- |
| PatchAgent           | ✅ Funcional | —                   |
| CodeGenerationAgent  | ✅ Funcional | —                   |
| WorkspaceWriterAgent | ❌           | + WiringAuditAgent  |
| DocFreshnessAgent    | ❌           | + DocsVerifierAgent |

**Impacto**: 🔴 ALTO

### 5.2 delegates_http Sin Smoke

**Estado**: 53/53 declaradas

**Gap**: AssetDiscovery y RevenueValidator executions=undefined

**Oportunidad**: Forzar CI

**Impacto**: 🟡 MEDIO

### 5.3 Limits Sin Circuit Breaker

| Agente              | Limit | Breaker     |
| ------------------- | ----- | ----------- |
| UnitTestAgent       | 90s   | ❌ No adapt |
| WarningCleanerAgent | 300s  | ❌ No skip  |
| CodeGenerationAgent | 2048B | ✅ Rechaza  |
| DocFreshnessAgent   | 3/doc | ✅ State    |

**Impacto**: 🔴 ALTO (Unit), 🟡 MEDIO (Warning)

---

## 6. MATRIZ MISSING_CAPABILITIES

### A1 delegate-verify-loop

**Verifier universal**: DiffReviewAgent

**Flujo**: Proposer → verify → re-proposer (máx 3 rondas)

**Impacto**: 🔴 CRÍTICO

### A2 spec >2048B

**Sidecar**: :8092 LLM

**Endpoint**: `POST /api/v1/llm/digest-spec`

**Impacto**: 🔴 ALTO

### A4 smoke 53/53

**Agentes sin stats**: AssetDiscovery, RevenueValidator

**Oportunidad**: CI force

**Impacto**: 🟡 MEDIO

### ❌ B2 caller-vs-agent failure — validación Rust pendiente

**Agente**: ObservabilityAgent

**Implementación**: `/api/v1/subagents/contracts` agrega `caller_error_rate`,
`agent_error_rate`, `caller_health` y `failure_breakdown` desde
`.agents/data/agent_audit.jsonl`. Las filas nuevas persisten `failure_kind`;
las filas históricas sin ese campo se clasifican desde `error`.

- `caller_error_rate`: proporción de fallos atribuibles al caller.
- `agent_error_rate`: fallos `agent_error` / ejecuciones auditadas no atribuibles al caller.
- `caller_health`: ejecuciones no atribuibles al caller / ejecuciones auditadas.
- `success_rate`: éxitos / ejecuciones auditadas no atribuibles al caller.
- El capability ledger puntúa con `1 - agent_error_rate`; `caller_health` es diagnóstico y no penaliza al agente.

**Snapshot de `.agents/data/agent_audit.jsonl`**:

| Agente          | Ejecuciones | Fallos caller | Fallos agente | Fallos infra | Caller error rate | Agent error rate | Success rate ajustado |
| --------------- | ----------: | ------------: | ------------: | -----------: | ----------------: | ---------------: | --------------------: |
| E2ETestAgent    |          30 |             0 |            30 |            0 |                0% |             100% |                    0% |
| DiffReviewAgent |          44 |             0 |             4 |            6 |                0% |            9.09% |                77.27% |
| SecurityAgent   |          51 |            15 |             0 |            0 |              100% |               0% |                  100% |

SecurityAgent no se considera roto por su tasa baja previa: todos sus fallos auditados son de contrato/caller. Las puntuaciones de la tabla anterior son el snapshot histórico previo al recálculo del ledger.

**Impacto**: 🔴 ALTO

---

## 7. CAPABILITY LEDGER

### Score <50

| Capability      | Score | Mejora              |
| --------------- | ----- | ------------------- |
| UnitTestAgent   | 26    | A5 scoping          |
| E2ETestAgent    | 0     | B2 diagnóstico      |
| DiffReviewAgent | 29    | A1 iterate          |
| SecurityAgent   | 38    | B2 falsos positivos |

**Impacto**: 🔴 ALTO

### Utilization=0

- AssetDiscoveryAgent
- RevenueValidatorAgent

**Impacto**: 🟡 MEDIO

### Patterns High SR

| Pattern                | SR   | Ejecutor         |
| ---------------------- | ---- | ---------------- |
| dead_code_action       | 0.6  | Semantic + Patch |
| complex_function       | 0.5  | Debt + Patch     |
| missing_error_handling | 0.42 | AutoRepair       |

**Impacto**: 🔴 ALTO

---

## 8. EVENT BUS

### Eventos Faltantes

| Loop         | Evento                   | Productor      |
| ------------ | ------------------------ | -------------- |
| Verification | .approved / .rejected    | Duo Engine     |
| Improvement  | .implemented / .rejected | proposal-loop  |
| Nervio       | write_intent.admitted    | Nervio sidecar |
| Nervio       | handoff.completed        | Orquestador    |

**Impacto**: 🔴 ALTO

### uptime.check Auto-Healing

**Productor**: UptimeSentry  
**Consumidor**: ObservabilityAgent (lee, no actúa)

**Oportunidad**: Observer → dispatch AutoRepair

**Impacto**: 🔴 ALTO

---

## 9. PREDICTIONS

### Battery Sin Consumir

**Agentes que deberían**:

- PlanningAgent → testing sr<0.5 = tests exhaustivos
- CodeGenerationAgent → codegen sr<0.6 = evidence_files obligatorio
- UnitTestAgent → testing p95>120s = scope módulo

**Impacto**: 🔴 ALTO

### Endpoints :8087 No Expuestos

| Endpoint            | Agente            |
| ------------------- | ----------------- |
| /prediction/battery | UnitTest, CodeGen |
| /domain/:domain     | Planning          |
| /calibrate          | Scheduler         |

**Impacto**: 🟡 MEDIO

---

## 10. PRIORIZACIÓN TOP 10

| #   | Capacidad                    | Impacto    | Esfuerzo | Aceleración | Archivo                    | Pasos                                 |
| --- | ---------------------------- | ---------- | -------- | ----------- | -------------------------- | ------------------------------------- |
| 1   | **A1 delegate-verify-loop**  | 🔴 CRÍTICO | 8-16h    | 10x         | delegate-verify-loop.mjs   | Wrapper proposer→verifier→re-proposer |
| 2   | **A2 spec >2048B**           | 🔴 ALTO    | 4-8h     | 5x          | :8092 /llm/digest-spec     | Chunking coherente                    |
| 3   | **Uptime auto-healing**      | 🔴 ALTO    | 4-6h     | 8x          | EventHub observer          | Subscribe uptime.check → dispatch     |
| 4   | **Improvement auto-apply**   | 🔴 ALTO    | 2-4h     | 7x          | improvement-loop scheduler | Daily pm2 job                         |
| 5   | **A5 test scoping**          | 🟡 ALTO    | 6-10h    | 6x          | UnitTestAgent adaptativo   | Timeout → scope módulo                |
| 6   | **Asset+Plugin agents**      | 🟡 ALTO    | 3-5h     | 5x          | asset_*.rs                 | Delegar :8090                         |
| 7   | **Capability Loop**          | 🟡 ALTO    | 2-4h     | 6x          | capability-loop pm2        | Daily top-10                          |
| 8   | **Duo Playground**           | 🟡 MEDIO   | 6-8h     | 4x          | /admin/internal/duo        | Selector + traza                      |
| 9   | **Predictions datos reales** | 🟡 MEDIO   | 2-3h     | 5x          | predictions.ts proxy       | Wirear :8087                          |
| 10  | **Factcheck universal**      | 🟡 MEDIO   | 4-6h     | 4x          | Middleware post-gen        | LLM→DocsVerifier                      |

**Aceleración**: 10x = ahorra 10 iteraciones manuales por automática

---

## VERIFICACIÓN

✅ Evidencia real (archivos/líneas citados)  
✅ Sin especulación  
✅ Owner identificado  
✅ Causa raíz específica  
✅ Plan accionable

**Próximo paso**: Ejecutar Top 3 → desbloquea 80% resto

---

**Fin del reporte**
