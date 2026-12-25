> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Análisis integral del ecosistema ByeBut — agentes, capacidades, velocidad y hoja de ruta

> **Fecha**: 2026-11-22
> **Autor**: Devin (análisis propio del repo, evidencia de disco)
> **Alcance**: sistema de agentes (swarm dev :8084 + swarm-harness/Nervio del producto), repo completo, velocidad, comunicación/red, benchmark competitivo, auditoría visual, roadmap de innovación.
> **Método**: lectura de código + reports + verificación en vivo (8/8 servicios UP al momento del análisis: :3002, :8080, :8084, :8085, :8087, :8090, :8091, :8092). Donde el disco contradice docs viejos, gana el disco.
> **Propósito dual**: (1) mapa de capacidades y fricción para priorizar trabajo; (2) **marco de comparación** — cuando corras el análisis de TU sistema de agentes, usá la §10 como checklist para producir output comparable punto por punto.

---

## 1. Resumen ejecutivo

ByeBut no tiene "un" sistema de agentes: tiene **tres sistemas de agentes conviviendo** más un harness de gobernanza:

1. **Swarm de desarrollo** (`rust-autonomous-sidecar` :8084): 45 subagentes especializados que auditan, predicen, escriben parches, delegan en otros sidecars y aprenden vía battery. Es la pieza más madura y la que más datos reales tiene.
2. **Swarm de producto** (`rust-sidecar` :8080 + `rust-sidecar-core` :8091): agentes de dominio (Curfew, CO2, Security, Relay — los "5 Superpoderes" y Swarm Orchestrator de familias/salud/etc.) gobernados por **swarm-harness** (PolicyEnvelope, sensores, GateDecision, correcciones, pruebas ZK) y **Nervio** (sistema nervioso determinista: ownership por células, commitments, verify-gate, medulla sin LLM).
3. **Cerebro de inferencia** (`rust-llm-sidecar` :8092 "ByeBut Engine"): llama.cpp/Ollama-compatible, ByeBut Fusion (sesiones multi-modelo main+sidekick con delegación y compactación), billing, model routing aprendido.
4. **Orquestación de predicción** (`rust-prediction-sidecar` :8087): 25+ módulos (ensemble forecaster, strategic, market research, factcheck, web research multi-provider, biological, fatigue…), learning engine, battery regulator.

**La lectura honesta en una frase**: la arquitectura es más grande y más ambiciosa que cualquier competidor open-source que hayamos relevado, pero la **densidad de ejecución real** es baja — la mayoría de los agentes tienen contratos válidos y pocas o ninguna ejecución medida. La ventaja competitiva real hoy no es la cantidad de agentes sino el **stack soberano local completo** (inferência + swarm + governance + productos verticales + billing propio) que ningún framework del mercado ofrece integrado.

---

## 2. Inventario verificado del sistema de agentes

### 2.1 Swarm de desarrollo (:8084) — `SubagentOrchestrator`

