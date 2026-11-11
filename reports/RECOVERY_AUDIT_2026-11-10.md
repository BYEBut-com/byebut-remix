# RECOVERY AUDIT — Pérdida de `rust-sidecar/` (commit 1f3ab419)

**Fecha**: 2026-11-10 · **Método**: git archaeology + cruzamiento de 1.057 archivos borrados contra el workspace actual.

## 0. Resumen ejecutivo

El commit `1f3ab419` (2026-11-08) eliminó el monolito `rust-sidecar/` completo: **1.057 archivos, ~372.500 líneas, 0 agregados**. La migración a microservicios (`c9e82e2a`) fue parcial. **Todo es recuperable**: el árbol completo existe en `1f3ab419^`.

- Migrado y vivo hoy: ~105 archivos por basename + subagentes + crates enteros (swarm-harness, byebut-chain-node).
- **Perdido sin equivalente (~586 basenames)**: blockchain L1 (~34.9K líneas), intelligence-feed-poc (~20.3K), autonomous core (~30K parcialmente), media_generation (~14.5K), swarm (~8.1K), extraordinary (~7.2K), agent_interface (~6.3K), code_evolution (~5K), biological (~5.5K), knowledge (~4.6K), websocket (~3.4K), nervio crate (~3.2K), scientific_calculator (~3.1K), ui_generation (~2.7K), byebut_notebook (~2.2K), llm_integration (~2.1K), interactive_training_bot (~2.2K), ai_orchestrator (~1.3K), presentation_agent (~1.4K), api surface (~29.7K en 95 archivos), tests (~7.8K), docs (~8.1K).

---

## 1. Matriz de recuperación

### A. YA MIGRADO — verificar contenido, no restaurar a ciegas

| Área borrada | Destino actual | Confianza |
|---|---|---|
| `src/autonomous/subagents/*` (~40 archivos) | `rust-autonomous-sidecar/src/subagents/` — casi todos + nuevos (chronos, nexus, planning, prediction_validation, self_training) | Alta — el usuario editó `code_generation_agent.rs` hoy y funciona |
| prediction_modules (timing, fatigue, biological_engine, multi_domain, learning, market_research, imperial, interpretation, web_research, validation) | `rust-prediction-sidecar/src/prediction_modules/` | Alta |
| IAEA + nuclear (8 módulos) | `rust-sidecar-core/src/modules/` (sin API surface) | Alta (archivos) / Media (API) |
| OllamaClient, CanonicalRAG, BICC, post-quantum, meta_orchestrator, fusion (7 engines), guardian/diana/nexus/omni_test/spark/chronos | `rust-shared-modules/` | Alta |
| `crates/swarm-harness` | `rust-sidecar-core/crates/swarm-harness/` (+ `SWARM_HARNESS/` raíz) | Alta — migró como crate entero |
| `crates/byebut-chain-node` | `crates/byebut-chain-node/` (MVP: block, consensus, mempool, transaction — ~1.8K líneas) | Parcial — NO es el L1 completo |
| wellness, co2, esg_drp, blind_relay, drp_orchestrator, xp_calculator, security_sentry, energy_discovery_v2, policy_validator, system_bridge, auth, logging_engine | `rust-sidecar-core/src/modules/` + api | Alta archivos / Media wiring |
| media_generation parcial | `rust-media-sidecar/src/modules/` (character_consistency, sovereign_render_engine, fusion/quantum_simulator) | Parcial — ~20 de 23 archivos NO migraron |
| business_context, general_knowledge, neural_learning_types, imperial_intelligence_engine, market_research_engine | `rust-prediction-sidecar/src/prediction_modules/` | Alta |

### B. PERDIDO — recuperable desde `1f3ab419^`, priorizado por valor estratégico

#### P0 — Sirve directamente la visión "el sistema escribe código y opera solo"

