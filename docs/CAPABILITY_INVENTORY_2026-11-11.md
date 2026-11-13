# ByeBut — Inventario Completo de Capacidades

**Fecha**: 2026-11-11 · **Verificado contra disco**: sí (post-restore `c5314b60` de `rust-sidecar/`)
**Alcance**: TODO lo construido — frontend, backend, dashboards, sidecars Rust, blockchain, observabilidad, training/IA, apps generadas, integraciones.
**Regla de honestidad**: donde no hay benchmark publicado se indica "sin medición" — no se inventan números. Las cifras de latencia reales viven en `monitoring/grafana-bicc-dashboard.json` y los reportes BICC.

---

## 1. CAPA FRONTEND

### 1.1 `landing-next/` — aplicación Next.js principal (App Router)

Es **la** aplicación viva del producto. `src/app/` (raíz) solo contiene `landing/InteractiveLanding.tsx` — el frontend legacy fue migrado/gutado a `landing-next`. `package.json` raíz: `dev`/`build` delegan a `landing-next`.

**Superficie de rutas** (~70+ páginas/secciones verificadas en `landing-next/src/app/`):

| Grupo                | Rutas                                                                                                                                                                                                                                     | Qué hace                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Core                 | `/`, `/landing`, `/(auth)`, `/auth`, `/signup`, `/onboarding`, `/pending`                                                                                                                                                                 | Landing, auth, onboarding multi-paso                                      |
| Producto             | `/dashboard` (+~35 sub-secciones), `/5apps`, `/my-apps`, `/agent`, `/agent-tasks`, `/predictions`, `/ide`, `/video-studio`, `/office`, `/generator`, `/casino`                                                                            | Dashboard unificado con secciones por vertical                            |
| Verticales industria | `/government`, `/healthcare`, `/retail`, `/school`, `/schools`, `/enterprise`, `/tech-startups`, `/families`, `/family`, `/web3-dev`, `/resonance`, `/innovation`, `/energy-discovery`, `/communications`, `/community`, `/mobile`, `/tv` | Landing + flows por industria (cada una es un segmento de mercado propio) |
| ESG/NFT/Web3         | `/dashboard/esg`, `/dashboard/esg-certificates`, `/dashboard/nft`, `/dashboard/wallet`, `/dashboard/zkp`, `/dashboard/marketplace`                                                                                                        | Certificados ESG, NFTs de impacto, wallet L2, ZKP, marketplace            |
| Dev/AI               | `/dashboard/ai`, `/dashboard/automation`, `/dashboard/subagent-executor`, `/dashboard/swarm-intelligence`, `/dashboard/monitoring`, `/dashboard/debt-technical`, `/dashboard/ui-optimization`, `/agent-test`                              | Ejecución de subagentes, swarm, monitoreo, deuda técnica                  |
| Comercial            | `/checkout`, `/success`, `/pricing` (roi-calculator), `/partners`, `/referrals` (`/dashboard/referrals`), `/press`, `/blog`, `/faq`, `/resources`, `/roadmap`                                                                             | Conversión, ROI calculator, prensa, contenido                             |
| Legal/cumplimiento   | `/privacy`, `/privacy-center`, `/privacy-updated`, `/terms`, `/terms-updated`, `/gdpr`, `/coppa`, `/cookies`, `/legal`, `/refund-policy`, `/security`                                                                                     | Cumplimiento GDPR/COPPA ya construido en UI                               |
| Técnico              | `/api/*`, `/manifest.ts`, `/robots.ts`, `/sitemap.ts`, `/offline`, `/offline.tsx`, `/qr`, `/failure`, `/components-showcase`                                                                                                              | PWA, SEO, QR, página de error                                             |

**Componentes** (`landing-next/src/components/`): `BiologicalHealingPanel`, `I18nProvider` + `LanguageSwitcher` (i18n real), `OrgSelector`, `PWAInstallPrompt`, `ResonanceVisualizer`, `ServiceWorkerRegistration`, `ScrollToTop` — todos con **Storybook stories** (`.stories.tsx`). Subdirs: `admin`, `agent`, `archived`, `atoms`, `auth`, `blog`, `brand`, `dashboard`, `dev`, `ecosystem`, `error-boundaries`, `esg`, `generator`, `ide`, `innovation`, `interactive`, `kyc`, `landings`, `layout`, `marketplace` (y más).

