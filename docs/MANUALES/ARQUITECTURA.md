# Manual de Arquitectura — ByeBut

> **Qué es**: el mapa vivo del sistema. Solo doctrina + hechos generados.
> **Fuente de verdad**: disco > este manual > `docs/STATE.md` > memoria.
> **Secciones `GENERATED`**: las regenera `node scripts/docs/gen-facts.mjs --write-docs` — no editar a mano.
> **Invalidan este manual**: nuevo sidecar, nuevo agente con contrato, cambio de topología swarm/Nervio, nuevo vertical público.

## 1. Visión en un párrafo

Monorepo fullstack: Next.js (`landing-next`) + Express (`server`) + swarm de agentes Rust (`rust-autonomous-sidecar`, Orquestador) + sidecars especializados + médula Nervio (`byebut-sidecar-l1` :8080) que coordina escritura multi-agente + Oracle/predicción (`rust-llm-sidecar` :8092, `rust-prediction-sidecar` :8087). La doctrina de trabajo está en `AGENTS.md`; el estado volátil en `docs/STATE.md`.

## 2. Servicios y puertos

<!-- GENERATED:services -->
| Servicio pm2 | Puerto |
|---|---|
| `byebut-landing` | 3100 |
| `byebut-api` | 3102 |
| `byebut-prediction-sidecar` | — |
| `byebut-media-sidecar` | 8083 |
| `byebut-autonomous-sidecar` | — |
| `byebut-ws-server` | 8085 |
| `byebut-llm-sidecar` | 8092 |
| `byebut-sidecar-core` | 8091 |
| `byebut-game-dev-sidecar` | 8090 |
| `byebut-dev-gateway` | 4040 |
| `byebut-analytics-engine` | 8093 |
| `byebut-tech-lead` | 8094 |
| `byebut-superarita` | 8096 |
| `byebut-scribe` | 8790 |
| `byebut-agro-sensor-sim` | — |
| `improvement-auto-apply` | — |
| `debt-triage` | — |
| `duo-loop` | — |
| `debate-dispatch` | — |
| `debate-gen` | — |
| `swarm-digest` | — |
| `swarm-bench` | — |
| `cohesion-sweep` | — |
| `kaggle-token-refresh` | — |
| `knowledge-harvest` | — |
| `prediction-calibration` | — |
| `datosuruguay-warmer` | — |
| `capability-loop` | — |
| `byebut-improvement-loop` | — |
| `canonical-sync` | — |
| `canonical-rotate` | — |
| `byebut-etl-swarm` | — |
| `byebut-env-signals` | — |
| `byebut-deploy` | 4041 |
| `byebut-cloudflared` | — |
<!-- /GENERATED:services -->

**Slot activo del swarm**: el sidecar autónomo corre blue-green; el slot vivo se lee de `.local-runtime/subagent-active.json` (hoy `:9084`). Los missions y tasks van SIEMPRE contra el slot activo, nunca hardcodear el puerto. Auth: header `X-Sidecar-Key` o `?key=$SIDECAR_API_KEY` (está en `.env` raíz).

## 3. El swarm (agentes)

<!-- GENERATED:agents -->
**81 agentes con contrato** (fuente: `rust-autonomous-sidecar/src/agent_contracts.rs`):