| Módulo | Líneas | Por qué importa |
|---|---|---|
| `src/modules/code_generator_offline/` (6 archivos: code_synthesis, pattern_matcher, static_analysis, template_engine, code_context_db, scrapping_integration) | ~3-4K | Generación de código offline — complementa al `code_generation_agent` que estás editando hoy |
| `src/code_evolution/` (12 archivos: code_generation, ast_analysis, bug_detection, refactoring, automated_testing, auto_optimizer, performance_optimizer, security_scanner, code_executor, sandbox) | 5.042 | Pipeline evolutivo de código — el corazón de "auto-mejora" |
| `src/autonomous/` no migrados (~30 archivos top-level): `full_stack_orchestrator`, `self_healing_orchestrator`, `code_mutator`, `autonomous_executor`, `agent_runtime`, `capability_runtime`, `continuous_learning`, `meta_learning`, `long_term_memory`, `pattern_repository`, `predictive_ci_cd`, `tech_radar`, `neuromarketing`, `tree_of_thought`, `tool_composition`, `decision_engine`, `audit_log`, `adaptive_decision`, `autonomous_learning`, `self_questioning`, `self_reflection`, `review_*` (5), `run_orchestrator`, `staging`, `test_executor`, `bybotbot/` (4), `speed_fusion`, `compilation_watcher`, `compile_watcher`, `frontend_executor`, `file_watcher` (este último SÍ existe en gateway) | ~15-18K de los 30.3K | La capa autónoma por encima de los subagentes — self-healing, CI/CD predictivo, memoria de largo plazo |
| `src/agent_interface/` (10 archivos, 6.326 líneas): agent_commands, agent_http_client, agent_plan, agent_websocket... | 6.326 | Interfaz agente-usuario/comandos — probable base del "panel de control" |
| `src/modules/code_clone_army.rs` + `server/routes/codeCloneArmy.ts` backend | — | El módulo Rust original del producto CCA ($49 lifetime) |
| `src/websocket/` (9 archivos, 3.413) + `websocket_broadcaster.rs` | 3.413 | WebSocket real — hoy realtime está caído en todos los entornos (issue conocido) |

#### P1 — Activos de IP / narrativa de patentes

