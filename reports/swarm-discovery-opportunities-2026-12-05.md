# Swarm Discovery — Oportunidades de Innovación y Capacidades

**Fecha**: 2026-12-05
**Objetivo**: Descubrir oportunidades de innovación, capacidades y activos monetizables del swarm de agentes, predictores y orquestador.

---

## 1. Estado Actual del Swarm

### 1.1 Agentes Ejecutables: 53

**Fuente de verdad**: `rust-autonomous-sidecar/src/agent_contracts.rs` (CONTRACTS)

**Clasificación por write_scope**:

| write_scope | Agentes | Propósito |
|-----------|---------|-----------|
| `read_only` | ~30 | Análisis, discovery, audit, QA, verificación |
| `workspace_write` | ~8 | Code generation, patch, document writing |
| `delegates_http` | ~10 | Browser, factcheck, research, casino, compass |
| `llm_generate` | ~3 | Creativity, context assembly (local LLM) |
| `service_control` | ~2 | Orchestration, service guardian |

**Agentes clave destacados**:

- **BrowserAgent**: QA visual real (Playwright) — screenshots, console logs, eval JS
- **DocsVerifierAgent**: Fact-check dogfooding del servicio B2B
- **ImprovementDiscoveryAgent**: Motor determinista de descubrimiento de mejoras (sin LLM)
- **UptimeSentryAgent**: Proof-of-Uptime con firma Ed25519 + hash-chain
- **CasinoGameAgent**: Delegación a rust-game-dev-sidecar (play-money B2B)
- **CodeGenerationAgent**: Codegen local con capability gate y Nervio coordination
- **CompassAgent**: Sentido direccional del swarm (delegate de Express Compass)
- **DebtTrackerAgent (DIANA)**: Tracking de deuda técnica
- **AutoRepairAgent (SPARK)**: Pipeline de reparación con propuestas accionables
- **ChronosAgent**: Orquestación de builds + DAG + manifiesto BICC

### 1.2 Contratos Declarativos

Cada agente tiene un contrato estático que declara:
- `purpose`: qué hace en una línea
- `task_types`: keywords de routing
- `inputs`/`outputs`: parámetros consumidos/produciendo
- `limits`: timeouts, caps, kill-switches, opt-ins
- `write_scope`: nivel de peligro
- `fallback`: qué usar si no está disponible
- `references`: docs/skills que detallan comportamiento

**Cobertura forzada**: `cargo test --lib agent_contracts` falla si un agente registrado no tiene contrato.

---

## 2. Predictores Disponibles (rust-prediction-sidecar :8087)

### 2.1 Módulos de Predicción

**Motor principal**: `prediction_engine.rs` + `unified_engine.rs`

**Predictores especializados**:

| Predictor | Dominio | Propósito |
|-----------|--------|-----------|
| `TimingPredictor` | performance | Predicción de duración de steps/tasks |
| `FatiguePredictor` | usage | Predicción de límite diario de pantalla |
| `BiologicalEngine` | biological | Predicciones biológicas con validation layer |
| `BusinessContextEngine` | business | Contexto de negocio para decisiones |
| `CryptoHealthEngine` | crypto | Salud de criptoactivos |
| `MarketResearchEngine` | market | Investigación de mercado |
| `EnsembleForecaster` | multi-domain | Ensemble de métodos con pesos aprendidos |
| `LearningEngine` | learning | Aprendizaje del battery regulator |
| `BatteryRegulator` | battery | Regulación del battery (calidad/legitimidad) |
| `WebResearchEngine` | research | Investigación web multi-fuente (19 providers) |

### 2.2 Validation Layer

**Validación activa** (verificado 2026-12-04):
- `PredictionValidator::for_domain` — valida contra métricas reales
- `validate_calibration()` — valida calibración vs historial
- Error margin, confidence interval, data sources declarados

**6/6 predictores marcados `ALREADY_VALIDATED`**.

### 2.3 Ensemble Forecaster

- Pesos por (dominio, método) persistidos en `.agents/state/ensemble_weights.json`
- Hedge update desde execution records del learning engine
- Strategy registry con overrides `promoted` (estrategias validadas)
- Backends estadísticos: domain_stats, recent_ema, global_stats
- Backend de física energética: lcoe_usd_mwh, capacity_factor, payback_years

---

## 3. Servicios/Activos Monetizables

### 3.1 FactCheck API (:8087 /api/v1/factcheck)

