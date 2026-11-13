# Auditoría de Huérfanos — rust-sidecar (2026-11-11)

**Método**: script estático que extrae todas las declaraciones `mod` de `rust-sidecar/src` (681 archivos .rs, 594 módulos declarados) y cuenta referencias textuales del nombre del módulo fuera de su propio archivo de implementación y de los `mod.rs` que lo declaran. Resultados crudos en `ORPHAN_AUDIT_2026-11-11.json`.

**Limitaciones**:
- Cuenta referencias textuales, no reachability real desde `main()`. Un módulo referenciado solo por otro huérfano cuenta como "wired" (falsos negativos). Ejemplo confirmado: `quantum_speculative_engine`, `sentient_architect`, `omniscient_tester`, `predictive_debugger`, `code_clone_army` solo los referencia `central_nervous_system` — que él mismo es huérfano → **muertos en tránsito**.
- No detecta uso vía strings/rutas dinámicas ni desde otros crates.

## Resultado

- **594 módulos declarados**
- **111 huérfanos confirmados** (0 referencias fuera de su declaración)

## Huérfanos por subsistema

| Subsistema | Cantidad | Detalle |
|---|---|---|
| `modules/blockchain/` | 17 | abi_codec, atomic_cross_chain_swaps, bug_bounty, carbon_marketplace, dht_storage, formal_verification, hsm_integration, impact_dao, layer2_rollups, mainnet_genesis, mpc_key_management, permissionless_validators, solana_bridge, solidity_compiler, spv_verification, staking_contract, svm_compatibility |
| `modules/` (top) | 26 | presentation_agent (dir completo), central_nervous_system (+ cadena divina), post_quantum_lattice, event_sourcing, feature_flags, financial_sovereignty, hybrid_knowledge_storage, intelligent_cache, learning_queue, smart_cache, redis_cache_service, webhook_system, alerting_engine, adversarial_game_theory, ast_manipulation, docker_generator, git_hook, health_monitor, hybrid_rag_promlines, logging_generator, modality_ml_model, model_persistence, orchestrator_tests, ab_testing_engine, agent_prompt_generator, task_health_monitor |
| `modules/fusion/` | 7 | arg, bvg, epq, evm, iaf, ufe (stubs Placeholder — NO implementar) + quantum_simulator (real) |
| `modules/media_generation/` | 6 | asset_library, brand_identity_engine, local_image_generator, media_subagent, pollinations_adapter, predictive_assets |
| `autonomous/subagents/` | 7 | agent_mesh, cicd_prediction_agent, code_quality_agent, document_writer_agent, shared_result, terminal_prediction_agent, workflow_agent_tests |
| `autonomous/` | 6 | autonomous_learning, capability_runtime, compilation_watcher, compile_watcher, file_watcher, run_orchestrator |
| `code_evolution/` | 4 | ast_analysis, auto_optimizer, automated_testing, code_executor |
| `agent_interface/` | 3 | agent_plan, agent_websocket, rest_api |
| `autonomous_legacy/` | 3 | app_generator_demo, autonomous_development_orchestrator, fast_syntax_checker |
| `swarm/agents/` | 3 | code_improvement_agent, sentiment_agent, web_filter_agent |
| `websocket/` | 2 | binary_protocol, event_handlers |
| `modules/bicc/` | 2 | cross_language, prediction_integration |
| `modules/biological/` | 2 | bacterial_module, octopus_brain |
| `modules/code_generator_offline/` | 2 | code_synthesis, scrapping_integration |
| `modules/interactive_training_bot/` | 2 | learning_loop, question_generator |
| `modules/ui_generation/` | 1 | adaptive_components |
| `modules/presentation_agent/` | 1 | realtime_orchestrator (el dir entero está huérfano) |
| Otros (1 c/u) | ~15 | analysis_sed, logs_ws, byebut_notebook::flashcards, etl, auto_evolution, quantum_architecture, communication_bus, human_validator, deepseek_provider, relation_extraction, service_bridge, nervio_conflict_predictor, environment_tests, byebut_notebook, autonomous_legacy |

## Hallazgos críticos

1. **`presentation_agent/` = huérfano total** (0 refs). 7 archivos compilados, sin instancia ni API.
2. **`blockchain/` está parcialmente wired**: `rpc_server.rs` + ~10 módulos tienen superficie `/api/v1/blockchain/*`, pero **17 submódulos no se instancian en ningún lado** (verificado: 0 refs en `main.rs` y `rpc_server.rs`).
3. **UDLP** (`uruguay_digital_legislative_protocol`): solo 2 refs textuales (menciones en `agent_prompt_generator.rs` y `layer1_token_engine.rs`), ninguna es wiring real → **efectivamente huérfano para API**.
4. **Cadena divina muerta en tránsito**: `central_nervous_system` (huérfano) es el único que referencia a sentient_architect, omniscient_tester, predictive_debugger, quantum_performance_optimizer, quantum_speculative_engine, code_clone_army, sentinel_security → todos muertos aunque el contador los marque "wired".
5. **`modules/fusion/`**: los 6 engines arg/bvg/epq/evm/iaf/ufe son stubs `Placeholder` no declarados en mod.rs interno — no listados como `mod` pero presentes en disco. Solo `quantum_simulator` es real.

## Clasificación para acción

- **Cableables ya** (tienen API handlers o rpc_server parcial): blockchain submódulos, presentation_agent, UDLP.
- **Requieren decisión de producto**: caches (intelligent/smart/redis — solapan), feature_flags, event_sourcing, webhook_system, financial_sovereignty, post_quantum_lattice.
- **Candidatos a `_attic/`**: `autonomous_legacy` (3), `orchestrator_tests`, `environment_tests`, stubs fusion, `hybrid_rag_promlines` (residual según AGENTS).
- **Borrar o decidir**: cadena divina completa (7 módulos) — inversor en AGENTS dice "Socio Fundador Local Cerrado"; decidir si se expone o se archiva.