| Módulo | Líneas | Por qué importa |
|---|---|---|
| `src/modules/blockchain/` (50 archivos) | **34.883** | ByeBut Chain L1 completo: consensus_engine (1.6K), state_db (1.8K), layer1_token_engine (1.1K), p2p, sharding, wasm_vm/compiler, solidity_compiler, bridges ETH/Polygon/Solana, MPC key mgmt, HSM, formal verification, bug_bounty, impact_dao, ZK proving, staking, validators, carbon credits/marketplace, ESG on-chain, merkle_patricia_trie... El claim "blockchain L1 Proof-of-Impact" de UDLP/patentes. Hoy solo queda MVP de ~1.8K líneas. **Recomendación: restaurar como crate propio (`byebut-chain`), no como módulo** |
| `crates/intelligence-feed-poc/` (70 archivos) | 20.278 | Producto standalone de inteligencia: agregadores RSS/HTML/JSON, relevancia, razonamiento ético, bayesiano, Monte Carlo, matriz de decisión, ROI, cuestionador socrático, detector de sesgos, CLI auto_decidir. **Restaurar como crate/workspace member independiente** — no depende del monolito |
| `src/extraordinary/` (14 archivos, 7.223): intelligence_core, creativity_engine, prediction_engine, quantum_architecture, technology_researcher, mentoring, personalization, ui_prediction, visualization, workflow_optimizer, contextual_learning, collaboration | 7.223 | La capa "extraordinaria" — motores de creatividad/predicción/UI que alimentan la narrativa de capacidades |
| `src/swarm/` (20 archivos, 8.132): orchestrator, multi_agent_system, message_bus, circuit_breaker, persistence, metrics, agents/* (co2, code_improvement, curfew, learning, relay, security, sentiment, web_filter) | 8.132 | Swarm multi-agente con agentes de dominio — distinto de los subagents (esto es infra de enjambre con bus/memoria) |
| `src/knowledge/` (13 archivos, 4.574): unified_knowledge_base, code_knowledge_base, history_knowledge_base, memory_index, runtime_memory | 4.574 | Bases de conocimiento unificadas — predecesor del CanonicalRAG; útil como fuente de datos |
| `src/modules/uruguay_digital_legislative_protocol.rs` | 1 archivo | **UDLP SÍ existía** — AGENTS.md incorrecto. Restore prioritario por claim de patente #1 |
| `src/modules/media_generation/` no migrados (~20 de 23 archivos, ~12K líneas): image/video/audio generators, style_transfer, brand_identity_engine, predictive_assets, quality_checker, multi_reference, chat_editor, image_editor, gif_generator, openai/pollinations adapters, media_cache, media_subagent, cross_platform_export, asset_library, provider_adapter | ~12K | Neural Media Studio — feature de producto visible |
| `src/modules/biological/` (11 archivos, 5.461): immune_system, octopus_brain, shark_immune, mitochondrial, swarm_consensus, bacterial_module, biomimesis_simulator, recovery_orchestrator, historical_metrics, prediction_engine | 5.461 | Motores biológicos — base del "BiologicalRecovery" real (hoy es solo plugin shell) |
| `src/modules/fusion/` engines ARG, BVG, EPQ, EVM, IAF, UFE + quantum_simulator (note: quantum_simulator SÍ migró a media-sidecar) | ~400 | 6 engines de fusión no portados — actual shared-modules tiene dpg/eps/rdf nuevos + bnf/cag/dqg/qsp heredados |

#### P2 — Capacidades de producto / secundarias

| Módulo | Líneas | Nota |
|---|---|---|
| `src/modules/ai_orchestrator/` (5 archivos) | 1.256 | approval_system, decision_engine, workflow_manager, subagent_integration — orquestación con aprobaciones humanas |
| `src/modules/interactive_training_bot/` (7 archivos) | 2.153 | knowledge_graph, learning_loop, question_generator, self_questioning, training_session — bot de entrenamiento interactivo |
| `src/modules/scientific_calculator/` (9 archivos) | 3.081 | standard/scientific/programmer/graphing/converters/Date/performance — calculadora completa |
| `src/modules/presentation_agent/` (7 archivos) | 1.409 | emotional/context/rag engines, realtime_orchestrator, presentation_generator |
| `src/modules/ui_generation/` (2 archivos) | 2.694 | adaptive_components + ui generation |
| `src/byebut_notebook/` (12 archivos) | 2.185 | NotebookLM-like: chat, citations, flashcards, mind_map, slide_deck, infographics, audio/video_overview, reports, sources |
| `src/llm_integration/` (7 archivos) | 2.107 | Integraciones LLM previas a CanonicalRAG |
| `crates/nervio/` (24 archivos) | 3.164 | Crate de "sistema nervioso": body, medulla, reflex, scout, handoff, coupling, graph, event, directory, kill, commitment — infra de coordinación distribuida |
| `src/api/` superficie borrada (~95 archivos, 29.7K líneas) | 29.730 | Endpoints perdidos: ecosystem_fusion, technology_fusion, neural_media, nuclear_*, quantum_swarm, multiverse, decision_fabric, bybotbot, voice_pipeline, webauthn, verifiable_credentials, proof_of_reserves, legal_compliance, scientific_calculator, ui_generation, interactive_training, biological_healing, biomimesis... **Causa parcial del split-brain de endpoints** |
| `src/modules/` loose (~178 archivos no listados uno a uno) | ~99K bruto (incluye migrados) | Residuo: ab_testing, anomaly_detector, anticipation, astrology?, astrology no — adversarial_game_theory, ast_manipulation, cicd_generator, cohesion_bridge, context_*, curfew_engine, data_sovereignty, financial_sovereignty, decision_fabric, dialogue_gate, docker_generator, energy_discovery, error_pattern_database, esg_reporting, event_sourcing, feature_flags, git_hook/operations, goal_validator, habit_tracker, hybrid_knowledge_storage, legal_compliance_engine, lexicon_updater, local_ai/scraper, marketing_agent, metrics_dashboard, modality_ml_model, multi_product_pricing_engine, multiverse_router, perf_profiler, physics_simulation, plugin_marketplace, quantum_speculative_engine, scrapping_engine, security_scanner/middleware, sentiment_analyzer, sidecar_mesh, strategic_risk_orchestrator, sustainable_materials, swarm_mesh, system_prompts, tech_fusion, training_engine/orchestrator, typescript_analyzer, verifiable_credentials, visualization_templates, web_browser, webauthn_engine, xp_calculator (este migró), etc. Auditar uno a uno antes de restaurar — muchos tienen equivalente parcial en shared-modules |

#### P3 — Tests, benches, docs, datos

| Ítem | Líneas | Nota |
|---|---|---|
| `tests/` (33 archivos) | 7.829 | swarm_tests (611), integration_5apps, sentiment_agent, tech_radar, websocket_jwt, plugin_marketplace, media_video_transforms, strategic/full_capabilities/monetary_value/self_questioning... Tests de integración valiosos para validar restauraciones |
| `benches/` + `examples/` | ~2.5K | Benchmarks de performance |
| `docs/` internas de rust-sidecar (98 archivos) | 8.108 | Documentación de arquitectura (BIOLOGICAL_ARCHITECTURE, DEPLOYMENT_*, PHASE_*...) — histórica pero referencia de diseño |
| `scripts/` (16) + `prompts/` (7) + `agent/` (8) + `data/` (5) + `contracts-sdk/` (5) + `deploy/` (5) | ~6K | Deploy configs, seeds, prompts de agentes, .env.example, Dockerfile, railway/render configs |

### C. OBSOLETO / NO restaurar (candidatos)

- `byebut_rag.rs` / `byebut_rag_enhanced.rs` / `hybrid_rag_promlines.rs` — reemplazados por CanonicalRAG.
- `unified_knowledge_engine.rs`, `unified_prediction_engine.rs` (shared placeholder) — stubs.
- `*.exe` (predict_code_future, execute_code_evolution), `*.json` de test, `check_out.txt`, logs de profiling — artefactos.
- `fix_runtime_memory.py`, `modify_runtime_memory.awk`, `part1.rs`, `final_part1.rs`, `runtime_new.rs`, `temp_runtime_memory.rs` en knowledge/ — scripts temporales de una sesión vieja.
- `state_db.rs.backup2` — backup viejo.
- Duplicados de docs de fases ya consolidadas.

---

## 2. Estrategia de restauración recomendada

**No restaurar el monolito entero.** El approach seguro:

1. **Fase 0 — Cuarentena**: `git checkout 1f3ab419^ -- rust-sidecar/` en un directorio `rust-legacy/` (o restaurar `rust-sidecar/` fuera del workspace, gitignored), SOLO como referencia de compilación. No agregar al workspace Cargo.
2. **Fase 1 — Crates independientes** (bajo riesgo, alto valor):
   - `intelligence-feed-poc` → nuevo crate `crates/intelligence-feed` o workspace member propio.
   - `blockchain/` → nuevo crate `byebut-chain` (extraer del monolito; tiene dependencias internas a co2/esg — aislar con traits).
   - `nervio` → evaluar si aplica a la arquitectura de agentes actual.
3. **Fase 2 — Módulos al crate correcto**:
   - code_evolution + code_generator_offline → `rust-autonomous-sidecar` (junto a code_generation_agent).
   - extraordinary/ + swarm/ → evaluar merge con meta_orchestrator o autonomous-sidecar.
   - media_generation restante → `rust-media-sidecar`.
   - biological/ → `rust-sidecar-core` (junto a wellness) o prediction-sidecar.
   - UDLP → `rust-prediction-sidecar` o crate propio.
   - websocket/ → resolver el realtime caído (issue #conocido).
4. **Fase 3 — API surface**: las 95 rutas borradas explican parte del split-brain. Restaurar selectivamente vía gateway :4040, no catch-all.
5. **Fase 4 — Limpieza de obsoletos** listados en §1C.

## 3. Riesgos

- Los módulos borrados compilan contra el Cargo.toml viejo (deps pineadas, features); la extracción a crates nuevos requiere resolver dependencias — el Cargo.lock viejo (10.9K líneas) está en `1f3ab419^` como referencia.
- ~178 módulos loose necesitan triage individual (varios están semi-migrados con contenido divergente — restaurar podría pisar mejoras actuales).
- `main.rs` viejo (2.224 líneas) y `lib.rs` son el pegamento del monolito — no restaurar como binario.

## 4. Comandos de recuperación rápida

```bash
# Ver árbol completo pre-borrado
git ls-tree -r --name-only 1f3ab419^ -- rust-sidecar/ | head

# Restaurar TODO a cuarentena
git checkout 1f3ab419^ -- rust-sidecar/

# Restaurar UN archivo
git show 1f3ab419^:rust-sidecar/src/modules/uruguay_digital_legislative_protocol.rs > /tmp/udlp.rs

# Diff de un módulo migrado vs origen (ver si divergió)
git show 1f3ab419^:rust-sidecar/src/modules/timing_predictor.rs > /tmp/old.rs
diff /tmp/old.rs rust-prediction-sidecar/src/prediction_modules/timing.rs
```
