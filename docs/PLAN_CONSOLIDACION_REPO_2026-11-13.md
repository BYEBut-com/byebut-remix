# PLAN DE CONSOLIDACIÓN DEL REPO — ByeBut Remix

> **Fecha**: 2026-11-13 · **Base**: auditoría propia contra disco + consulta real al `rust-prediction-sidecar` (:8087, 18 endpoints) + Ollama `byebut-mistral`/`qwen2.5:1.5b`.
> **Evidencia**: `reports/predictor_*.json`, `reports/MASTER_AUDIT_2026-11-08.md`.
> **Regla del usuario**: nada se elimina por estar sin uso — se fusiona lo que tenga valor único y se elimina solo lo que no aporta ni cohesiona.

---

## FASE 0 — Deuda viva (prioridad del predictor, no limpieza estética)

DIANA escaneó `rust-sidecar/src` real: **1.984 items, 1.875 crash_risk, score 38.3**. Top prioridades: `unwrap()` en `blockchain/layer1_token_engine.rs` (líneas 484, 651, 921, 924, 967) — camino crítico Financial & Billing.

- [x] **`layer1_token_engine.rs` — COMPLETADO (2026-11-13)**: los 3 unwraps de producción eran las líneas 484 (`transfer`), 651 (`unstake`) y 727 (`advance_block`). Fix real, no cosmético:
  - `transfer`: `get_mut(from).unwrap()` → `ok_or_else(AccountNotFound)` **+ re-check de saldo bajo write lock** (cierra ventana TOCTOU entre el read-lock de verificación y el write-lock de débito — era una race real en el camino del dinero).
  - `unstake`: `get_mut(account_id).unwrap()` → `ok_or_else(AccountNotFound)`.
  - `advance_block`: `.expect("RwLock poisoned")` → `unwrap_or_else(|e| e.into_inner())` (poison recovery, mismo patrón que `get_current_block`).
  - Los unwraps de las líneas 921+ son `#[cfg(test)]` — idiomáticos, se dejan.
  - **Tests: 15/15 verdes** (`cargo test -p byebut-sidecar --lib layer1_token_engine`).
- [x] **Barrido lock-poison — COMPLETADO (2026-11-13)**: los ~1.875 crash_risk de DIANA se desglosan en (a) poison-panic de locks std (`Mutex/RwLock .lock()/.read()/.write().unwrap()`/`expect("RwLock poisoned")`) = **~360 sitios en ~50 archivos, TODOS eliminados** con `unwrap_or_else(|e| e.into_inner())` (recovery, no panic); y (b) unwraps de datos (`Option`/`Result`) que requieren fix por dominio.
  - Fixes dirigidos primero (business_value DIANA): `webauthn_engine.rs` (8), `api/security.rs` (4), `api/crypto.rs` (1), `websocket/auth.rs` (1, clock `duration_since` → `unwrap_or_default`), `proof_of_reserves.rs` + `api/proof_of_reserves.rs` (24), `blockchain/bug_bounty.rs` (20), `blockchain/validator_onboarding.rs` (22), `blockchain/consensus_engine.rs` (~10).
  - Sweep mecánico restante: 264 sitios en 42 archivos más (diálogo, curfew, bicc, main.rs, etc.).
  - **Estado**: 0 panic-paths por lock poisoning en producción. Quedan **429 unwrap/expect de datos** en 157 archivos (347 `unwrap()` + 82 `expect()`) — cola larga, caso por caso con tipo de error del dominio. `cargo check -p byebut-sidecar`: **0 errores** (603 warnings pre-existentes).
- [x] **TODO/FIXME + literal tipo-secret — VERIFICADO (2026-11-13)**: los TODOs están en los shells de Fusión Divina (`omniscient_tester`, `predictive_debugger` — material de Fase 2, no deuda oculta); los "TODO" de sentient_architect/CNS son la palabra "todo"=everything en docs, falso positivo. El literal tipo-secret era `gsk-your-groq-api-key-here` / `sk-your-openai-api-key-here` en `main.rs` — **sentinelas placeholder** comparados para detectar keys no configuradas, no secretos reales.

## FASE 1 — Borrado acordado (predictor + auditoría coinciden: ELIMINAR)

Duplicados exactos o shells sin sustancia ni valor de fusión:

- [ ] `rust-media-sidecar/src/modules/.disabled/` (20 archivos, copia vieja de `media_generation`)
- [ ] `rust-sidecar/src/modules/byebut_rag.rs` + `byebut_rag_enhanced.rs` → canónico: `rust-shared-modules/src/llm/canonical_rag.rs`
- [ ] `rust-sidecar/src/modules/fusion/{arg,bvg,epq,evm,iaf,ufe}_engine/` → stubs `Placeholder`; los 7 engines reales viven en shared-modules
- [ ] `rust-sidecar/src/modules/fatigue_predictor.rs` (copia vieja; el real está en prediction-sidecar)
- [ ] `rust-sidecar/src/modules/{smart_cache,intelligent_cache,post_quantum_lattice}` copias del monolito → canónicos en shared-modules
- [ ] `rust-sidecar/src/modules/candle_mistral.rs` + `src/bin/test_candle_mistral.rs` + deps candle en Cargo.toml → el camino real es Ollama
- [ ] `rust-sidecar/src/autonomous_legacy/` (legacy del stash)
- [ ] `rust-sidecar/src/modules/{local_ai,hybrid_rag_promlines,physics_simulation,marketing_agent}` consolidados/deshabilitados
- [ ] `recovery/stash-2026-09-23/`, `generated_apps/calcpro/` (artefacto de prueba), `crates/byebut-chain-node/` (MVP marcado superado), `rust-sidecar/crates/intelligence-feed-poc/`
- [ ] `.github/workflows/*.disabled` (14), `landing-next/src/components/archived/`
- [ ] **Antes de borrar**: correr los 44 tests que OMNI-TEST marcó impactados (`reports/predictor_omni_delete.json`) — distinguir tests reales de stubs de integración.

