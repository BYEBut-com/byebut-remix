# Revisión de módulos huérfanos candidatos — 2026-11-13

> Fuente: snapshot `repo_context.rs` v6 (parser AST `syn` + inventario multi-crate).
> **53 candidatos iniciales** = módulos declarados sin evidencia de uso externa.
> Verificados con grep textual — ninguno era falso negativo por alias/macro.
>
> **ACCIÓN EJECUTADA (mismo día)**: 8 módulos archivados a
> `rust-sidecar/_attic/orphans_2026-11-13/` (stubs, deprecated, duplicados,
> archivo 100% comentado) + `pollinations_adapter` EXPUESTO en
> `POST /api/v1/media/image/generate` (el campo `model` antes se ignoraba;
> ahora "flux"/"flux-pro"/"turbo" → Pollinations FLUX real con fallback
> honesto a generador local, `model:"local"` → local directo).
> Snapshot post-acción: **975 declarados / 892 wired / 39 mentioned / 44 huérfanos**.

## Resumen

| Clasificación                                | Cantidad | Acción                                                      |
| -------------------------------------------- | -------- | ----------------------------------------------------------- |
| test-utils (mover a `#[cfg(test)]`/`tests/`) | 2        | Pendiente — reubicar                                        |
| scaffolding/stubs chicos                     | ~14      | **8 archivados** en rust-sidecar; ~6 extranjeros pendientes |
| sub-árbol muerto completo                    | 2        | Pendiente — archivar `byebut-lab` junto                     |
| deprecated explícito                         | 1        | **Archivado** (`habit_tracker`)                             |
| exponer                                      | 1        | **`pollinations_adapter` wireado** en `api/media.rs`        |
| decisión producto                            | ~33      | Pendiente revisión OMNI-TEST                                |

## 1. test-utils — NO borrar, reubicar

| Módulo                                      | LOC  | Señal                                                                   |
| ------------------------------------------- | ---- | ----------------------------------------------------------------------- |
| `rust_shared_modules::property_tests_wave2` | 1205 | **70 `#[test]`/proptest** — suite de propiedades, no código de producto |
| `rust_shared_modules::proptest_utils`       | 93   | Helpers de proptest (4 tests) — soporte de la suite                     |

Ambos son `pub` en `rust-shared-modules/src/lib.rs` pero nada los referencia.
Acción: mover bajo `#[cfg(test)]` o `tests/` — son infraestructura de testing
exportada por error, no superficie de producto.

## 2. Scaffolding / stubs chicos — ✅ 8 ARCHIVADOS en rust-sidecar

Archivados a `rust-sidecar/_attic/orphans_2026-11-13/` (vía `git mv`, historia
preservada) con sus declaraciones `mod` removidas de `lib.rs`, `modules/mod.rs`,
`api/subagents.rs`, `code_generator_offline/mod.rs`, `media_generation/mod.rs`.
`cargo check -p byebut-sidecar` verde post-archivado.

| Módulo                                                   | LOC             | Estado                                         |
| -------------------------------------------------------- | --------------- | ---------------------------------------------- |
| `api::subagents::cancel`                                 | 43              | ✅ archivado — handler duplicado muerto        |
| `modules::adversarial_game_theory`                       | 103             | ✅ archivado                                   |
| `modules::ast_manipulation`                              | 110             | ✅ archivado                                   |
| `modules::habit_tracker`                                 | 309             | ✅ archivado — DEPRECATED → `wellness_engine`  |
| `modules::media_generation::stable_diffusion_adapter`    | ~600 comentadas | ✅ archivado — archivo 100% comentado          |
| `modules::code_generator_offline::scrapping_integration` | 55              | ✅ archivado                                   |
| `nervio_conflict_predictor`                              | 40              | ✅ archivado — ya estaba en ORPHAN_AUDIT 11-11 |
| `error_handler`                                          | 310             | ✅ archivado — taxonomía de errores sin un uso |

Pendientes de archivar (crates extranjeros, revisar convención `_attic` de cada uno):