`AccessibilityTestAgent`, `ArgosAgent`, `AssetDiscoveryAgent`, `AssetGeneratorAgent`, `AutoDiscoveryAgent`, `AutoRepairAgent`, `BrowserAgent`, `CasinoGameAgent`, `ChiefOfStaffAgent`, `ChronosAgent`, `CiDoctorAgent`, `CoachAgent`, `CodeAnalysisAgent`, `CodeGenerationAgent`, `CodeHealthAgent`, `CommandExecAgent`, `CompassAgent`, `CompilerFixAgent`, `ComplianceAgent`, `ContextAgent`, `ContextBrokerAgent`, `CreativityAgent`, `DataAnalystAgent`, `DebtTrackerAgent`, `DiffReviewAgent`, `DocFreshnessAgent`, `DocsVerifierAgent`, `DocumentationAgent`, `DuoSimAgent`, `E2ETestAgent`, `EnvMeshAgent`, `FusionDelegateAgent`, `GapAnalyzerAgent`, `GitAgent`, `GroundTruthAgent`, `GuardianBriefingAgent`, `ImprovementDiscoveryAgent`, `InsightsAgent`, `IntegrationTestAgent`, `InternalToolsAgent`, `MarketAgent`, `MathPrimitivesAgent`, `MigrationEngineerAgent`, `MigrationValidatorAgent`, `NexusAgent`, `ObservabilityAgent`, `OracleScribeAgent`, `OutputTransformerAgent`, `PanelRagAgent`, `PatchAgent`, `PatentForgeAgent`, `PerfOptimizerAgent`, `PerformanceTestAgent`, `PlanningAgent`, `PluginBuilderAgent`, `PrShepherdAgent`, `PredictionValidationAgent`, `PredictionsAgent`, `PsiqueAgent`, `ReleaseTesterAgent`, `RepoInspectorAgent`, `RepoProfilerAgent`, `RevenueValidatorAgent`, `SecurityAgent`, `SecurityTestAgent`, `SemanticReviewAgent`, `ServiceGuardianAgent`, `SignalAnalystAgent`, `SimScenarioAgent`, `SpecAgent`, `SwarmDigestAgent`, `TechnologyAgent`, `TestExecutionAgent`, `UnitTestAgent`, `UptimeSentryAgent`, `WarningCleanerAgent`, `WebSearchAgent`, `WiringAuditAgent`, `WorkflowAgent`, `WorkflowImporterAgent`, `WorkspaceWriterAgent`

Capacidad/health en vivo: `GET /api/v1/subagents/capacity` (sidecar activo — slot en `.local-runtime/subagent-active.json`).
<!-- /GENERATED:agents -->

Contratos por agente (I/O, límites, fallbacks): `docs/AGENT_CONTRACTS.md` + `docs/SUBAGENT_REGISTRY.md`. Fichas de rol en español: `docs/AGENT_ROLES.md`.

### Capas de control del swarm

- **Silicon binning** (`BYEBUT_BINNING_MODE`, hoy `enforce`): cada agente tiene grado por familia de tarea (A/B/C) según métricas reales. Un step que exige grado mayor que el de la celda del agente es rechazado (`SILICON REJECTED`).
- **Containment** (`rust-autonomous-sidecar/src/containment.rs`): halt global + suspensión por par `agente|task_type` tras racha de fallos (`BYEBUT_CONTAINMENT_FAIL_STREAK`, default 10 → suspend 1h). Reset: `POST /api/v1/subagents/containment/reset {by:"human",confirm:true}` — limpia streaks y pares suspendidos.
- **Circuit breaker + DLQ** (`subagents/middleware.rs`): N fallos finales consecutivos → `circuit_open` (cooldown 30s, half-open con probes). Fallos terminales van a `.agents/data/agent_dlq.jsonl`.
- **NERVIO gate**: todo write pasa por la médula (:8080). `write_intent` reserva paths; leases solapados entre missions paralelas se rechazan. Stale leases se liberan con evento `kind:"implement"` al mismo `task` id.

## 4. Rutas de producto

<!-- GENERATED:routes-dashboards -->
**47 rutas públicas de dashboard** (generado desde `landing-next/src/app/dashboard/` — no editar):

`/dashboard/ads`, `/dashboard/agro`, `/dashboard/api`, `/dashboard/billing`, `/dashboard/carbon`, `/dashboard/casino`, `/dashboard/content`, `/dashboard/data`, `/dashboard/devices`, `/dashboard/eco-timing`, `/dashboard/energy`, `/dashboard/enterprise`, `/dashboard/esg`, `/dashboard/esg-certificates`, `/dashboard/factcheck`, `/dashboard/family`, `/dashboard/fintech`, `/dashboard/government`, `/dashboard/healthcare`, `/dashboard/hospitality`, `/dashboard/ide`, `/dashboard/identity`, `/dashboard/legal`, `/dashboard/logistics`, `/dashboard/manufacturing`, `/dashboard/marketing`, `/dashboard/marketplace`, `/dashboard/nft`, `/dashboard/nonprofit`, `/dashboard/office`, `/dashboard/pricing-intelligence`, `/dashboard/real-estate`, `/dashboard/referrals`, `/dashboard/retail`, `/dashboard/revenue`, `/dashboard/sales`, `/dashboard/school`, `/dashboard/service`, `/dashboard/settings`, `/dashboard/social-guard`, `/dashboard/sports`, `/dashboard/swarm-trainer`, `/dashboard/tasacion`, `/dashboard/tv-fleet`, `/dashboard/video-studio`, `/dashboard/wallet`, `/dashboard/zkp`