- **45 agentes registrados** (`GET /health` → `subagents_count: 45`; `dataset_examples: 142203`).
- **44 contratos declarativos** en `agent_contracts.rs` (propósito, task_types, inputs/outputs, límites, write_scope, fallback). Test `cargo test --lib agent_contracts` fuerza cobertura — verde al 2026-11-23.
- **Routing**: `resolve_agent_with_prediction` en `subagents/mod.rs` — reglas por substring sobre `task_type`, orden-dependientes, con un scaffold de prediction-based routing marcado `TODO` (no implementado de verdad).
- **Capability gate central**: `execute_for_agent` aplica `repair_policy::gate` a agentes con `write_scope` `workspace_write|service_control` → los que escriben devuelven **HTTP 202 `PENDING_APPROVAL`** + `approval_id`; se aprueban vía `POST /subagents/repair-approvals/{id}/decision` y se re-ejecutan una sola vez. Fix reciente: se clona la task sin `approval_id` antes de despachar (los schemas estrictos fallaban siempre).
- **PredictionBridge** (:8084 → :8087): predice performance por task_type antes de ejecutar; cada resultado publica `payload.prediction` al event bus → calibración predicho-vs-real medida (MAE por agente en `/capacity`).
- **Event bus**: Redis Streams `byebut:agent_events` (3.690 eventos al momento del análisis) + stats en memoria con autosave/restore atómico (`.local-runtime/event-stats.json`, cap 30 días).
- **Schedulers activos**: smoke probes cada 15min (`BYEBUT_SMOKE_INTERVAL_SECS=900`), maintenance sweep diario (`BYEBUT_MAINTENANCE_INTERVAL_SECS=86400`), mission scheduler (`business-intelligence` cada 24h), dataset refresher cada 600s, battery verifier cada 6h, calibration monitor.
- **Agentes por categoría real** (verificado en `subagents/`):
  - _Delegados HTTP_ (los que más ejecutan): ObservabilityAgent (→Alertmanager+stats), CasinoGameAgent (→:8090), PredictionsAgent/WebSearch/Documentation/ContextBroker (→:8087 research), WiringAuditAgent (→Express :3002), FusionDelegateAgent (→:8092 fusion), EnvMesh, DocFreshness, GuardianBriefing.
  - _Deterministas locales_: AutoDiscovery, CodeAnalysis, RepoInspector (grep), SemanticReview, DiffReview, ContextAgent, DebtTracker (DIANA), CompilerFix, MigrationValidator, WarningCleaner, PatchAgent (auto-modificación quirúrgica), WorkspaceWriter, UptimeSentry (Proof-of-Uptime firmado Ed25519+hash-chain→Express), ServiceGuardian (restart con circuit breaker), OutputTransformer.
  - _LLM/RAG_ (PanelRagAgent ×5: Insights/Technology/Market/Workflow/Creativity), PlanningAgent, CodeGenerationAgent (Ollama local, write acotado), SecurityAgent (GUARDIAN).
  - _Runners de testing reales_: UnitTest/IntegrationTest/E2E/Performance/Security/Accessibility — ejecutan cargo/npm/pytest/playwright reales con timeout.

### 2.2 Swarm de producto (:8080/:8091) — swarm-harness + Nervio

- **`swarm-harness`** vive en `rust-sidecar-core/crates/swarm-harness` y está **integrado de verdad**: `swarm_integration.rs` (GLOBAL_HARNESS), `api/swarm_gate.rs`, `api/zkp.rs`, `api/zkp_relay_auth.rs`. NO es el directorio `SWARM_HARNESS/` de raíz (eso es la spec/origen con adapters Python/Node).
- Contrato por dispatch: `PolicyEnvelope` por tenant+agent, 8 sensores (autonomy, scope, zero-knowledge, envelope size, rate limit 60/min, learning bound ±5%, PII, claim-check), `GateDecision` ∈ {Observe, RecordOnly, NeedsApproval, Execute, Block}, hasta 3 desvíos → Correction (Drop/RevertLearning/RejectEnvelope/StopAskHuman). Autonomía default **Shadow**; Full opt-in.
- **Nervio** (`rust-sidecar/crates/nervio` + `.nervio/`): médula determinista que enforcea ownership de paths por célula (12 células de dominio: rust-sidecar, web, docs, skills…), commitments, verify-gate con comandos configurables, handoff, kill. Estado real en `.nervio/` (decisions.jsonl, graph.json, cells/). `nervio_hook.rs` en :8084 reporta intent/pre+post. Gate bloqueante opt-in `BYEBUT_NERVIO_GATE=on`.
- **Distinción clave**: el harness+nervio gobiernan el swarm de PRODUCTO (agentes que mueven features de familias/seguridad); el swarm :8084 se gobierna a sí mismo con `repair_policy::gate` + contracts. **No hay un solo plano de control unificado** — es la principal brecha de cohesión.

### 2.3 Cerebro LLM (:8092) — ByeBut Engine + Fusion

