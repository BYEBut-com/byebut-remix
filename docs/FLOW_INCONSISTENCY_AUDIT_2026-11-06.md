# Auditoría de Flujo y Consistencia del Codebase — ByeBut Remix

**Fecha**: 2026-11-06
**Alcance**: historia completa del repo (683 commits, desde 2026-08-03), estado actual del working tree, delegación a agentes autónomos
**Método**: análisis git/fs directo + delegación al `rust-autonomous-sidecar` (puerto 8084) — DebtTrackerAgent (DIANA), AutoDiscoveryAgent ×3, PlanningAgent
**Artefactos raw**: `reports/delegation_2026-11-06/`

---

## 1. Resumen Ejecutivo

El repo creció de una app Remix única a un **monorepo multi-producto con ~11 crates Rust, 4+ frontends, 6 targets de deploy y 5 sistemas de agente paralelos**, en ~3 meses. La inconsistencia no es solo de código: es **estructural y de gobernanza**. Los hallazgos más críticos:

1. **El monolito `rust-sidecar` (855 archivos .rs, 162 módulos) está EXCLUIDO del workspace de Cargo** — no compila en CI y acumula 1,823 `unwrap()` en producción mientras los commits del 2026-11-03 "erradican unwraps" solo cubrieron los crates del workspace.
2. **La mitad de los agentes registrados en el sidecar devuelven datos hardcodeados** (mock) — violación directa de la política de Mock Transparency del skill byebut-excellence.
3. **AGENTS.md (90 KB) ya drift-eó respecto al código**: documenta fusion engines que fueron borrados/reemplazados, 42 subagents que no existen (hay 11), y rutas que ya no aplican.
4. **565 cambios sin commitear** (203 modificados, 25 borrados, 337 untracked) — incluyendo 129 archivos nuevos sin trackear dentro de `rust-sidecar`.
5. **182 archivos sueltos en la raíz** + 4 backups completos de `landing-next` + ~30 datasets JSONL de training dispersos.

---

## 2. Línea de tiempo del flujo (git log, 683 commits)

| Fase                            | Período            | Commits aprox | Qué pasó                                                                                     |
| ------------------------------- | ------------------ | ------------- | -------------------------------------------------------------------------------------------- |
| F0 — Remix app                  | 2026-08-03 → 09-02 | ~300          | App Remix + Express server + Supabase. Spike del 09-02 (128 commits en un día).              |
| F1 — Deploy/ staging            | 2026-09            | ~80           | Railway, Vercel, tests e2e, Playwright, k6, Grafana/Prometheus.                              |
| F2 — Dominios verticales        | 2026-10-08 → 10-21 | ~200          | Biological healing (8 fases), Blockchain L1, NFT, media generation, IDE panels.              |
| F3 — Microservices Rust         | 2026-10-26         | ~10           | **Big bang**: split a sidecars dedicados (media, prediction, game-dev, dev-core-gateway).    |
| F4 — Reorg                      | 2026-10-29         | ~6            | Consolidación de specs/configs.                                                              |
| F5 — Fusion engines + hardening | 2026-11-02 → 11-03 | ~6            | Ultimate Fusion Engine, erradicación de unwraps (solo workspace), PredictionValidationAgent. |
| F6 — UDLP                       | 2026-11-06         | actual        | Uruguay Digital Legislative Protocol + este audit.                                           |

**Patrón observado**: cada fase agrega un subsistema nuevo sin retirar el anterior. La velocidad de generación (especialmente 128 commits/día y los "big bangs" del 10-26 y 11-02) supera la capacidad de consolidación — de ahí la inconsistencia acumulada.

---

## 3. Inconsistencias estructurales detectadas

### 3.1 CRÍTICO — `rust-sidecar` fuera del workspace

- `Cargo.toml` raíz: `members` incluye 11 crates; `exclude = ["rust-sidecar"]`.
- `rust-sidecar` tiene **855 .rs / 162 módulos** — es el monolito original del que se extraían los sidecars.
- Consecuencia medida: `grep unwrap()` → **1,823 ocurrencias en rust-sidecar** vs 114 en los 3 sidecars del workspace (mayormente tests). Los commits `refactor: eradicate all production unwraps` (2026-11-03) no tocaron este crate.
- DIANA (DebtTrackerAgent) lo confirma: top priorities = `crash_risk/unwrap_panic` en `rust-sidecar/src/modules/blockchain/*` con `is_critical_path: true`.
- Además: **129 archivos untracked dentro de rust-sidecar** — módulos nuevos que ni siquiera están en git.

### 3.2 CRÍTICO — Agentes que reportan datos fabricados

Del `SubagentOrchestrator` (11 agentes registrados), estos devuelven **JSON hardcodeado sin analizar nada**:

| Agente                                   | Archivo                        | Problema                                                          |
| ---------------------------------------- | ------------------------------ | ----------------------------------------------------------------- |
| InsightsAgent                            | `subagents/predictions.rs:293` | insights y patterns fijos ("Repository pattern detected")         |
| TechnologyAgent                          | `subagents/predictions.rs:431` | recomendaciones hardcodeadas ("PostgreSQL", "Redis")              |
| PredictionsAgent                         | `subagents/predictions.rs:247` | probabilidades fijas (bug_probability: 0.23)                      |
| WorkflowAgent                            | `subagents/predictions.rs:339` | speedup "2.3x" fijo                                               |
| CreativityAgent, MarketAgent             | `predictions.rs`               | ídem (no registrados pero en registry keys)                       |
| TestExecutionAgent (UnitTestAgent, etc.) | `subagents/testing.rs`         | coverage 87%/82% fijo, framework "Jest" fijo — el repo usa Vitest |

Además `PlanningAgent` genera **planes plantilla genéricos de 4 pasos** y asigna agentes que **no están registrados** (`CodeGenerationAgent`, `CodeAnalysisAgent`, `PredictionsAgent`, `DataVizAgent`, `DocumentWriterAgent` — de los 10 que lista en `agent_registry`, solo DebtTracker/AutoRepair/TestExecution/DependencyFix/Security existen parcialmente; DependencyFixAgent ni siquiera está en el orchestrator activo).

**Contradicción interna**: `mod.rs` dice "42 Autonomous Development Agents" y "MVP - not yet integrated"; el registry real tiene 11; AGENTS.md habla de DIANA/SPARK/OMNI-TEST/NEXUS/CHRONOS/GUARDIAN como si fueran 6 agentes separados — en realidad son _integraciones_ dentro de 3-4 agentes.

**Agentes que SÍ hacen trabajo real**: AutoDiscoveryAgent (scans fs), DebtTrackerAgent (DIANA engine), SecurityAgent (GUARDIAN, pero solo audita contenido que le pases — no escanea disco), AutoRepairAgent (SPARK sobre contenido provisto), PredictionValidationAgent (lee archivos reales), NexusAgent (routing real).

### 3.3 ALTO — Duplicación de implementación

- **26 nombres de módulo duplicados** entre `rust-sidecar` y los crates del workspace (IAEA nuclear ×6, `drp_orchestrator`, `esg_reporting_engine`, `investigation`, `orchestrator`, `wellness_engine`, etc.) — el código fue copiado a `rust-shared-modules`/sidecars sin eliminar el original.
- **rust-prediction-sidecar** tiene su propio `prediction_engine.rs` paralelo al `unified_prediction_engine.rs` del monolito.
- `rust-device-agent` (9 .rs) **no está en el workspace** y `device-agent/` es Python — dos implementaciones del mismo concepto.
- `rust-intelligent-cache` tiene **1 solo archivo .rs** — crate casi vacío.

### 3.4 ALTO — Frontends y backends duplicados

- `landing-next` (4,636 archivos trackeados — la app real) + **4 backups completos** (`landing-next_backup_20260925_*` ×2, `_20260928_*` ×2) en raíz.
- `byebut-pwa`, `byebut_app`, `mobile/`, `generated_apps/`, `dist-valuation/`, `test-app-extracted/` — 7 superficies de frontend/app adicionales, la mayoría diminutas (10-24 archivos trackeados).
- Backends: `server/` (Express, 570 archivos), `go-backend/` (23), `api/` , `agent/` (40), `device-agent/` (Python, 97), + 8 crates Rust con APIs HTTP propias. `package.json` tiene `"dev": "cd landing-next && npm run dev"` — la raíz Remix es solo orquestadora de scripts.
- `src/` raíz (11 archivos) es en realidad la **lib de valuación TS** (types/valuation, tsconfig.valuation.json) — el nombre "byebut-remix" del package.json es legacy y confunde.

### 3.5 ALTO — Deploy target sprawl

6 mecanismos coexisten: `Dockerfile` + `Dockerfile.backend` + `Dockerfile.rust` + `Dockerfile.rust-sidecar` + `Dockerfile.rust-sidecars`, `docker-compose.yml` (+logging, +redis), `k8s/`, `helm/`, `railway.toml` + `railway-build-rust.sh`, `vercel.json`, `nixpacks.toml`, `deploy/`. No hay evidencia en el repo de cuál es el path productivo real.

### 3.6 MEDIO — Config y secrets sprawl

- **8 archivos de entorno**: `.env`, `.env.local`, `.env.staging`, `.env.test`, `.env.railway`, `.env.railway.production`, `.env.example`, `.env.example.staging` (`.env` está gitignored — OK).
- 4 `tsconfig*.json` + `eslint.config.js` + `.eslintrc.json` + `.eslintrc-naming-rules.js` (eslint plano y legacy coexisten), 3 `vitest.config*`.
- `nul` (archivo creado por redirect erróneo en Windows), `80%`, `scratch_valuation.exe/.pdb/.rs`, `gitignore-analyzer.pdb` (1.4 MB), `chart-export-module.js` (72 KB en raíz), ~20 `test-*.js/ts/log/txt/html/mp4/png` de corridas manuales.

