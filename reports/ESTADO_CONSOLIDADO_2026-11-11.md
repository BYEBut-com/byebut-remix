# ESTADO CONSOLIDADO — ByeBut Remix (2026-11-11)

**Propósito**: documento único que ordena, concatena y da coherencia a todo el trabajo realizado entre el 2026-11-06 y el 2026-11-11, para poder continuar sin perder contexto.
**Fuentes (disco > documentos > memoria)**: `git log`, `reports/MASTER_AUDIT_2026-11-08.md`, `reports/AUDITORIA_MAESTRA_2026-11-10.md`, `reports/AGENT_DELEGATION_PHASE1_2026-11-10.md`, `reports/INTEGRACION_STACK_2026-11-11.md` (addendums v1–v4), `docs/ROADMAP_END_TO_END_2026-11-10.md`, `docs/SUBAGENT_REGISTRY.md`, `docs/TRAINING_LOOP.md`, `AGENTS.md` §0.3, `git status`/`git diff` actual.
**Regla heredada**: si una sección contradice al disco, gana el disco.

---

## 1. TIMELINE COHERENTE — qué se hizo, en orden

### Ola A — Higiene y seguridad (commits hasta `b1fef184`, ~2026-11-07/08)

- **Deadlocks async corregidos** en media-sidecar, game-dev, autonomous (`record_event` sobre `RwLock` no reentrante).
- **Seguridad endurecida**: `requireAuth` en endpoints sensibles (quantum_swarm, knowledge_synthesizer, notifications, payments), `SIDECAR_API_KEY` opt-in en sidecar-core + 3 sidecars, lock por `paymentId` + idempotencia `refund_log` en payments (cierra IDOR + refunds anónimos + race condition).
- **Consolidación frontend**: rutas `(dashboard)` → `/dashboard/*`; auth bypass solo en development; flake de test en prediction_bridge fixeado.
- **Eliminación de duplicados**: `lib/lib/` y `hooks/hooks/` anidados removidos (`f661a8f9`).

### Ola B — Dataset y predictor LLM (commits `6eb7109f`…`777fdbb3`, ~2026-11-08/09)

- **Math2Corpus**: fusion engines fabrican corpus de entrenamiento; dataset creció a ~871→929 ejemplos (307 → 871 → 929 con variantes ES/EN).
- **`POST /api/v1/predictions/research/query`** en :8087 — research web real (7 APIs públicas) + capa `interpretation` de 2 pasadas sobre Ollama `byebut-mistral` + destilación al dataset canónico.
- **Code Clone Army**: Ollama LLM client + few-shot RAG + verify pipeline (`generated_apps/code_clone_army`, bin `cca`).
- **Dataset canónico commiteado** (`ca172fa5`): facts LLM reales, ops examples, MANIFEST sync.

### Ola C — Auditorías y medición (2026-11-08 → 10-11)

- **`MASTER_AUDIT_2026-11-08.md`**: baseline — núcleo real ~380–400K líneas, pero split-brain `/api/v1/*`, ~350MB peso muerto, apps satélite rotas, placeholders peligrosos (`CryptoEnvelope` crypto falsa), DIANA 6.514 items.
- **Pentest real (2026-11-10)**: 22 endpoints de payments sin auth corregidos; subagents/training/CCA/autonomous tras `requireAuth`.
- **`AUDITORIA_MAESTRA_2026-11-10.md`**: delta — seguridad endurecida, `next build` 205 páginas OK, WS reactivado con JWT Supabase, valuación defendible recalibrada a **$2M–$8M activo / $10M–$50M seed** (los $1.09T de UDLP desmentidos por el propio repo).
- **`AGENT_DELEGATION_PHASE1_2026-11-10.md`**: delegación real a agentes — DIANA/AutoDiscovery/OMNI-TEST dan alto valor; **hallazgo crítico: secretos hardcodeados commiteados** en `scripts/production-setup/configure-production-env.ts` (Supabase service role, DATABASE_URL, JWT_SECRET, RAILWAY_TOKEN — requiere rotación + sanitización).

### Ola D — Cableado del stack (INTEGRACION_STACK v1–v3, 2026-11-11)

