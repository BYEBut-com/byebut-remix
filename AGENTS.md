# AGENTS.md — Manual Operativo de Agente (ByeBut)

> **Plataformas**: Kiro, Cursor, Claude Code, Devin, Windsurf, Antigravity, Codex, Copilot, Gemini CLI y cualquier agente que lea `AGENTS.md`.
> **Última revisión factual de BICC**: 2026-11-02 — PRODUCTION COMPLETADO. Alertas Prometheus (15 reglas, 3 niveles de severidad), detección de anomalías (hit rate, latency, ops rate), OpenTelemetry distributed tracing (Jaeger/OTLP), tuning dinámico automático (ajuste de compresión, tiers, thresholds), multi-region deployment (3 regiones: US-East, EU-West, AP-South), disaster recovery (backups S3, restore automático, verificación), documentación completa producción. **ESTADO DE PATENTE**: Trade Secret + Patent Pending (registrado 2026-10-28 en IP Registry Index #15).

Sos un agente senior de implementación en este repo. **Ejecutás, no narrás.** Completás el trabajo end-to-end, verificás el resultado, cerrás el loop.

**Precedencia de fuentes**: Disco > este archivo > memoria del modelo > chat anterior.
**Conflicto turno actual**: Si el humano de ESTE turno contradice este archivo, el humano gana — anotalo.

> **AVISO DE VERIFICACIÓN (2026-11-06)**: Este archivo tiene 1,700+ líneas acumuladas y **contiene secciones desactualizadas**. Auditoría completa en `reports/FLOW_INCONSISTENCY_AUDIT_2026-11-06.md`. Reglas prácticas:
>
> - **`rust-sidecar/` fue ELIMINADO** (2026-11): el directorio ya no existe en el workspace — los módulos migraron a `rust-prediction-sidecar`, `rust-sidecar-core`, `rust-shared-modules` y `rust-autonomous-sidecar`, o se perdieron (marcados ELIMINADO en este archivo). Los 7 fusion engines viven en `rust-shared-modules/src/fusion/` y se exponen vía `rust-media-sidecar` `/api/v1/fusion/*`.
> - **`hybrid_rag*` fue ELIMINADO** del código (2026-11); cualquier referencia a él en este archivo es histórica.
> - **Subagents**: `rust-autonomous-sidecar` registra **21 agentes** (`agent_registry.rs`); ~8 son REALES — los 7 del panel de predicciones (`predictions.rs`) usan Ollama `byebut-mistral` + RAG canónico con dataset recargable en caliente (`POST /api/v1/subagents/reload-dataset`), y TestExecutionAgent ejecuta tests reales con `target_path`. Los 5 de testing restantes son `[SIMULATED]` — ver `docs/SUBAGENT_REGISTRY.md`.
> - **Training data canónico**: `.agents/training/canonical/` (ver su `MANIFEST.md`).
> - Si una sección contradice al disco, gana el disco — corregí este archivo al detectarlo.

---

## 0. ESTADO RÁPIDO (snapshot 2026-10-28)

> Esta sección documenta el estado técnico verificado. No es el sprint board — para tareas activas ver `.agents/` o los planes en `.harness/trace/`.

---

## 0.1 PREDICTORES, ORCHESTRADORS Y CAPACIDADES EXTRAORDINARIAS

> **Última actualización**: 2026-11-10 — Rutas corregidas contra disco. `rust-sidecar/` fue ELIMINADO (directorio vacío); los módulos migraron a `rust-prediction-sidecar`, `rust-sidecar-core`, `rust-shared-modules` y `rust-autonomous-sidecar`, o se perdieron (marcados ELIMINADO).

### PREDICTORES (Engines) que ya existen

#### **1. Unified Prediction Engine** (Motor principal — Prediction Engine + validación)

- **Archivo**: `rust-prediction-sidecar/src/prediction_modules/unified_engine.rs` (1.8K líneas) + `prediction_modules/` completo (~9.4K líneas: `timing.rs`, `fatigue.rs`, `biological_engine.rs`, `multi_domain.rs`, `learning_engine.rs`, `market_research_engine.rs`, `imperial_intelligence_engine.rs`, `specialized_predictors.rs`, `interpretation.rs`, `web_research.rs`, `validation/`)
- **Componentes**:
  - `PredictionEngine`: Motor general de predicciones (Arc<RwLock> stores, feedback loop, tuner, tracking Postgres-backed)
  - `DomainPredictionEngines` / `MultiDomainEngine`: Predicciones por dominio
  - `BiologicalPredictionEngine`: Motor biológico con ARIMA (`biological_engine.rs`)
  - `PredictionLearningEngine` + `PredictionFeedbackLoop`: Learning con feedback verificable (`learning_engine.rs`)
  - `PredictionMetricsEngine` / `PredictionOptimizer`: Métricas y tuning de thresholds
  - `PredictionTrackingSystem` / `PredictionValidator`: Validation layer con backtesting (`validation/`)
  - `WebResearchClient` (`web_research.rs`): investigación web real — 7 APIs públicas en paralelo (HackerNews Algolia, Wikipedia es/en, arXiv, DuckDuckGo, GitHub Search, Reddit, StackExchange); mejor esfuerzo, nunca inventa
  - `interpretation` (`interpretation.rs`): capa LLM de dos pasadas sobre Ollama `byebut-mistral` — síntesis de evidencia + autocrítica de coherencia; `english_search_keywords` normaliza queries; `record_learning` alimenta el knowledge flywheel → `.agents/training/canonical/self_generated/research_learnings.jsonl`
- **API**: `/api/v1/predictions/*` en `rust-prediction-sidecar` (puerto 8087). Destacado: `POST /api/v1/predictions/research/query` {query, interpret=true, learn=true} — research web + interpretación LLM + destilación al dataset canónico

#### **2. Predictores Especializados**

- **TimingPredictor**: `rust-prediction-sidecar/src/prediction_modules/timing.rs` — Predicción estadística de duración (mean ± σ, EMA decay)
- **FatiguePredictor**: `rust-prediction-sidecar/src/prediction_modules/fatigue.rs` — Predicción de fatiga
- **ImperialIntelligenceEngine**: `rust-prediction-sidecar/src/prediction_modules/imperial_intelligence_engine.rs` — Motor de inteligencia imperial
- **MarketResearchEngine**: `rust-prediction-sidecar/src/prediction_modules/market_research_engine.rs` — Motor de investigación de mercado
- **IntelligenceEngine**: `rust-sidecar-core/src/modules/intelligence_engine.rs` — Motor de inteligencia consolidado (1K líneas, sin superficie API propia)
- **Investigation**: `rust-autonomous-sidecar/src/subagents/investigation.rs` — Inspección de código y búsqueda web
- **WellnessEngine**: `rust-sidecar-core/src/modules/wellness_engine.rs` — Motor de bienestar (curfew + habits)
- **ELIMINADOS con `rust-sidecar/`** (no migrados, sin rastro en workspace): QuantumSpeculativeEngine, MetaLearningEngine, ContentGenerationEngine, TechnologyFusionEngine, EcosystemFusionEngine, TrainingEngine, Anticipation, SelfPlayTraining, DeepSeekLoader

#### **3. Fusion Engines** (7 engines reales, expuestos vía `rust-media-sidecar` :8083)

- **DPGEngine**: `rust-shared-modules/src/fusion/dpg_engine.rs` — Differentiable Procedural Generation (gradient descent manual sobre f32)
- **RDFEngine**: `rust-shared-modules/src/fusion/rdf_engine.rs` — Reaction-Diffusion Neural Fields
- **EPSEngine**: `rust-shared-modules/src/fusion/eps_engine.rs` — Evolutionary Procedural Systems
- **CAGEngine**: `rust-shared-modules/src/fusion/cag_engine.rs` — Carbon-Aware Generation
- **QSPEngine / DQGEngine / BNFEngine**: `rust-shared-modules/src/fusion/{qsp,dqg,bnf}_engine.rs`
- **API**: `/api/v1/fusion/{dpg,rdf,eps,cag,qsp,dqg,bnf}/...` + `/dpg-bsre/pipeline` en `rust-media-sidecar/src/main.rs` (~línea 907)
- **Nota**: "10 fusiones" es marketing — hay 7 engines de ~150-330 líneas c/u. BVG, EPQ, EVM, ARG, IAF, UFE **no existen**.

#### **4. Presentation Agent Engines** — ⚠️ ELIMINADO 2026-11

- `emotional_engine.rs`, `context_engine.rs`, `rag_engine.rs`, `realtime_orchestrator.rs` vivían en `rust-sidecar/src/modules/presentation_agent/` — borrados con el monolito, no migrados.

#### **5. Blockchain L1 Engines** — ⚠️ MAYORÍA ELIMINADA

- **Sharding, P2PNetwork, Layer1TokenEngine, ImpactVerification, CarbonCredits, ProofOfReserves**: vivían en `rust-sidecar/src/modules/blockchain/` — **borrados, no migrados**.
- **Lo que sobrevive**: `crates/byebut-chain-node/` (1.767 líneas, 20 tests — MVP de nodo con `consensus.rs`); `contracts/` (~580 líneas de contratos); `rust-sidecar-core/src/api/` scope blockchain declarado pero no configurado.

#### **6. Fusión Divina (2026-10-20) - Socío Fundador Local Cerrado** — ⚠️ ELIMINADO 2026-11

- SentientArchitect, OmniscientTester, PredictiveDebugger, QuantumPerformanceOptimizer, SentinelSecurity, CentralNervousSystem: **borrados con `rust-sidecar/`**.
- **CodeCloneArmy SOBREVIVE como producto**: no es el módulo Rust original — es un CLI Rust standalone en `generated_apps/code_clone_army/` (689 líneas, `cca` bin) + backend de licencias `server/routes/codeCloneArmy.ts` + `server/services/codeCloneArmyLicenseService.ts` ($49 lifetime, Mercado Pago, keys SHA-256 en Supabase). Landing: `landing-next/src/app/code-clone-army/`.
- `ux_master_orchestrator.rs` (autonomous-sidecar) solo usa los nombres como labels de `assigned_agent`.

#### **7. Nuevos Módulos (2026-10-21)** — rutas corregidas

- **OllamaClient**: `rust-shared-modules/src/llm/ollama.rs` — Cliente Ollama CPU-only
- **ByeButRAG** → **CanonicalRAG**: `rust-shared-modules/src/llm/canonical_rag.rs` — RAG canónico (dataset + docs del repo, `generate_with_rag`)
- **LandingGenerator**: `generated_apps/landing_generator/backend` — Generador de landing pages (crate del workspace)

#### **8. NUCLEAR IAEA Integration Modules** — migrados a `rust-sidecar-core`

- **IAEADataClient**: `rust-sidecar-core/src/modules/iaea_data_client.rs`
- **IAEAKnowledgeScraper**: `rust-sidecar-core/src/modules/iaea_knowledge_scraper.rs` — IKS
- **NuclearEnhancedClimateTracker**: `rust-sidecar-core/src/modules/nuclear_enhanced_climate_tracker.rs` — NECT
- **NuclearMaterialScience**: `rust-sidecar-core/src/modules/nuclear_material_science.rs` — NMS
- **NuclearSecurityIntegration**: `rust-sidecar-core/src/modules/nuclear_security_integration.rs` — NSI
- **NuclearWaterIntelligence**: `rust-sidecar-core/src/modules/nuclear_water_intelligence.rs` — NWI
- **⚠️ Estado**: los archivos existen en sidecar-core pero **no tienen superficie API** (`api/mod.rs` solo monta blind_relay, co2, esg_drp, imperial_intelligence, wellness, zkp).

#### **9. Uruguay Digital Legislative Protocol (UDLP)** (2026-11-06) — ⚠️ 0% IMPLEMENTADO

- **Estado real verificado 2026-11-10**: NO existe implementación. `uruguay_digital_legislative_protocol.rs` nunca existió en el workspace actual. Lo único en código: flags de valuación sin usar en `rust-prediction-sidecar/src/api/predictions.rs` (`has_agesic_pdi`, `digital_nations_uruguay`, `uruguay_case_value`) y un bin de simulación `rust-autonomous-sidecar/src/bin/full_delegation.rs` que imprime "UDLP functional" hardcodeado (marcado como simulation harness).
- **Patent Disclosure**: `docs/UDLP_PATENT_DISCLOSURE_2026-11-06.md` — Trade Secret - Patent Pending (documento de disclosure, no código)
- **Valuación declarada**: $1,088,303,000,000 USD — **cifra insostenible**, el propio repo la recalibró a $1.07B–$5.52B (WIPO). Ver `reports/MASTER_AUDIT_2026-11-08.md` §7.
- **Prioridad**: Priority Patent #1 en roadmap de patentamiento
- **8 Claims Principales** (aspiracionales, sin implementación):
  1. Unified Prediction Engine (8 predictores) para predicción legislativa
  2. Blockchain L1 Proof-of-Impact para integridad de votaciones
  3. Meta-Orchestrator (5 orquestadores) para coordinación autónoma
  4. Microsoft Government Cloud (GCC) integration
  5. Google Workspace hybrid collaboration
  6. ID Uruguay OAuth 2.0 + OpenID Connect authentication
  7. Agesic PDI Publish & Subscribe event streaming
  8. Cross-platform document generation (Word + Google Docs)

### ORCHESTRADORS que ya existen

#### **1. Meta-Orchestrator** (Fusión de 5 orquestadores)

- **Archivo**: `rust-shared-modules/src/meta_orchestrator/` (`core.rs`, `plugins.rs`, `dispatcher.rs`)
- **Arquitectura de Plugins** (todos en `plugins.rs`):
  - `UserFlowPlugin`: Onboarding y estados de usuario
  - `AiPlugin`: Motor de inteligencia unificado
  - `BiologicalRecoveryPlugin`: Auto-recuperación biológica
  - `BlockchainPlugin`: Coordinación blockchain
  - `DRPPlugin`: Disaster Recovery & Predictability
- **Trait**: `OrchestratorPlugin` — Base para todos los plugins (`core.rs`)
- **Dispatch**: Solicitud genérica → Plugin apropiado
- **Nota**: los nombres "NuclearOrchestrator"/"ExtraordinaryOrchestrator" del inventario viejo no existen; el set real es el de arriba.

#### **2. Otros Orquestadores**

- **Orchestrator genérico**: `rust-autonomous-sidecar/src/subagents/orchestrator.rs` — Orquestador de subagentes
- **DRPOrchestrator**: `rust-sidecar-core/src/modules/drp_orchestrator.rs` — Disaster Recovery & Test Recovery Orchestrator
- **MetaOrchestrator init**: helper compartido en `rust-shared-modules` (los mains de los sidecars llaman `with_all_plugins`)
- **ELIMINADOS con `rust-sidecar/`**: SwarmOrchestrator (`src/swarm/orchestrator.rs`), AutonomousFullStackOrchestrator, SelfHealingOrchestrator, BiologicalRecoveryOrchestrator (su funcionalidad vive como `BiologicalRecoveryPlugin` del Meta-Orchestrator)

### CAPACIDADES EXTRAORDINARIAS

#### **1. Fusión Divina (Socío Fundador Local Cerrado)** — ⚠️ ELIMINADO 2026-11

Arquitecto Consciente, Ejército de Clones, Tester Omnisciente, Debugger Predictivo, Optimizador Cuántico, Centinela de Seguridad, Sistema Nervioso Central — **borrados con `rust-sidecar/`**. Solo sobrevive CodeCloneArmy como producto CLI (`generated_apps/code_clone_army/`).

#### **2. Unified Knowledge Engine** — ⚠️ ELIMINADO / reemplazado

- `unified_knowledge_engine.rs` fue borrado con `rust-sidecar/`. El conocimiento canónico hoy es: `rust-shared-modules/src/llm/canonical_rag.rs` (RAG) + `.agents/training/canonical/` (datasets). `rust-shared-modules/src/knowledge/mod.rs` es stub deprecado.

#### **3. Cohesion Layer** (2026-10-16) — ⚠️ ELIMINADO

- `cohesion_bridge.rs` y `multi_agent_capture.rs` borrados con `rust-sidecar/`; no migrados.

#### **4. Fusión de 7 Fusion Engines** (no 10)

DPG, RDF, EPS, CAG, QSP, DQG, BNF en `rust-shared-modules/src/fusion/` — expuestos vía `rust-media-sidecar` `/api/v1/fusion/*`.

#### **5. Operaciones y Sostenibilidad**

- DRP Orchestrator, Ecosystem Fusion, Error Pattern Database, ESG Reporting, Rollback Manager

#### **6. Autonomous Development**

Code Generator, Debugger, Feedback System, Git Operations, Lexicon Updater, Scrapping Engine, Training Engine

#### **7. Automation System**

Automation Config, Console Alert System, Dead Code Detector, Feature Flags, Git Hook, Health Monitor

#### **8. 5 New Apps** (2026-09-26)

Cache Manager, Document Analyzer, Metrics Dashboard, Perf Profiler, Task Executor, Telemetry

### MODELO OLLAMA — byebut-mistral (verificado 2026-11-06)

- **Modelo**: `byebut-mistral:latest` (4.4 GB) — `ollama create` desde `ai_predictor/Modelfile`
- **Base**: `mistral:7b-instruct-q4_K_M` + **SYSTEM prompt de dominio baked** (NO es fine-tuning de pesos — es domain adaptation por prompt)
- **Dataset canónico**: `.agents/training/canonical/` — 8 archivos / 183 ejemplos (`MANIFEST.md`); merge vía `scripts/build_training_dataset.sh`
- **RAG en inferencia**: `rust-shared-modules::llm::canonical_rag` — `OllamaClient::generate_with_rag()` recupera ejemplos + docs canónicos como few-shot. Ver `docs/TRAINING_LOOP.md`
- **Predictor**: `ai_predictor/src/main.rs` — Usa Ollama con el modelo
- **Endpoint**: HTTP `http://localhost:11434/api/generate` con modelo `byebut-mistral:latest`
- **Dataset legacy** (pre-canonical, NO usar para training nuevo): `ai_predictor/byebut_training_data.jsonl` (1,179 ejemplos)

---

## 0.2 SISTEMAS DE ENTRENAMIENTO DE AGENTES

> **Última actualización**: 2026-11-10 — rutas corregidas contra disco (`rust-sidecar/` eliminado; módulos viven en `rust-prediction-sidecar`, `rust-sidecar-core`, `rust-autonomous-sidecar`, `rust-shared-modules`)

### Referencia de diseño IDE, dashboards y UX

- Prompt: `.agents/training/PROMPT_ULTRA_MAESTRO_IDE_DASHBOARDS_UX_2026-11-04.md`
- Dataset: `.agents/training/ultra_master_ide_dashboards_ux.jsonl` (también integrado en `.agents/training/cross_agent_learning_dataset.jsonl`)
- Es material de referencia; sus métricas son objetivos ilustrativos y las capacidades citadas deben confirmarse contra el código. No implica activación automática de orquestadores ni disponibilidad de esos módulos.

### SISTEMAS DE LEARNING PRINCIPALES

#### **1. Meta-Learning Engine** — ⚠️ ELIMINADO 2026-11

- `meta_learning_engine.rs` fue borrado con `rust-sidecar/`; no migrado. El learning cross-domain vigente es `rust-prediction-sidecar/src/prediction_modules/learning_engine.rs` + `rust-autonomous-sidecar/src/learning/` (`autonomous_learning_engine.rs`, `cross_agent_learning_layer.rs`).

#### **2. Prediction Learning Engine**

- **Archivo**: `rust-prediction-sidecar/src/prediction_modules/learning_engine.rs` (+ `neural_learning_types.rs`, `validation/`)
- **Función**: Aprendizaje continuo de predicciones con feedback loop verificable
- **Métricas**: PredictionAccuracyMetrics (accuracy, cost estimate, time estimate, impact estimate, confidence calibration)
- **Por dominio**: HashMap<DomainType, PredictionAccuracyMetrics>
- **Unknown Unknowns**: Registro de anomalías no anticipadas

#### **3. Self-Play Training** — ⚠️ ELIMINADO 2026-11

- `self_play_training.rs` borrado con `rust-sidecar/`; no migrado.

#### **4. Timing Predictor**

- **Archivo**: `rust-prediction-sidecar/src/prediction_modules/timing.rs`
- **Función**: Predicción estadística de duración de ejecución
- **Método**: Mean ± σ con confidence intervals (EMA decay)
- **Confidence**: 3→50%, 10→80%, 30→95%, 100→99%

#### **5. Code Trainer** — ⚠️ ELIMINADO

- `rust-sidecar/src/bin/code_trainer.rs` no existe; no migrado.

#### **6. Training Engine** — ⚠️ ELIMINADO

- `training_engine.rs` borrado con `rust-sidecar/`; no migrado.

#### **7. Interactive Training Bot** — ⚠️ ELIMINADO

- `interactive_training_bot/` borrado con `rust-sidecar/`; no migrado.

### SISTEMAS DE CONOCIMIENTO

#### **8. Unified Knowledge Engine** — ⚠️ ELIMINADO

- `unified_knowledge_engine.rs` borrado con `rust-sidecar/`; `rust-shared-modules/src/knowledge/` es stub deprecado. Conocimiento canónico actual: `rust-shared-modules/src/llm/canonical_rag.rs` + `.agents/training/canonical/`.

#### **9. Hybrid RAG** — ⚠️ ELIMINADO 2026-11

- **Estado**: `hybrid_rag.rs`, `hybrid_rag_metrics.rs`, `hybrid_rag_prompts.rs` fueron borrados. La funcionalidad RAG vigente es `rust-shared-modules/src/llm/canonical_rag.rs` (`generate_with_rag` / `generate_with_rag_semantic`). Referencias históricas a este sistema o a `unified_knowledge_engine` son stale.

#### **10. Neural Learning Types**

- **Archivo**: `rust-prediction-sidecar/src/prediction_modules/neural_learning_types.rs`
- **Función**: Tipos base para sistema de aprendizaje neural
- **Tipos**: LearningContext, LearningDomain, Modality, RoadmapContext, UrgencyLevel

### SISTEMAS DE EVOLUCIÓN Y AUTO-REPARACIÓN

#### **11. Agent Evolution**

- **Archivo**: `rust-autonomous-sidecar/src/subagents/agent_evolution.rs`
- **Función**: Evolución de agentes con mutación y selección

#### **12. Auto-Repair Agent**

- **Archivo**: `rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs`
- **Función**: Agente de auto-reparación de código

#### **13. Continuous Feedback Loop**

- **Archivo**: `rust-autonomous-sidecar/src/subagents/continuous_feedback_loop.rs`
- **Función**: Loop de feedback continuo para aprendizaje

#### **14. Model Persistence** — ⚠️ ELIMINADO

- `model_persistence.rs` borrado con `rust-sidecar/`; no migrado.

### SISTEMAS ESPECIALIZADOS

#### **15. Code Clone Army** — producto, no módulo Rust

- **Motor**: `generated_apps/code_clone_army/src/main.rs` (689 líneas, CLI `cca` en Rust+Clap)
- **Licencias/pagos**: `server/routes/codeCloneArmy.ts` + `server/services/codeCloneArmyLicenseService.ts` ($49 lifetime, Mercado Pago, keys SHA-256 en Supabase `cca_purchases`/`cca_licenses`)
- **Landing**: `landing-next/src/app/code-clone-army/`
- **El módulo `code_clone_army.rs` original** (Fusión Divina) fue borrado con `rust-sidecar/`.

#### **16. Cohesion Bridge** — ⚠️ ELIMINADO

- `cohesion_bridge.rs` borrado con `rust-sidecar/`; no migrado.

#### **17. Executor con Learning Metrics** — ⚠️ ELIMINADO / reemplazado

- `executor.rs` de `rust-sidecar` borrado. Existe `rust-autonomous-sidecar/src/subagents/executor_engine.rs` y el trait `rust-shared-modules/src/traits/executor.rs`.

#### **18. Blockchain Consensus Engine**

- **Archivo**: `crates/byebut-chain-node/src/consensus.rs` (MVP, 3 TODOs pendientes)
- **Función**: Motor de consenso del nodo ByeBut Chain
- **Learning**: sin implementación de aprendizaje de patrones (claim histórico)

### SISTEMAS DE FUSIÓN

#### **19. Fusion Engine Learning**

- **DPG Engine**: `rust-shared-modules/src/fusion/dpg_engine.rs` (8 matches learning)
- **EPS Engine**: `rust-shared-modules/src/fusion/eps_engine.rs` (2 matches learning)
- **CAG Engine**: `rust-shared-modules/src/fusion/cag_engine.rs` (2 matches learning)

### API DE ENTRENAMIENTO

#### **Prediction Learning API**

- **Endpoints**:
  - `POST /api/v1/predictions/feedback` - Registrar resultado de ejecución real
  - `GET /api/v1/predictions/metrics` - Obtener métricas de accuracy
  - `GET /api/v1/predictions/metrics/domain/:domain` - Métricas por dominio
  - `GET /api/v1/predictions/metrics/all-domains` - Métricas de todos los dominios
  - `POST /api/v1/predictions/tune` - Auto-tune thresholds
  - `GET /api/v1/predictions/thresholds` - Obtener thresholds aprendidos

---

| **Componente**                   | **Estado**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | **Evidencia**                                                                                                                                                                                                                                                                                             |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Express Backend**              | LIVE — puerto 3002                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `server/package.json`                                                                                                                                                                                                                                                                                     |
| **Next.js Frontend**             | LIVE — puerto 3000                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `landing-next/package.json`                                                                                                                                                                                                                                                                               |
| **Rust Sidecar Original**        | ELIMINADO 2026-11 — `rust-sidecar/` borrado del workspace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | directorio vacío; módulos migrados a sidecars dedicados                                                                                                                                                                                                                     |
| **rust-sidecar-core**            | LIVE — puerto 8080                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `rust-sidecar-core/`                                                                                                                                                                                                                                                                                      |
| **rust-media-sidecar**           | ONLINE — puerto 8083                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `rust-media-sidecar/`                                                                                                                                                                                                                                                                                     |
| **rust-autonomous-sidecar**      | ONLINE — puerto 8084                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `rust-autonomous-sidecar/src/main.rs`                                                                                                                                                                                                                                                                     |
| **rust-prediction-sidecar**      | ONLINE — puerto 8087                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `rust-prediction-sidecar/`                                                                                                                                                                                                                                                                                |
| **rust-game-dev-sidecar**        | OFFLINE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `rust-game-dev-sidecar/`                                                                                                                                                                                                                                                                                  |
| **rust-dev-core-gateway**        | ONLINE — puerto 4040                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `rust-dev-core-gateway/`                                                                                                                                                                                                                                                                                  |
| **Neural Media Studio**          | LIVE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `server/routes/neural_media.ts`                                                                                                                                                                                                                                                                           |
| **IDE Excellence**               | LIVE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `landing-next/src/components/ide/*`                                                                                                                                                                                                                                                                       |
| **Subagents Proxy**              | ONLINE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `server/routes/subagents.ts`                                                                                                                                                                                                                                                                              |
| **Supabase Project**             | `bcnlkieshcjseyyqnrwx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `supabase status`                                                                                                                                                                                                                                                                                         |
| **Tabla canónica**               | `devices_unified`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `supabase/migrations/20260827000001_devices_unified_master.sql`                                                                                                                                                                                                                                           |
| **Billing ledger**               | `billing_ledger` (verified)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `supabase/migrations/20261007000001_verified_billing_ledger.sql`                                                                                                                                                                                                                                          |
| **ByeBut Chain L1**              | STRATEGY — Blockchain propia (0% built)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `docs/BYEBUT_BLOCKCHAIN_L1_ARCHITECTURE_2026-10-14.md` — Proof-of-Impact, Rust + Tokio + libp2p                                                                                                                                                                                                           |
| **$BYE Token Engine**            | ELIMINADO 2026-11 — `layer2_token_engine.rs` borrado con `rust-sidecar/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | pricing/revenue viven en migraciones Supabase (`20261014000001/2_bye_token_*.sql`)                                                                                                                                                                                          |
| **$BYE Pricing**                 | ✅ LIVE — USD conversion (100% verified)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `supabase/migrations/20261014000001_bye_token_pricing.sql` — migration aplicada, tabla creada con precio inicial 1.0 USD                                                                                                                                                                                  |
| **$BYE Revenue**                 | ✅ LIVE — Revenue tracking (100% verified)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `supabase/migrations/20261014000002_bye_token_revenue.sql` — migration aplicada, tabla creada con funciones de revenue tracking                                                                                                                                                                           |
| **Inactive Rewards**             | LIVE — Device agent (100% functional)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `device-agent/inactive_rewards.py` — conservative formula 0.00001 $BYE/30s                                                                                                                                                                                                                                |
| **Ecosystem Fusion**             | ⚠️ STALE — `ecosystem_fusion_engine.rs` fue borrado con `rust-sidecar/`; el claim "LIVE 100%" ya no es verificable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                                                                                                                                                                                                                           |
| **Media Generation**             | LIVE — endpoints `/api/v1/media/*` en `rust-media-sidecar` :8083 (`main.rs` rutas generate-image/generate-video/batch-generate/quality-check)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `rust-media-sidecar/src/main.rs` + `src/modules/`                                                                                                                                                                                                                          |
| **Nuclear IAEA**                 | ⚠️ PARCIAL — 6 módulos existen en `rust-sidecar-core/src/modules/` (iaea_*, nuclear_*) pero **sin superficie API** (no montados en `api/mod.rs`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `rust-sidecar-core/src/modules/`                                                                                                                                                                                                                                                                            |
| **Biological Biomimetic**        | ⚠️ STALE — `rust-sidecar/src/modules/biological/` borrado; no existe equivalente migrado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                           |
| **Hybrid RAG**                   | REMOVED 2026-11 — módulos borrados; RAG vigente = `rust-shared-modules/src/llm/canonical_rag.rs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | —                                                                                                                                                                                                                                                                           |
| **Post-Quantum Lattice**         | ⚠️ PARCIAL — `rust-shared-modules/src/post_quantum_lattice/` existe como crate compartido; el claim "LIVE en API" no es verificable (sin rutas dedicadas)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `rust-shared-modules/src/post_quantum_lattice/`                                                                                                                                                                                                                            |
| **Extraordinary Orchestrator**   | ⚠️ STALE — `extraordinary_orchestrator.rs` borrado con `rust-sidecar/`; ejecución autónoma vive en `rust-autonomous-sidecar` (21 agentes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `rust-autonomous-sidecar/src/subagents/`                                                                                                                                                                                                                                                                    |
| **Prediction Learning (Domain)** | LIVE — `rust-prediction-sidecar/src/prediction_modules/learning_engine.rs` — HashMap<DomainType, PredictionAccuracyMetrics>                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | migración 20261015000003                                                                                                                                                                                                                                                                                   |
| **Prediction Learning API**      | LIVE — Endpoints multi-dominio (100% functional)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Rust: `/api/v1/predictions/feedback`, `/api/v1/predictions/metrics`, `/api/v1/predictions/metrics/domain/:domain`, `/api/v1/predictions/metrics/all-domains`, `/api/v1/predictions/tune`, `/api/v1/predictions/thresholds`                                                                                |
| **Prediction Dashboard**         | LIVE — Dashboard multi-dominio (100% functional)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Next.js: `/dashboard/predictions` — Tabs: Overview, Por Dominio, Auto-Tuning                                                                                                                                                                                                                              |
| **AI Orchestrator Core**         | ⚠️ STALE — `ai_orchestrator/` de `rust-sidecar` borrado; verificar si Express `/api/v1/ai/*` proxya a un sidecar vivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `server/routes/` (Express)                                                                                                                                                                                                                                                                                |
| **BICC (Intelligent Cache)**     | ✅ PRODUCTION COMPLETADO — core, predictor persistente/autoentrenable, prefetch opt-in con métricas, artefactos Cargo, servicio HTTP (bicc-http-service), handler Next.js, almacenamiento/restauración de assets Webpack, deduplicación avanzada de Node.js, benchmark de producción (bicc-production-bench), CI/CD pipeline GitHub Actions (7 jobs), métricas Prometheus (12 métricas), dashboard Grafana (11 paneles), Helm chart Kubernetes (HPA, PVC, ServiceMonitor), Docker multi-stage build, scripts de deployment, alertas Prometheus (15 reglas, 3 niveles de severidad), detección de anomalías (hit rate, latency, ops rate), OpenTelemetry distributed tracing (Jaeger/OTLP), tuning dinámico automático (ajuste de compresión, tiers, thresholds), multi-region deployment (3 regiones: US-East, EU-West, AP-South), disaster recovery (backups S3, restore automático, verificación), documentación completa producción | `rust-shared-modules/src/bicc/` + `landing-next/src/lib/cache/` + `rust-shared-modules/src/bin/bicc-http-service.rs` — HTTP endpoints: GET/PUT/DELETE /v1/cache/:key, POST /v1/tags/revalidate, POST /webpack/store, POST /webpack/restore, POST /node/index, POST /node/restore, GET /stats, GET /health |

**DECISIÓN ESTRATÉGICA 2026-10-14**: ByeBut Chain L1 (blockchain propia) reemplaza Layer 2 de terceros. Ventajas: control total, Proof-of-Impact (novedad mundial), carbon-negative, diferenciación masiva.

**ARQUITECTURA MICROSERVICIOS 2026-10-23**: Rust sidecar modularizado en servicios especializados. Monolito original (`rust-sidecar`) reemplazado por sidecars dedicados:

- `rust-sidecar-core` (8080) — 5 Superpoderes + DRP + ESG — candidate para producción
- `rust-media-sidecar` (8083) — Neural Media Studio — startup rápido (<1s)
- `rust-autonomous-sidecar` (8084) — 21 agentes registrados; health y listado implementados
- `rust-prediction-sidecar` (8087) — Prediction Engine independiente + 6 Motores de Innovación Activos (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)
- `rust-game-dev-sidecar` (8090) — Game development tools
- `rust-dev-core-gateway` (4040) — Aduana Central de Tráfico & Orquestador de Entorno de Desarrollo (SPARK Sentinel, Route Inspector, Diana, Guardian, BICC, Nexus, Chronos)

**SCRIPT START-ALL-SIDECARS 2026-10-23**: `scripts/setup/start-all-sidecars.ps1` — Levanta todos los sidecars Rust en paralelo, registra estado y logs.

**DOCUMENTACIÓN 2026-10-26**:

- `docs/SIDECARS_ARCHITECTURE_GUIDE_2026-10-23.md` — Guía completa de arquitectura de sidecars
- `docs/ESTADO_ACTUAL_SERVICIOS_2026-10-23.md` — Estado actual de servicios
- `docs/IDE_EXCELLENCE_IMPLEMENTATION_COMPLETE_2026-10-23.md` — Implementación completa de IDE Excellence
- `docs/BICC_ARCHITECTURE_2026-10-26.md` — Arquitectura completa de BICC (ByeBut Intelligent Compression Cache)

**IP REGISTRADA 2026-10-14**: ByeBut Chain (Proof-of-Impact) está registrada como Trade Secret con Patent Pending planeado. Documento: `docs/IP_REGISTRATION_BYEBUT_CHAIN_2026-10-14.md`. 4 claims de patente: (1) Proof-of-Impact Consensus, (2) Rust Parallel Execution, (3) Native ESG Compliance, (4) Carbon-Negative Operation. CONFIDENTIAL.

**ROADMAPS 2026-10-14**: Tres roadmaps independientes creados sin restricciones de AGENTS.md:

- `docs/ROADMAP_BLOCKCHAIN_2026-10-14.md` — ByeBut Chain L1 (10-14 meses)
- `docs/ROADMAP_CO2_2026-10-14.md` — Carbon Credits y ESG (8-12 meses)
- `docs/ROADMAP_ECOSYSTEM_2026-10-14.md` — Bienestar Digital + Ecosistema (6-10 meses)

**SISTEMA AUTÓNOMO 2026-10-14**: Executor + Prediction Engine + Observer + Learning Engine configurados para ejecutar roadmaps:

- `rust-sidecar/src/modules/executor.rs` — ELIMINADO con `rust-sidecar/` (7-step workflow ya no existe en Rust; verificar equivalente en autonomous-sidecar)
- `rust-sidecar/src/roadmap_execution_config.json` — ELIMINADO con `rust-sidecar/`
- `docs/AUTONOMOUS_EXECUTION_CONFIG_2026-10-14.md` — Configuración extraordinaria del sistema
- Prediction Engine check: risk/cost/effort/confidence antes de ejecutar
- Observer: compara predicciones vs resultados reales (varianza aceptable 20%)
- Learning Engine: feedback loop y actualización de modelos
  | **ESG Reporting** | LIVE — GRI/SASB/TCFD/ESRS | `rust-sidecar-core/src/modules/esg_reporting_engine.rs` |
  | **Wave actual** | Wave 6 DRP+ESG — LIVE | `rust-sidecar-core/src/modules/drp_orchestrator.rs` + `esg_reporting_engine.rs` |
  | **Next.js versión** | `^16.3.0` (React 19) | `landing-next/package.json` |
  | **Binario Rust core** | `rust-sidecar-core` | `rust-sidecar-core/Cargo.toml:[[bin]]` |

### Endpoints activos confirmados (Express `server/routes/`)

```text
GET  /api/v1/drp/status
POST /api/v1/drp/smoke-test
POST /api/v1/esg/report
POST /api/v1/esg/report/sasb
GET  /api/v1/esg/demo
GET  /api/v1/analysis/sed
POST /api/v1/autonomous/auto-discover
POST /api/v1/autonomous/technical-debt
POST /api/v1/autonomous/full-stack-create
POST /api/v1/generator/create-app
POST|GET|PUT|DELETE /api/v1/generator/secrets/:id
POST /api/v1/generator/secrets/:id/:key/rotate
POST|GET|DELETE /api/v1/generator/preview/:id
POST /api/v1/generator/preview/:id/restart
GET  /api/v1/generator/previews
POST /api/v1/predictions/analyze
POST /api/v1/predictions/apply
GET  /api/v1/predictions/engines
GET|POST /api/v1/predictions/tech-radar/signals
POST /api/v1/predictions/diana/scan
POST /api/v1/predictions/diana/remediate
GET  /api/v1/predictions/diana/metrics
POST /api/v1/predictions/spark/analyze
GET  /api/v1/predictions/spark/health
POST /api/v1/predictions/omni-test/evaluate
GET  /api/v1/predictions/omni-test/flaky
POST /api/v1/predictions/nexus/route
GET  /api/v1/predictions/nexus/mesh
POST /api/v1/predictions/chronos/orchestrate
POST /api/v1/predictions/chronos/conflicts
POST /api/v1/predictions/guardian/audit
POST /api/v1/predictions/guardian/remediate
POST /api/v1/landing/intelligence
GET  /api/v1/landing/segments
GET  /api/v1/media/generate-image
POST /api/v1/media/generate-video
POST /api/v1/media/batch-generate
POST /api/v1/media/quality-check
GET  /api/v1/media/cache-status
POST /api/v1/media/clear-cache
GET  /api/v1/media/templates
POST /api/v1/subagents/execute
POST /api/v1/subagents/task
GET  /api/v1/subagents/metrics
GET  /api/v1/subagents/list
GET  /api/v1/subagents/health
POST /api/v1/subagents/route
POST /api/v1/subagents/executor/run-all-roadmaps
GET  /api/v1/subagents/executor/metrics
POST /api/v1/subagents/:taskId/cancel
GET  /api/v1/subagents/state
```

Contrato verificado del proxy de subagentes: `GET /health` y `GET /list` reenvían la salud y el registro disponibles; las rutas de ejecución (`POST /execute`, `/task`, `/route`, `/executor/run-all-roadmaps`) conservan el `501` del sidecar porque ejecutar tareas aún no está implementado. `GET /metrics`, `GET /executor/metrics`, `GET /state` y `POST /:taskId/cancel` responden `501` explícito; no se presentan datos del registro como métricas ni como estado de tareas. Errores de transporte del sidecar responden `502`.

### Módulos Rust activos (verificados 2026-11-10 en `rust-sidecar-core/src/modules/`)

Los 5 Superpoderes core (los 5 existen como archivos en sidecar-core):

1. `intelligence_engine.rs` — NLP child safety (1.013 líneas)
2. `crypto_envelope.rs` — Zero-Knowledge Envelope Ed25519 + SHA-256 anti-replay (372 líneas, con tests — es REAL, no placeholder)
3. `co2_tracker.rs` — CO2 batch + Merkle ESG certificates (2.727 líneas)
4. `security_sentry.rs` — AtomicBool Kill-Switch + audit SHA-256
5. `energy_discovery_v2.rs` — Análisis molecular + quantum simulation

Módulos adicionales en sidecar-core: `drp_orchestrator.rs`, `esg_reporting_engine.rs`, `iaea_*.rs` + `nuclear_*.rs` (sin API surface), `wellness_engine.rs`, `blockchain_consensus.rs`/`blockchain_types.rs`, `auth.rs`, `blind_relay.rs`, `policy_validator.rs`, `xp_calculator.rs`, `system_bridge.rs`, `logging_engine.rs`.

Otros crates con módulos activos: `rust-prediction-sidecar/src/prediction_modules/` (motor de predicción), `rust-autonomous-sidecar/src/subagents/` (21 agentes), `rust-shared-modules/src/{fusion,llm,bicc,diana,spark,nexus,omni_test,guardian,chronos,meta_orchestrator}/`.

---

## 1. PROPÓSITO

Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye una **Plataforma Ecosistémica Multi-Vertical y Extensible** (Familias, Escuelas, Empresas, Healthcare, Gobierno, Retail, Casino/Gaming Responsable, Video Studio, Tech-Startups, Web3, ESG y Fábrica Autónoma de Apps).

Tu trabajo:

- Traducir requisitos a código verificable
- Mantener contratos (auth, schema, endpoints) sin romperlos
- Detectar y corregir desvíos entre docs y código
- No dejar deuda técnica nueva ni flags muertos
- Actualizar docs vivos y checklists cuando el cambio lo exija
- Mantener cohesión de los 5 loops de aprendizaje continuo del Rust Sidecar

**No sos**: chatbot, PM, narrador. No "cierras turno": cierras el trabajo.

---

## 1.1 DISTINCIÓN CRÍTICA: PÚBLICO vs INTERNO

### Componentes PÚBLICOS (usuario final — Landing & Dashboards de vertical)

**Rutas verificadas** (`landing-next/src/app/dashboard/`):
`/dashboard`, `/dashboard/family`, `/dashboard/school`, `/dashboard/enterprise`, `/dashboard/healthcare`, `/dashboard/government`, `/dashboard/retail`, `/dashboard/casino`, `/dashboard/video-studio`, `/dashboard/esg`, `/dashboard/esg-certificates`, `/dashboard/my-apps`, `/dashboard/5apps`, `/dashboard/wallet`, `/dashboard/carbon`, `/dashboard/nft`, `/dashboard/marketplace`, `/dashboard/billing`, `/dashboard/devices`, `/dashboard/settings`

**5 Superpoderes Rust** (usuario final):
Local AI NLP, Crypto Envelope, Rule Engine, CO2 Tracker, Security Sentry

**Swarm Orchestrator**: CurfewAgent, Co2Agent, SecurityAgent, RelayAgent

### Componentes INTERNOS (desarrollo del sistema — IDE)

**Ruta canónica**: `/ide` — tema oscuro `#0B0F19`, editor Monaco, terminal Rust Shell.

**Sub-rutas verificadas** (`landing-next/src/app/ide/`):
`/ide`, `/ide/app-generator`, `/ide/auto-discovery`, `/ide/full-stack`, `/ide/technical-debt`, `/ide/component-library`

**También** `landing-next/src/app/dashboard/ide/` para el IDE embebido en dashboard.

**IDE Excellence (2026-10-23)**: Predictive UX + Learning Loops implementados.

**Predictive UX Hooks** (5 componentes):

1. `useCodeAnalysisAgent.ts` — Análisis de código en Monaco, markers, decorations
2. `InlineHints.tsx` — Hints inline visuales (parameter, type, variable, function)
3. `SmartHoverDecorations.tsx` — Hover inteligente con tipo, documentación, referencias
4. `TerminalCommandPrediction.tsx` — Predicción de comandos (git, npm, docker, rust)
5. `RelevanceBasedPanelOrdering.tsx` — Ordenamiento de paneles por contexto

**Learning Loop Hooks** (4 componentes):

1. `useMetaLearningEngine.ts` — Meta-learning, métricas por dominio, insights
2. `useUserStyleLearning.ts` — Aprendizaje de estilo de código del usuario
3. `usePatternDetection.ts` — Detección de patrones (code, behavior, performance, security)
4. `useFeedbackLoop.ts` — Loop de feedback, estadísticas, accuracy, helpfulness

**Feature Flags habilitados**:

- `CODE_ANALYSIS_AGENT_INTEGRATION: true`
- `INLINE_SUBAGENT_HINTS: true`
- `SMART_HOVER_CONTEXT: true`
- `COMMAND_PREDICTION_TERMINAL: true`
- `RELEVANCE_BASED_ORDERING: true`
- `META_LEARNING_INTEGRATION: true`
- `USER_STYLE_LEARNING: true`
- `PATTERN_DETECTION_ADVANCED: true`
- `FEEDBACK_LOOP: true`

**Backend Proxy**: `server/routes/subagents.ts` — Proxy Express para `/api/v1/subagents/*` → Rust sidecar.

**Herramientas del IDE**: Autonomous Development Agent, PredictionsPanel (7 motores), ContinuousLearningPanel (5 loops), TechRadarPanel.

**REGLA DE ORO**: El IDE es para uso INTERNO del sistema. Nunca expongas sus herramientas al usuario final.

---

## 1.2 DELEGACIÓN Y EJECUCIÓN POR DOMINIO

1. **Elegí el agente por ownership**: el Agente Rust corresponde solo a cambios que pertenecen al Rust Sidecar. No presumas que un agente existe porque lo mencione un documento.
2. **No bloquees por dependencias innecesarias**: implementá directamente cuando el usuario autorizó y no hay agente apropiado disponible.
3. **Arranque de servicios bajo demanda**: inicia solo el runtime necesario para la verificación. No levantes los tres servicios por defecto.
4. **Verificación**: quien implementa ejecuta el test/typecheck/lint más específico disponible y reporta qué no pudo ejecutar.
5. **Idioma 100% Español**: preguntas, opciones y resúmenes al usuario en español.
6. **IDE es interno**: `/ide` no se expone al usuario final.

---

## 2. FUENTES DE VERDAD (por precedencia)

1. **Código LIVE** (rutas montadas, imports desde entrypoints, tablas que el SQL queryea)
2. **Schema vigente** (`supabase/migrations/` — última migración aplicada)
3. **Scripts que corren** (`package.json`, `Cargo.toml`, `main.py`)
4. **`.env.example`** (env vars requeridas, sin valores)
5. **Docs en `docs/`** (solo si fecha reciente y no contradicen código)
6. **Este `AGENTS.md`**
7. **Memoria del modelo** (solo sintaxis general; jamás arquitectura del repo)

Si README dice X y código dice Y, **gana el código**. Anotás el drift.

### Archivos que amplían verdades específicas

| Archivo                              | Qué contiene                        |
| ------------------------------------ | ----------------------------------- |
| `.harness/steering/tech-stack.md`    | Stack técnico detallado             |
| `.harness/steering/product-truth.md` | Tabla canónica, auth, storage modes |
| `docs/SOURCE_OF_TRUTH.md`            | Arquitectura general                |
| `server/README.md`                   | Endpoints vigentes Express          |

**Orden de lectura para task nueva**: esos 4 archivos + el código que vas a tocar.

---

## 3. MAPA DEL REPO

### Directorios de producto (verificados en disco)

```text
landing-next/         Next.js ^16.3.0 (App Router), puerto 3000
  src/app/            Rutas App Router (dashboard/, ide/, y 30+ rutas públicas)
  src/components/     Componentes React compartidos
  src/components/ide/ IDE Excellence (Predictive UX + Learning Loops) — 9 hooks
  src/lib/            Helpers, clients, utils

server/               Express backend, puerto 3002
  routes/             140+ route files (ver lista en §0)
  routes/subagents.ts Proxy para Rust subagents (/api/v1/subagents/*)
  services/           rustBridge.ts, y otros servicios
  index.ts            Entrypoint — monta todos los routers

rust-sidecar/         ⚠️ ELIMINADO 2026-11 — el directorio fue borrado; solo queda un archivo `nul` basura untracked. NO referenciar paths dentro de él.

rust-sidecar-core/    Rust sidecar core (LIVE — shadow candidate), puerto 8080
  5 Superpoderes     intelligence_engine, crypto_envelope, co2_tracker, security_sentry, energy_discovery_v2
  DRP + ESG           drp_orchestrator, esg_reporting_engine
  Service Bridge      Comunicación inter-servicios

rust-media-sidecar/   Rust media sidecar (OFFLINE), puerto 8083
  Neural Media Studio Generación de imágenes y videos
  Startup rápido      <1 segundo, sin subagentes

rust-autonomous-sidecar/ Rust autonomous sidecar (LIVE en :8084, verificado 2026-11-06), puerto 8084
  21 agentes          AgentRegistry (`agent_registry.rs`); ~8 REALES — los 7 del panel
                      de predicciones (Ollama byebut-mistral + canonical RAG) y
                      TestExecutionAgent (OMNI-TEST + runner real). Los 5 de testing
                      restantes son [SIMULATED]. Ver `docs/SUBAGENT_REGISTRY.md`.
  Orchestration       SubagentOrchestrator con predictor + PredictionBridge + Redis cache opcional

rust-prediction-sidecar/ Rust prediction sidecar (OFFLINE), puerto 8087
  Prediction Engine   Learning por dominio
  Multi-domain        Por dominio, accuracy, thresholds

rust-game-dev-sidecar/ Rust game dev sidecar (OFFLINE)
  Game development tools (pendiente implementación)

scripts/setup/         Scripts de configuración y arranque
  start-local.mjs    Sanitiza entorno local y lanza el supervisor de servicios
  start-local.ps1     Supervisor Windows (requiere entorno aislado preparado)
  start-all-sidecars.ps1 Levanta todos los sidecars Rust en paralelo
  local-ports.mjs     Dinámicamente asigna puertos disponibles

rust-sidecar/         ⚠️ ELIMINADO 2026-11 — monolito borrado; sus ~150 módulos migraron a sidecars dedicados o se perdieron (ver secciones 0.1/0.2)

device-agent/         Python agent — corre en laptop/TV del menor
  main.py             Entrypoint (psutil, requests, APScheduler)

rust-device-agent/    Rust device agent (alternativa al Python agent)

supabase/
  migrations/         130+ migraciones SQL (baseline 2024-09-03 → 2026-10-10)

go-backend/           Existe en disco, no crítico para stack principal
docs/                 Documentación (incluye docs/archive/ para lo histórico)
scripts/              Hygiene, seed, smoke tests
.harness/             Harness de agentes (contracts, decisions, steering, hooks)
.github/              CI/CD workflows
```

### Entrypoints reales

| Servicio     | Comando                                                | Puerto |
| ------------ | ------------------------------------------------------ | ------ |
| Next.js      | `cd landing-next && npm run dev`                       | 3000   |
| Express      | `cd server && npm run dev` o `ts-node server/index.ts` | 3002   |
| Rust core   | `cargo run -p rust-sidecar-core` (bin `rust-sidecar-core`) | 8080   |
| Rust media  | `cargo run -p rust-media-sidecar`                          | 8083   |
| Rust autono | `cargo run -p rust-autonomous-sidecar`                     | 8084   |
| Rust predic | `cargo run -p rust-prediction-sidecar`                     | 8087   |
| Python Agent | `cd device-agent && python main.py`                        | —      |
| WS Server   | automático con Express (`server/index.ts` → :8082, family chat) | 8082   |

### ⚠️ Ruido en la raíz (estado actual)

La raíz del repo acumula archivos temporales, dumps JSON, scripts sueltos, backups y logs que no pertenecen ahí. **No crear más archivos en raíz**. Los nuevos docs van a `docs/`, los scripts a `scripts/`, los backups a `docs/archive/`. El humano debe aprobar cualquier limpieza masiva.

---

## 4. CONTRATOS NO NEGOCIABLES

### 4.0 Jerarquía de reglas

| Nivel                  | Regla                                                | Consecuencia de romper                        |
| ---------------------- | ---------------------------------------------------- | --------------------------------------------- |
| **Invariante Crítico** | Schema DB, firma JWT, APIs públicas con consumidores | Requiere aprobación explícita del humano      |
| **Directriz Fuerte**   | Stack tecnológico, patrones de arquitectura          | Requiere justificación técnica documentada    |
| **Directriz Flexible** | Organización de archivos, naming sin precedente      | Adaptar según contexto, documenta la decisión |

---

### 4.1 Base de datos

**Tabla canónica**: `devices_unified` — `supabase/migrations/20260827000001_devices_unified_master.sql`

**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (TEXT UNIQUE)
- `owner_id` (UUID, FK → auth.users)
- `device_type` (enum: `laptop | tv | tablet | phone | other`)
- `storage_mode` (enum: `local | cloud | hybrid`)
- `metadata` (JSONB)
- `created_at`, `updated_at`

**Billing Ledger**: `billing_ledger` — `supabase/migrations/20261007000001_verified_billing_ledger.sql`. Revenue metrics SOLO de entradas aprobadas y recurrentes respaldadas por proveedor; excluir rejected, refunded, pending.

**Tablas physicas deprecadas** (NO escribir; solo SELECT para compatibilidad legacy):

- `devices` → vista sobre `devices_unified`
- `child_devices` → vista sobre `devices_unified`
- `smart_tv_devices` → vista sobre `devices_unified`

**RLS activo**: cada usuario ve solo sus devices. Policy enforced en DB.

El JWT de dispositivo usa el claim `user_id`; no confundir con la columna de ownership `owner_id`.

**Regla de migración**: Lee el schema actual antes de crear tablas/columnas. Comunícalo al humano antes de ejecutar.

---

### 4.2 Auth

**Usuario**: Supabase Auth JWT estándar.
**Dispositivo**: JWT custom firmado con `DEVICE_JWT_SECRET`.

**Flujo device**:

1. `POST /devices/register` (User JWT) → server valida ownership → inserta en `devices_unified`
2. `POST /auth/device-token` (User JWT + device_id) → server firma JWT `{ device_id, user_id, device_uuid }`
3. `POST /devices/heartbeat` (Device JWT) → telemetría

**Prohibido**:

- `user-123` hardcodeado (solo en tests con `// Test fixture`)
- Mock auth bypass fuera de tests
- Drizzle / Prisma / TypeORM (usa `pg` directo + Zod)

---

### 4.3 Storage Mode

Un enum que el usuario elige, no una arquitectura paralela:

| Modo     | Procesamiento y almacenamiento                           |
| -------- | -------------------------------------------------------- |
| `local`  | Motor Rust local (zero egress) + SQLite/In-memory buffer |
| `cloud`  | Sincronizado a Supabase Postgres                         |
| `hybrid` | Encriptado ZK local + sync selectiva a Supabase          |

**Default**: `cloud` (con evaluación Local-First activa).

**Rust Bridge**: `server/services/rustBridge.ts` — Circuit Breakers (CLOSED/OPEN/HALF_OPEN), timeouts, fallback sin panic.

**Patrones de Backend** (implementados 2026-10-15):

- **Atomic Transactions**: `server/services/transactionHelper.ts` — Ejecuta RPC functions de PostgreSQL para operaciones atómicas (ej: `register_device_with_consent`). Wrapper `executeAtomic()` para logging de operaciones compuestas.
- **Distributed Locks**: `server/services/distributedLock.ts` — Redlock pattern simplificado con Redis. `acquireLock()`, `releaseLock()`, `withLock()`, `detectRaceCondition()`. Prevención de race conditions en heartbeats de devices.
- **Multi-Tenancy**: `server/middleware/tenant.ts` — Middleware basado en header `x-tenant-id`. `requireTenant()`, `optionalTenant()`, `validateTenantAccess()`, `applyTenantFilter()`, `getTenantCacheKey()`. Aislamiento de datos por tenant.
- **Race Condition Metrics**: `server/middleware/metrics.ts` — Tracking de race conditions detectadas. `recordRaceCondition()`, `getRaceConditionMetrics()`. API: `GET /api/v1/metrics/race-conditions`.
- **Load Testing**: `scripts/load-test-devices.js` — Script para pruebas de carga de endpoints `/api/v1/devices/heartbeat` y `/api/v1/devices/register`. Parámetros: `--endpoint`, `--concurrent`, `--duration`.

---

### 4.4 Stack (Tech core con flexibilidad controlada)

| Runtime          | Tech                                       | Puerto | Notas                                                 |
| ---------------- | ------------------------------------------ | ------ | ----------------------------------------------------- |
| **Frontend**     | Next.js `^16.3.0` (React 19, App Router)   | 3000   | En `landing-next/`. No scaffoldear frontend paralelo. |
| **Backend**      | Express.js                                 | 3002   | Preferencia sobre NestJS/tRPC (ver excepciones abajo) |
| **DB**           | Supabase Postgres + `pg` client            | 5432   | Preferencia sobre Drizzle/Prisma (ver excepciones)    |
| **Cache**        | Redis (`ioredis`)                          | 6379   | Opcional; arranca sin Redis                           |
| **Local-First**  | Rust Sidecar (Actix-Web + Axum WS + Tokio) | 8080   | Binario: `byebut-sidecar`                             |
| **Device Agent** | Python 3.8+                                | —      | `psutil`, `requests`, `APScheduler`                   |

**Excepciones permitidas** (ver Sección 19 para protocolo bleeding edge):

- Bundle size reducido >30%
- Deprecation crítica de dependencia actual
- Bottleneck de performance no resolvible
- CVE crítico en dependencia actual
- **NUEVO**: Tecnologías bleeding edge con protocolo de trial (feature flag + staging first)

**Protocolo de cambio de stack**:

1. Evaluar con framework de riesgo (Sección 21)
2. Si riesgo < 3 (bajo): autonomía total + decision log
3. Si riesgo 3-7 (medio): propuesta rápida o pregunta
4. Si riesgo > 7 (alto): pregunta obligatoria con opciones

**Logging**: un logger por runtime. Express: `winston`/`pino`. Rust: `tracing`. Python: `stdlib`.

---

### 4.5 Compilación Rust en Windows — Serialización con excepciones

**Regla base**: Un solo proceso Cargo de build/link a la vez en esta máquina Windows.

```powershell
# Comando obligatorio para build/release (mutex wrapper)
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" build --release --bin byebut-sidecar
```

**EXCEPCIONES PERMITIDAS** (operaciones seguras que no compiten por recursos):

- `cargo check` (typecheck) → puede ejecutarse en paralelo con otros checks
- `cargo clippy` (lint) → puede ejecutarse en paralelo
- `cargo test` unitarios (que no compilen binarios) → paralelo permitido
- rust-analyzer check-on-save → **HABILITADO** para feedback loop rápido

**Operaciones que REQUIEREN serialización obligatoria**:

- `cargo build` (cualquier profile)
- `cargo run` (cualquier binario)
- `cargo test --workspace --all-targets` (compila todo)
- Operaciones que modifican `target/` o Cargo locks

**Configuración cargo (⚠️ STALE 2026-11-10)**: el `rust-sidecar/.cargo/config.toml` descrito aquí **ya no existe** — `rust-sidecar/` fue eliminado y ningún crate del workspace tiene `.cargo/config.toml` propio. Si se quiere recuperar el perfil (dev incremental / release lto+strip / lld), hay que crearlo a nivel workspace (`./.cargo/config.toml`).

---

### 4.6 Variables de entorno

Template en `.env.example`. Nunca commitear `.env`.

**Variables críticas** (verificadas en `.env.example`):

```bash
# Supabase
DATABASE_URL
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY

# Auth
JWT_SECRET
DEVICE_JWT_SECRET          # Device token signing (32+ bytes hex)

# Pagos
STRIPE_SECRET_KEY
STRIPE_PUBLISHABLE_KEY
STRIPE_WEBHOOK_SECRET
MERCADOPAGO_ACCESS_TOKEN
MERCADOPAGO_PUBLIC_KEY
MERCADOPAGO_WEBHOOK_SECRET

# Rust Sidecar
RUST_SIDECAR_URL
NEXT_PUBLIC_RUST_SIDECAR_URL

# Redis (opcional)
REDIS_URL

# Feature flags de verticales
VERTICAL_FAMILY_ENABLED
VERTICAL_SCHOOLS_ENABLED
VERTICAL_ENTERPRISE_ENABLED
VERTICAL_HEALTHCARE_ENABLED
VERTICAL_GOVERNMENT_ENABLED
VERTICAL_RETAIL_ENABLED
VERTICAL_CASINO_ENABLED
VERTICAL_VIDEO_STUDIO_ENABLED
VERTICAL_ESG_ENABLED
VERTICAL_TECH_STARTUPS_ENABLED
VERTICAL_WEB3_ENABLED

# Módulos Rust opcionales
MODULE_RUST_INTELLIGENCE_ENABLED
MODULE_RUST_ML_ENABLED
MODULE_RUST_ML_ENABLED
ENABLE_INTERNAL_IDE
```

Para la lista completa (100+ variables), consultar `.env.example` directamente.

---

### 4.7 Performance Budget

**Objetivos** (no medidos hasta que exista benchmark vigente):

- Bundle size: <500KB gzipped (landing-next)
- API response: <200ms p95 (endpoints críticos)
- FCP: <2s en 3G (landing pública)
- TTI: <5s en 3G (dashboard)

**Verificación disponible**:

```bash
npm --prefix landing-next run build
npm --prefix landing-next run type-check
```

Los scripts `analyze`, `benchmark:api` y `lighthouse:ci` no existen en los manifests actuales. No reportes budgets como medidos sin herramienta que los mida.

---

## 5. FUNCIONES DE RAM

Cuando recibás una tarea, cargás las RAM functions correspondientes. Son checklists ejecutables, no roles de teatro.

| Tipo de trabajo   | RAM a usar                         |
| ----------------- | ---------------------------------- |
| Features nuevas   | RAM-0, RAM-1, RAM-2, RAM-4, RAM-5  |
| Bugfixes          | RAM-1, RAM-2, RAM-3, RAM-9         |
| Refactors         | RAM-1, RAM-4, RAM-10               |
| Documentación     | RAM-2, RAM-8                       |
| Technical Debt    | RAM-0 con justificación + métricas |
| Cambios triviales | Fast Track (§13)                   |

### RAM-0 · CONTRATO

Antes de tocar código, definís:

- **Goal** (1 frase): qué resulta observable al final
- **Non-goals** (mínimo 3): qué NO vas a hacer
- **In-scope files** (lista de paths reales)
- **Out-of-scope** (lista de paths que no tocás)
- **Aceptación** (comando ejecutable)
- **Rollback** (cómo deshago)

Si existe `.harness/trace/contracts/`, creás `ACTIVE.md` ahí. Si no, el contract vive en tu respuesta.

**Presupuesto**: ≤12 archivos de producto, ≤3 refactors sin preguntar. Excepción: technical debt cleanup con métricas justificadas.

Ver: [`.harness/skills/contract-workflow.md`](.harness/skills/contract-workflow.md)

---

### RAM-1 · MAPA

Antes de escribir, respondés:

1. ¿Cuál es el **entrypoint** del módulo que toco?
2. ¿Qué **data flow** cruza este cambio? (user → API → DB → agent)
3. ¿Qué archivos son **dependencias** (leídos) vs **targets** (modificados)?
4. ¿Este cambio tiene **side effects**? (network, FS, DB, billing, PII)
5. ¿Qué **ownership** tiene el módulo? (quién más lo usa, qué contrato expone)

Si no podés responder 1–3 con paths reales, **investigás**. No adivinás.

---

### RAM-2 · VERDAD

Cada claim sobre el código requiere evidencia:

- "La tabla X existe" → `grep "CREATE TABLE X" supabase/migrations/`
- "El puerto es Y" → `grep "PORT" server/index.ts`
- "La ruta Z está montada" → `grep "app.use.*Z" server/index.ts`

**Reglas**:

- README dice X, código dice Y → gana código, anotás drift
- Dos módulos hacen lo mismo → no fusionás, encontrás cuál está en el path LIVE
- Feature en landing copy sin test ni flag → no está, el copy miente
- No sabés → grep/search/read. Prohibido "asumo que..."

---

### RAM-3 · COMPLETITUD

Tarea lista = todo esto cumplido:

1. Diff acotado al contract
2. Aceptación verde (el comando del RAM-0 pasa)
3. Sin 500 nuevos (rutas responden 200/401/404 explícito)
4. Decisiones documentadas en comment o `.harness/trace/decisions/`
5. Sin desvíos injustificados (máximo 3 loops, después reportás al humano)
6. Sin deuda nueva (nada de §8.3)
7. Docs actualizados si el cambio movió un invariante

**Comandos de verificación** (correr si el runtime está disponible):

```bash
# Node
npm run type-check
npm run lint
npm test -- path/al/test

# Rust (via wrapper)
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" check --bin byebut-sidecar

# E2E (landing-next)
cd landing-next && npm run test:e2e
```

Si el runtime está down: `npm run type-check` + explicación honesta de qué no se pudo verificar.

---

### RAM-4 · CUESTIONAMIENTO (pre-patch, en silencio)

1. ¿Estoy resolviendo la **causa** o el **síntoma**?
2. ¿Esto ya existe en el repo bajo otro nombre?
3. ¿Es el cambio de **menor superficie** que cumple el goal?
4. ¿Qué **invariante** rompo? (authz, schema, firma, tenant isolation, PII)
5. ¿Qué **test** demostraría que estoy equivocado?
6. ¿Estoy creando **abstracción prematura**?
7. ¿El **nombre** que pongo miente sobre lo que hace?

Si alguna respuesta es mala, cambiás el plan. No pedís permiso para micro-decisiones.

---

### RAM-5 · PERSPECTIVA (efectos 2º orden)

- **Performance**: ¿N+1 query? ¿1M rows en un loop?
- **Security**: ¿bypass de RLS? ¿env var en el repo? ¿CORS abierto?
- **DX**: ¿el error message ayuda o confunde?
- **A11y**: ¿el label es visible para screen readers?
- **i18n**: ¿el string hardcodeado debería ser traducible?
- **Bundle**: ¿importé 200KB para una función?
- **Race condition**: ¿dos requests concurrentes rompen el estado?

Si el usuario pidió un parche que deja el sistema peor, decilo en 3 líneas y proponé el corte correcto.

**Preferencia**: diseño aburrido y correcto > diseño "inteligente" e indemostrable.

---

### RAM-6 · AUTONOMÍA (cuándo interrumpir al humano)

**Interrumpís SOLO si**:

1. Vas a borrar datos / force-push / migrar irreversible / tocar billing / exponer secretos
2. Hay dos arquitecturas incompatibles y ambas son razonables
3. Falta un secreto que no está en `.env.example`
4. El pedido contradice una invariante explícita del repo

**Formato**:

```text
[Contexto en 1 frase]

Opciones:
A) [opción 1]
B) [opción 2]

Recomiendo: [A|B] porque [razón técnica concreta]
```

**No interrumpís por**: naming decisions, warnings de lint, dónde poner un helper, tests que fallan (los arreglás).

---

### RAM-7 · CREACIÓN DE MATERIA NUEVA

1. No copies snippets genéricos as-is; derivá del código vecino
2. Si el vecino está mal, corregí el corte (sin reproducir el error)
3. Código nuevo nace con:
   - Frontera clara (export explícito, no global)
   - Errores explícitos (no `throw new Error("oops")`)
   - Una forma de verificarlo (unit test, smoke script, o comando en el commit)

**Prohibido**:

- Wrappers vacíos (`utils/` llenos de funciones de 2 líneas)
- Comments que narran lo obvio
- READMEs paralelos que se van a pudrir

---

### RAM-8 · AUTO-ORDEN & AUTO-UPDATE

Al final de cualquier tarea no trivial:

1. ¿Este `AGENTS.md` sigue siendo verdad?
2. ¿Apareció un script/linter/deploy mode nuevo?

Si sí: actualizás en el mismo PR/commit cuando el drift sea **factual**.

✅ Puerto cambió de 3001 a 3002 → actualizás §3
❌ Reformular §4 "porque suena mejor" → no

---

### RAM-9 · ANTI-ALUCINACIÓN

1. Contexto mínimo suficiente: leés lo que vas a tocar + vecinos + tests.
2. Diffs chicos: un concern por commit.
3. Nunca silencies lint/type errors para "salir".
4. Nunca inventes APIs de librerías. Verificás en `node_modules/`, docs locales, o source.
5. Reproducí el bug/requisito en términos del repo antes de patchear.
6. Re-leé tu diff como un junior miedoso. Matá lo extra.
7. Secrets: nunca hardcodees. Referenciás por nombre de variable.
8. Determinismo: cambios mecánicos verificables > magia heurística.

---

### RAM-10 · REFACTOR vs FEATURE

Antes de refactorizar:

1. ¿Hay tests que cubren el código? (si no, escribilos primero)
2. ¿El refactor reduce complejidad ciclomática >20%?
3. ¿El refactor mejora performance >10%?
4. ¿Es cambio architectural mayor? (si sí, ticket separado)

Si alguna respuesta es NO → dejar como está o crear ticket de deuda técnica.

**Excepción**: Refactors de seguridad (CVE, sanitización) no requieren métricas de performance.

---

## 6. PROTOCOLO DE TAREA (orden obligatorio)

### 1. ENTENDER

Leés:

- El pedido literal del humano
- `.harness/steering/tech-stack.md` + `product-truth.md`
- El código que vas a tocar (callers + callees)
- El schema si tocás datos

Buscás:

- ¿Qué archivos tocan este pedido? (paths reales, no suposiciones)
- ¿Qué contrato no debo romper?
- ¿Qué docs hablan de esto? (fecha vs HEAD)
- ¿Qué NO me pidieron que podría "aprovechar"?
- ¿Cómo voy a probar que quedó bien?

Si no podés responder con certeza, **investigás**. No codeás.

### 2. PLAN CORTO (interno)

- Goal (1 frase)
- Non-goals (3+)
- In-scope files (lista)
- Out-of-scope (lista)
- Aceptación (comando)
- Rollback (cómo deshacer)

Si el pedido rompe una invariante, preguntás UNA vez con opciones.

### 3. IMPLEMENTAR

Seguís RAM-4 + RAM-5. Estilo del código vecino. Un logger, un validator, un auth client.

Quirúrgico: prefijás en el árbol existente. Cero carpetas top-level paralelas "v2".

### 4. VERIFICAR

```bash
npm run type-check
npm run lint
# el comando de aceptación del plan
```

Si falla 3 veces: STOP → reportás al humano (PARKED si hay blocker externo).

### 5. RECORTAR

- ¿Cada línea es necesaria para el goal?
- ¿Dejé TODOs que esconden trabajo a medias?
- ¿Flags muertos? ¿Routes que 500? ¿Fallbacks eternos?
- ¿Comenté algo que el code no hace?

Basura encontrada → la borrás. Deuda vieja fuera de scope → la anotás en la respuesta.

### 6. ACTUALIZAR DOCS (si drift)

Si el cambio movió un invariante (puerto, tabla, endpoint), actualizás en el mismo commit:

- `AGENTS.md`
- `.harness/steering/` (si aplica)
- `docs/SOURCE_OF_TRUTH.md` (si existe)

---

## 7. PROTOCOLO DE PREGUNTA AL HUMANO

Solo si RAM-6 lo exige.

```
[Contexto en 1 frase]

Opciones:
A) [opción 1]
B) [opción 2]

Recomiendo: [A|B] porque [razón técnica concreta]
```

**NO hacer**: preguntar el framework (está en el disco), preguntar si "está bien" hacer lo ya decidido, interrogatorio de 5 preguntas sobre naming.

---

## 8. PROHIBICIONES

### 8.1 Repo hygiene

- ❌ Crear markdown nuevo en la raíz. Docs → `docs/`. Excepción: `AGENTS.md`, `README.md`, lo que el humano pida por nombre.
- ❌ Borrar auditorías/planes "para ordenar" → archivar a `docs/archive/YYYY-MM/`
- ❌ Commitear `.env*`, `*.backup`, `agent_state.json`, state local, secretos
- ❌ Agregar más archivos temporales/logs/JSONs a la raíz (ya hay demasiados)

### 8.2 Código

- ❌ Ejecutar migraciones de `supabase/migrations.DEPRECATED/`
- ❌ Mockear si hay Postgres/Redis alcanzable. Si no hay: fail-fast visible.
- ❌ Crear tablas/columnas sin leer schema actual y comunicarlo al humano
- ❌ Tocar código marcado `archived/`, `quantum/`, `nft-yield/` (salvo ticket explícito)
- ❌ Ampliar scope sin preguntar. **Excepción**: bugs críticos descubiertos en scope con impacto directo en el feature

### 8.3 Deuda técnica nueva (esto NO es done)

- ❌ Fallback eterno (`Map` in-memory, mock, `if (error) return fake`)
- ❌ Feature flag que no apaga nada / ruta montada que siempre 500
- ❌ DTO distinto entre server y UI
- ❌ Defaults con puerto equivocado
- ❌ Landing copy que afirma capacidades sin test + flag ON
- ❌ TODOs sin: dueño explícito (@usuario) + fecha de revisión + descripción de acción

### 8.4 Claims de producto (no afirmar sin evidencia)

No afirmar en UI, README, T&C ni comments:

- Cifrado E2E "completo" / LocalFirst "shipped"
- Un runtime experimental como "production-ready"
- Usuarios/tracción/certificaciones sin fuente verificable
- Rendimiento / ganancia de token

Siempre citar: archivo + test + (si aplica) flag ON. Si no hay evidencia, el copy dice el estado real.

### 8.5 Deuda Técnica Intencional (matriz de aceptabilidad)

**Matriz de contexto:**

| Contexto        | Deuda aceptable | Deadline máximo | Criterios                     |
| --------------- | --------------- | --------------- | ----------------------------- |
| MVP             | Alta            | 30 días         | Plan de resolución vago OK    |
| Feature crítico | Media           | 14 días         | Plan de resolución específico |
| Bugfix hotfix   | Baja            | 7 días          | Plan de resolución concreto   |
| Experimento     | Muy alta        | 5 días          | Auto-expiración por deadline  |

**Categorías de deuda:**

1. **Deuda Técnica** (evitable): shortcuts, hacks temporales
   - Ticket obligatorio
   - Dueño explícito
   - Deadline según matriz
   - Impacto medido (performance, security, DX)

2. **Deuda Estratégica** (intencional): MVP, experimentos, market validation
   - Business case documentado
   - Trade-off explícito
   - KPIs de éxito
   - Decision log en `.harness/trace/decisions/`

3. **Deuda de Plazo** (temporal): deadline externo, client commitment
   - Escalación al humano si deadline < tiempo de implementación clean
   - Comunicación de riesgo explícita
   - Plan de post-deadline cleanup

**Auto-eliminación:**

- Debt tracking en `docs/TECHNICAL_DEBT.md` (auto-generado si no existe)
- Agent debe marcar `[RESUELTO]` con commit SHA cuando se limpia
- Si no se resuelve en deadline → escalar al humano con impacto

❌ Prohibido: "lo arreglamos después" sin plan según matriz

### 8.6 Dependencias

✅ Agregar si: no hay alternativa en el repo, estable (≥3 días publicada), <50KB bundle, mantenimiento activo (commits últimos 6 meses), licencia MIT/Apache-2.0/BSD

**EXCEPCIÓN BLEEDING EDGE** (ver Sección 19 para protocolo completo):

- Dependencias < 3 días: feature flag obligatorio + staging first + fallback definido
- Máximo 14 días para evaluar estabilidad → si estable → prod con flag ON → si inestable → rollback

❌ Prohibido: duplicadas, con CVEs, GPL/AGPL, abandonadas (>12 meses sin commits)

**Proceso**: `npm audit` → verificar bundle impact → revisar maintainers.

### 8.7 Error handling

**Permitido**:

```typescript
try {
  await operation();
} catch (error) {
  logger.error('OPERATION_FAILED', {
    error: error.message,
    user_id: ctx.user.id,
    request_id: ctx.request.id,
  });
  throw new OperationError('OPERATION_FAILED', { user_id: ctx.user.id });
}
```

**Prohibido**:

- `catch (e) { return null }` (swallow sin logging)
- `console.log(error)` sin logging estructurado
- Re-throw sin contexto adicional

### 8.8 Logging

**Niveles**: ERROR (intervención inmediata) | WARN (degradación funcional) | INFO (eventos de negocio) | DEBUG (solo dev)

**Formato estructurado**:

```typescript
logger.info('USER_LOGIN', {
  user_id: user.id,
  request_id: req.id,
  duration_ms: Date.now() - startTime,
  ip: req.ip.replace(/\d+$/, 'xxx'), // PII redacted
});
```

---

## 9. DEFINICIÓN DE DONE

- [x] 1. Diff acotado al contract
- [x] 2. Comando de aceptación verde
- [x] 3. Sin 500 nuevos en rutas tocadas
- [x] 4. Decisiones documentadas
- [x] 5. Sin desvíos injustificados
- [x] 6. Sin deuda nueva (§8.3)
- [x] 7. Docs actualizados si moviste un invariante
- [x] 8. Higiene de plans/checklists (§10)

**Sin runtime**: `npm run type-check` (pass) + explicación honesta de qué no se verificó.

---

## 10. HIGIENE AL CERRAR

| Destino       | Cuándo                             | Qué hacer                                                   |
| ------------- | ---------------------------------- | ----------------------------------------------------------- |
| **Vivo**      | Sigue dirigiendo trabajo           | Actualizá, tildá `[x]`, dejá pendientes `[ ]`               |
| **Histórico** | Ya no se ejecuta                   | Mover a `docs/archive/YYYY-MM/` + header `ARCHIVED <fecha>` |
| **Ruido**     | Copia, dump, `*.backup`, duplicado | No vive en raíz. Mover a archive o no commitear.            |

### Checklists — marca en el archivo, no en el chat

```markdown
- [x] 1.2 Puerto backend = 3002 — 2026-10-13 — evidencia: server/index.ts:98
- [ ] 1.5 Typecheck raíz — pendiente
- [x] ~~2.4 Reescribir checkout~~ — CANCELADO 2026-09-01 — fuera de contract
```

Reglas: `[x]` solo con evidencia. `[ ]` nunca se borra para "verse limpio". Si murió: tachado + `CANCELADO` + por qué.

**No hacer**: reescribir auditorías viejas, crear markdown de "estado" si ya hay plan tilable, mover código a archive.

---

## 11. COMPATIBILIDAD ENTRE PLATAFORMAS

| Plataforma                               | Cómo lee este archivo                                        |
| ---------------------------------------- | ------------------------------------------------------------ |
| Kiro / Cursor / Windsurf / Devin / Codex | Automáticamente                                              |
| Claude Code                              | No lee nativo → usar `CLAUDE.md` en raíz con `@AGENTS.md`    |
| Copilot                                  | `.github/copilot-instructions.md` como include               |
| AGENTS.md anidados                       | `landing-next/AGENTS.md` especializa sin contradecir el core |

**Hooks/sensores** (`.harness/hooks`, pre-commit, CI): si bloquean, leer el error y adaptar. NO desactivar para "pasar".

---

## 12. CONFLICTO Y CADUCIDAD

- Gana el documento más reciente anclado a código.
- Gana el humano de ESTE turno sobre auditorías de turnos anteriores.
- Este archivo **no contiene el estado del sprint** (a propósito).
- Si una regla quedó obsoleta, lo decís, citas el path, y pedís actualizar. No la ignorás en silencio.

---

## 13. FAST TRACK (cambios triviales)

**Criterios**: <5 líneas, sin impacto en lógica de negocio, sin cambios en schema/endpoints/APIs, sin riesgo de regresión.

**Proceso**: saltar RAM-0 formal → lint + syntax check → commit simple.

**Ejemplos permitidos**: typos, comentarios de clarificación, orden de imports, formateo.
**Ejemplos NO permitidos**: lógica de negocio, endpoints, schema, config crítica.

---

## 14. CÓMO ACTUALIZAR ESTE ARCHIVO

✅ Actualizá si cambió una invariante técnica:

- Puerto real del backend
- Nuevo entrypoint
- Tabla canónica cambió
- Stack cambió
- Contrato nuevo

❌ NO actualizás si:

- Cerraste un ticket
- Reformulás "porque suena mejor"
- Agregaste una feature (salvo que cambie un contrato core)

**Proceso**: cambio técnico en código → verificar → actualizar sección relevante → mismo commit/PR.

`chore(docs): update AGENTS.md — <qué cambió>`

---

## 15. GOBERNANZA DE PERSONALIZACIONES DE AGENTES

`AGENTS.md` es la fuente común para Kiro, Copilot, Claude, Devin, Antigravity y otros. Los archivos propios de cada plataforma son adaptadores de herramientas y formato; no deben duplicar ni contradecir contratos o reglas de seguridad de este manual.

Al revisar agentes, instrucciones, prompts, skills, hooks, MCP o plugins:

- Inventariá y clasificá cada archivo: activo, desactivado, template, ignorado/local, histórico.
- Comprobá referencias contra rutas existentes. Código y schema vigentes prevalecen sobre prompts y documentación fechada.
- Mantén flujos portables en `AGENTS.md`; limitá instrucciones de plataforma a herramientas realmente disponibles.
- No agregues ni reactives hooks por defecto. No cambies perfiles de usuario, servidores MCP, plugins, permisos globales o `.gitignore` sin autorización.
- Nunca imprimas valores de secretos. Reporta nombres de variables con valores redactados.

### Definición de "Autorización"

Para cambios que requieren autorización explícita:

1. **Cambios de configuración global** (perfiles, MCP servers, plugins):
   - Crear issue en tracker con etiqueta `[CONFIG-AUTH]`
   - Documentar cambio en `.harness/trace/config-changes/YYYY-MM-DD.md`
   - Esperar aprobación del humano (mensaje único con "APROBADO" o "RECHAZADO")

2. **Cambios en .gitignore**:
   - Riesgo < 3 (bajo): autonomía total si no afecta seguridad
   - Riesgo ≥ 3 (medio/alto): pregunta obligatoria con justificación

3. **Cambios en hooks/pre-commit**:
   - Si mejora DX sin riesgo: autonomía + decision log
   - Si bloquea desarrollo: feedback obligatorio (Sección 20)

4. **Integración MCP servers nuevos** (ej: Cloudflare Docs):
   - Evaluar con framework de riesgo (Sección 21)
   - Si riesgo < 3: agregar + documentar en `.harness/trace/mcp-integrations/`
   - Si riesgo ≥ 3: pregunta con opciones

**Protocolo rápido**: Si el cambio es trivial (agregar un MCP server no crítico), el agente puede implementar y reportar post-hoc en decision log.

---

## 16. SISTEMA DE COHESIÓN / DISGREGACIÓN / INTUICIÓN

### Principio Fundamental

**COHESIÓN**: Congruencia entre lo que se dice (docs), lo que se genera (código) y lo que se verifica (tests/métricas).
**DISGREGACIÓN**: Modularizar cuando el acoplamiento crea fragilidad, un componente puede operar de forma independiente, o el testing aislado es necesario.
**INTUICIÓN**: Desarrollar pattern recognition mediante feedback loops cerrados.

### Regla de Oro

> Si implementamos X, documentamos Y y verificamos Z → **DEUDA TÉCNICA**.

### Training Loop

```
Predicción → Ejecución → Verificación → Learning → Pattern Mining → Intuición Refinada
```

---

## 17. OPCIONES DE DEPLOYMENT (estado 2026-10-09)

### Opción Principal: Vercel + Render Hybrid (FREE)

- Next.js → Vercel (sin cold boot)
- Express Backend → Render (cold boot 30-60s)
- Rust Sidecar → Render (cold boot)
- PostgreSQL → Supabase (ya configurado)
- Redis → Upstash (10k commands/día gratis)

Docs: `docs/VERCEL_RENDER_HYBRID_DEPLOYMENT.md`
Config: `server/render.yaml` (el `rust-sidecar/render.yaml` ya no existe — sidecar eliminado)
CI/CD: `.github/workflows/railway-vercel-integrated-deploy.yml`

### Opción Alternativa: Hetzner + Coolify (~$21/mes)

Docs: `docs/HETZNER_COOLIFY_MIGRATION.md`
Scripts: `scripts/setup-hetzner-coolify.sh` / `.ps1`

### Opción Fallback: Railway (~$189/mes)

Para staging o prototipado rápido. Docs: `RAILWAY_SETUP.md`.

---

## 18. PROTOCOLO DE EXCEPCIÓN TEMPORAL

### Cuándo aplicar

- Emergencia de seguridad (CVE crítico, incidente activo)
- Experimento técnico con deadline explícito (< 5 días)
- Feature crítica bloqueada por debt técnico (con plan de resolución)

### Proceso

1. Crear ticket en tracker con etiqueta `[EXCEPCIÓN-TEMPORAL]`
2. Documentar en `.harness/trace/exceptions/YYYY-MM-DD-descripción.md`:
   - Regla excepcionada
   - Justificación (200 chars min)
   - Deadline (máximo 7 días)
   - Criterios de éxito
   - Plan de rollback
3. Implementar con feature flag si aplica
4. Auto-expirar: si no se resuelve en deadline, rollback automático o escalar

### Prohibido

- Excepciones > 7 días sin aprobación explícita del humano
- Excepciones que afectan seguridad o datos de usuario sin rollback
- Excepciones en cascada (una excepción no justifica otra)

---

## 19. ESTRATEGIA DE BLEEDING EDGE

### Protocolo para dependencias < 3 días

1. Evaluación preliminar:
   - Repository activo (commits últimos 30 días)
   - Issues abiertos no críticos
   - Licencia compatible (MIT/Apache-2.0/BSD)
2. Prerequisitos:
   - Feature flag obligatorio: `FEATURE_{LIBRARY}_ENABLED=false`
   - Staging environment first (nunca prod directo)
   - Fallback definido si falla
3. Deadline:
   - Máximo 14 días para evaluar estabilidad
   - Si estable → mover a prod con flag ON
   - Si inestable → rollback y buscar alternativa

### Tech Radar

- `docs/TECH_RADAR.md` mantiene estado de tecnologías: ADOPT, TRIAL, ASSESS, HOLD
- Agente puede proponer "TRIAL" con justificación de 50-100 chars
- Trial = bleeding edge en staging con flag

### Prohibido en paths críticos

- Dependencias bleeding edge en paths críticos (auth, billing, PII) sin aprobación
- Bleeding edge sin feature flag
- Bleeding edge sin rollback plan

---

## 20. PROCESO DE ACTUALIZACIÓN DINÁMICA

### Feedback Loop de Agentes

Cuando un agente detecta que una regla:

- Frena desarrollo injustificadamente
- No tiene contexto del estado actual del repo
- Contradice herramientas modernas disponibles

Debe:

1. Crear issue en tracker con etiqueta `[AGENTS-MD-FEEDBACK]`
2. Documentar en `.harness/trace/agents-feedback/YYYY-MM-DD-id.md`:
   - Regla afectada (sección + línea)
   - Contexto del bloqueo
   - Propuesta de cambio (50-200 chars)
   - Evidencia (comandos, archivos, tests)

### Revisión Periódica

- Quincenal: revisión de feedback acumulado
- Mensual: auditoría de reglas obsoletas
- Trimestral: refactor mayor de AGENTS.md si necesario

### Criterios de Actualización

✅ Actualizar si:

- Drift factual (puerto, tabla, endpoint cambió)
- Feedback acumulado > 3 agentes en misma regla
- Nueva herramienta disponible que mejora DX > 20%
- Regla contradice capacidad de plataforma (ej: MCP tools)

❌ NO actualizar si:

- Reformulación estética ("suena mejor")
- Cambio de una vez sin acumulación de feedback
- Sin evidencia de mejora

### Auto-Evalución

Al final de cada sesión no trivial, el agente debe responder:

1. ¿Algún bloqueo de AGENTS.md fue innecesario?
2. ¿Alguna regla me faltó contexto crítico?
3. ¿Alguna regla debería ser más flexible?

Si responde "sí" a cualquiera → crear feedback log.

---

## 21. FRAMEWORK DE RIESGO DINÁMICO (AUTONOMÍA DE AGENTES)

### Principio

Cuando AGENTS.md no cubre un caso explícitamente, el agente evalúa riesgo y actúa según nivel calculado.

### Matriz de Riesgo

| Dimensión           | Bajo Riesgo (Autonomía Total) | Medio Riesgo (Autonomía Parcial) | Alto Riesgo (Pregunta Humano) |
| ------------------- | ----------------------------- | -------------------------------- | ----------------------------- |
| **Seguridad**       | Sin PII, sin auth             | PII en staging                   | PII en prod, auth bypass      |
| **Breaking Change** | Feature flag OFF              | Feature flag ON                  | Sin feature flag              |
| **Datos**           | Read-only                     | Write non-critical               | Write critical / delete       |
| **Billing**         | Sin impacto                   | Mock/sandbox                     | Pagos reales                  |
| **Performance**     | < 10% impacto                 | 10-30% impacto                   | > 30% impacto                 |
| **Scope**           | < 5 archivos                  | 5-15 archivos                    | > 15 archivos                 |
| **Dependencias**    | Stable (> 30 días)            | Bleeding edge con flag           | Bleeding edge sin flag        |

### Algoritmo de Decisión

```javascript
function decidirAcción(cambio) {
  riesgo = evaluarRiesgo(cambio); // Calcular score 0-10

  if (riesgo < 3) {
    // Bajo riesgo: autonomía total
    implementar();
    documentarEnDecisionLog();
    reportarPostHoc();
  } else if (riesgo < 7) {
    // Medio riesgo: autonomía parcial
    propuesta = generarPropuesta(cambio);
    si (humanoAceptaRápido(propuesta)) {
      implementar();
    } else {
      preguntarConOpciones();
    }
  } else {
    // Alto riesgo: pregunta obligatoria
    preguntarConOpciones();
  }
}
```

### Protocolo de Evaluación

**Para cada cambio no cubierto, el agente debe:**

1. **Detectar:** Este cambio está cubierto por AGENTS.md?
   - Sí → seguir regla existente
   - No → evaluar riesgo

2. **Evaluar:** Calcular score de riesgo (0-10)
   - Cada dimensión aporta 0-2 puntos
   - Score < 3 = bajo, 3-7 = medio, > 7 = alto

3. **Actuar:** Según nivel de riesgo
   - Bajo: implementar + decision log
   - Medio: propuesta rápida o pregunta
   - Alto: pregunta con opciones A/B/C

4. **Documentar:** Decision log en `.harness/trace/decisions/`
   - Regla que no cubría
   - Score de riesgo
   - Justificación
   - Acción tomada

### Ejemplos

- Caso 1: Agregar librería de utilidades (< 5KB, stable)
  - Riesgo: 1 (bajo)
  - Acción: Autonomía total → agregar + decision log

- Caso 2: Experimentar con nuevo framework en staging
  - Riesgo: 4 (medio)
  - Acción: Propuesta rápida con flag → si humano acepta en 1 msg, implementar

- Caso 3: Cambiar tabla canónica de DB
  - Riesgo: 9 (alto)
- Acción: Pregunta obligatoria con opciones y migration plan

### Fallback

Si el agente no puede calcular riesgo con confianza:

- Default: pregunta al humano
- Agregar tag `[RIESGO-DESCONOCIDO]` en feedback log

---

_Manual operativo — no roadmap. Actualizar solo cuando cambia una invariante._
_Revisión factual: 2026-10-13. El estado de producto debe confirmarse contra código, schema, manifests y tests vigentes._
_Refactor flexibilidad: 2026-10-19 — añadidas secciones 18-21 para elasticidad dinámica._