- Inferencia llama.cpp con API compatible Ollama+OpenAI (`/api/embed`, `/v1/chat/completions`), billing por tokens, model routing aprendido (`llm_requests.task_type`), timeout configurable `BYEBUT_LLM_REQUEST_TIMEOUT_SECS`.
- **ByeBut Fusion** (`fusion.rs`): sesiones multi-modelo main+sidekick (default coder:7b + 1.5b), delegación `[DELEGATE]`, compactación con rotación, costo proxy, caché `LlmCache` 24h.
- **Realidad de hardware**: en CPU local, ~0.3-17s por request según modelo/tamaño — `CodeGenerationAgent` NO es viable para regenerar archivos grandes (502s timeouts); la guía operativa es delegar ediciones quirúrgicas a PatchAgent.

### 2.4 Predicción y aprendizaje transversal

- **:8087 prediction_modules** (25+): ensemble_forecaster, strategic, market_research_engine, factcheck, web_research (19 providers paralelos, query planner, circuit breaker, corroboration score), biological_engine, fatigue, timing, multi_domain, unified_engine, repo_context, validation/.
- **Battery** (`rust-shared-modules/src/learning/battery.rs`): SFT records + dedup + quality gate + fine-tune export + regulator cada 6h. Dominios: `self_generated/*` (factcheck_learning, swarm_calibration, swarm:wiring, research_learnings, prediction_feedback…).
- **Señal real vs ruido**: `prediction_feedback.jsonl` 53.575 records pero **~92% es `selfplay:timing`** — la señal de agentes es minoritaria. Hay que filtrar antes de entrenar.
- **Calibration** (`reports/swarm-calibration-latest.json`): value_score heurístico = success_rate × ejecuciones × latencia × (1-MAE). 11 agentes "útiles", 1 noise (SecurityTestAgent 0%), resto gated o sin demanda.

---

## 3. Velocidad real (medida, no estimada)

| Métrica                               | Valor                                                                                                                                                                     | Fuente                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Smoke probes swarm                    | 7/7 OK en **34.7s**                                                                                                                                                       | calibration report            |
| Maintenance sweep                     | 17/17 probes en **~168s wall**                                                                                                                                            | swarm-maintenance-latest.json |
| Agent p95 (los que corren)            | Observability 3.3s · Casino 3.0s · Predictions 7.9s · Documentation 8.4s · ContextBroker 16.3s · WebSearch 13.2s · WiringAudit 26.8s · DocFreshness 44.5s · EnvMesh 74.5s | calibration                   |
| Mission business-intelligence         | 5 pasos, **32s** total                                                                                                                                                    | log vivo 09:29                |
| Ejecución agentica típica             | 20ms-3.7s (predicción ~2ms, routing ~360ms)                                                                                                                               | stage_timings en vivo         |
| LLM benchmark qwen2.5:1.5b code_patch | **17.6s** CPU                                                                                                                                                             | llm-benchmark-2026-11-22      |
| API Express autenticada               | p50 ~85-175ms (auth cache ya aplicado)                                                                                                                                    | STATE.md iteración 0          |
| Carga Express                         | 200 concurrentes, 0 errores, ~139 req/s                                                                                                                                   | STATE.md                      |
| Readiness probes                      | timeout 1.5s por sidecar, body JSON validado                                                                                                                              | STATE.md                      |

**Cuellos de botella identificados**:

- **Ollama en CPU**: ~0.3 tok/s efectivos en modelos grandes → generación de código por LLM local es lenta; mitigar con fast-tier (1.5b ~7s vs coder:7b ~27s-6min), caché LlmCache, y PatchAgent para ediciones.
- **Endpoints de stats del event bus**: `/capacity` global y `/events` colgaron >15-60s en dos ventanas del análisis y después respondieron en ms — stalls intermitentes no aislados (sospecha: trabajo bloqueante síncrono en workers durante reload del dataset de 142K ejemplos o smoke sweep). `?repo=` scoped responde en ~97ms siempre. **Watch item**, no bug confirmado.
- **DocFreshness (44.5s p95) y EnvMesh (74.5s p95)**: los agentes más lentos — ambos read-only deterministas; aceptable para tareas batch, no para path crítico.
- **prediction_feedback contaminado**: 92% selfplay → reentrenar con filtro de dominio antes de confiar en accuracy reportada.