**Estado**: Producción, billing-ready

**Planes**:
- `free`: 10 req/día
- `pro`: 1000/día (default)
- `business`: 10K/día
- `enterprise`: ilimitado
- `credits`: pay-per-use (wallet, sin límite diario)

**Características**:
- Verificación soberana multi-país (~110 países)
- Estadísticas oficiales nacionales frescas (INE Uruguay, BCRA Argentina, etc.)
- RSS por país
- Evidencia web
- Salida schema.org ClaimReview (SEO-ready)
- Webhook fire-and-forget (monitoreo continuo, GovTech)
- Rate limit por minuto configurable
- GET /usage → consumo por key (billing)

**Monetización**: API tiers + pay-per-use credits.

### 3.2 Research API (:8087 /api/v1/predictions/research/query)

**Estado**: Producción, 19 providers en paralelo

**Proveedores**:
- Academic: arXiv, Semantic Scholar, OpenAlex, Europe PMC, Crossref, Unpaywall
- News: GDELT DOC 2.0, Google News RSS
- Dev: GitHub Search, crates.io, npm, Hugging Face, StackExchange
- Data: Wikidata
- Community: HackerNews, Reddit
- Web: Wikipedia, DuckDuckGo, Brave Search

**Características**:
- Query planner por categorías
- Circuit breaker
- Caché
- Corroboración cruzada entre fuentes
- Auth por API keys con tiers (billing-ready)
- `mode: "llm"` para síntesis con autocrítica local
- `learn: true` destila al dataset canónico

**Monetización**: API tiers + rate limiting por key.

### 3.3 Casino Games (rust-game-dev-sidecar :8090)

**Estado**: Implementado 2026-11-19, play-money B2B

**Juegos implementados**:
- Slots 5×3 (free spins, pozo progresivo)
- Slots 6×4 cascada (megaways)
- Slots reskin (demo de reskin = config+manifest)
- Ruleta europea
- Crash
- Dice Under/Over
- Baccarat
- Mines
- Plinko

**Provably-fair**:
- Commit-reveal con ChaCha20Rng + blake3
- Server seed + client seed + nonce
- Verificación reproducible sin mutar estado

**Modelo B2B**:
- Vender juegos a operadores licenciados (NO operar casino propio)
- Licencia de contenido B2B
- Paquetes vendibles via GameManifest

**Monetización**: Licencias B2B de juegos a operadores.

### 3.4 ByeBut Studio (Generador de Apps)

**Estado**: MVP interno, auth admin

**Pipeline**:
- Prompt NL → PromptInterpreter (LLM local o heurístico)
- → AppBlueprint (Zod-validado)
- → GeneratorEngine.generateFromBlueprint() (determinista)
- → AdvancedGeneratorIntegration (quality/security/docker/cicd/tests/docs)
- → verificationPipeline (tsc → eslint → jest → RLS → rustc)
- → llmRepairLoop si falla (Ollama qwen2.5-coder:7b, máx 3 iteraciones)
- → download vía /api/v1/generator/apps/:id/download

**Modos**:
- `STUDIO_NO_LLM=on`: interpretation 100% heurística
- `STUDIO_REPAIR_MODE=deterministic`: repair mecánico por código de error
- `STUDIO_VERIFY_NPM_INSTALL=on`: npm install en temp dir de verificación

**Monetización**: SaaS de generación de apps (pendiente go-to-market).

---

## 4. Orquestador del Swarm

### 4.1 Workflow Engine (Goal Pipeline)

**Endpoints**:
- `POST /api/v1/subagents/goal` — objetivo en lenguaje natural → plan → ejecución
- `POST /api/v1/subagents/pipeline` — pasos explícitos sin planning

**Características**:
- PlanningAgent descompone goals consultando predictor :8087
- Pasos convertidos a Tasks ejecutables
- `depends_on` por índice (solo hacia atrás)
- `context_from_results` → pasos ven resultados anteriores (síntesis)
- `execute_steps_parallel` → pasos concurrentes por fase
- FailurePropagator → steps con deps fallidas se skipean honestos

### 4.2 Policy Engine (Strategy Gate)

**Portfolio**: `.harness/strategy/portfolio.json` (schema v2)

**Ejes estratégicos**:
- Revenue
- Traction
- Funding ANII
- Tech debt