| Módulo                                                                                    | LOC     | Nota                                   |
| ----------------------------------------------------------------------------------------- | ------- | -------------------------------------- |
| `rust-dev-core-gateway::inspector::{backend,frontend}_parser`                             | 21–22   | stubs                                  |
| `rust-dev-core-gateway::dispatcher::build_watcher`                                        | 10      | stub                                   |
| `rust-dev-core-gateway::debt::file_watcher`                                               | 12      | stub — watchers del gateway sin wirear |
| `rust-dev-core-gateway::auditor`                                                          | 67 (2f) | sin consumidores                       |
| `rust_game_dev_sidecar::modules::{character_consistency, code_translator, game_designer}` | 76–112  | scaffolding del SDK                    |

## 3. Sub-árbol muerto completo — pendiente

| Módulo                                      | LOC | Señal                                                                                                    |
| ------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------- |
| `byebut_lab::central_nervous_system`        | 554 | único consumidor interno de `quantum_performance_optimizer`; nadie usa CNS → ambos huérfanos transitivos |
| `byebut_lab::quantum_performance_optimizer` | 820 | solo referenciado por el CNS huérfano                                                                    |

`byebut-lab` es "laboratorio fuera de producción" (según AGENTS.md): su lib solo
expone estos dos módulos inventariados y ambos están muertos. Candidato a mover
el crate completo a `_attic/` o justificar su existencia.

## 4. Deprecated explícito — ✅ archivado

`modules::habit_tracker` → `rust-sidecar/_attic/orphans_2026-11-13/modules/habit_tracker.rs`.
`analysis/analysis_sed.rs` lo sigue nombrando como string en `deprecated_modules`
(histórico, correcto). `error.rs::ErrorCode::habit_tracker` es una variante de
enum no relacionada — se conserva.

## 5. Expuesto — ✅ `pollinations_adapter` wireado

`POST /api/v1/media/image/generate` (`rust-sidecar/src/api/media.rs`): el campo
`model` del request antes se logueaba y se ignoraba — el endpoint siempre devolvía
imágenes algorítmicas locales pese a documentar "FLUX via Pollinations".

Ahora:

- `model: "flux" | "flux-pro" | "turbo"` (default `"flux"`) → `PollinationsAdapter`
  real: PNG bytes verdaderos de `image.pollinations.ai`, 3 reintentos, validación
  magic bytes, ~3–8s.
- `model: "local"` → `LocalImageGenerator` (soberano, determinístico, instantáneo).
- Si Pollinations falla tras reintentos → fallback a local con `warn!` — el header
  `X-Provider` siempre declara el provider REAL usado (nunca miente).