---

## 4. Comunicación y red

```
Next.js :3000 ──proxy──> Express :3002 ──HTTP──> sidecars :8080-:8092
                              │                     │
                              ├─ Redis :6379 ───────┤ (rate limit, cache, streams)
                              ├─ Supabase (remoto) ─┤ (auth, PostgREST)
                              └─ WS server :8085 ───┘ (/ws, /landing/ws, broadcast)
```

- **Event bus dual**: Redis Streams `byebut:agent_events` (XADD fire-and-forget 5s timeout, nunca bloquea) + `EventHub` in-process con stats agregadas, dedup FIFO (cap 1.000), latencias percentiles reales (cap 200 muestras), calibración prediction↔outcome, persistencia atómica.
- **Consumer Redis**: XREAD BLOCK 5s, COUNT 100, default `"$"` (solo nuevos), `BYEBUT_EVENTS_FROM=0` permite replay completo — útil para reconstruir stats tras pérdida.
- **Capas de gobernanza**: capability gate (:8084) + swarm-harness GateDecision (vía `rust-sidecar-core` :8091, producto) + nervio medulla (ownership/verify) + capability contracts + battery quality gate. **Cinco capas de control, cada una en un plano distinto.**
- **Auth entre servicios**: `X-Sidecar-Key` (`SIDECAR_API_KEY`) en sidecars; `x-internal-token` en Express interno (UptimeSentry ingest verificado 403/201); JWT Supabase en API pública con cache 60s.
- **Readiness real**: `/ready` chequea sidecars configurados (`READINESS_SIDECARS`), exige JSON válido, publica `sidecar.unhealthy/recovered` al bus.

---

## 5. Benchmark competitivo

_Fuentes: web, nov-2026. Los frameworks cambian rápido — re-verificar antes de decisiones de arquitectura._

| Dimensión                     | ByeBut                                                                                                                                      | LangGraph / CrewAI / AutoGen→MS Agent Framework                                                                                      | Ollama/llama.cpp/vLLM  | Google Fact Check API                                                                     | ClaimBuster                             | Layer/Scenario/Rosebud  | v0/Bolt/Lovable    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------- | ------------------ |
| **Orquestación multi-agente** | 45 agentes Rust + contracts + gate + prediction bridge + event sourcing                                                                     | Frameworks maduros: graphs (LangGraph), crews jerárquicos (CrewAI), conversaciones (AutoGen→maintenance, sucesor MS Agent Framework) | N/A (runtime)          | N/A                                                                                       | N/A                                     | N/A                     | N/A                |
| **Gobernanza/autonomía**      | **Único con**: policy envelopes, ZK proofs, sensores deterministas, autonomy levels Shadow→Full, verify-gate, ownership por paths           | Guardrails manuales por framework; human-in-the-loop                                                                                 | N/A                    | N/A                                                                                       | N/A                                     | SOC2/SSO en Layer       | SOC2 en v0         |
| **Inferencia**                | Local llama.cpp multi-modelo + Fusion main+sidekick + routing aprendido                                                                     | Depende del provider (cloud)                                                                                                         | Referencia del runtime | N/A                                                                                       | N/A                                     | Cloud GPU               | Cloud              |
| **Fact-check**                | Pipeline claim→stats nacionales→WB→RSS→research 19 providers→veredicto + ClaimReview + billing MP + wallet créditos + bot WhatsApp/Telegram | N/A                                                                                                                                  | N/A                    | Solo busca ClaimReview existentes (no verifica de origen); markup removido de Search 2025 | Solo check-worthiness score 0-1, inglés | N/A                     | N/A                |
| **Datos/privacidad**          | **100% local-first**: prompts nunca salen; sovereign por diseño                                                                             | Cloud por defecto; self-host posible pero DIY                                                                                        | Local                  | Cloud Google                                                                              | Cloud académico                         | Cloud                   | Cloud              |
| **Velocidad**                 | Determinista ms; LLM local 7-60s según modelo/tarea                                                                                         | Similar o mejor con APIs cloud                                                                                                       | Referencia             | API REST rápida                                                                           | API rápida                              | Cloud GPU rápido        | Cloud              |
| **Productos verticales**      | 12+ verticales (familias, escuela, salud, gobierno, retail, casino, ESG, web3, video…) + blockchain L1 + device agent                       | N/A                                                                                                                                  | N/A                    | N/A                                                                                       | N/A                                     | Assets/juegos solamente | Apps web solamente |
| **Madurez/ecosistema**        | 1 dev, ~450 route files, 372K líneas Rust monolito — **bus factor 1**                                                                       | Comunidades grandes, docs, enterprise                                                                                                | Enorme                 | Google                                                                                    | Academia                                | Startups con funding    | Vercel/StackBlitz  |