**Por qué importa**: un solo codebase sirve ~15 verticales de mercado con landing + dashboard + checkout propios → cada vertical es un canal de adquisición y una línea de monetización independiente.

### 1.2 `src/app/landing/InteractiveLanding.tsx`

Único archivo del frontend legacy. Vestigio — la app real es `landing-next`. Candidato a archivar, no a expandir.

### 1.3 `device-agent/` (raíz) + `rust-device-agent`

Agente de dispositivo (lado Rust + posible bridge) para dispositivos hijos/familia — heartbeat, reglas, enrollment (`server/routes/childDevices.ts`, `deviceEnrollment.ts`, `deviceRules.ts`, `deviceUpdates.ts`, `devices-unified.ts`).

---

## 2. CAPA BACKEND — Express `server/` (~175 archivos de rutas)

`server/index.ts` monta todo; hay tests Vitest co-localizados (`*.test.ts` — señal de madurez). `server/openapi.ts` genera spec OpenAPI.

### 2.1 Identidad, auth y cumplimiento

`auth.ts`, `oauth.ts`, `sso.ts`, `webauthn.ts` (passkeys), `kyc.ts`, `ageVerification.ts`, `consent.ts`, `dataConsent.ts`, `minorDataProtection.ts`, `permissionRequests.ts`, `me.ts`, `userProfile.ts`, `organizations.ts`, `enterpriseSSO.ts`.
**Por qué**: stack de identidad completo — OAuth + SSO enterprise + passkeys + KYC + consentimiento granular + protección de menores (COPPA). Beneficio: enterprise-ready y regulatorio desde el día 1.

### 2.2 Familia y control parental (producto core)

`childDevices.ts`, `childProfiles.ts`, `curfew.ts`, `screenTime.ts`, `familyAgreements.ts`, `familyCalendar.ts`, `specialModes.ts`, `habits.ts`, `devices-unified.ts`, `device-heartbeat-preservation.test.ts`.
**Por qué**: el wedge de consumo — curfew, screen time, agreements, hábitos. Monetizable como suscripción familiar.

### 2.3 ESG, carbono y sostenibilidad

`esg.ts`, `esgCertification.ts` (+tests), `carbon.ts`, `carbonCredits.ts`, `carbon-log.ts`, `co2.ts`, `sustainability.ts`, `marketplace_carbon.ts`, `enterpriseNFT.ts`, `nftMarketplace.ts` (+test), `complianceMetrics.ts`, `dpaManagement.ts`, `drp.ts`, `biological_healing.ts`, `energy_discovery.ts`, `ecosystem.ts`.
**Por qué**: pipeline ESG completo — medición (carbon-log/co2), certificación (esgCertification), mercado (carbonCredits/marketplace_carbon), credenciales NFT (enterpriseNFT/nftMarketplace). Base del claim de certificados verificables.

### 2.4 Pagos y monetización

`payments.ts`, `stripe.ts` (+test), `dlocal.ts` (LatAm), `payment-webhooks.retry.test.ts`, `subscriptions.ts` (+test), `layer2Subscription.ts` (+test), `layer2Wallet.ts`, `tokens.ts` (+test), `performanceBilling.ts` (+test — `calculatePerformanceBill` es SSOT de pricing), `upsell.ts`, `sponsoredChallenges.ts`, `b2bMarketplace.ts`, `whiteLabel.ts`, `insurance.ts`, `rewards.ts`, `ecoPoints.ts`, `medals.ts`, `leaderboard.ts`, `challenges.ts`, `quests.ts`.
**Por qué**: monetización multicapa ya cableada — Stripe + dLocal (cobertura LatAm), suscripciones, billing por performance, wallet L2, white-label, marketplace B2B, gamificación con rewards/ecoPoints/medals.

### 2.5 Predicción e IA