### 3.7 MEDIO — Conocimiento y training dispersos

- **~30 datasets JSONL**: `.agents/training/` (6), `docs/training/` (duplicados de 2 de ellos), raíz (`construction_ai_training_dataset.jsonl`, `cross_agent_learning_emerging_markets.jsonl`), `ai_predictor/` (2), `.harness/trace/sessions/` (11), `.nervio/`, `rust-sidecar/.nervio/`.
- **5+ sistemas de agentes/config coexisten**: `.agents/` (~40 docs de planning + skills + tasks + training), `.harness/` (trace/agents/skills/steering), `.kiro/`, `.claude/`, `.devin/`, `agent/`, `KIRO_HARNESS/`, `SWARM_HARNESS/`, `semantic-review/`.
- `AGENTS.md` = 90 KB / ~1,425+ líneas truncadas — ya no es "manual operativo" sino volcado; y drift-eó (ver §3.8).
- Reportes en 3 lugares: raíz (~26 .md de reportes sueltos: `CONSTRUCTION_AI_REPORT.md`, `LEGAL_TECH_INDIA_RESEARCH_REPORT.md`, etc.), `docs/` (848 .md), `reports/` (14).

### 3.8 MEDIO — Drift documental (AGENTS.md vs código)

Verificado contra disco:

- AGENTS.md documenta `fusion/dpg_engine.rs`, `rdf_engine.rs`, `eps_engine.rs`, `cag_engine.rs` → **borrados**; el dir `fusion/` ahora contiene `arg, bnf, bvg, cq?, dqg, epq, evm, iaf, qsp, ufe` engines distintos.
- AGENTS.md documenta `hybrid_rag.rs`, `hybrid_rag_metrics.rs` → **borrados** (untracked-deleted en working tree).
- AGENTS.md: "Unified Knowledge Engine reemplaza hybrid_rag" — pero hybrid_rag fue borrado _después_, dejando hueco.
- AGENTS.md declara módulos UDLP/nuclear/etc. que sí existen — la mayoría OK, pero el archivo no distingue "existe en rust-sidecar (no compila)" vs "existe en workspace (compila)".

### 3.9 Resultados de los agentes delegados

| Agente                   | Target             | Resultado                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DebtTrackerAgent (DIANA) | `.` repo completo  | **8,460 hallazgos**: 11 critical, 2,409 high, 5,477 maintainability; debt score 14.7; ~4,381 h estimadas de remediación; top = unwrap_panic en blockchain de rust-sidecar; 50 auto_patches (45 aplicables). Por módulo: General 4,041 / Sovereign Rust Core 2,423 / Express API 926 / Tests 405. |
| AutoDiscoveryAgent       | `src`              | 8 needs (7 archivos >100 líneas, 1 "missing tsconfig" — falso positivo de contexto).                                                                                                                                                                                                             |
| AutoDiscoveryAgent       | `server`           | **584 needs**: 9 "critical security" — **mayoría falsos positivos** (fixtures de test, `server/node_modules/jwa` — el walker no respeta .gitignore). 1 real a verificar: `server/services/generatorEngine.ts` (resultó ser strings de doc/`process.env`, FP también). 495 archivos >100 líneas.  |
| AutoDiscoveryAgent       | `rust-sidecar/src` | **627 needs**, casi todos ruido ">100 líneas".                                                                                                                                                                                                                                                   |
| PlanningAgent            | goal cleanup       | Plan genérico de 4 pasos (Analyze→Design→Implement→Test) asignando agentes **inexistentes** — útil como placeholder, no como plan real.                                                                                                                                                          |

**Conclusión sobre delegación**: los agentes actuales sirven para _señalar zonas_, no para _resolver_. Son scanners de profundidad 3 sin exclusiones de node_modules, sin LLM, y con agents mock mezclados en el mismo registry — cualquier orquestación automática que confíe en ellos sin verificación va a propagar errores (peor: los mocks devuelven "success": true con datos inventados).

---

## 4. Mapa de inconsistencia → causa raíz

```
Fase aditiva sin consolidación
   ├─> rust-sidecar excluido del workspace → no compila en CI → drift masivo (unwraps, módulos untracked)
   ├─> módulos copiados a sidecars/shared sin borrar originales → 26 duplicados
   ├─> frontends/backups conviviendo → 4 backups + 7 superficies
   ├─> agentes escritos como demos (JSON fijo) y registrados como productivos → mock transparency violation
   ├─> AGENTS.md crece por acumulación (90KB) sin poda → drift documental
   └─> training data generado por fase, nunca fusionado → 30 JSONL desconectados
```