### Ventajas defensibles reales

1. **Sovereign stack completo**: nadie ofrece inferencia local + swarm gobernado + productos verticales + billing propio en un solo repo. bolt.diy permite LLM local pero sin swarm ni governance.
2. **FactCheck B2B con economía completa**: verificación original (no solo búsqueda), stats oficiales por país, tiers, créditos prepagos, webhook firmado, bot WhatsApp/Telegram, ClaimReview — Google solo indexa lo que otros verificaron.
3. **Proof-of-Uptime firmado on-chain-ready**: uptime checks con hash-chain Ed25519 — diferencial enterprise verificable.
4. **Aprendizaje propio**: battery SFT + prediction calibration + meta-learning hooks del IDE — los frameworks genéricos no aprenden de TU repo.

### Debilidades honestas vs competencia

1. **Calidad LLM local en CPU**: un API cloud (GPT/Claude/Gemini) es 10-100× más capaz por token; ByeBut compensa con routing inteligente y trabajo determinista, pero la brecha de razonamiento es real.
2. **Sin evals públicos**: no hay benchmark comparable publicado (SWE-bench style) para demostrar que el swarm rinde.
3. **Un solo operador**: frameworks tienen comunidades; si el proyecto se abre, el onboarding es brutal por tamaño.
4. **AI app builders** (v0/Bolt/Lovable) tienen pulido de UX y publish en 1 click que Studio no iguala todavía.

---

## 6. Auditoría visual / diseño

**Inventario real** (`landing-next/src`): 822 archivos de componentes, ~60 rutas App Router públicas + 18 dashboards + 10 sub-rutas `/ide`.

**Fortalezas existentes**:

- Sistema de landing por verticales: `VerticalLandingTemplate` + `VerticalPricingCards` + `VerticalROICalculator` + `VerticalTrustBenefits` + `SEGMENT_METADATA` (12 segmentos) — arquitectura de contenido escalable.
- Capa interactiva propia: `interactive/` (CursorGlow, ScrollReveal, UnfoldingHeader, MorphingButton, WheelPhysics, FluidCard, HoverCardTilt, SlidingTabs, AdaptiveGrid, ThemeSwitcher) — muchas con stories.
- Identidad 3D: `avatar3d/` (Avatar3D + rig + emotes), `OrbitaGlobe`/`OrbitaExperience`, `CasinoScene3D`, `topology-3d` en IDE.
- Casino UI con game-feel + audio propio (`casinoAudio.ts`), reporte `CASINO_UX_SWARM_REPORT_2026-11-22`.
- SEO/AEO serio: JSON-LD (Organization/Product/FAQ/Breadcrumb), `llms-full.txt`, manifest, landing por segmento.
- Performance consciente: code-splitting below-the-fold con SSR, hooks de analytics/predictor en landing.

**Brechas visuales**:

- ~50 componentes de `components/dashboard/dashboard/*` y paneles IDE (FloatingPanel ~40 archivos, NeuralMediaStudioPanel salvo TimelineTab, AutonomousAgentPanel, etc.) **huérfanos** — existen completos, solo `.stories.tsx`, no montados en `IDEDashboard`.
- Inconsistencia probable entre landings verticales (template ayuda pero cada config es manual).
- No hay design system formal documentado (tokens,Spacing, tipografía) — tokens implícitos en Tailwind/CSS modules.
- La parte "extraordinaria" visual hoy es la landing + casino + orbita; los dashboards de verticales son funcionales pero no distintivos.