`predictions.ts`, `predictions-rust.ts` (proxy a sidecar), `prediction-learning.ts` (+integration test), `prediction-saas.ts`, `aiML.ts`, `ai_orchestrator.ts`, `knowledge_synthesizer.ts` (+test), `learning.ts`, `training-feedback-loops.ts`, `autorouter.ts` (+test), `agent.ts`, `agent_learning.ts` (+test), `subagents.ts`, `autonomous.ts`, `autonomous-rust.ts`, `swarm.ts`, `quantum_swarm.ts`, `analysis_sed.ts` (+test).
**Por qué**: superficie completa de predicción — REST a sidecars, feedback loops de aprendizaje, SaaS de predicciones, routing autónomo, swarm.

### 2.6 Media y contenido

`content.ts`, `content-generation.ts`, `neural_media.ts` (+test), `video.ts`, `adaptive_video.ts`, `image-generation.ts`, `gif_explanations.ts`, `speech.ts`, `voice.ts`, `broadcast.ts` (+test), `publish-queue.ts`, `landingIntelligence.ts` (+test), `marketing.ts`, `abTesting.ts` (admin), `generator.ts` (+features test).
**Por qué**: generación de media neural + video adaptativo + voz + broadcast — el "media sidecar" tiene backend Express propio además del Rust.

### 2.7 Blockchain/Web3

`blockchain.ts` (→ `RustSidecarBridge` :8080), `zkp.ts`, `verifiable_credentials.ts`, `relay.ts`, `metaverse.ts`, `smartTv.ts`, `qr` (frontend), `state.ts`.
**Por qué**: ZKP + credenciales verificables + relay + metaverso — la capa de "pruebas sin revelar datos" ya tiene rutas Express.

### 2.8 Operación, datos y admin

`admin/{abTesting,retention,revenue,subscriptions}.ts`, `dashboard/` (15 archivos: accounts, carbon-offset, carbon-stats, challenges, dashboard-config, devices, inactive-rewards, members, onboarding, marketplace, index), `dashboard.ts`, `dashboardAnalytics.ts`, `audit.ts`, `monitoring.ts`, `metrics.ts`, `performance.ts`, `qualityMetrics.ts`, `reports.ts`, `dataAnalytics.ts` (+test), `dataOperations.ts`, `analytics.ts` (+test), `enterpriseMetrics.ts`, `settings.ts`, `storage.ts`, `downloads.ts`, `loader.ts`, `validation.ts`, `health.ts`, `geoRouting.ts`, `mobileBridge.ts`, `publicApi.ts`/`publicApi.js`, `preview.ts`, `schedules.ts`, `tampering.ts`, `timeline-health.ts`, `verification.ts`, `webhooks.ts`, `platform-webhooks.ts`, `runMigrations.ts`, `bybotbot.ts`, `consulting.ts`, `schools.ts`, `messages.ts`, `notifications.ts`, `community.ts`, `appSecrets.ts`, `tokens.ts`.
**Por qué**: backoffice completo — revenue/retention admin, dashboard configurable por org, auditoría, anti-tampering, webhooks multi-proveedor, migraciones.

---

## 3. CAPA SIDECARS RUST (microservicios)