**Modos**:
- Advisory (default): nunca bloquea, reporta match + score
- Strict (`BYEBUT_STRATEGY_GATE=strict`): puede rechazar tareas unmapped

**Evaluación**:
- Cada Task/Goal puntuado contra objetivos ponderados
- `strategy_assessment` adjunto a cada `SubagentResult`
- `weighted_score` 0-100, `confidence` (high/medium/low/unmapped)
- `requires_human_approval` propagado desde opportunity

### 4.3 Duo Engine (Proposer ↔ Verifier Debate)

**Pares canónicos** (DUO_PAIRS):
- `codegen-verify`: CodeGenerationAgent + DiffReviewAgent/UnitTestAgent/CompilerFixAgent
- `analysis-duo`: análisis con verificación cruzada
- `docs-duo`: documentación con verificación
- `facts-duo`: facts con verificación
- `patch-verify`: patches con verificación
- `plan-verify`: planes con verificación
- `security-duo`: security con verificación

**Características**:
- Rondas acotadas (default 3, clamp 1..=5)
- Verifiers con tools reales (tests, cargo check, grep, servicios :8087)
- Veredicto determinista (`verdict.rs`)
- NO verifiers LLM opinando en el aire
- Cada ejecución pasa por predictor/capability gate/nervio/carbon/battery/learning
- Trazas en `.agents/data/duo/{task_id}.json` + `duo_traces.jsonl`
- Eventos `duo.round`/`duo.completed` al event bus

**Kill-switch**: `BYEBUT_DUO=off`

### 4.4 Supervisor (Restart Budget)

**Modelo**: uno-for-one, conservador

**Características**:
- Cada ejecución en `tokio::spawn` propio → panic no tumba orchestrator
- RestartBudget por agente (ventana deslizante, máx N restarts)
- RestartPolicy con backoff exponencial + full jitter
- `wall_budget` por intento → timeout → `handle.abort()`
- Éxito resetea contador de panics (mide crashes, no fallos de negocio)

**Defaults**:
- 3 restarts por agente cada 10 minutos
- Backoff ~U(0, 250ms * 2^n) capeado en 8s

---

## 5. Oportunidades de Innovación

### 5.1 Oportunidades de Monetización Inmediatas

#### A. FactCheck Enterprise Multi-Tenant

**Estado actual**: API tier básica (free/pro/business/enterprise)

**Innovación**:
- **Multi-tenant dashboard**: cada cliente ve su usage, quota, facturas
- **Webhook integrado**: monitoreo continuo de media (news outlets, GovTech)
- **Whitelabel API**: white-label para integradores B2B
- **Batch API**: verificar 100+ claims en un request (economía de escala)
- **SLA tiers**: 99.5%/99.9%/99.95% con compensación automática

**Capacidades existentes**:
- Auth por API keys ya implementado
- Rate limiting por minuto/día
- GET /usage → consumo por key
- Webhook fire-and-forget ya implementado
- ClaimReview schema.org ya listo para SEO

**Gap**: dashboard multi-tenant, batch API, SLA enforcement.

#### B. Research API para Datos Financieros

**Estado actual**: 19 providers, billing-ready

**Innovación**:
- **Financial data bundle**: oracles Binance, FX, índices Stooq, metales XAU
- **API streaming**: WebSockets para datos en tiempo real (crypto, FX)
- **Custom feeds**: feeds personalizados por cliente (p.ej. solo cripto latam)
- **Alertas**: webhooks cuando una fuente reporta data nueva
- **Historical data**: acceso a histórico de queries de un cliente

**Capacidades existentes**:
- Oracles crypto/FX/índices ya implementados
- Query planner por categorías
- Caché + circuit breaker
- Auth por API keys

**Gap**: streaming WebSocket, custom feeds, alertas, histórico.

#### C. Casino Games B2B Marketplace

**Estado actual**: 9 juegos, provably-fair, B2B-ready

**Innovación**:
- **Marketplace de paquetes**: catálogo de juegos con pricing dinámico
- **White-label deployment**: despliegue one-click para operadores
- **A/B testing framework**: test de configuraciones de juegos (RTP, volatility)
- **Analytics dashboard**: métricas de jugador, revenue, retention
- **Custom game requests**: generator automático de juegos custom (CasinoGameAgent)

**Capacidades existentes**:
- 9 juegos implementados
- Provably-fair con commit-reveal
- GameManifest para paquetes vendibles
- CasinoGameAgent orquesta generación vía swarm