- **SubagentOrchestrator**: 12 → **29 agentes reales** (`/health` → `subagents_count:29`). 5 del panel de predicciones registrados (vía `PanelRagAgent` unificado), 6 testing agents con runners reales, 3 rescatados de `_attic/` (CompilerFix, MigrationValidator, WarningCleaner), `WebSearchAgent`+`DocumentationAgent` reales (`search_agents.rs` → :8087 research/query). 27 archivos muertos a `_attic/`.
- **Aliases engine→agente**: los 29 agentes expuestos vía `/api/v1/subagents/engine/{engine}/execute`.
- **MetaOrchestrator** (:8087): endpoints HTTP reales (`/meta-orchestrator/execute|plugins|health|stats`) + stats reales en `dispatcher.rs`.
- **`/predictions/{engine}/analyze`**: de templates hardcodeados a señales computadas (`computed_files_v2` / `heuristic_estimate` con provenance honesto).
- **CCA auth fix**: router público (checkout/validate sin bearer); seguridad vía license keys SHA-256 + webhooks.
- **Loop predict→execute→learn cerrado**: `/agent-performance` + `/record` en :8087 con `PredictionState` compartido; `parameters.chain` multi-agente; `next_steps[]` continuables; fix de routing `migration_validation`.
- **Training loop**: `POST /api/v1/training/{train-agent,gap-analysis,generate-questions}` + `scripts/training_oracle.py` (oráculo humano/LLM → `answers.jsonl` → ingest a dataset).

### Ola E — Monolito `rust-sidecar/` restaurado (commit `c5314b60` + trabajo sin commitear, 2026-11-11)

- `rust-sidecar/` **eliminado** en `1f3ab419` (migración a microservicios) → **restaurado completo** en `c5314b60` (~1.057 archivos / ~372K líneas) → **re-agregado al workspace** (`Cargo.toml` members, cambio aún sin commitear).
- **Compila completo**: lib + ~30 bins, 0 errores tras fixes (`OptimizationPrediction`, UDLP, `FatiguePredictor`, `TechnologyFusion`, `PredictionValidationLayer`, `ParentalControlPredictor`, `LLMClient`, `BraveSearchClient`, bins de test; `rust-toolchain.toml` pineado a 1.98.1; `candle-examples = "=0.11.0"`).
- **Corre EN VIVO en :8080**: `/health` OK, `/api/v1/blockchain/*` con chain_id 8884 genesis real, DRP smoke tests al boot.
- **Capacidades recuperadas**: Blockchain L1 (~50 archivos), motores Fusión Divina, `presentation_agent/`, `swarm/`, `byebut_notebook/`, `knowledge/`, `websocket/`, crates `{nervio,intelligence-feed-poc,swarm-harness}`, **UDLP ~1000 líneas reales** (AGENTS.md viejo decía "0%" — era falso).
- **Dedupe confirmado**: crates divididos = núcleo limpio; monolito = servicio completo. Patrones verbatim → shim al crate dividido.

---

## 2. ESTADO ACTUAL VERIFICADO (snapshot 2026-11-11 noche)

### Servicios y puertos