**Oportunidad de diferenciación**: convertir el swarm en una _visualización viva del sistema nervioso_ (Nervio graph.json + event bus → UI reactiva) — nadie muestra su propia cognición. Eso es marca, no decoración.

---

## 7. Fricción y deuda detectada (lo que resta velocidad)

| #   | Fricción                                                                                                                                                                                                                                                                                                                                                                                  | Impacto                                                          | Evidencia                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| F1  | **27→11 agentes con 0 ejecuciones** (post-sweep): los gated (write/service_control/runners) dependen de demanda humana; los read_only pesados (Chronos, Nexus, Market, Planning, Technology, Workflow, Insights, OutputTransformer, Security, AutoDiscovery, AutoRepair, CodeAnalysis, DebtTracker, CompilerFix, MigrationValidator, ContextAgent…) tienen contrato pero nadie los invoca | Capacidad instalada sin uso                                      | calibration post_wiring                                |
| F2  | **Routing por substring orden-dependiente**: fragile — "technical_debt" contenía "tech" y rutaba mal (ya parchado caso a caso); cualquier keyword nueva puede romper otro agente                                                                                                                                                                                                          | Misrouting silencioso                                            | `resolve_agent_with_prediction` + comentarios de fixes |
| F3  | **Prediction-based routing es scaffold**: `use_prediction` loguea "habilitado (scaffolding)" y sigue rule-based                                                                                                                                                                                                                                                                           | El predictor no decide routing                                   | mod.rs:348-354                                         |
| F4  | **92% de prediction_feedback es selfplay:timing**                                                                                                                                                                                                                                                                                                                                         | Señal de aprendizaje contaminada                                 | calibration honest_caveats                             |
| F5  | **Dos planos de control no unificados**: capability gate (:8084) vs swarm-harness/nervio (producto) vs repair_policy                                                                                                                                                                                                                                                                      | Cohesión parcial; onboarding mental alto                         | código                                                 |
| F6  | ~~SecurityTestAgent audits vacuos~~ **CERRADO 2026-11-22**: resuelve manifiesto hacia arriba + estados honestos + npm audit parsea JSON. **Hallazgo**: 56 vulns RustSec reales en workspace (triage pendiente)                                                                                                                                                                            | Métricas de seguridad ahora confiables                           | testing.rs + STATE.md                                  |
| F7  | **Stalls intermitentes en endpoints de stats** del event bus (>15-60s, luego ms)                                                                                                                                                                                                                                                                                                          | Observabilidad intermitente                                      | verificado en vivo                                     |
| F8  | **CodeGenerationAgent no viable en CPU** para archivos grandes (502s)                                                                                                                                                                                                                                                                                                                     | Capacidad de auto-codegen acotada a archivos chicos / PatchAgent | STATE.md bugfix                                        |
| F9  | **~50+ paneles/componentes huérfanos** en IDE/dashboard                                                                                                                                                                                                                                                                                                                                   | Código escrito sin usar = costo de mantenimiento                 | STATE_ARCHIVE §0.3                                     |
| F10 | **Git drift**: `origin/main` ~100+ commits atrás (dato 2026-11-11); branches con trabajo no mergeado                                                                                                                                                                                                                                                                                      | Riesgo de pérdida                                                | STATE.md §Git                                          |
| F11 | **Docs volátiles dispersos**: 613 archivos en docs/, convención de reescritura solo aplica a STATE.md                                                                                                                                                                                                                                                                                     | Drift doc↔código (mitigado por DocFreshnessAgent + wiring-audit) | ls docs                                                |
| F12 | **Monolito rust-sidecar ~35K líneas blockchain** con muchos módulos huérfanos (engines divinos, presentation_agent, swarm/, extraordinary/…)                                                                                                                                                                                                                                              | Superficie de ataque + confusión de ownership                    | STATE.md                                               |