| Servicio                   | Puerto      | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Módulos clave                                                                                                                                                                                                                                       | Velocidad/estado                                                                                                                                                                                                |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar/`            | **8080** ⚠️ | **Monolito restaurado** (commit `c5314b60`, 1.057 archivos / ~372K líneas). Blockchain L1 (~34.9K líneas), presentation_agent (7 archivos), engines divinos (sentient_architect, omniscient_tester, predictive_debugger, quantum_performance_optimizer, sentinel_security, central_nervous_system, code_clone_army), UDLP (~900 líneas, scaffolding con stubs), swarm/, extraordinary/, code_evolution/, agent_interface/, byebut_notebook/, knowledge/, websocket/, crates/{nervio,intelligence-feed-poc,swarm-harness}                                                                                                                                                 | `cargo check` pasa completo lib + bins. Sirve `/v1/blockchain/*` + UDLP module (sin rutas API aún). Toolchain pineado 1.98.1.                                                                                                                       | Actix; **conflicto de puerto**: `rust-sidecar-core` también bindea :8080 por defecto (`RUST_SIDECAR_PORT`). `server/routes/blockchain.ts`→`RustSidecarBridge` apunta a :8080 — definir cuál lo ocupa en deploy. |
| `rust-sidecar-core`        | **8080** ⚠️ | Core de módulos: `intelligence_engine` (1K líneas), `wellness_engine`, suite nuclear IAEA (iaea_data_client, iaea_knowledge_scraper, nuclear_enhanced_climate_tracker, nuclear_material_science, nuclear_security_integration, nuclear_water_intelligence), api/{blind_relay,co2,esg_drp,imperial_intelligence,wellness,zkp}                                                                                                                                                                                                                                                                                                                                             | Los módulos IAEA **existen pero sin superficie API**; api/mod.rs solo monta 6 routers.                                                                                                                                                              | Mismo conflicto :8080.                                                                                                                                                                                          |
| `rust-prediction-sidecar`  | **8087**    | **Unified Prediction Engine** (~9.4K líneas en `prediction_modules/`): PredictionEngine general, MultiDomainEngine, BiologicalPredictionEngine (ARIMA), Timing/Fatigue predictors, ImperialIntelligence, MarketResearch, LearningEngine + FeedbackLoop, MetricsEngine/Optimizer, TrackingSystem/Validator (backtesting), WebResearchClient (**7 APIs públicas en paralelo**: HN Algolia, Wikipedia es/en, arXiv, DDG, GitHub Search, Reddit, StackExchange), interpretation (2 pasadas LLM sobre Ollama `byebut-mistral`)                                                                                                                                                | `/api/v1/predictions/*`; `POST /research/query` {interpret,learn} → research+LLM+flywheel a `self_generated/research_learnings.jsonl`                                                                                                               | CPU-only Ollama; research best-effort nunca inventa; dedup por query; confidence 0.55.                                                                                                                          |
| `rust-autonomous-sidecar`  | **8084**    | **29 subagentes** en `SubagentOrchestrator`: PanelRagAgent ×5 (Ollama+RAG canónico), 6 testing agents reales, 3 rescatados de `_attic/`, WebSearchAgent+DocumentationAgent reales (delegan :8087 `/research/query`), wrappers DIANA/SPARK/NEXUS/CHRONOS/GUARDIAN. MetaOrchestrator con stats reales + plugins (user_flow, ai, biological_recovery, blockchain, drp). Loop predict→execute→learn verificado: PredictionBridge + `/agent-performance[/record]` con `PredictionState` compartido entre workers Actix. `next_steps` continuables; `parameters.chain` vía `ChainOrchestrator` HTTP. Oráculo de training: `/api/v1/training/{gap-analysis,generate-questions}` | `docs/SUBAGENT_REGISTRY.md`                                                                                                                                                                                                                         | Subagents reales (no stubs); `investigation.rs` y 27 archivos muertos en `_attic/`.                                                                                                                             |
| `rust-media-sidecar`       | **8083**    | **7 fusion engines** expuestos: `/api/v1/fusion/{dpg,rdf,eps,cag,qsp,dqg,bnf}/*` + `/dpg-bsre/pipeline`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Engines reales en `rust-shared-modules/src/fusion/` (~150-330 líneas c/u): DPG (descenso por gradientes manual f32), RDF (campos neurales reaction-diffusion), EPS (sistemas procedurales evolutivos), CAG (generación carbon-aware), QSP, DQG, BNF | Generación procedural sin GPU — todo CPU.                                                                                                                                                                       |
| `rust-intelligent-cache`   | —           | Cache inteligente (invalidación predictiva)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | workspace member                                                                                                                                                                                                                                    | —                                                                                                                                                                                                               |
| `rust-dev-core-gateway`    | **4040**    | Gateway/dev-core para tooling de desarrollo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `src/config.rs` DEFAULT_PORT                                                                                                                                                                                                                        | —                                                                                                                                                                                                               |
| `rust-device-agent`        | —           | Agente Rust en dispositivo (familia/hijos)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | —                                                                                                                                                                                                                                                   | Edge/CPU.                                                                                                                                                                                                       |
| `rust-game-dev-sidecar`    | **8090**    | Sidecar para game dev / gamificación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                                                                                                                                                                                                                   | —                                                                                                                                                                                                               |
| `ai_predictor/`            | —           | Predictor local; `main.rs` usa `CanonicalDataset::load_repo` (ya no lee JSONLs legacy)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | crate del workspace                                                                                                                                                                                                                                 | —                                                                                                                                                                                                               |
| `crates/byebut-chain-node` | —           | **MVP L1 paralelo**: 1.767 líneas, 20 tests — Block+Header con ImpactProof, Ed25519, Mempool, ConsensusEngine PoI. Sin P2P/storage/RPC.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | workspace member                                                                                                                                                                                                                                    | Base mínima viable de cadena.                                                                                                                                                                                   |

**Conflicto crítico**: `rust-sidecar` y `rust-sidecar-core` ambos en :8080. En deploy hay que fijar `RUST_SIDECAR_PORT` y decidir cuál sirve `/v1/blockchain/*` (Express `RustSidecarBridge` → :8080).

---

## 4. BLOCKCHAIN / WEB3

- **`crates/byebut-chain-node`**: MVP L1 (arriba).
- **`rust-sidecar/src/modules/blockchain/`** (~34.9K líneas, 50 archivos restaurados): sharding, p2p_network (+`p2p_network_new.rs` huérfano), layer1_token_engine (~1.1K), impact_verification, carbon_credits, carbon_marketplace, consensus_engine (**Proof-of-Impact**), state_db (~1.3K), merkle_patricia_trie, wasm_vm/compiler, solidity_compiler, zk_proving_system, mpc_key_management, hsm_integration, bridges **eth/polygon/solana**, layer2_rollups, impact_dao, proof_of_reserves, bug_bounty, formal_verification, rpc_server, benchmark_suite, stress_test.
  - **Wiring real**: solo ~10 módulos instanciados en `main.rs` con `/api/v1/blockchain/*` vía `rpc_server.rs`. **Huérfanos compilables**: sharding, carbon_credits, carbon_marketplace, impact_dao, impact_verification, rollups, zk, hsm, mpc, 3 bridges.
- **`contracts/` + `blockchain/`** (Hardhat): `ByeButToken.sol` (ERC-20 $BYE en Polygon L2), `ByeButCarbonNFT.sol`, `CarbonMarketplace.sol` — **sin deploy**.
- **`byebut_chain.db`** (SQLite + WAL) en raíz — estado de cadena local.
- **Auditoría recomendó** (`reports/RECOVERY_AUDIT_2026-11-10.md`): extraer blockchain/ como crate propio `byebut-chain` en vez de mantener el monolito.
- **UDLP** (`rust-sidecar/src/modules/uruguay_digital_legislative_protocol.rs`, ~900 líneas): scaffolding real de los 8 claims de patente (Office/Google bridges, Agesic PDI, prediction legislativa, vote integrity PoI, orquestador) — **lleno de stubs** (tokens/predicciones sin usar). Patent Pending #15 (registrado 2026-10-28).

---

## 5. MÓDULOS COMPARTIDOS — `rust-shared-modules/`

- `src/fusion/` — los 7 engines reales (ver §3).
- `src/llm/canonical_rag.rs` — **CanonicalRAG** (dataset + docs del repo, `generate_with_rag`) + `BYEBUT_SYSTEM_PROMPT`.
- `src/llm/ollama.rs` — **OllamaClient** CPU-only.
- `src/meta_orchestrator/` — `core.rs`, `plugins.rs` (UserFlow, Ai, BiologicalRecovery, Blockchain, DRP), `dispatcher.rs`.
- `src/chronos/` — motor temporal (deps DAG, conflict audit, BuildOptimizationPlan, cache_manifest BICC).
- OJO: en el monolito restaurado, `modules/fusion/` tiene 10 subdirs pero `arg/bvg/epq/evm/iaf/ufe` son **stubs `Placeholder` no declarados** — no implementar sobre ellos.

---

## 6. OBSERVABILIDAD Y PRODUCCIÓN (BICC)

Estado declarado en AGENTS.md (verificado 2026-11-02):

- **Alertas Prometheus**: 15 reglas, 3 niveles de severidad (`monitoring/prometheus-alerts-bicc.yml`).
- **Detección de anomalías**: hit rate, latency, ops rate.
- **OpenTelemetry** distributed tracing → Jaeger/OTLP.
- **Tuning dinámico automático**: ajuste de compresión, tiers, thresholds.
- **Multi-region**: 3 regiones (US-East, EU-West, AP-South).
- **Disaster recovery**: backups S3, restore automático, verificación.
- **Grafana**: `monitoring/grafana-bicc-dashboard.json` + `grafana-dashboards.yml`, `grafana-datasources.yml`.
- **Logs**: `docker-compose.logging.yml`, `loki-config.yml`, `promtail-config.yml`.
- **Load testing**: `k6/{load-test,soak-test,spike-test,stress-test}.js`.
- **Deploy**: `Dockerfile.production`, `docker-compose.yml`, `k8s/`, `helm/`, `railway.toml`, `vercel.json`, `nixpacks.toml`, `deploy/`.

---

## 7. TRAINING / IA DE AGENTES

- **Dataset canónico**: `.agents/training/canonical/` — 16 archivos / ~910 records (MANIFEST.md). Dominios: codebase, cross_agent, fusion, operations, pricing, prompts, research, self_generated.
- **Modelo**: Ollama `byebut-mistral` (CPU-only) + `CanonicalDataset::load_repo` (lee el dir en cada reload; endpoint `POST /api/v1/autonomous/reload-dataset`).
- **Self-training loops** (3+1 vías, append-only en `self_generated/`): `self_training.jsonl` (endpoint `/api/v1/subagents/dataset/examples`, rechaza `[SIMULATED]`), `research_learnings.jsonl` (flywheel del research endpoint), `math2corpus.jsonl` (636 records matemáticos para retrieval), oráculo `scripts/training_oracle.py` + `/api/v1/training/{gap-analysis,generate-questions}`.
- **Merge offline**: `scripts/build_training_dataset.sh` → `ai_predictor/byebut_canonical_merged.jsonl`.
- **Skills**: `.agents/skills/byebut-excellence` (router a DIANA/SPARK/OMNI-TEST/NEXUS/CHRONOS/GUARDIAN), `.devin/skills/{supabase,supabase-postgres-best-practices}`.

---

## 8. APPS GENERADAS (`generated_apps/`)

| App                      | Qué es                                                                                                                                                                                                                         | Estado                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| `code_clone_army/`       | CLI `cca` (689 líneas) + backend licencias `server/routes/codeCloneArmy.ts` + `codeCloneArmyLicenseService.ts` — **$49 lifetime, Mercado Pago, keys SHA-256 en Supabase**. Producto vendible real. Landing: `/code-clone-army` | Vendible                  |
| `landing_generator/`     | Generador de landings (backend crate workspace + frontend)                                                                                                                                                                     | Activo                    |
| `calcpro/`               | Calculadora (server.cjs + frontend)                                                                                                                                                                                            | Utilidad                  |
| `parental_control_lite/` | Control parental (android/ios/shared)                                                                                                                                                                                          | Scaffold multi-plataforma |

---

## 9. LO QUE FALTA (brechas verificadas)

1. **Conflicto :8080** `rust-sidecar` vs `rust-sidecar-core` — definir en deploy.
2. **Módulos huérfanos**: blockchain (sharding, bridges, zk, hsm, mpc, rollups, carbon_*), presentation_agent, engines divinos, IAEA suite, UDLP — compilan sin API.
3. **`src/app` legacy** — solo 1 archivo; archivar.
4. **Contracts sin deploy** — ByeButToken/CarbonNFT/CarbonMarketplace en Hardhat.
5. **UDLP con stubs** — claim de patente pendiente de implementación real.
6. **BVG/EPQ/EVM/ARG/IAF/UFE** — no existen como engines reales en ningún lado.
7. **Certificados ESG — ✅ CABLEADO 2026-11-11 (parcial)**: nuevo scope `/api/v1/esg-onchain/*` en `rust-sidecar` (`api/blockchain_esg.rs`) que instancia y expone `EsgOnchain` (publish report → SHA-256 + Merkle proofs + compliance score), `CarbonCreditsEngine` (mint/transfer/retire/query sobre StateDb), `ImpactVerificationEngine` (verify BlockImpactProof + reputaciones) y `ZkProvingSystem` (stats/circuits; **proofs SIMULATED** — flagged `"simulated": true`). Proxy Express: `server/routes/esgOnchain.ts` montado en `/api/v1/esg-onchain` (auth requerida). Pendiente: conectar emisión con `esgCertification.ts`/Supabase y frontend `/dashboard/esg-certificates`.