| Servicio                    | Puerto          | Rol                                                             | Estado                                              |
| --------------------------- | --------------- | --------------------------------------------------------------- | --------------------------------------------------- |
| landing-next (Next.js 16)   | 3000/Vercel     | App canónica, ~135 páginas, ~90 API routes                      | Build verde (205 pág.)                              |
| Express `server/`           | 3002            | ~150 routers, ~61.5K líneas routes                              | Auth endurecida; ~350 errores TS7030 pre-existentes |
| **rust-sidecar (monolito)** | 8080            | Servicio completo restaurado + L1 RPC `/api/v1/blockchain/*`    | 🟢 LIVE                                             |
| rust-sidecar-core           | 8080 default ⚠️ | Núcleo limpio (co2, esg, wellness, zkp…)                        | Debe usar `RUST_SIDECAR_CORE_PORT` ≠ 8080           |
| rust-autonomous-sidecar     | 8084            | Swarm: 29 agentes + training loop                               | 🟢 smoke-verified                                   |
| rust-prediction-sidecar     | 8087            | Prediction engine + research/interpretation + meta-orchestrator | 🟢 smoke-verified                                   |
| rust-media-sidecar          | 8083            | 7 fusion engines reales                                         | 🟢                                                  |
| dev-core-gateway            | 4040            | Reverse proxy                                                   | Esqueleto parcial                                   |
| game-dev-sidecar            | 8090            | SDK game dev                                                    | Warnings unused                                     |
| BICC http/cache             | 8080/8088       | Observabilidad multi-region                                     | Colisiona 8080 con monolito                         |
| Ollama                      | 11434           | `byebut-mistral`, `qwen2.5-coder:7b`, `nomic-embed-text`        | 🟢                                                  |
| WebSocket                   | 8082            | Reactivado con JWT Supabase                                     | 🟢 (verificar scope)                                |
| Supabase                    | —               | Postgres + Auth + RLS (sin verificar)                           | Pendiente pentest RLS                               |

### Números clave