---

## 8. Oportunidades de innovación (concatenar · cohesionar · fusionar · predecir)

Ordenadas por relación impacto/esfuerzo:

1. **Prediction-based routing real** (F3): el PredictionBridge ya predice score/confidence por task_type — conectarlo a `resolve_agent` con fallback rule-based. Los datos de calibración YA existen en el bus (`payload.prediction`). _Es el cambio con más "predict" real disponible._
2. **Unified control plane** (F5): exponer swarm-harness GateDecision como contrato común — que `repair_policy::gate` del :8084 delegue en el mismo vocabulario (Observe/RecordOnly/NeedsApproval/Execute/Block) en vez de solo PENDING_APPROVAL. Nervio ya tiene cells por dominio; mapear subagentes :8084 a cells para que la médula pueda vetar writes también ahí.
3. **Swarm observability as product**: Nervio graph + event bus + uptime proofs → dashboard vivo "sistema nervioso" en landing/IDE. Diferenciador visual único (ver §6).
4. **Filtar prediction_feedback** (F4): excluir `selfplay:*` del fine-tune/SFT o ponderarlo — mejora directa de calidad de la battery.
5. **SecurityTestAgent robusto** (F6): resolver manifest raíz hacia arriba, tool-missing honesto, scope por ecosistema (cargo audit en raíz workspace, npm audit en landing-next y server por separado — son dos package.json distintos).
6. **Auto-wiring de agentes 0-exec** (F1): en vez de esperar demanda, un "concierge" que mapee intents de usuario/verticales → task_types de agentes dormidos (MarketAgent→factcheck-market-analysis ya sugerido; PlanningAgent→roadmap generator del Studio).
7. **Fusion para código**: usar ByeBut Fusion (:8092) como motor de PatchAgent/CodeGenerationAgent con main=7b-coder + sidekick=1.5b — hoy PatchAgent depende de un solo modelo.
8. **Cross-sidecar RAG canónico**: el dataset canónico (142K ejemplos) solo alimenta PanelRagAgent; exponerlo como endpoint `/api/v1/subagents/context` para que Express/Next consulten contexto del repo en producción (hoy es solo dev-internal).
9. **Proactive maintenance**: los sweeps ya corren — agregar "digest" que convierta hallazgos de AutoDiscovery/WiringAudit/DocFreshness en misiones versionadas (`.agents/missions/`) automáticamente. Cierra el loop detectar→actuar sin humano.
10. **Game-feel engine reusable**: casino tiene juice/audio/3D; extraer a paquete `@byebut/game-feel` para que Studio genere juegos con la misma calidad out-of-the-box.

---

## 9. Roadmap priorizado (fases con gates medibles)

**Fase A — Señal limpia (esta semana)**

- [ ] F6 fix SecurityTestAgent (raíz de manifests + tool-missing honesto) — _hecho en esta sesión_
- [ ] F4 filtro `selfplay:*` en exports de battery/fine-tune
- [ ] F7 reproducir stall de stats endpoints con timing; si persiste, mover snapshots a `spawn_blocking` o cachear
- **Gate**: `cargo test --lib` verde + `POST /execute security_scan` devuelve audits reales en raíz

**Fase B — Routing inteligente (próxima iteración)**

- [ ] F3 conectar PredictionBridge a `resolve_agent` (fallback rule-based, `BYEBUT_PREDICTIVE_ROUTING=on`)
- [ ] F2 tests de regresión de routing: tabla task_type→agente esperada en `agent_contracts.rs`
- **Gate**: misrouting conocido = 0; prediction routing usado en ≥30% de tasks sin caída de success_rate

**Fase C — Cohesión de control (siguiente)**

- [ ] F5 vocabulario común de gate (:8084 repair_policy → swarm-harness GateDecision)
- [ ] Mapear subagentes :8084 a cells de Nervio (write_scope → paths ownership)
- [ ] F1 concierge de demanda para top-5 agentes 0-exec de mayor valor (Market, Planning, Nexus, Chronos, Insights)
- **Gate**: un solo vocabulario de decisión documentado en AGENT_CONTRACTS.md; ≥5 agentes dormidos con execs reales/semana

