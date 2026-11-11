# AUDITORÍA MAESTRA — ByeBut Remix

**Fecha**: 2026-11-10 · **Método**: 4 subagentes de exploración read-only (Rust AI stack, backend TS/Supabase, frontends, infra/IP/docs) + verificación directa de git log, reportes previos y documentos canónicos. Regla aplicada: **disco > documentos > memoria**.
**Baseline previo**: `reports/MASTER_AUDIT_2026-11-08.md` — esta auditoría mide el **delta real** desde entonces.

---

## 1. RESUMEN EJECUTIVO

| Dimensión             | Estado hoy (verificado)                                                                                                           | Delta vs 08-11                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace Rust        | ~105K líneas, `cargo check` verde, 0 `todo!()`/`unimplemented!()`, ~780 `#[test]`                                                 | Placeholders shared eliminados; deadlocks async fixeados; `SIDECAR_API_KEY` opt-in en 4 sidecars                                                               |
| Backend Express       | ~150 archivos de rutas / ~61.5K líneas en `server/routes/` + ~140 services; ~56 tests TS                                          | **Pentest real ejecutado 10-11**: 22 endpoints de payments sin auth corregidos (IDOR + refunds anónimos), subagents/training/CCA/autonomous tras `requireAuth` |
| Frontend              | `landing-next/` Next.js 16/React 19, ~135 rutas, ~90 API routes — la única app real                                               | `next build` ✅ 205 páginas, `tsc --noEmit` 0 errores; `lib/lib` y `hooks/hooks` eliminados; consolidación `(dashboard)` → `/dashboard/*`                      |
| Enjambre de agentes   | **12 agentes ejecutables reales** en :8084 + 6 engines (DIANA/SPARK/OMNI-TEST/NEXUS/CHRONOS/GUARDIAN)                             | Roadmap E2E generado por delegación real; 5 agentes del panel de predicciones siguen **inalcanzables**                                                         |
| Predictor + LLM       | `byebut-mistral` (Ollama local) + CanonicalRAG + WebResearchClient (7 APIs) + interpretation 2-pasos + validation Postgres-backed | Pipeline research→interpretación→flywheel implementado y smoke-testeado (26 findings, 5 fuentes, 102s)                                                         |
| Dataset canónico      | **16 JSONL / 908–929 ejemplos** en `.agents/training/canonical/`                                                                  | +Math2Corpus 636 ejemplos; 3 loops de auto-crecimiento activos                                                                                                 |
| Blockchain/Web3       | 2 implementaciones Solidity (~1.1K líneas, sin deploy) + `byebut-chain-node` MVP (~1.8K líneas, 20 tests)                         | Sin cambios — sigue siendo R&D, no producto                                                                                                                    |
| Valoración defendible | **$2M–$8M activo / $10M–$50M seed post-fix** (pre-revenue, $0 ARR)                                                                | Los docs internos siguen reclamando hasta $1.09T (UDLP) — desmentido por el propio repo                                                                        |

**Veredicto**: el proyecto maduró de "núcleo real + mucho humo" a "núcleo real + higiene P0 aplicada + seguridad endurecida". Lo que queda de humo se concentra en: (a) claims externos de valuación/patentes, (b) agentes/engines declarados pero inalcanzables o hardcodeados, (c) superficies satélite (UDLP, chain L1, marketplace, multi-domain prediction) que son R&D o stubs con nombre de producto.

---

## 2. ARQUITECTURA DEL SISTEMA (mapa real de servicios)

```
                         ┌─────────────────────────────────────────────┐
   Usuario ──► landing-next (Next.js 16, :3000 / Vercel)                │
              ~135 páginas · ~90 API routes propias · Supabase SSR auth │
              rewrites /api/v1/* → Express (catch-all corregido P0)    │
                         │                                             │
        ┌────────────────┼──────────────────┬──────────────────┐      │
        ▼                ▼                  ▼                  ▼      │
  Express server/   Rust sidecars     Ollama :11434      Supabase      │
  :3002 (tsx)       actix-web         byebut-mistral     Postgres+Auth │
  ~150 routers      :8080 core        4.4GB Q4 local     + Redis :6379  │
  ~140 services     :8083 media       + nomic-embed      (RLS sin       │
  MP/Stripe/dLocal  :8084 autonomous  + qwen2.5 tiering   verificar)   │
                    :8087 prediction                            │      │
                    :4040 gateway                               ▼      │
                         │                                  Postgres   │
                         ▼                                  (opcional) │
              Mercado Pago · Stripe · dLocal · Solana/x402            │
              WebAuthn · KYC · geo-block · rate-limit Redis           │
                         │                                             │
              WebSocket :8082 (REACTIVADO 10-11 con JWT Supabase)     │
```

**Puntos de entrada de datos de entrenamiento**: `.agents/training/canonical/*.jsonl` → `CanonicalDataset::load_repo()` en :8084 (reload en caliente `POST /api/v1/subagents/reload-dataset`, refresher cada 600s por mtime) y en :8087 vía `generate_with_rag`.

**Servicios auxiliares**: go-backend (~4.8K líneas Go, archivado en `_attic/`), BICC http-service + cache (:8080/:8088, Helm/K8s multi-region), game-dev-sidecar :8090, dev-core-gateway :4040 (reverse proxy), ai_predictor (CLI), device-agent (Python, Windows-only enforcement).

---

## 3. EL ENJAMBRE DE AGENTES — QUÉ ES REAL

### 3.1 `rust-autonomous-sidecar` (:8084) — el swarm

Hay **tres "conteos" inconsistentes** en el propio código:

| Registro                                            | Cantidad             | Qué es                                                                 |
| --------------------------------------------------- | -------------------- | ---------------------------------------------------------------------- |
| `agent_registry.rs` `register_initial_22_subagents` | 22 nombres           | **Metadata only** — índice de capacidades, la mayoría sin ejecutor     |
| `subagents/mod.rs` `AgentRegistry`                  | 22 nombres ruteables | `resolve_agent` puede devolver nombres sin ejecutor → "not registered" |
| `SubagentOrchestrator.agents`                       | **12 ejecutables**   | Lo único alcanzable vía HTTP (`list_agents` devuelve estos 12)         |

**Los 12 ejecutables — veredicto real**:

| Agente                         | Estado                 | Backend real                                                                                         |
| ------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------- |
| AutoDiscoveryAgent             | ✅                     | Scan fs/regex del codebase                                                                           |
| SecurityAgent (GUARDIAN)       | ✅                     | SAST `rust_shared_modules::guardian`                                                                 |
| TestExecutionAgent (OMNI-TEST) | ✅                     | Ejecuta tests reales cargo/go/pytest/npm con timeout y exit code                                     |
| DebtTrackerAgent (DIANA)       | ✅                     | AST scan + brief de remediación Ollama                                                               |
| AutoRepairAgent (SPARK)        | ✅                     | `shared::spark`                                                                                      |
| NexusAgent                     | ✅                     | `shared::nexus` mesh                                                                                 |
| ChronosAgent                   | ✅                     | `shared::chronos` build DAG                                                                          |
| PlanningAgent                  | ✅                     | Descomposición heurística (remapea nombres muertos → reales)                                         |
| PredictionValidationAgent      | ✅                     | Checks fs predictor vs docs de policy                                                                |
| InsightsAgent                  | ✅                     | Ollama `byebut-mistral` + CanonicalRAG                                                               |
| TechnologyAgent                | ✅                     | Ollama + **semantic RAG verificado** (`semantic_rag:true`, índice 929 vectores `nomic-embed-text`)   |
| DocumentationAgent             | ⚠️ **STUB REGISTRADO** | `investigation.rs:172` devuelve JSON **hardcodeado** docs.rs/MDN — alcanzable por HTTP y parece real |

**Código muerto en el mismo crate**: ~33 archivos `.rs` en `src/subagents/` **no compilados** (no declarados en `mod.rs`): agent_evolution, agent_mesh, code_generation_agent, code_quality_agent, compiler_fix_agent, cicd_prediction_agent, concurrency, continuous_feedback_loop, cross_agent_learning_layer, dataviz, etc.

**5 agentes del panel de predicciones INALCANZABLES**: `CodeAnalysisAgent`, `PredictionsAgent`, `WorkflowAgent`, `CreativityAgent`, `MarketAgent` existen en `predictions.rs` (implementan `Subagent` + RAG) pero **no están en el mapa del orchestrator** → inalcanzables vía HTTP. `main.rs:1172` incluso aserta que WorkflowAgent NO está registrado. El endpoint `/engine/{engine}/execute` solo mapea los 6 engines, no estos.

**Agentes de testing**: `testing.rs` (UnitTest/Integration/E2E/Performance/Security/Accessibility) — el header dice `[SIMULATED]` **pero el código ya ejecuta tests reales**; el header está stale. No están registrados en el orchestrator igualmente.

### 3.2 Los 6 engines (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)

Viven en `rust-shared-modules/src/` (diana = tech_debt scanner AST, spark = auto-repair, nexus = agent mesh, chronos = build DAG, guardian = SAST, omni-test vía testing.rs). **Reales y ejecutados**: el roadmap E2E del 10-11 fue generado por delegación real a PlanningAgent/InsightsAgent/TechnologyAgent/DIANA con outputs verificados. DIANA escaneó `rust-prediction-sidecar` hoy: 53 items, score 24.1, 51 crash-risk, 50 auto-patches.

### 3.3 Meta-Orchestrator — ⚠️ cableado pero inalcanzable

`rust-shared-modules/src/meta_orchestrator/` (1.471 líneas): trait `OrchestratorPlugin`, 5 plugins (UserFlow, Ai, BiologicalRecovery, Blockchain, DRP), dispatcher con `with_all_plugins()`. **Se inicializa en 5 mains de sidecars y se guarda como `app_data`… pero grep confirma que NINGÚN handler HTTP llama `MetaOrchestrator::execute`**. Es un hub de orquestación sin usuarios — la "fusión de 5 orquestadores" existe como código, no como sistema en operación. Stats parcialmente stubbed (`successful_requests: 0`).

### 3.4 Lo que se eliminó (no migrado)

Con `rust-sidecar/` (855 archivos) se perdieron: Fusión Divina (SentientArchitect, OmniscientTester, PredictiveDebugger, QuantumPerformanceOptimizer, SentinelSecurity, CNS), Blockchain L1 engines (Sharding, P2PNetwork, Layer1TokenEngine, ImpactVerification, CarbonCredits, ProofOfReserves), Presentation Agent engines, UnifiedKnowledgeEngine, Cohesion Layer, Hybrid RAG, SwarmOrchestrator, QuantumSpeculativeEngine, MetaLearningEngine, ContentGenerationEngine, TechnologyFusionEngine, EcosystemFusionEngine, TrainingEngine, DeepSeekLoader. Varios siguen figurando como "assets" en `docs/IP_REGISTRY_INDEX.md` — **la IP registry describe código que ya no existe**.

---

## 4. EL PREDICTOR Y LA PILA LLM — LO MÁS MADURO DEL PROYECTO

### 4.1 `rust-prediction-sidecar` (:8087) — ~18.3K líneas, ~60 rutas `/api/v1/predictions/*`