## FASE 2 — Exposición / fusión con valor (predictor votó EXPONER — se le da la razón)

- [ ] `sentient_architect.rs` → exponer como `api/architect.rs` (`/api/v1/architect/*`): es el único knowledge-graph + impact-analysis + guardrails del repo. Producto vendible: "auditor de arquitectura AI".
- [ ] Fusión divina restante (`omniscient_tester`, `predictive_debugger`, `quantum_speculative_engine`, `quantum_performance_optimizer`, `sentinel_security`, `central_nervous_system`, `code_clone_army`) → **no borrar**: mover a crate `byebut-lab` fuera del build de producción O exponer read-only en `/api/v1/divine/*`. Los imports fantasma hay que resolverlos contra los engines reales de shared-modules o dejar el crate como laboratorio explícito.
- [ ] `byebut_notebook/` (12 archivos, research assistant completo) → decisión de producto: exponer API propia o mover a crate aparte. No es basura: es un feature sin enchufar.
- [ ] `headless/`, `ml/`, `swarm_mesh`, `smart_cache`, `post_quantum_lattice`, `prompt_loader`, `system_prompts` → evaluar uno por uno: ¿tiene consumidor potencial real? Los que sí → wiring mínimo; los que no → Fase 1.
- [ ] `swarm-harness` ×3 copias → diff y quedarse con la más completa.
- [ ] `contracts/solidity/ByeButToken.sol` → mergear a `blockchain/contracts/` si es único; si duplica CarbonNFT → borrar.

## FASE 3 — Consolidación estructural (delicada, con backup)

- [ ] Migraciones Supabase: ~50 scripts PHASE* + 11 en server/supabase + ~40 en `.temp_disabled*` → un solo historial lineal en `supabase/migrations/`. **Verificar contra la DB real qué está aplicado antes de borrar nada.**
- [ ] Duplicados `server/`: `secretManager.ts` vs `secretsManager.ts`, `notifications.ts` vs `notificationService.ts`, doble mount de routes/notifications en loader.
- [ ] Docs Railway ×4 copias → una sola canónica.

## FASE 4 — Predictor con herramientas reales ✅ IMPLEMENTADO (2026-11-13)

El predictor tenía endpoints que devolvían plantillas (strategic-query, valuation $1B hardcodeado, analyze_prediction por keywords). Se le agregaron y verificaron en vivo:

- `prediction_modules/repo_context.rs`: snapshot real del repo (cache 10 min) — **14 crates workspace, 1.291 .rs / 467K líneas, 2.081 .ts / 410K líneas, 342 tests, 3.536 unwrap/expect, 445 TODOs, 197 rutas Express, 160 páginas Next, 268 migraciones SQL, 176 módulos declarados / 117 wireados / 59 huérfanos candidatos**.
- `GET /api/v1/predictions/repo/context(?diana=1)` — el predictor ve el repo medido.
- `POST /api/v1/predictions/repo/query` {query, mode: fast|llm, include_diana} — consulta en lenguaje natural; `llm` responde with byebut-mistral sobre el snapshot real.
- `suggest-modules` → matchea goals contra el inventario real de `mod.rs` (verificado: "blockchain" + "metrics_dashboard" desde 176 módulos).
- `assess-risk` / `analyze` → corren DIANA `analyze_content` real (verificado: unwrap en layer1_token_engine → UnwrapPanic HIGH, approved=false, confidence 0.55).
- `valuation/analyze` → `context.use_repo_context:true` completa predictors/orchestrators con conteos reales (27 predictores, 5 orquestadores — antes "0+0"), ajusta confidence con cobertura/deuda medida, risk_factors y advantages con datos del disco. `source:"repo_metrics_v1"` vs `"wipo_template_only"`.
- `strategic-query` → `repo_context_used:true` siempre; `analysis_depth:"deep"` agrega `llm_analysis` de byebut-mistral sobre el snapshot.

**Limitaciones honestas del snapshot**: "wireado" = nombre visible en main/lib/api (heurística — `context_analyzer`/`typescript_analyzer` aparecen huérfanos pero los usa `sentient_architect` internamente); solo cubre `modules/mod.rs` (no `byebut_notebook/`, `autonomous_legacy/`, `ml/` que viven fuera de ese árbol).

---

## Orden de ejecución

| Fase                  | Riesgo                      | Depende de                          |
| --------------------- | --------------------------- | ----------------------------------- |
| 0 — unwraps vivos     | Bajo (tests existentes)     | —                                   |
| 1 — borrado acordado  | Nulo-medio                  | OMNI-TEST review de los 44 tests    |
| 2 — exposición        | Medio (código nuevo mínimo) | Decisión producto: notebook, divine |
| 3 — migraciones       | Alto                        | Backup + verificación DB real       |
| 4 — predictor tooling | Bajo                        | Hecho / en verificación             |