**Fase D — Diferenciación visible**

- [ ] §6: dashboard "sistema nervioso" vivo (Nervio graph + event stream → landing o /ide)
- [ ] Design tokens documentados + aplicar VerticalLandingTemplate a los 12 segmentos
- [ ] Montar 3-5 paneles huérfanos de alto valor en IDedashboard (FloatingPanel subset, AutonomousAgentPanel)
- **Gate**: demo navegable del swarm en vivo; Lighthouse de landing sin regresión

**Fase E — Producto (wedge ya elegido: FactCheck B2B)**

- [ ] Activar bot WhatsApp/Telegram (credenciales pendientes — ver STATE.md)
- [ ] Web Research API con billing propio (hoy keys manuales)
- [ ] Evals públicas de factcheck (precision/recall sobre claims etiquetados) — el gap más grande vs competencia

---

## 10. Marco de comparación — checklist para el análisis de TU sistema de agentes

Cuando corras tu sistema de agentes sobre este repo, pedile que responda **exactamente** estos puntos (mismos nombres de sección) para comparar contra este documento:

1. **Inventario**: ¿cuántos agentes/subagentes tiene, dónde viven (crate/servicio), qué contratos declaran, qué % tiene ejecuciones medidas? (Acá: 45 registrados, 44 contratos, ~34 con exec post-sweep, datos en `reports/swarm-calibration-latest.json`.)
2. **Gobernanza**: ¿qué mecanismos evitan que un agente dañe el sistema? (Acá: capability gate→202 approval, swarm-harness 8 sensores+GateDecision, nervio medulla ownership+verify, battery quality gate, write_scope por contrato.)
3. **Velocidad**: latencias p50/p95 por agente, tiempo de smoke/sweep/mission, benchmarks LLM. (Acá: tabla §3.)
4. **Comunicación**: ¿cómo se hablan los agentes entre sí y con el resto del sistema? (Acá: Redis Streams + EventHub + PredictionBridge→:8087 + FusionDelegate→:8092 + nervio_hook.)
5. **Aprendizaje**: ¿qué loops de feedback existen y qué tan limpia es la señal? (Acá: battery SFT, prediction calibration, meta-learning IDE — con la caveat del 92% selfplay.)
6. **Capacidades únicas**: qué puede hacer este sistema que un framework genérico no puede. (Acá: §5 ventajas defensivas.)
7. **Fricción**: top-5 cuellos de botella/deuda con evidencia. (Acá: §7 F1-F12.)
8. **Innovación posible**: qué concatenaciones/fusiones/predicciones faltan. (Acá: §8.)
9. **Visual**: qué tan distintiva es la capa visual y qué potencial tiene. (Acá: §6.)
10. **Veredicto comparativo**: para cada dimensión, quién gana y por qué — ByeBut vs tu sistema vs estado del arte.

**Regla de comparación**: si tu análisis contradice este documento en un hecho verificable (conteo de agentes, puertos, endpoints), gana el disco — y hay que corregir este doc en el mismo commit.

---

## 11. Notas de método y honestidad

- Los conteos de agentes/datos de reports corresponden a los JSON más recientes en `reports/` (2026-11-22); el swarm vivo puede haber acumulado más ejecuciones desde entonces.
- El benchmark competitivo es de nivel "feature comparison" — no hay evals cruzados ejecutados; las afirmaciones de frameworks rivales vienen de documentación pública y reviews (Arize, TELUS Digital, JetThoughts, docs oficiales).
- No se ejecutaron tests de carga ni se auditaron los ~350K líneas de Rust línea por línea; el análisis priorizó caminos calientes (routing, event bus, gates, endpoints de stats) y evidencia de reports/verificación en vivo.
- Servicios verificados UP durante el análisis: Express :3002, rust-sidecar :8080, autonomous :8084 (45 agentes, 142.203 ejemplos de dataset), prediction :8087, game-dev :8090, core :8091, llm :8092, ws-server :8085.