| Componente                                          | Archivo                                               | Veredicto                                                                                                                                                                   |
| --------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PredictionEngine` + tracking/learning compartido   | `prediction_modules/unified_engine.rs` (1.802 líneas) | ✅ Real, migrado del monolito                                                                                                                                               |
| `WebResearchClient`                                 | `web_research.rs` (567)                               | ✅ **Real: 7 APIs públicas en paralelo** — HN Algolia, Wikipedia es/en, arXiv, DuckDuckGo, GitHub Search, Reddit, StackExchange; `tokio::join!`, best-effort, nunca inventa |
| `interpretation.rs`                                 | (397)                                                 | ✅ Real: síntesis LLM + autocrítica de coherencia (2 pasadas Ollama), fallback `degraded` honesto                                                                           |
| Validation layer                                    | `validation/` (~1.857)                                | ✅ Real: tracking Postgres-backed (opcional), backtester, ensemble validator, drift/calibration                                                                             |
| `timing.rs` / `fatigue.rs` / `biological_engine.rs` | 419/663/388                                           | ✅ Real: mean±σ+EMA, Holt-Winters, "ARIMA simple"+regresión lineal (hand-rolled, determinista)                                                                              |
| `learning_engine.rs`                                | (445)                                                 | ✅ Feedback loop con métricas de accuracy, persistencia PgPool opcional                                                                                                     |
| `imperial_intelligence_engine.rs`                   | (1.831)                                               | ✅ Scanner regex de codebase (secretos hardcodeados, etc.)                                                                                                                  |
| `market_research_engine.rs`                         | (657)                                                 | ⚠️ Mayormente real; TODO línea 533 "análisis real usando web scraping"                                                                                                      |
| `specialized_predictors.rs`                         | (845)                                                 | ⚠️ 6 predictores de dominio (parental, ESG, COPPA, GDPR, carbon, device-security); algunos datasets marcados "(simulated)"                                                  |
| `multi_domain.rs`                                   | (186)                                                 | ❌ **Solo types** — "sin lógica de predicción todavía" (psych/socio/economic = structs)                                                                                     |
| `prediction_engine.rs`                              | (185)                                                 | ❌ MVP stub: scores hardcodeados, `confidence_pct = 75.0` fijo                                                                                                              |

**⚠️ Hallazgo nuevo — endpoints "engines" fake**: `api/predictions.rs` handlers `code_analysis_engine`, `predictions_engine`, `insights_engine` devuelven **JSON hardcodeado** (maintainability_index 92.0, throughput_rps 1250.0, architecture_score 91.0) — NO llaman a los agentes RAG reales (esos viven en :8084). También "Simulate intelligent recommendations" (:1840) y "Simulate blog post database" (:2248).

### 4.2 La pila LLM — arquitectura híbrida real

- **`OllamaClient`** (`rust-shared-modules/src/llm/ollama.rs`, 561 líneas): cliente reqwest real para `/api/generate` + streaming + batch. Modelo default `mistral:7b`; sidecars usan `byebut-mistral:latest` (4.4GB, Modelfile con system prompt de dominio — **domain adaptation por prompt, no fine-tuning de pesos**). Tiering por env: `BYEBUT_FAST_MODEL`→`qwen2.5:1.5b`, `BYEBUT_EMBED_MODEL`→`nomic-embed-text`, `BYEBUT_LLM_MODEL`.
- **`CanonicalRAG`** (`canonical_rag.rs`, 553): parsea `.agents/training/canonical/**/*.jsonl` (dos schemas: SFT `{input.query, expected_output}` y knowledge `{pain_point, solution}`) + chunkea 5 docs del repo. `retrieve_hybrid` = 0.65·coseno + 0.35·keyword usando `/api/embed` — índice semántico global verificado activo (929 vectores).
- **`external.rs`**: provider OpenAI-compatible opt-in (`EXTERNAL_LLM_URL`), sin fallback silencioso.
- **`ai_predictor`**: `main.rs` (52 líneas) = one-shot Ollama+RAG. `fine_tune.rs` **NO fine-tunea** — colecta datos y printa instrucciones; declara deps `candle-*`/`tokenizers` que nada usa (peso muerto de compilación).

### 4.3 Dataset canónico — el artefacto más disciplinado del repo

`.agents/training/canonical/`: **16 JSONL / 908–929 ejemplos** (244 curados + 664 self-generated): cross_agent 96, prompts 31, research 62, codebase 18, operations 25, pricing 7, fusion 5, self_generated 664 (math2corpus 636). **3 loops de auto-crecimiento**: `self_training.jsonl` (POST dataset/examples, **rechaza outputs `[SIMULATED]`**), `research_learnings.jsonl` (vía research endpoint), math2corpus (fusion engines fabrican corpus). MANIFEST.md verificado 10-11.

### 4.4 Benchmarks reales ejecutados

- **LLM eval** (`LLM_EVAL_2026-11-06`): base mistral 0.25 → byebut-mistral 0.75 → **byebut+RAG 1.63** (score heurístico, 8 prompts). Evidencia de que RAG+dominio mejora mediblemente.
- **Fusion engines benchmark** (`FUSION_ENGINE_BENCHMARK_2026-11-09`): DPG/RDF/EPS/CAG/QSP p50 ~1ms HTTP total, p99 ≤21ms en CPU — vs **35.9s** del LLM para 30 tokens. Ratio ~1.700–45.000×. Caveat honesto del propio reporte: son capas distintas (matemática procedural vs lenguaje); lo defendible es que la capa no-LLM corre sin GPU/red/nube — "microchip-friendly".
- **Roadmap E2E** (`ROADMAP_END_TO_END_2026-11-10`): PlanningAgent (plan real), InsightsAgent (427s CPU, simulated:false), TechnologyAgent (semantic_rag:true, 412s), DIANA scan, research/query smoke (5 fuentes, 26 findings, 102s interpret=false; interpret=true code-verified pero >20min por cola serial de Ollama).

---

## 5. BACKEND — EXPRESS `server/` + SUPABASE

### 5.1 Express :3002 — masivo y real

~150 routers en `loader.ts`, servicios agrupados: auth (Supabase JWT + WebAuthn + device-JWT Ed25519 + SSO/enterpriseSSO/KYC/age-verification/consent), devices/family (childProfiles, deviceRules, screenTime, curfew, schedules, familyCalendar/Agreements, tampering), payments (MP + Stripe + dLocal + PIX + Solana + x402, subscriptions, dunning, invoices, refunds, performance-billing, ESG-certification, prediction-saas, B2B marketplace, insurance), ESG/carbon (co2, carbonCredits, esg, sustainability, ecosystem, energy_discovery, drp), AI (predictions×3 routers, autorouter, aiML, ai_orchestrator, subagents, training-feedback-loops, neural_media, video, voice, quantum_swarm, knowledge_synthesizer), gamification/community/marketing, misc (geoRouting, whiteLabel, metaverse, blockchain, zkp, bicc-monetization).

**Infra real**: helmet CSP+HSTS, CORS whitelist, geo-block OFAC, rate-limit Redis, rawBody Stripe, Swagger + GraphQL, WS :8082 con JWT, fail-fast en prod (secretManager, MP env Zod, Redis required).

### 5.2 Seguridad — pentest 10-11 (segunda pasada, con verificación en vivo)

Corregido: 22 endpoints payments con `optionalAuth`→`requireAuth` (refunds/cancelaciones/invoices = IDOR + fraude anónimo), `canManagePayment()` ownership helper, subagents/training/CCA/autonomous-rust/predictions-rust/automation/biological/ai-ml tras auth, `SIDECAR_API_KEY` guard opt-in en 4 sidecars, WS handshake JWT, dashboard auth bypass restringido a development, race en payments (lock por paymentId + idempotencia refund_log).

**Verificado OK**: webhooks Stripe (`constructEvent`+rawBody+idempotencia), MP (`verifyMpSignature` HMAC+timing), X/IG HMAC, admin routes con `requireAdmin`.

**Pendiente honesto**: `quantum_swarm`/`knowledge_synthesizer` en `optionalAuth` (diseño deliberado), race conditions manuales en payments, sidecars confían en localhost, `api_keys` en **plaintext**, `ADMIN_HEALTH_TOKEN` compare no constant-time, `/api/r2/config` **sin auth** expone bucket/accountId, `AuthEngine::validate_token` en sidecar-core es **stub simulado**.

### 5.3 Pagos/negocio — lo más "venderizable" hoy

- **Mercado Pago**: 2 capas (monolito `mercadoPago.ts` ~2K líneas + módulo `mercadoPago/` con auth/client/checkout/subscriptions/webhooks/mappers). Webhook pipeline maneja `cca-*` → fulfill/revoke licencias CCA. OAuth token refresh cron + tokens en DB. `FORCE_SIMULATION_MODE` hard-fail en prod.
- **Code Clone Army — producto E2E real**: checkout MP $49 lifetime → `codeCloneArmyLicenseService.ts` (446 líneas: keys CSPRNG 32-char, **SHA-256 hash en Supabase**, idempotencia, revocación por refund, email) → CLI Rust `cca` con `license --key` + gracia offline 30 días + **ahora Ollama LLM client + few-shot RAG + verify pipeline** (commit 777fdbb3). Landing `/code-clone-army` completa.
- **⚠️ BUG NUEVO detectado**: router CCA montado tras `extractJWT+authenticateUser`, pero el CLI llama `/validate` y `/checkout` **sin headers** → 401 para clientes reales. Requiere mount público o API-key.
- Otros servicios de revenue: subscriptionService, dunning, upsell, retention, AB testing, revenue ledger, reconciliation cron, invoices, performanceBilling, ESG certification, prediction-saas, B2B marketplace, insurance, data economy, byeToken/staking.

### 5.4 Supabase — estado gris

~19 migraciones activas en `supabase/migrations/` + **~100+ en cuarentena `.temp_*`** + ~11 en `server/supabase/migrations/` + ~20 loose en `migrations/` + ~100 `.DEPRECATED/` → **el schema autoritativo es ambiguo**; RLS existe en SQL pero **estado en DB viva no verificable desde disco**. Config débil: `password_requirements=""`, `minimum_password_length=6`, email confirmations off, MFA off, 0 OAuth providers, 0 edge functions, storage buckets no declarados (R2 usado en su lugar).

### 5.5 Tests backend

~56 `*.test.ts` (vitest+supertest): auth.device-token, stripe.auth, broadcast, dashboard authorization, todo `mercadoPago/*`, `codeCloneArmyLicenseService`, middleware. Cobertura decente en payments/auth; **server TS tiene ~350 errores pre-existentes** (TS7030/TS2552, `training-feedback-loops.ts` usa `supabase`/`redis` no importados → probablemente roto en runtime).

---

## 6. FRONTEND — `landing-next/` + GENERATED_APPS

### 6.1 landing-next — la app canónica (Next.js 16.3, React 19.3, Tailwind 4)

- **~135 `page.tsx`**: marketing (/, about, blog, faq, press, partners, roadmap, roi-calculator…), **landings por segmento** (/families, /schools, /enterprise, /government, /healthcare, /retail, /office, /casino), auth duplicada (`(auth)/` + `auth/` — dos árboles), checkout multi-provider, `/code-clone-army` funnel, `/ide/*` (Monaco+3D+paneles de agentes), dashboard ~45 rutas.
- **~90 API routes propias** — **segunda superficie backend** que duplica lógica de auth/payments (riesgo de divergencia con Express).
- **Auth real**: Supabase SSR, middleware valida tokens y redirige, WebAuthn, OAuth Google/FB.
- **Pagos UI real**: `@byebut/pricing` SSOT, MP family-subscription, dLocal, Stripe checkout, PIX, Solana Pay, `GlobalUniversalCheckoutModal`.
- **Tema**: dark/light/high-contrast/reduced-motion **real** (ThemeContext, theme-store, segment-themes, verify_light_mode_contrast.js). WCAG AA plausible (axe-core, Storybook a11y, tests a11y) pero no certificado.
- **i18n roto parcial**: locales `en, es, es-UY, pt` declarados pero `messages.json` **no tiene es-UY**; `next-intl` configurado pero bypasseado por I18nProvider custom — dos sistemas coexisten.
- **Placeholders**: verification codes SEO literales (`'your-google-verification-code'`), OG images referenciadas inexistentes, `/5apps/tasks` con `Math.random()` cada 3s, MOCK_DATA en widgets, "TODO fetch real data" en government/retail/office, "Not implemented yet" en org-admin.
- **Duplicaciones restantes**: 2 árboles auth, `/5apps` vs `/dashboard/5apps`, SegmentSelector ×3 (activo, archived, inline en LandingPageClient), 4 shells de dashboard compitiendo (consolidación `/dashboard/*` commiteada pero análisis del 10-11 muestra que `(dashboard)/` group sigue existiendo con 6 páginas).

### 6.2 generated_apps — 4 proyectos

| App                      | Veredicto                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `code_clone_army/`       | ✅ **Producto real deployado** — CLI Rust + LLM/RAG + licencia MP E2E                                                                         |
| `landing_generator/`     | ⚠️ Mayormente real pero mínimo — backend Axum + frontend 1 página; README oversella ("WebGL shaders, SDF, AI layout" vs spec struct template) |
| `parental_control_lite/` | ⚠️ Par — libs Rust crypto/mesh reales; las apps Android/iOS **no existen** (solo README)                                                      |
| `calcpro/`               | ❌ Scaffold — frontend sin `page.tsx`, no renderiza                                                                                           |

Las "5 Apps" del marketing (cache manager, doc analyzer, metrics, profiler, task executor) **son páginas dentro de landing-next con datos simulados**, no apps standalone — AGENTS.md las lista como apps, eso es drift.

### 6.3 Satélites

`mobile/`, `byebut_app/`, `byebut-pwa/`, `src-tauri/`, `go-backend/` → **archivados en `_attic/`** (decisión P0 del 09-11). `e2e/` root tiene suite Playwright real del family-loop (12 specs) + `landing-next/e2e` 9 specs + signup-flow.

### 6.4 sdk/ y packages/

`@byebut/sdk` v1.0.0 white-label widget (real, pequeño, no publicado, no consumido por el monorepo). `packages/pricing` = SSOT de pricing consumido por checkout — real.

---

## 7. BLOCKCHAIN / WEB3 / $BYE — R&D, NO PRODUCTO

- **`contracts/solidity/`** (~580 líneas, OpenZeppelin, Polygon): `ByeButToken.sol` (ERC-20, 1B supply, burn 0.5%, staking tiers 3.2–18% APY, mint PoD) + `ByeButCarbonNFT.sol` (ERC-721, yield por raridad). **Sin deploy, sin audit, `claimYield` solo emite evento — payout off-chain manual**.
- **`blockchain/`** (Hardhat paralelo, ~516 líneas, hand-rolled ERC-721 + marketplace ETH): funcional pero mínimo, **sin artifacts deployados ni verificación on-chain**.
- **`crates/byebut-chain-node/`**: MVP real — Ed25519 sigs, `ImpactProof` shape-validation, weighted validator selection, 20 tests, compila. **Pero**: signature check de transacciones TODO'd out ("optional for now"), impact proofs auto-afirmados (no verifier registry), **sin P2P, sin storage, sin RPC, sin testnet**. README referencia paths de `rust-sidecar` borrado.
- **Solana/$BYE**: integración service-layer (viem/wagmi/x402 en frontend) — **no hay programa Anchor**.
- **Veredicto**: claims de "L1", "Proof-of-Impact", "staking 10% APY" son prematuros. Tratar como R&D; cualquier mención pública requiere audit externo primero.

---

## 8. INFRA / DEVOPS / MONITOREO

- **docker-compose.yml**: db+redis+media-sidecar+sidecar-core(+shadow)+backend — **ya no referencia rust-sidecar borrado** (fix P0 aplicado; referencia `Dockerfile.backend` posiblemente rota — existe `server/Dockerfile`, no root `Dockerfile.backend`). `docker-compose.staging.yml` **referenciado en docs pero NO existe**.
- **deploy/CANONICAL.md**: SSOT de deploy — compose local, Express→Railway, landing→Vercel, Helm/K8s **solo BICC**. Canonical y honesto.
- **Helm BICC**: chart completo (deploy/service/HPA 2-10/pvc 100Gi/SecurityContext hardened/ServiceMonitor) — real, scoped a un solo servicio.
- **k8s/bicc-multi-region.yaml**: 3 regiones — existe pero solo para BICC.
- **CI**: ~38 workflows, ~13 disabled (sprawl abandonado). Activos relevantes: ci.yml (~10 jobs), rust-ci, bicc-ci (path-filtered), prediction-engines-ci, e2e×2, security×4 (snyk/sonarqube/trivy/zap), release+deploy-production.
- **Monitoreo**: `monitoring/prometheus-alerts-bicc.yml` — **15 reglas reales + 3 de anomalía** (baseline 1h) + dashboard Grafana JSON. OpenTelemetry deps reales pero **solo `bicc/tracing.rs` (69 líneas, test stub)** — el claim AGENTS.md de "distributed tracing production" es BICC-scoped, no app-wide. Multi-region y DR documentados **solo para BICC**; no se encontró código DR/backups fuera de eso.
- **BICC cache**: servicio real con monetización planeada ($999/mo), Prometheus+Jaeger+Helm — el activo infra más maduro después del core.

---

## 9. IP / PATENTES / VALUACIÓN — LA ZONA DE MAYOR RIESGO REPUTACIONAL

| Claim                                                                      | Realidad verificada                                                                                                                       |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| $1.088T UDLP (`ip_patent_strategy_summary.json`)                           | **Desmentido por el propio repo** → recalibrado $1.07B–$5.52B WIPO. Cifra insostenible en docs externos                                   |
| $213M–$427M valuation (`valuation_summary.json`)                           | Basada en "1% TAM = $524M", $0 ARR. Auditoría: requiere ejecución perfecta                                                                |
| "Patent Pending" ×28 (`IP_REGISTRY_INDEX.md`)                              | **Disclosures internas — ninguna filing USPTO/PCT confirmada**. Varios cubren código eliminado (Hybrid RAG, Fusión Divina, Blockchain L1) |
| "ByeBut Chain L1" / PoI                                                    | Library crate MVP sin P2P/storage/RPC/testnet                                                                                             |
| AGENTS.md "Alertas Prometheus, OTel, multi-region, DR production complete" | Real pero **BICC-only** — no es plataforma completa                                                                                       |
| GUARDIAN "0 vulns, 100% compliance"                                        | Auto-reporte del propio motor de reglas — el pentest independiente encontró 22+ endpoints sin auth (ya fixeados)                          |
| `MIGRATION_COMPLETE_REPORT` "8/8 UDLP claims implementados"                | **Falso** — UDLP tiene 0% código (flags sin usar + print hardcodeado en bin de simulación)                                                |
| FTO patents en ip_patent_strategy (US10,123,456 "Amazon")                  | Parecen placeholders ilustrativos, no análisis real                                                                                       |

**Valuación defendible (pre-revenue, $0 ARR confirmado)**:

- **Activo hoy**: $2M–$8M (replication cost ~$0.9–1.4M para ~380K LOC + IP registry con haircut)
- **Seed post-fix** (split-brain ✅, seguridad ✅, 1 vertical con tracción): $10M–$50M
- **Series A** (ARR $1–3M, 1–2 verticales): $40M–$100M
- Escenarios de documentos ($500M–$1B): requieren ARR inexistente — **aspiracionales**

---

## 10. MERCADOS — ANÁLISIS COMPETITIVO

### 10.1 Mercados ya analizados (docs + código)

| Mercado                                 | TAM                        | Estado competitivo                                                             | Veredicto                                                                                                                   |
| --------------------------------------- | -------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Parental control/family                 | $2.5B                      | **ROJO** — Qustodio, Bark, OurPact, Mobicip, Aura, NetNanny, Apple Screen Time | Sin ventaja clara; producto existe (device-agent Windows + dashboard family + gamificación) pero enforcement no-macOS/Linux |
| Digital wellness                        | $1.8B                      | Headspace, Calm, Wellhub                                                       | Diferenciación débil                                                                                                        |
| DevTools/AI-quality                     | grande                     | SonarQube, CodeClimate, Semgrep, Datadog                                       | **DIANA+SPARK+BICC compiten con wedge "agentes que detectan Y remedian"**                                                   |
| GovTech/UDLP                            | —                          | Palantir, Deloitte, Microsoft Gov                                              | **UDLP 0% implementado — no vender**                                                                                        |
| Carbon/ESG                              | mediano                    | Salesforce Net Zero, suites accounting                                         | Wedge "verificación criptográfica" pero miners-NFT tiene ROI imposible (7–11 años, análisis propio)                         |
| Orquestación agentes soberana LatAm     | emergente                  | Nadie SMB                                                                      | **Blue ocean #1** — mesh+RAG+dataset reload+panel a precio SMB                                                              |
| Deuda técnica como servicio             | mediano                    | Nadie vende auto-remediación agéntica                                          | **Blue ocean #2** — DIANA ya funciona (6.5K findings reales), falta SaaS wrapper                                            |
| Infra inferencia local gobernada        | creciente (GDPR/soberanía) | Nadie empaqueta dominio+agentes+eval                                           | **Blue ocean #3** — byebut-mistral+canonical RAG+eval medible (0.25→1.63)                                                   |
| EdTech parental+school (Plan Ceibal/UY) | —                          | Canal gobierno                                                                 | ANII pitch $50–80K existe; school bundle parcialmente implementado                                                          |
| Proof-of-Impact para grants/clima       | emergente                  | Consultoras sí, infra L1 no                                                    | Requiere chain-node auditado — hoy R&D                                                                                      |

### 10.2 Recomendación de foco (del audit + confirmada)

**NO lanzar 5 verticales.** Elegir 1 wedge B2B (deuda-técnica-agéntica o orquestación soberana — ambos tienen código real que ya funciona) + 1 wedge gobierno/impacto (Proof-of-Impact genérico, NO UDLP hasta implementarlo). El resto es futuro.

---

## 11. TABLA CONSOLIDADA — REAL vs PLACEHOLDER vs HUMO

### ✅ REAL (verificado, ejecutable, con tests o evidencia de ejecución)

- Workspace Rust completo (~105K LOC): prediction_modules, shared engines, autonomous agents, sidecar-core modules, media fusion/BSRE
- CanonicalRAG + OllamaClient + dataset canónico 908–929 + 3 growth loops
- WebResearchClient (7 APIs) + interpretation 2-pasos + research/query endpoint
- Validation layer (Postgres, backtest, drift, calibration, ensemble)
- 12 subagentes ejecutables + 6 engines + DIANA auto-patches (43 aplicados)
- Express backend: auth Supabase, payments MP/Stripe/dLocal, webhooks firmados, geo-block, rate-limit, WS con JWT
- Pentest 10-11: 22+ endpoints endurecidos, IDOR cerrado, SIDECAR_API_KEY
- landing-next: auth, checkout multi-provider, dashboard real, theme system, ~90 API routes
- Code Clone Army E2E (producto vendible con license service)
- BICC: cache + Prometheus alerts + Helm + Jaeger (scoped)
- Fusion engines: matemática real sub-ms (shallow pero honesta)
- Device-agent Python: enforcement Windows real (pre-production)
- e2e Playwright suites, ~800 tests Rust, ~56 tests TS, vitest suites

### ⚠️ PARCIAL / DEGRADADO / STALE

- `market_research_engine` (TODO scraping), `specialized_predictors` (datasets "(simulated)"), `biological_engine` (ARIMA hand-rolled)
- `DocumentationAgent` registrado pero hardcodeado; `marketplace` sin settlement; `multi_domain` solo types
- `landing_generator` (template, no AI real); `parental_control_lite` (libs sí, apps no); `sdk` (no publicado)
- Dashboard: 2 árboles `(dashboard)` + `dashboard/` coexisten; widgets con mock fallback; `/5apps` simulado
- i18n es-UY faltante; SEO verification placeholders; OG images faltantes
- Migraciones Supabase: schema autoritativo ambiguo, RLS no verificable
- `training-feedback-loops.ts` probablemente roto (imports faltantes); ~350 errores TS server
- OpenTelemetry/Prometheus/multi-region/DR: **reales pero BICC-only**, no plataforma
- `docker-compose.staging.yml`, `LAUNCH_P1_STAGING_PLAN.md`, `FASE_2_QUICK_START.md` referenciados pero **inexistentes**

### ❌ HUMO / ELIMINADO / INALCANZABLE

- **UDLP**: 0% código (flags + print hardcodeado) — claim más riesgoso
- **Meta-Orchestrator**: inicializado en 5 sidecars, **cero callers** — hub sin usuarios
- **5 agentes prediction panel** (Predictions/Workflow/Creativity/Market/CodeAnalysis): implementados pero **no registrados** → inalcanzables
- **"7 engines analyze"** en :8087: JSON hardcodeado (MI 92.0, RPS 1250)
- **22 agentes registry vs 12 ejecutables**: 10 nombres son metadata sin backend
- **Fusión Divina, Blockchain L1 engines, Hybrid RAG, Presentation engines**: eliminados con rust-sidecar, aún en IP registry
- **ByeBut Chain L1**: MVP sin P2P/storage/RPC/testnet; tx sig check TODO'd
- **Valuaciones $1.09T/$213M**: insostenibles sin ARR
- **Marketing autónomo**: propuesta, no implementado (0 conectores sociales reales, hook llama endpoint inexistente)
- **ai_predictor fine_tune**: no fine-tunea; deps candle muertas
- **`full_delegation.rs`**: bin de simulación que imprime "UDLP functional" — no citar
- **`rust-sidecar/`**: confirmado eliminado (0 archivos)
- Apps satélite (mobile/byebut_app/byebut-pwa/src-tauri/go-backend): archivadas, rotas

---

## 12. BLOQUEOS — POR QUÉ Y QUÉ LOS DESBLOQUEA

| Bloqueo                                       | Causa raíz                                                           | Fix                                                                                                                             |
| --------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **CCA checkout/validate 401**                 | Router tras `requireAuth` pero CLI llama sin token                   | Mount público para `/validate`+`/checkout` o API-key dedicada — **bug P0 de revenue**                                           |
| **Panel prediction agents muertos**           | Structs reales no insertados en `SubagentOrchestrator.agents`        | Registrarlos en `mod.rs` (5 líneas) o documentar exclusión                                                                      |
| **Meta-Orchestrator huérfano**                | Inicializado como app_data sin handler                               | Exponer `POST /api/v1/meta-orchestrator/execute` o eliminar init de 5 mains                                                     |
| **Engine analyze fake**                       | Handlers devuelven canned JSON                                       | Cablear a agentes :8084 o renombrar endpoints a `/demo/`                                                                        |
| **Ollama serializa inferencia**               | CPU-only, 1 modelo = cola; interpret=true >20min                     | Patrón async `POST /tasks`+polling ya existe; evaluar `BYEBUT_LLM_PROVIDER=external` para prod; tiering qwen2.5 ya implementado |
| **Split-brain routing**                       | ✅ RESUELTO P0 (catch-all → Express)                                 | Verificar en runtime que `/api/v1/predictions/*` llega a :8087 y Express al resto                                               |
| **Schema Supabase ambiguo**                   | 4 tracks de migraciones + ~200 quarantined                           | Consolidar a `supabase/migrations/` autoritativo + verificar RLS en DB viva                                                     |
| **Server TS ~350 errores**                    | TS7030/TS2552 + archivo con imports faltantes                        | `tsc --noEmit` server + fix `training-feedback-loops.ts`                                                                        |
| **P1 staging nunca corrió**                   | `docker-compose.staging.yml` no existe; sin evidencia de smoke tests | Crear compose staging o validar contra dev stack                                                                                |
| **WS :8082**                                  | ✅ REACTIVADO con JWT 10-11                                          | Verificar clientes frontend apuntan a URL correcta en prod                                                                      |
| **DIANA 51 crash-risk en prediction-sidecar** | unwraps en paths críticos                                            | Aplicar los 50 auto-patches (`diana-remediate apply`)                                                                           |

---

## 13. ¿USAMOS MÁXIMAS CAPACIDADES? — GAPS DE APROVECHAMIENTO

**Capacidades implementadas pero NO aprovechadas:**

1. **Semantic RAG index (929 vectores) solo lo usa TechnologyAgent** — InsightsAgent usa keyword RAG; los demás agentes reales no explotan el índice semántico.
2. **Model tiering configurado pero no adoptado** — `BYEBUT_FAST_MODEL`/`BYEBUT_EMBED_MODEL` existen; roadmap 2.3 propone qwen2.5-coder para código — sin implementar task_type routing.
3. **External LLM provider soportado pero sin usar** — `BYEBUT_LLM_PROVIDER=external` permitiría GPU/API para interpret=true; hoy todo CPU serial.
4. **Validation/calibration metrics existen pero no alimentan decisiones** — `GET :8087/api/v1/validation/*` mide drift/calibración; ningún agente consulta esas métricas para auto-ajustar thresholds (tuning dinámico documentado como completo es BICC-only).
5. **Fusion engines (sub-ms) no alimentan el pipeline LLM** — math2corpus los usa para dataset, pero no hay routing que mande queries matemáticas a fusion en vez de al LLM (ahorro potencial ~36.000× latencia).
6. **Meta-Orchestrator muerto** — la "fusión de 5 orquestadores" podría coordinar UserFlow+AI+BioRecovery+Blockchain+DRP pero nadie la llama.
7. **5 agentes prediction panel implementados pero desconectados** — registrarlos duplicaría la superficie RAG disponible.
8. **BICC multi-region/DR/Prometheus solo para cache** — la misma infra podría monitorear los 6 sidecars pero no lo hace.
9. **Canonical dataset crece pero nadie evalúa si mejora al modelo** — LLM eval fue one-shot 06-11; no hay eval loop continuo (roadmap 2.5 lo propone).
10. **`POST /api/v1/subagents/tasks` async existe** — el patrón correcto para LLM en CPU, pero los endpoints síncronos siguen siendo los que timeoutean.

---

## 14. DIRECCIÓN — QUÉ SIGUE (síntesis de roadmap propio + gaps encontrados)

**Fase 0 — Hecho (10-11)**: P0 fixes aplicados, pentest, dataset 929, pipeline LLM, roadmap E2E por delegación real.

**Fase 1 — Production unblockers (pendiente)**:

1. Fix CCA auth mismatch (ingresos rotos HOY)
2. Registrar 5 agentes prediction panel + decidir DocumentationAgent stub
3. Cablear o archivar Meta-Orchestrator
4. Reemplazar engine analyze hardcodeado por agentes reales o renombrar /demo
5. Aplicar 50 auto-patches DIANA prediction-sidecar (51 crash-risk)
6. Consolidar schema Supabase + verificar RLS live
7. Fix server TS ~350 errores + training-feedback-loops
8. Crear docker-compose.staging.yml + correr P1 smoke tests (nunca evidenciados)

**Fase 2 — Productización**: 9. Elegir wedge: deuda-técnica-agéntica (DIANA SaaS) u orquestación soberana — código ya funciona 10. Empaquetar motor B2B con billing Stripe existente 11. Pentest profundo restante (IDOR family/childProfiles, fuzzing webhooks, sidecars trust boundary) 12. Eval loop LLM continuo + model routing por task_type 13. Implementar UDLP de verdad o retirarlo de pitch/IP (hoy es pasivo reputacional) 14. Patent filings reales o downgrade "Patent Pending" → "Trade Secret — disclosure fecha X"

**Fase 3 — Crecimiento**: piloto 3-5 clientes pago en wedge elegido; Proof-of-Impact genérico como segundo frente; chain-node audit antes de mención L1.

---

## 15. APÉNDICE — MÉTRICAS DURAS

| Métrica                   | Valor                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------- |
| LOC propio total          | ~380–400K (Rust ~105K + server ~61.5K routes + landing ~99K + Go ~4.8K + SQL)         |
| `cargo check --workspace` | ✅ verde (warnings solamente)                                                         |
| `next build`              | ✅ 205 páginas, tsc 0 errores (post-fix 09-11)                                        |
| Tests                     | ~780 `#[test]` Rust + ~56 `*.test.ts` server + Playwright 22 specs + vitest           |
| Placeholders compilación  | 0 `todo!()`/`unimplemented!()` en Rust                                                |
| DIANA global              | 6.514 items deuda, score 7.57, 11 críticos, ~3.824h remediación                       |
| DIANA prediction-sidecar  | 53 items, 51 crash-risk, 50 auto-patches                                              |
| Subagentes                | 22 metadata / 22 ruteables / **12 ejecutables** / 1 stub registrado                   |
| Dataset canónico          | 16 JSONL / 908–929 ejemplos / 3 growth loops                                          |
| LLM eval                  | base 0.25 → domain 0.75 → +RAG 1.63                                                   |
| Fusion vs LLM             | p50 ~1ms vs 35.9s (CPU)                                                               |
| Services                  | 9 sidecars/gateways + Express + Next + Ollama + Supabase + Redis + PG                 |
| Endpoints                 | ~956 Express + ~105 prediction + ~42 autonomous + ~29 media + ~36 core + ~90 Next API |
| Archivos repo             | ~8.210 declarados; ~6.500 significativos tras limpieza                                |
| Peso muerto eliminado     | ~350MB (Candle 143MB + vcpkg 199MB + .next builds + bin/*.exe)                        |

---

## 16. LIMITACIONES DE ESTA AUDITORÍA

- Read-only: no se ejecutó `cargo check`/`cargo test`/`next build` hoy (resultados citados de reportes 08-11-10 que sí los corrieron).
- RLS Supabase live, `cca_*` tables remotas, Stripe/dLocal env config: no verificables desde disco.
- `Dockerfile.backend` referenciado por compose no confirmado (posible build context roto).
- Conteos de líneas aproximados por sampling.
- Subagentes son read-only; hallazgos críticos spot-verified (CCA auth, MetaOrchestrator callers, engine analyze hardcodeado, UDLP 0%).
- Valuación: rangos con supuestos explícitos; no es appraisal.