`stable_diffusion_adapter` quedó archivado (archivo 100% comentado, "DESHABILITADO
por dependency conflicts" según `media_generation/mod.rs`).

## 6. Decisión producto pendiente (~33 restantes)

Código real (200–1100 LOC), varios con tests propios — compilan en el lib pero sin
ningún consumidor. Son las decisiones de producto del plan de consolidación
(los ya accionados — `pollinations_adapter`, `stable_diffusion_adapter`,
`error_handler`, `habit_tracker` — se removieron de esta tabla):

| Módulo                                          | LOC  | Tests       | Valor potencial                                                                     |
| ----------------------------------------------- | ---- | ----------- | ----------------------------------------------------------------------------------- |
| `modules::activation_report_generator`          | 1077 | 4 (3 stubs) | reportes de activación — exponer vía API o archivar                                 |
| `autonomous::autonomous_learning`               | 994  | 4           | learning autónomo — encaja con battery/knowledge flywheel                           |
| `modules::git_hook`                             | 739  | 4           | hooks git — posible feature dev-tools                                               |
| `code_evolution::auto_optimizer`                | 641  | 3           | auto-optimización de código                                                         |
| `autonomous::predictive_ci_cd`                  | 597  | 3           | predicción CI/CD — alineado con el motor de predicciones                            |
| `extraordinary::quantum_architecture`           | 725  | —           | motor cuántico especulativo                                                         |
| `modules::cicd_generator`                       | 672  | —           | generador CI/CD (comentarios dicen "No existe" ref)                                 |
| `modules::docker_generator`                     | 564  | —           | generador Docker                                                                    |
| `modules::webhook_system`                       | 376  | 3           | webhooks — feature de producto clara                                                |
| `modules::event_sourcing`                       | 463  | 3           | event sourcing — infra                                                              |
| `modules::alerting_engine`                      | 384  | —           | alertas — complementa Prometheus existente                                          |
| `modules::test_generator`                       | 340  | —           | generador de tests                                                                  |
| `modules::feedback_system`                      | 344  | —           | feedback de predicciones (relacionado con battery)                                  |
| `modules::logging_generator`                    | 321  | —           | generador de logging                                                                |
| `modules::learning_queue`                       | 278  | —           | cola de learning                                                                    |
| `modules::file_organizer`                       | 273  | —           | organizador de archivos                                                             |
| `autonomous::compilation_watcher`               | 265  | —           | watcher de compilación                                                              |
| `modules::websocket_broadcaster`                | 265  | —           | broadcast websocket (hay `websocket::server` wired aparte)                          |
| `rust_sidecar_core::swarm_integration`          | 275  | 0           | integración swarm en core-sidecar                                                   |
| `rust_shared_modules::orchestrator_coordinator` | 223  | 1           | coordinador de orquestadores                                                        |
| `rust_shared_modules::supabase_training_loop`   | 205  | 0           | loop de training Supabase                                                           |
| `modules::feature_flags`                        | 219  | 3           | feature flags — infra de producto (ojo: tiene tabla SQL propia, era string no path) |
| `modules::financial_sovereignty`                | 176  | —           | soberanía financiera                                                                |
| `modules::security_middleware`                  | 218  | —           | middleware de seguridad                                                             |
| `modules::hybrid_knowledge_storage`             | 280  | —           | storage de conocimiento (RAG-related)                                               |
| `modules::modality_ml_model`                    | 285  | —           | modelo ML multimodal                                                                |
| `modules::model_persistence`                    | 271  | —           | persistencia de modelos                                                             |
| `modules::redis_cache_service`                  | 351  | —           | cache Redis (alternativa a intelligent-cache?)                                      |
| `modules::task_health_monitor`                  | 294  | —           | health monitor de tasks                                                             |
| `modules::agent_prompt_generator`               | 398  | —           | generador de prompts para agentes                                                   |
| `modules::ab_testing_engine`                    | 441  | —           | engine A/B testing                                                                  |

## Criterio de decisión sugerido

- **Exponer** si: tiene tests propios + superficie API natural + encaja con
  roadmap (predictions/battery/knowledge) → candidatos fuertes:
  `autonomous_learning`, `predictive_ci_cd`, `feedback_system`, `learning_queue`,
  `webhook_system`, `alerting_engine`. (`pollinations_adapter` ya expuesto ✅)
- **Archivar `_attic/`** si: stub, deprecated, scaffolding de SDK, o funcionalidad
  ya cubierta por otro módulo wired (ej. `redis_cache_service` vs intelligent-cache,
  `websocket_broadcaster` vs `websocket::server`, `security_middleware` vs sentinel).
- **Reubicar** los 2 test-utils de rust-shared-modules.
- **Revisar grupo DEPRECATED completo**: `habit_tracker` ya archivado;
  `curfew_engine`/`rule_engine`/`debugger` quedan en `mentioned_only` — si se
  confirma el mismo patrón, archivarlos juntos.

## Notas de método

- Verificación: `grep -rn <leaf> --include="*.rs"` por módulo — los matches en otros
  crates son homónimos propios (correctamente excluidos por el scanner).
- `habit_tracker`/`curfew_engine`/`rule_engine`/`debugger` quedaron en
  `mentioned_only` (evidencia débil: strings, docs, comentarios) — revisarlos
  junto con `habit_tracker` antes de archivar el grupo DEPRECATED.
- Ningún módulo se borró: este reporte es input para la decisión, no la decisión.