- **Dataset canónico**: ~929 ejemplos (16 JSONL) + loops de auto-crecimiento activos.
- **Tests**: autonomous-sidecar lib 23/23 + bin 7/7; prediction-sidecar lib 100/100; ~780 tests workspace.
- **Deuda DIANA**: prediction 53 items (51 unwraps), media 72 (61 crash-risk, mayoría en `.disabled/`), sidecar-core 64 (score 38.9 — el peor).
- **Peso muerto**: ~350MB (`Candle/` 143MB + `vcpkg/` 199MB + builds commiteados + bin/*.exe + tar/zip backups).
- **Valuación defendible**: $2M–$8M activo / $10M–$50M seed post-fix, $0 ARR. NO usar cifras de $1.09T/$1.07B en pitch.

---

## 3. MATRIZ REAL / PLACEHOLDER / R&D CONSOLIDADA

| Área                                                                                  | Estado            | Nota                                                                                               |
| ------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------- |
| Prediction engine :8087 (modules + validation + learning + research + interpretation) | **REAL**          | Postgres-backed validation, LLM 2-pasadas                                                          |
| 29 subagentes :8084                                                                   | **REAL**          | Ollama+RAG / runners / auditorías; smoke-verified                                                  |
| MetaOrchestrator :8087 (5 plugins)                                                    | **REAL**          | Stats ya no hardcodeados                                                                           |
| Fusion engines 7 (:8083, rust-shared)                                                 | **REAL**          | Matemático, benchmark p99 ≤21ms                                                                    |
| CanonicalRAG + semantic index (929 vectores)                                          | **REAL**          | `semantic_rag:true` verificado                                                                     |
| Blockchain L1 RPC (:8080 monolito)                                                    | **REAL-parcial**  | ~10 módulos wired; sharding/carbon/bridges/zk compilan sin superficie                              |
| `byebut-chain-node` crate                                                             | **R&D**           | MVP 1.767 líneas, 20 tests, sin P2P/storage/RPC                                                    |
| Solidity contracts                                                                    | **R&D**           | Sin deploy; Hardhat local                                                                          |
| UDLP                                                                                  | **REAL-scaffold** | ~1K líneas compiladas, bridges MS/Google/Agesic + vote integrity — **sin rutas API**               |
| presentation_agent, motores Fusión Divina, swarm/, knowledge/, byebut_notebook/       | **Compilan**      | Mayormente huérfanos — sin wiring en main.rs                                                       |
| CryptoEnvelope / placeholders shared                                                  | **ELIMINADOS**    | `f661a8f9` los borró; monolito restaurado tiene copias (`crypto_envelope.rs` etc. untracked→shims) |
| investigation.rs                                                                      | **STUB**          | En `_attic/`; búsqueda real vive en `search_agents.rs`                                             |
| GUARDIAN SecurityAgent                                                                | **TEMPLATE**      | Devuelve reporte fijo — no usar para audits reales                                                 |
| Apps satélite (mobile/, byebut-pwa/, byebut_app/, src-tauri/)                         | **ROTAS**         | Decisión de producto pendiente                                                                     |
| go-backend                                                                            | **ARCHIVADO**     | En `_attic/`                                                                                       |
| api/index.ts (Vercel wrapper)                                                         | **HUÉRFANO**      |                                                                                                    |

---

## 4. TRABAJO SIN COMMITEAR (estado actual de `git status`)

**149 archivos modificados, +6.919/−5.605** — incluye:

1. **Re-integración del monolito al workspace** (`Cargo.toml` members + `rust-toolchain.toml` pineado + fixes de compilación).
2. **Fixes post-restauración** en `rust-sidecar/src/modules/*` (~30 archivos: unwraps→errores, tipos, wiring).
3. **Reorganización `_attic/`**: 27 subagents muertos renombrados/movidos + 3 rescatados + `search_agents.rs`, `training/` nuevos (untracked).
4. **Cambios en :8087**: `api/meta_orchestrator.rs` nuevo, `predictions.rs`, `learning_engine.rs`, `domain_predictors.rs`.
5. **Express**: `loader.ts` (auth CCA público), `training-feedback-loops.ts`, `biological_healing.ts`.
6. **Docs sync**: `AGENTS.md` (+254 líneas), `SUBAGENT_REGISTRY.md` (v3, 29 agentes), `TRAINING_LOOP.md`, `MANIFEST.md`.
7. **Ruido**: ~90 `*.stories.tsx` con cambios cosméticos (4 líneas c/u) + `next-env.d.ts` — probablemente regenerados por `next dev`/lefthook.

**Riesgo**: es la mayor masa de trabajo sin commitear del proyecto. Fase 0 del roadmap sigue abierta.

---

## 5. LO QUE QUEDA POR HACER — backlog unificado y priorizado

### P0 — Esta semana (bloqueantes)

| #   | Acción                                                                                                                                                            | Origen                   | Estado                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------- |
| 0.1 | **Commitear el trabajo pendiente** (149 archivos) — separar en commits lógicos: workspace re-add, subagents/_attic, prediction-sidecar, express, docs             | ROADMAP F0.1 / R2        | ⬜ pendiente                                  |
| 0.2 | **Rotar secretos + sanitizar** `scripts/production-setup/configure-production-env.ts` y scrub de historia git si aplica                                           | AGENT_DELEGATION crítico | ⬜ **urgente — credenciales vivas expuestas** |
| 0.3 | Definir dueño del puerto **:8080** (monolito vs sidecar-core vs BICC colisionan)                                                                                  | AGENTS.md §0.3           | ⬜ decisión                                   |
| 0.4 | Runtime smoke pendiente del monolito: ~30 endpoints sin verificar; `cargo test` del monolito no corrido; ~430 warnings lib; payload init ~90s (evaluar lazy-init) | INTEGRACION v4           | ⬜                                            |

### P1 — Semana 1–2

| #    | Acción                                                                                                                                                 | Estado      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1.1  | ~~Split-brain `/api/v1/*`~~ → **YA CORREGIDO**: catch-all ahora va a Express, prefijos Rust explícitos antes (verificado en `next.config.mjs:161-216`) | ✅          |
| 1.2  | WS: reactivado con JWT — verificar cobertura real de eventos                                                                                           | 🟡          |
| 1.3  | Cleanup peso muerto ~350MB (`Candle/`, `vcpkg/`, `.next-*`, `bin/*.exe`, backups)                                                                      | ⬜          |
| 1.4  | Auto-patches DIANA: prediction-sidecar 51 unwraps; **sidecar-core score 38.9 es el peor** (unsafe_block en `swarm_integration.rs`)                     | ⬜          |
| 1.5  | Decidir apps satélite: archivar o reparar (mobile, pwa, app, tauri)                                                                                    | ⬜ decisión |
| 1.6  | `docker-compose.yml` + `config/env-contract.json` desactualizados (apuntan a `rust-sidecar/` borrado — ahora restaurado, re-verificar)                 | ⬜ re-check |
| 1.7  | CCA E2E: checkout→webhook pago→license key→`cca validate`→`cca generate`                                                                               | ⬜          |
| 1.8  | Curaduría flywheel: revisar `research_learnings.jsonl` (confidence 0.55 LLM no verificado) → promover a `self_training.jsonl` solo lo validado         | ⬜          |
| 1.9  | Model tiering: `parameters.model` por task_type (`qwen2.5-coder:7b` código / `byebut-mistral` dominio)                                                 | ⬜          |
| 1.10 | Frontend: consolidar dashboards duplicados, quitar `Math.random()` fallbacks, Supabase RLS schema canónico                                             | ⬜          |
| 1.11 | Pricing SSOT (4 implementaciones → una), rate-limiters ×3, auth comentada en generator routes                                                          | ⬜          |
| 1.12 | ~350 errores TS7030 pre-existentes en `server/`                                                                                                        | ⬜          |

### P2 — Continuo / decisiones de producto

- **UDLP**: existe scaffold real ~1K líneas. Decisión: implementar claim #1 de patente (rutas API + credenciales reales Agesic/ID Uruguay/Graph) o bajar la valuación declarada. Riesgo legal: claim de patente sobre código stub.
- **Dedupe monolito↔crates**: merge de `meta_orchestrator` divergente (plugins distintos), shims verbatim, exposición de módulos huérfanos del monolito (presentation_agent, Fusión Divina, blockchain extendido).
- **byebut-chain-node**: ¿binario HTTP + P2P, o queda R&D? BlockchainPlugin ya reporta `chain_deployed:false` honesto.
- **Agents coverage**: medir % de los 21+ agentes metadata con implementación ejecutable.
- **5 testing agents `[SIMULATED]`** restantes en `testing.rs` — implementar o borrar para registry honesto.
- **Multi-region/DR BICC**: documentado completo — verificar contra disco antes de usar en pitch.

---

## 6. CUESTIONARIO ABIERTO (decisiones que solo el humano puede tomar)

1. **Secretos**: ¿rotar ya las credenciales de Supabase/Railway expuestas en `configure-production-env.ts`? ¿Scrub de historia git o solo sanitizar HEAD?
2. **Puerto 8080**: ¿el monolito restaurado es el servicio canónico en :8080 (Express ya apunta ahí) y sidecar-core/BICC se mueven a otros puertos? ¿O al revés?
3. **Monolito vs microservicios**: la restauración contradice la dirección "microservicios" de `1f3ab419`. ¿Se consolida el monolito como producto (más features, más deuda) o se usa solo como referencia para extraer módulos (recomendación del RECOVERY_AUDIT: crate `byebut-chain` propio)?
4. **UDLP/patente**: Trade Secret + Patent Pending registrado 2026-10-28 — ¿se invierte en completar el claim #1 (semanas de trabajo: credenciales reales, OAuth, Pub/Sub) o se desprioriza?
5. **Apps satélite**: ¿mobile/pwa/tauri son producto o scaffold abandonado?
6. **Valuación para pitch**: ¿qué cifra usar — $2M–$8M activo / $10M–$50M seed (audit) o los números de los one-pagers (ANII)?
7. **Commit strategy**: ¿un solo commit grande de los 149 archivos o split por subsistema?

---

## 7. CÓMO CONTINUAR (checklist de próxima sesión)

```
1. git status → commitear trabajo pendiente (sugerido: 4-5 commits lógicos, ver §4)
2. Resolver secretos expuestos (§6.1) — BLOQUEANTE de seguridad
3. Definir puerto 8080 (§6.2) y documentar en AGENTS.md §0.3
4. Smoke del monolito: GET /api/v1/blockchain/* + 2-3 routers más; cargo test -p rust-sidecar (subset)
5. DIANA rescan sidecar-core (score 38.9) — aplicar auto-patches
6. CCA E2E smoke (único producto vendible con flujo completo)
7. Elegir UNA decisión de §6 y ejecutarla
```

**Métricas de salud a vigilar**: `GET :8084/health` (`subagents_count:29`, `dataset_examples` creciendo solo vía loops validados), `GET :8087/api/v1/validation/status`, DIANA crash_risk_count (target <10 en prediction-sidecar), `cargo check --workspace` verde.