**Gap**: marketplace UI, white-label deployment, A/B testing, analytics.

#### D. Studio SaaS con Planes

**Estado actual**: MVP interno, auth admin

**Innovación**:
- **Freemium**: 1 app/mes gratis, pay por app extra
- **Team plans**: colaboración multi-usuario
- **Deployment hosting**: deploy automático a Vercel/Railway/Hetzner
- **Template marketplace**: templates de apps pre-generadas
- **Custom LLM fine-tune**: fine-tune del LLM con stack del cliente

**Capacidades existentes**:
- Pipeline end-to-end verificado
- Modo 100% determinista (sin LLM)
- Repair mecánico (sin LLM)
- Battery loop de aprendizaje

**Gap**: pricing tier enforcement, team collaboration, deployment hosting, marketplace.

### 5.2 Oportunidades de Innovación Técnica

#### A. Agent Marketplace Interno

**Estado actual**: 53 agentes, contratos declarativos

**Innovación**:
- **Capability marketplace**: exponer capabilities como productos internos
- **Agent composition**: composición de agentes como building blocks
- **Performance leaderboard**: ranking de agentes por éxito/latencia/costo
- **Auto-tuning**: auto-ajuste de parámetros de agentes basado en historial
- **Agent eviction**: evictar agentes poco usados o fallidos

**Capacidades existentes**:
- Contratos declarativos por agente
- Métricas vivas en event hub
- Prediction bridge con feedback loop
- Learning hook al battery

**Gap**: marketplace UI, composition DSL, leaderboard, auto-tuning logic.

#### B. Prediction-as-a-Service

**Estado actual**: predictores especializados, ensemble forecaster

**Innovación**:
- **Public API**: exponer predictores como API pública
- **Custom models**: fine-tune de predictores por cliente
- **Batch prediction**: batch predictions en una request
- **Real-time streaming**: predictions streaming (p.ej. para trading)
- **Explainability**: SHAP/LIME values para explicar predictions

**Capacidades existentes**:
- TimingPredictor, FatiguePredictor, BiologicalEngine, etc.
- EnsembleForecaster con pesos aprendidos
- Validation layer con calibración
- Strategy registry con overrides

**Gap**: API pública surface, fine-tune per client, batch endpoint, streaming.

#### C. Duo Engine Auto-Activation

**Estado actual**: duo manual o vía DUO_PAIRS

**Innovación**:
- **Auto-duo tasks**: activar duo automáticamente para tareas mutantes
- **Smart verifier selection**: elegir verifiers dinámicamente por task_type
- **Confidence threshold**: si proposer confidence < threshold → auto-duo
- **Cost-aware duo**: limitar duo por costo (tiempo, compute)
- **Duo analytics**: dashboard de, tiempo extra, value agregado

**Capacidades existentes**:
- Duo Engine implementado
- DUO_PAIRS canónicos
- `BYEBUT_DUO_AUTO` para auto-activación
- Trazas completas en `.agents/data/duo/`

**Gap**: smart verifier selection, confidence threshold integration, cost model, analytics UI.

#### D. Nervio Multi-Process Coordination

**Estado actual**: hook activo en autonomous sidecar, commits proceso-local

**Innovación**:
- **Multi-process coordination**: coordinar writes entre múltiples sidecars
- **Distributed lock manager**: lock manager distribuido (Redis etcd)
- **Conflict resolution**: auto-resolución de conflictos (merge strategies)
- **Rollback cluster-wide**: rollback cluster-wide si un step falla
- **Nervio observability**: dashboard de commits, conflicts, rollbacks

**Capacidades existentes**:
- nervio_hook en autonomous sidecar
- Commitments proceso-local
- Events `write_intent`, `implement`, `handoff`
- CLI `scripts/nervio/monitor-nervio.mjs`

**Gap**: distributed lock manager, conflict resolution logic, cluster-wide rollback, observability UI.

### 5.3 Oportunidades de Capacidades Emergentes

#### A. Capability Loop Automatizado

**Estado actual**: capability-ledger.mjs genera 58 capabilities con scores

**Innovación**:
- **Continuous improvement loop**: loop continuo de mejora de capabilities
- **Auto-execution**: ejecución automática de propuestas de mejora
- **Priority queue**: cola de prioridades basada en score + negocio
- **Stopping criteria**: criterios de parada (target score, budget)
- **Impact measurement**: medición de impacto de cada mejora