**40 rutas internas de admin** (`/admin/internal/*`, gate `checkAdminAccess`):

`agent`, `agent-tasks`, `ai`, `app-generator`, `arita`, `asset-tracker`, `auto-discovery`, `automation`, `chat-hub`, `component-library`, `debt-technical`, `devices`, `full-stack`, `glyphs`, `growth`, `guardian`, `incidents`, `innovation`, `kyc`, `market-research`, `marketing`, `metrics`, `metrology`, `monitoring`, `oracle-flow`, `org-admin`, `packs`, `predictions`, `provenance`, `repairs`, `settings`, `subagent-executor`, `swarm-intelligence`, `swarm-trainer`, `system`, `technical-debt`, `topology-3d`, `ui-optimization`, `valuation`, `video-studio`

**Sub-rutas IDE**: `/ide/(raíz)`, `/ide/[landing-preview]`, `/ide/[preview]`, `/ide/[superarita]`
<!-- /GENERATED:routes-dashboards -->

Regla de exposición: lo que ve el usuario final vive en `/dashboard/*` y páginas públicas; herramientas del IDE y paneles de operación interna viven en `/admin/internal/*` (gate `checkAdminAccess`) o `/ide` (solo interno, nunca exponer al usuario final).

## 5. Missions (unidad de trabajo del swarm)

Archivos JSON en `.agents/missions/`, ejecutados con `POST /api/v1/subagents/mission/{name}`. Contrato completo de steps y parámetros: `docs/MANUALES/DESARROLLO.md` §Missions.

<!-- GENERATED:missions -->
**155 missions** en `.agents/missions/`:

`abisalis-feedback-loop`, `abisalis-forecast-bridge`, `agent-accuracy-failure-evidence`, `agent-accuracy-websearch-unittest`, `agent-blockers-map`, `agent-llm-probe`, `agentperf-infra-error-exclusion`, `agro-alerts-engine`, `agro-competitive-audit`, `agro-data-api`, `agro-ndvi-satellite`, `agro-rinde-model`, `agro-scouting`, `agro-verify-badge`, `agro-verify-badge-2`, `agro-wire-up`, `alloy-bot-phase1`, `antigravity-estrategia`, `api-contract-dup`, `attic-prune-plan`, `auditoria-fallos-total-2026-12-19`, `auth-ux-audit`, `avatar-chat-impl`, `avatar-forge-v3`, `avatar-live-v2`, `avatar-llm-brain`, `avatar-mint-v1`, `bench-f1-goal-payload`, `bench-product-f1`, `business-intelligence`, `calibration-contract-fix`, `capability-fabric-design`, `casino-3d-baccarat`, `casino-3d-roulette`, `casino-e2e`, `casino-host-3d`, `casino-host-3d-final`, `casino-ux-baseline`, `chat-pwa-hybrid`, `chronos-ui-3026-spec`, `cognitive-discovery-sweep`, `cohesion-audit`, `cohesion-remediate`, `cohesion-remediate-2`, `consult-capability-ideation`, `consult-code-efficiency`, `consult-tech-radar`, `dashboard-theming-spec-2026-12-19`, `db-schema-dup`, `deepseek-provider-8092`, `deepseek-provider-impl`, `docs-coherence-audit-2026-12-24`, `docs-manuales-audit`, `docs-rag-curation-2026-12-24`, `duo-calibration`, `duo-codebase-audit`, `duo-docs-freshness`, `duo-security-review`, `ecosystem-analysis`, `ecosystem-remediation`, `energy-backend-dims-and-eia-oracle`, `express-services-fusion`, `express-uncalled-routes-audit`, `familias-dashboard-connectivity`, `familias-demo-gate-map`, `familias-g0-g1-audit`, `familias-g0-g2`, `finish-line`, `fixes-ux-deuda-2026-12-19`, `fixes-ux-deuda-leftovers-2026-12-19`, `frontend-deadcode-sweep`, `frontend-inventory`, `frontend-organize`, `hand-concierge-v1`, `higiene-huerfanos`, `hooks-middleware-fusion`, `ideas-en-el-aire`, `innovation-candidates`, `innovation-next-options`, `innovation-simplification-scan`, `landing-buttons-auth-audit`, `landing-verticals-dup`, `llm-avatar-docs`, `llm-rewire-verify`, `llm-routing-doc`, `llm-routing-matrix`, `maturity-01-docs`, `maturity-02-security`, `maturity-03-tests`, `maturity-04-debt-arch`, `maturity-05-infra-ops`, `maturity-06-product-intel`, `memory-coverage-audit`, `metrics-veracity-deep`, `orphan-modules-design-review`, `orphan-modules-triage`, `orphan-queue-webhook-impl`, `orphan-wave2-design`, `orphan-wave3-common-fsm`, `output-postprocess-v1`, `output-postprocess-v1-tests`, `p1-p2-delegation`, `paywall-conversion-wiring`, `perf-blockers-analysis`, `piper-tts-fase1`, `platform-backlog-synthesis`, `platform-completion-sweep`, `platform-gap-sweep-2`, `prediction-metric-clamp-fix`, `prediction-resolution-diagnosis`, `predictor-agent-accuracy-analisis`, `radio-online-spike-2026-12-19`, `rag-v2-recon`, `release-check`, `repair-confirm-api-2026-12-19`, `repair-descendants-rerun`, `research-bt-ranking`, `research-free-llm-providers`, `research-resilience-analisis`, `roadmap-gaps-scan`, `security-surface-audit`, `self-heal-scan`, `self-wiring-agent-spec`, `server-hardening-analisis`, `simplification-fusion-audit`, `squareness-checks-deepdive`, `squareness-closure-plan`, `starving-domains-data`, `state-drift-audit`, `steering-docs-rebuild`, `strategy-smoke-decontamination`, `studio-hub-exhaustive-audit`, `swarm-self-audit`, `swarm-self-heal`, `swarm-telemetry-gap`, `tasacion-product-spec`, `task-attestation-fix1`, `task-recovery`, `task-recovery-fix1`, `task-web-attestation`, `unreachable-verify-wave4`, `valuation-unified`, `verify-docsverifier-gate`, `verify-mission-context`, `vertical-audit-swarm-2026-12-19`, `vertical-brain-wiring`, `vertical-forecast-coverage-audit`, `verticals-predictor-map`, `voice-design-sync`, `voice-packs-fase2`, `wiring-audit-agent-diag`, `wiring-gate-watch`, `wiring-huerfanos-analisis`, `wiring-rutas-triage-2026-12-19`, `wiringaudit-failure-deepdive`

Formato y contratos de steps: `docs/MANUALES/DESARROLLO.md` §Missions.
<!-- /GENERATED:missions -->

## 6. Conocimiento y aprendizaje

- `session_learnings.jsonl` — battery RAG canónica de lecciones de sesión (destilar con `.agents/skills/byebut-knowledge-distill/`).
- Oracle/predicción — `rust-llm-sidecar` :8092 genera contenido y predice; `rust-prediction-sidecar` :8087 learning por dominio.
- Compass/Escuadra — estado de salud del sistema (lo reporta `session:check`).
- `.harness/facts.json` — snapshot escrito por `npm run docs:gen`. `docs:verify` vuelve a recolectar hechos desde disco y compara el snapshot y los bloques generados. Los agentes recuperan documentos Markdown de `CANONICAL_DOCS`; el JSON no se inyecta directamente.

## 7. Trabajo multi-repo

`BYEBUT_WORKSPACE_ROOTS` registra roots hermanos (AbisaliS, orbita…); `parameters.workspace`/`workspace_root` en tasks/steps dirige el target. Allowlist estricta — fuera de ella cae al primario con warn. Detalle: `docs/SUBAGENT_REGISTRY.md` §Workspaces.