---

## 5. Plan de orquestación propuesto (para ejecutar con agentes + LLM)

### Ola 1 — Detener la hemorragia (bajo riesgo, alto valor)

1. **Decidir el destino de `rust-sidecar`**: (a) reintegrarlo al workspace, o (b) declararlo legacy congelado y mover lo vivo a `rust-sidecar-core`/sidecars. Mientras tanto, **commitear los 129 untracked** o moverlos a `.harness/` — ahora mismo hay código que solo existe en un working tree sucio.
2. **Commitear o revertir los 565 cambios pendientes** por subsistema (landing-next, server, rust-*). Un working tree sucio de esta magnitud hace imposible razonar sobre regresiones.
3. **Poda de raíz**: mover los ~26 reportes .md de raíz a `reports/`, los ~60 artefactos de test/scratch (`test-*.log`, `scratch_*`, `*.pdb`, `nul`, `80%`) a `_attic/` o borrarlos, y los 4 `landing-next_backup_*` a un solo backup fechado o fuera del repo.
4. **Etiquetar mocks**: agregar `[SIMULATED]`/flag `"simulated": true` en las respuestas de InsightsAgent/TechnologyAgent/PredictionsAgent/WorkflowAgent/CreativityAgent/MarketAgent/TestExecutionAgent, o sacarlos del registry hasta implementarlos. _Esto es prerequisito para cualquier "entrenamiento" — si el sistema aprende de outputs mock, aprende ficción._

### Ola 2 — Consolidación estructural

5. **Unificar datasets de training**: fusionar los ~30 JSONL en `.agents/training/canonical/` con schema versionado; deduplicar `docs/training/` vs `.agents/training/`.
6. **Reconciliar AGENTS.md**: generar la sección de inventario de módulos _desde el código_ (script que liste `mod.rs` reales) en vez de mantenerla a mano; archivar las secciones de fusion engines viejas.
7. **Elegir UN path de deploy** y archivar el resto en `deploy/attic/`.
8. **Resolver duplicación Rust**: para cada uno de los 26 módulos duplicados, decidir canónico (probablemente `rust-shared-modules`) y borrar el del monolito.

### Ola 3 — Endurecimiento del sistema de agentes

9. **Fix AutoDiscoveryAgent**: respetar `.gitignore` (walkdir `filter_entry` con `ignore` crate o leer exclusiones), subir `max_depth` selectivo, y filtrar falsos positivos de secrets (excluir `*.test.*`, `node_modules`, fixtures).
10. **Realinear PlanningAgent**: que lea el `AgentRegistry` real del orchestrator en vez del array hardcodeado de 10 agentes.
11. **Training loop real**: usar `PredictionValidationAgent` + los JSONL canónicos para fine-tune de `byebut-mistral` — pero solo después de Ola 1.4 (sin mocks en las salidas).

---

## 6. Estado de servicios durante el análisis

- `rust-autonomous-sidecar` (:8084) **estaba caído** al iniciar el análisis; lo levanté con `target/debug/rust-autonomous-sidecar.exe` (binario del 2026-11-06 05:26, incluye PredictionValidationAgent). Sigue corriendo en background (shell `6d9c1f`).
- No se levantó Express (:3000/3002) ni Next — no fue necesario para este análisis.
- Endpoints útiles verificados: `GET /health`, `GET /api/v1/subagents/agents`, `POST /api/v1/subagents/execute` (payload: `agent_name`, `task_type`, `parameters.target_path`).

---

## 7. Confianza y caveats

- **Alta confianza** en: exclusión del workspace, conteo de unwraps (grep directo), mocks de agentes (lectura de código), drift de AGENTS.md (verificado en disco), métricas DIANA (reporte raw en `reports/delegation_2026-11-06/diana_scan_result.json`).
- **Media confianza** en: falsos positivos de AutoDiscovery (muestreados, no todos verificados — 584 needs en `server` merecen triage manual antes de actuar).
- No se verificó compilación de `rust-sidecar` (excluido; `cargo check` en workspace no lo cubre) — su estado real es desconocido más allá del análisis estático.
- Los "business_hours_at_risk: 15,875" y "debt_score: 14.7" de DIANA son métricas del engine, no verdad absoluta — usar como priorización, no como KPI.

---

## 8. Apéndice — archivos raw de delegación

- `diana_scan_result.json` — reporte DIANA completo (8,460 items, top 100 priorities, 50 auto_patches)
- `autodiscovery_src.json` — 8 needs en `src/`
- `autodiscovery_server.json` — 584 needs en `server/`
- `autodiscovery_rustsidecar.json` — 627 needs en `rust-sidecar/src`
- `planning_cleanup.json` — plan genérico del PlanningAgent