**Capacidades existentes**:
- Capability ledger con scores
- ImprovementDiscoveryAgent con proposals
- Proposal-loop.mjs con execute + record_outcome
- Circuit breaker por pattern

**Gap**: continuous scheduler, priority queue, stopping criteria, impact measurement.

#### B. Multi-Agent Workflows Componibles

**Estado actual**: Goal Pipeline + Pipeline Steps con depends_on

**Innovación**:
- **Workflow DSL**: DSL declarativo para workflows complejos
- **Workflow library**: librería de workflows predefinidos (CI/CD, audits, etc.)
- **Workflow versioning**: versionado de workflows con rollback
- **Workflow monitoring**: dashboard de ejecución de workflows
- **Workflow templates**: templates parametrizables por vertical

**Capacidades existentes**:
- Goal Pipeline con depends_on
- context_from_results para síntesis
- execute_steps_parallel
- FailurePropagator

**Gap**: DSL syntax, library, versioning, monitoring UI, template system.

#### C. Swarm Self-Healing

**Estado actual**: Supervisor con restart budget, ServiceGuardian con circuit breaker

**Innovación**:
- **Auto-detection**: detección automática de degradación de servicio
- **Auto-remediation**: remediación automática (restart, re-deploy, scale)
- **Health probes**: health probes profundas (no solo HTTP 200)
- **Chaos engineering**: chaos engineering integrado (chaos monkeys)
- **Self-optimization**: auto-optimización de recursos (scale up/down)

**Capacidades existentes**:
- Supervisor con restart budget
- ServiceGuardian con circuit breaker
- UptimeSentry con health checks
- Compass con estado del sistema

**Gap**: auto-detection logic, remediation actions, deep health probes, chaos integration, auto-scaling.

#### D. Battery-Powered Knowledge Distillation

**Estado actual**: battery con quality/legitimacy reports, learning loop

**Innovación**:
- **Auto-distillation**: destilación automática de conocimiento a skills
- **Skill marketplace**: marketplace de skills generadas desde battery
- **Knowledge graphs**: knowledge graphs de dominios cruzados
- **Zero-shot transfer**: zero-shot transfer a nuevos dominios
- **Human-in-the-loop**: human-in-the-loop para validación de knowledge

**Capacidades existentes**:
- Battery con quality/legitimacy
- Learning loop al battery
- Skills con triggers
- Knowledge distill skill

**Gap**: auto-distillation pipeline, marketplace UI, graph construction, zero-shot logic, HITL interface.

---

## 6. Priorización de Oportunidades

### 6.1 Quick Wins (1-2 semanas)

1. **FactCheck Batch API** — extender /api/v1/factcheck para 100+ claims
2. **Casino Marketplace UI** — catálogo básico de juegos con pricing
3. **Capability Loop Scheduler** — scheduler continuo para capability-ledger
4. **Duo Analytics Dashboard** — dashboard básico de duo traces

### 6.2 Medium Term (1-2 meses)

1. **Research API Streaming** — WebSockets para crypto/FX en tiempo real
2. **Studio Freemium Plans** — implementación de pricing tiers
3. **Agent Marketplace Internal** — marketplace de capabilities
4. **Workflow DSL** — DSL para workflows componibles

### 6.3 Long Term (3-6 meses)

1. **Prediction-as-a-Service Public** — API pública de predictores
2. **Nervio Multi-Process** — coordinación distribuida de writes
3. **Swarm Self-Healing** — auto-detection + auto-remediation
4. **Battery-Powered Skills** — marketplace de skills generadas

---

## 7. Próximos Pasos Recomendados

1. **Validación de demanda**: entrevistar prospects para FactCheck Batch, Research Streaming, Casino Marketplace
2. **MVP de monetización**: implementar 1-2 quick wins y validar pricing
3. **Technical debt**: cerrar gaps técnicos (distributed lock manager, conflict resolution)
4. **Observability**: mejorar dashboards para capabilities, duo, workflows
5. **Documentation**: actualizar docs de pricing, deployment, go-to-market

---

**Generado por**: Session discovery 2026-12-05
**Fuentes**: AGENTS.md, STATE.md, SUBAGENT_REGISTRY.md, AGENT_CONTRACTS.md, FACTCHECK_API.md, RESEARCH_API.md, CASINO_GAMES.md, STUDIO.md, código fuente de rust-autonomous-sidecar, rust-prediction-sidecar
