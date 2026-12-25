# Subagent Registry

## Workspaces multi-repo (2026-12-17 — `task_root` + pipeline workspace-aware)

El swarm puede trabajar end-to-end sobre repos hermanos (AbisaliS,
`orbita`, etc.) sin contaminar el monorepo ByeBut:

- **Declaración**: `BYEBUT_WORKSPACE_ROOTS` (`nombre=path;…`, forward
  slashes en pm2 — ver `docs/STATE.md` trampas de env) registra roots
  extra en `subagents/workspace_registry.rs`. El primario es `"byebut"`.
  OJO: `ecosystem.config.cjs` NO inyecta esta var a pm2 — hay que
  relanzar los slots con `.local-runtime/pm2-eco/*/ecosystem.config.cjs`.
- **Resolución por task**: `task_root(task)` lee
  `parameters.workspace`/`target_workspace` (nombre del registry) o
  `workspace_root`/`root`/`repo_root` (path que debe caer dentro de un
  root registrado — fuera de la allowlist cae al primario con warn,
  nunca path arbitrario). `root_from_maps` es la variante para callers
  sin `Task` materializado.
- **Agentes migrados**: RepoInspectorAgent, GapAnalyzerAgent,
  DocFreshnessAgent, AutoRepairAgent, CompilerFixAgent, ChronosAgent,
  testing agents (Unit/Integration/E2E/Perf/Security/A11y). Patrones:
  `resolve_task_path(task, p)` para target/dir, `task_root(task)` para
  roots de lectura/escritura. Quedan agentes con root hardcodeado
  (ByeBut-infra: WiringAudit, staff_*, etc.) — migrables con el mismo
  patrón.
- **Goal pipeline**: `step_parameters.workspace` (o `workspace_root`)
  se propaga a TODOS los steps y a los sintéticos (coverage writers,
  repair reruns, wiring PatchAgent). `plan_to_pipeline_steps` resuelve
  el root una vez y absolutiza `repo`/`target_path` contra ESE root —
  antes un goal multi-repo hubiera anclado paths al monorepo
  (contaminación). `goal_data_snapshot` usa el mismo root.
- **Repair loop generalizado**: `execute_goal` reintenta steps fallidos
  (`BYEBUT_REPAIR_ROUNDS`, default 1) no solo cuando hay
  CodeGenerationAgent sino en cualquier plan con ≥1 agente writer —
  los re-runs reciben `repair_errors`/`repair_round` y el codegen
  repair preserva las keys de workspace. Planes puramente read-only no
  reintentan (mismo input → mismo fallo).
- **Aprendizaje namespaced**: `repo_scope` estampa `repo:"<nombre>"`
  (basename del root o `parameters.repo`) en battery/records — el
  conocimiento absorbido queda separado por codebase.

## Subagent: ArgosAgent (2026-12-11 — registry completo: **69 agentes**)

- **ArgosAgent** (`subagents/argos_agent.rs`, figura Argos, dominio seguridad, `read_only`): guardia contra ingeniería social. Modos vía `parameters.mode` (o inferencia desde `task_type`):
  - `detect` — analiza `text` o `messages[]` y devuelve tácticas de manipulación detectadas (15 tácticas ES+EN: urgencia, suplantación de autoridad/familiar, aislamiento, phishing de credenciales, solicitud financiera, grooming romántico, gaslighting, sextorsión, oferta tentadora, estafa laboral/técnica/cripto, culpa, intimidación) con evidencia por match, `risk_score` 0-100, `severity` y recomendaciones.
  - `generate_honeypot` — escenarios de red-team interno (`romance|authority|crypto|job|tech_support|custom`): persona, objetivo, mensajes cebo, banderas a plantar y marcadores de resistencia/susceptibilidad. `use_llm=true` pule el cebo vía :8092 (fail-open a templates deterministas).
  - `assess` — evalúa `conversation[]`/`responses[]` de un objetivo: `resistance_score`, `fell_for`, verdict y señales de compliance/resistencia.
  - `scan_batch` — `texts[]` → detect compacto por texto.
- **Catálogo versionado**: tácticas + patrones + señales de assess viven en `specs/argos-tactics.json` — se lee en runtime si existe (iterar sin recompilar; `ARGOS_TACTICS_PATH` override) y si no usa la copia embebida (`include_str!`). El loader folda los patrones, así que el JSON admite texto natural. Cada resultado expone `catalog_source` (`file|embedded|minimal`).
- **Detect semántico opt-in**: `detect` acepta `use_llm`/`semantic`/`deep_analysis=true` → análisis LLM (:8092) contra el catálogo, fusionado con la heurística (`risk_score` final = max léxico/LLM, nunca baja del determinista). `analysis_method: hybrid_lexical_llm_v1_es_en`, `semantic.llm_summary_es`, fail-open con `llm_error` si el LLM cae. `scan_batch` queda solo léxico.
- **Honestidad declarada**: sin `use_llm` la detección es heurística léxica (`heuristic_lexical_v1_es_en`), no comprensión semántica.
- **Routing**: keywords `argos|social_guard|detect_manipulation|generate_honeypot|honeypot|fraud_check|psychological_analysis|assess_resistance|scan_batch` en `AgentRegistry` + regla `contains` en `resolve_agent_rule_based` (rutea también sin `agent_name` explícito).
- **Contrato**: fila en `agent_contracts.rs::CONTRACTS` + `PANTHEON`; spec fuente en `specs/agent-specs/argos-agent.json` (generado por `scripts/agent-forge.mjs --write`).
- **Dojo**: 4 episodios semánticos en `scripts/dojo/episodes-extra.mjs` (detect scam, discriminación benigno, honeypot, assess compromised).
- **Superficie usuario**: `POST /api/v1/social-guard/scan` (acepta `use_llm` opt-in) y `/batch` (`server/routes/socialGuard.ts`) — auth de usuario (no admin), solo modos `detect`/`scan_batch`; `generate_honeypot`/`assess` quedan admin-only vía `/api/v1/subagents/execute`. UI: `/dashboard/social-guard` (landing-next, client component).

## Subagent: SignalAnalystAgent (2026-12-24 — registry completo: **80 agentes**)

- **SignalAnalystAgent** (`subagents/signal_analyst_agent.rs`, figura Euclides, dominio analisis, `workspace_write`): analista de datos abierto — lee artefactos del repo (`.agents/data/`, `reports/`, `.harness/`, `docs/`) y los razona vía LLM (:8092, `byebut_llm_client` + `acquire_llm_permit`). Cierra el gap de los agentes deterministas (devuelven telemetría, no análisis).
- **Params**: `paths[]`/`path` (JSONL/JSON/MD/CSV), `question`, `filter_field`+`filter_value` (filtro JSONL por campo), `write_battery` (default true), `report_name`, `max_tokens`.
- **Consumidores del output**: (1) append a `.agents/training/canonical/self_generated/research_learnings.jsonl` (shape QA `research_learning` — lo inyecta `canonical_rag` en prompts de todos los agentes); (2) reporte opcional `.agents/data/public-research/<report_name>.md`.
- **Seguridad**: paths solo relativos bajo los 4 dirs allowlisteados (canonicalize anti-symlink, sin `..` ni absolutos), cap 512KB/archivo y ~96KB de input al LLM (head+tail si excede). LLM fail-open honesto.
- **Nervio/policy**: al ser `workspace_write` exige `write_paths` declarados en parameters (gate pre-ejecución); `config/policy_lists.json` file_scope ahora incluye `.agents/data/**`, `.agents/training/**`, `.harness/**` (2026-12-24).
- **Spec**: `.agents/forge-specs/signal-analyst-agent.json` (generado por `scripts/agent-forge.mjs --write`).

## Subagent: SpecAgent (2026-12-25 — Da Vinci, estrategia, `workspace_write`)

- **SpecAgent** (`subagents/spec_agent.rs`, figura Da Vinci, dominio estrategia): arquitecto de specs — escribe planes de implementación en `docs/specs/` antes de construir (`mode:"spec"`), propone capacidades nuevas con evidencia de ausencia contra `.harness/facts.json` (`mode:"invent"`), critica specs (`mode:"review"` → `docs/specs/reviews/`).
- **Generación**: cuerpo vía LLM (:8092, `byebut_llm_client` + `acquire_llm_permit`, `max_tokens` default 3000); sin LLM escribe **borrador determinista marcado** (`llm_used:false`), nunca contenido fabricado.
- **Params**: `brief|topic|title` (req), `mode` (`spec|invent|review`, default spec), `context`, `read_paths|read_files|context_files` (máx 8 archivos, 6KB c/u, confinados al repo), `spec_path` (review), `write` (default true), `write_paths` (debe cubrir `docs/specs/` para persistir), `max_tokens`.
- **Persistencia**: `docs/specs/YYYY-MM-DD-<slug>.md` (+`reviews/` para reviews); autoconfinado a `docs/specs/` (canonicalize anti-traversal) + `write_paths` declarado → doble gate con Nervio. Sin coverage devuelve `spec_markdown` en result sin escribir.
- **Honestidad**: mode `invent` exige sección "Evidencia de ausencia" con keywords buscadas en facts.json; claims de novedad quedan `propuesta-a-verificar` (los confirma un humano).
- **Spec fuente**: `.agents/forge-specs/spec-agent.json` (forjado por `scripts/agent-forge.mjs --write`, 2026-12-25). Formato de specs documentado en `docs/specs/README.md`.

## Staff agents — capa organizativa DevinDash-style (2026-12-09 — registry completo: **68 agentes**)

Doce agentes dedicados que cubren los roles "staff" que antes eran manuales
(mapeo completo en `docs/AGENT_ROLES.md` §Capa organizativa). Viven en dos
archivos: `subagents/staff_analysts.rs` (read_only, analistas) y
`subagents/staff_ops.rs` (ops con writes/delegación). Todos consumen el
**dev-outcome stream** (`dev_outcomes.jsonl` vía PredictionBridge) como fuente
de datos — son la primera generación de agentes "data-driven" del swarm.

| Agente                   | Figura      | Archivo           | Rol en una línea                                                                                                                    |
| ------------------------ | ----------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ChiefOfStaffAgent`      | Néstor      | staff_ops.rs      | Propone trabajo priorizado → `.agents/staff/proposals-latest.json` (NO ejecuta)                                                     |
| `CoachAgent`             | Quirón      | staff_analysts.rs | Dónde se atasca el dev work: fallos/latencia por agente + stuck_points                                                              |
| `DataAnalystAgent`       | Babbage     | staff_analysts.rs | Queries sobre dev_outcomes (`summary\|query\|top` + filtros)                                                                        |
| `CiDoctorAgent`          | Galeno      | staff_analysts.rs | Salud CI: tests flaky/broken + builds lentas por agente\|lenguaje                                                                   |
| `PerfOptimizerAgent`     | Tesla       | staff_analysts.rs | p50/p95 por agente y event_type + sugerencias de optimización                                                                       |
| `ComplianceAgent`        | Ma'at       | staff_analysts.rs | Controles con evidencia: `controls[]` status evidence\|gap + score_pct                                                              |
| `CodeHealthAgent`        | Esculapio   | staff_ops.rs      | `npm outdated` + `cargo outdated` (fail-open). Reporta, no actualiza                                                                |
| `WorkflowImporterAgent`  | Orfeo       | staff_ops.rs      | Releva/scaffold para importar agentes y workflows externos                                                                          |
| `InternalToolsAgent`     | Hefesto     | staff_ops.rs      | Scaffolds `.mjs` deterministas de herramientas internas (dirs allowlisteados)                                                       |
| `MigrationEngineerAgent` | Hermes      | staff_ops.rs      | Plan/valida/scaffold migraciones SQL; `apply` doble-gated (`confirm_apply` + `BYEBUT_MIGRATION_APPLY=on`)                           |
| `PrShepherdAgent`        | Belerofonte | staff_ops.rs      | PRs vía `gh` CLI; merge de aprobados, `dry_run` default, kill-switch `BYEBUT_PR_SHEPHERD=off`                                       |
| `ReleaseTesterAgent`     | Jano        | staff_ops.rs      | Regresión E2E: ejecuta agentes reales vía `POST :8084` (preset `quick\|full`) — único `delegates_http` del batch, tiene smoke probe |

- **Routing**: keywords propios en `AgentRegistry` + reglas tempranas en
  `resolve_agent_rule_based` (antes de las genéricas — p.ej. "flaky" →
  CiDoctorAgent antes que TestExecutionAgent).
- **Contratos**: los 12 en `agent_contracts.rs::CONTRACTS` + filas `PANTHEON`
  (figura/dominio). Tests de cobertura verdes (`agent_contracts`, `pantheon`).
- **Deps declaradas**: `agent_dependencies()` ahora separa aristas de
  reportes persistidos (prioridad) de aristas duo verifier→proposer; el grafo
  topo descarta aristas duo que cerrarían ciclo (fix del ciclo preexistente
  ImprovementDiscoveryAgent↔SemanticReviewAgent).

> ⚠️ **NOTA DE ARQUITECTURA (actualizada 2026-12-05)**: el LLM vigente corre vía `rust-llm-sidecar` en `:8092` en modo híbrido (`BYEBUT_LLM_DISABLE_LOCAL=0` + `llama-server` para embeddings `nomic-embed-text:latest` 768d y `--parallel 4`; chat/generación en providers remotos Gemini `gemini-3.6-flash`/`gemini-flash-lite-latest` y Groq `openai/gpt-oss-120b`). Referencias antiguas a Ollama `:11434` / `byebut-mistral` corresponden a infraestructura retirada. Ver `docs/LLM_ROUTING.md`.

> Contratos verificados contra disco: 52 agentes ejecutables al 2026-12-05 (`10` sondas `delegates_http` en `SMOKE_PROBES`).
> Los perfiles de agente de este documento son selectivos, no el inventario
> exhaustivo; el catálogo canónico está en `rust-autonomous-sidecar/src/agent_contracts.rs`
> y en `GET /api/v1/subagents/contracts`.
> Orquestador: `rust-autonomous-sidecar` (`SubagentOrchestrator`, :8084).
> Routing: `AgentRegistry` en `subagents/mod.rs` + `resolve_agent_with_prediction`.
> **Contratos por agente**: `src/agent_contracts.rs` →
> `GET /api/v1/subagents/contracts` (propósito, inputs/outputs, límites,
> write_scope, fallback). Doc: `docs/AGENT_CONTRACTS.md`. Cobertura
> forzada por `cargo test --lib agent_contracts`.
> **Smoke probes**: `npm run audit:smoke-probes` y
> `npm run test:smoke-probes` validan el contrato antes del merge. El reporte
> distingue sondas que ejecutan tareas seguras de sondas de registro para
> agentes con writes, runners costosos o efectos externos no aptos para un
> scheduler automático. Las sondas de registro verifican presencia y contrato,
> no ejecutan el handler; 53/53 es cobertura, no 53 ejecuciones de tareas.
>
> **Duo Engine**: capa proposer↔verifier sobre este registry — dos
> agentes se proponen y verifican mutuamente por rondas acotadas
> (verifiers con tools reales, veredicto determinista). No es un agente:
> es un modo de `execute()`. Pares en `agent_contracts.rs::DUO_PAIRS`,
> doc completa en `docs/DUO_ENGINE.md`, endpoints
> `/api/v1/subagents/duo{,/pairs,/trace/:id}`.

### Duo de verificación para codegen

El par canónico `codegen-verify` también se activa mediante
`task_type: "duo_code_verification"` (`DUO_PAIRS` en
`rust-autonomous-sidecar/src/agent_contracts.rs`). En el flujo de
[`codegen-with-duo.mjs`](../scripts/strategy/codegen-with-duo.mjs),
`CodeGenerationAgent` propone el cambio y `DiffReviewAgent`,
`UnitTestAgent` y `CompilerFixAgent` verifican el resultado sin mutar el
workspace. El éxito esperado es `converged: true` y
`final_verdict: "approve"`; si no hay aprobación, el runner falla explícitamente.

## Subagent: BrowserAgent (2026-12-04 — registry completo: **53 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/browser_agent.rs`
- **Driver**: `scripts/browser-agent.mjs` (Node + playwright@1.62 ya instalado)
- **Routing**: nombre directo `BrowserAgent`; task_types `browser`,
  `screenshot`, `web_page`, `playwright`, `qa_visual`, `page_check`.
- **Rol**: browser headless REAL — navigate, screenshot, console logs,
  eval JS, click/type/text/hover. QA visual del swarm (Studio/casino/
  dashboards) — el gap que Antigravity tiene y ByeBut no.
- **Params**: `url` (requerido), `action` (default navigate), `selector`,
  `script`, `text`, `viewport`, `full_page`, `timeout_ms` (clamp 120s),
  `wait_until`, `output_dir`.
- **Salida**: `{ok, action, url, title, console_logs[], ...}` +
  `artifacts[]` con screenshot en `.agents/data/browser-artifacts/`.
- **Contrato**: `write_scope=delegates_http` (spawnea node+Chromium),
  smoke probe `navigate https://example.com`.
- **Verificado E2E 2026-12-04**: screenshot real de example.com vía
  `POST /api/v1/subagents/execute` (agent_name=BrowserAgent) → ok:true,
  screenshot_path generado, artifacts[] presente.

## Subagent: AssetDiscoveryAgent / GapAnalyzerAgent / RevenueValidatorAgent (2026-12-05 — registry completo: **52 agentes**)

- **AssetDiscoveryAgent** (`subagents/asset_discovery_agent.rs`): descubre rutas, subagentes y componentes del workspace (`asset_discovery`, `inventory`, `repo_assets`, `read_only`, determinista).
- **GapAnalyzerAgent** (`subagents/gap_analyzer_agent.rs`): detecta archivos fuente sin test o Markdown asociado por nombre (`gap_analysis`, `coverage_gaps`, `doc_gaps`, `read_only`, determinista); no mide cobertura de ejecución ni valida autorización de rutas. Las estimaciones de esfuerzo/costo quedan sin valor hasta tener un modelo y datos de entrada verificables.
- **SwarmDigestAgent** (`subagents/swarm_digest_agent.rs`): sintetiza registros recientes de la battery, duos, capability ledger y feedback en un digest determinista; al activar `write_report`/`update_state`, el caller declara los dos archivos de `.agents/data` y el directorio `reports` en `write_paths` para pasar Nervio (`swarm_digest`, `knowledge_digest`, `learnings_digest`, `workspace_write`). Cada ejecución limita registros nuevos a 100–5000 por archivo.
- **GitAgent** (`subagents/git_agent.rs`): ejecuta operaciones git allowlisteadas en roots registrados; las mutaciones requieren `confirm=true` y aprobación `workspace_write`, con denylist permanente para operaciones destructivas.
- **RevenueValidatorAgent** (`subagents/revenue_validator_agent.rs`): valida readiness de monetización — billing endpoints, pricing config, checkout y webhooks (`revenue_validation`, `monetization_check`, `billing_readiness`, `read_only`, determinista).
- **Expansiones multi-tarea y endpoints agregados (:8084)**:
  - `AutoRepairAgent`: `scan|propose` son read-only; `apply|pipeline|full|verify_repair` pasan por `repair_policy` y Nervio con paths; `restart_service` pasa por `repair_policy` y valida nombres PM2 antes de ejecutarlos.
  - `SecurityAgent`: modos `audit_file|scan_dir|audit_and_propose|pipeline` (cap 100 archivos).
  - `ChronosAgent`: modos `plan_build|check_cycles|workspace_graph` con `auto_workspace` por defecto.
  - `ObservabilityAgent`: consume `event_hub::capacity_snapshot()` para detectar agentes degradados incluso con Alertmanager externo caído.
  - `GET /api/v1/subagents/overview`: snapshot agregado de los 52 agentes, presets y event bus.
  - `POST /api/v1/subagents/compose`: composición de pipelines (`health_audit`, `docs_cycle`, `repo_audit`, `full_quality`), protegido por `x-agent-vc` (`subagents:execute`).

## Subagent: DocsVerifierAgent (2026-12-05 — actualizado con auto-key + `propose_fixes`/`verify_and_learn`)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/docs_verifier_agent.rs`
- **Routing**: `doc_verify`, `docs_verify`, `claim_check`, `factcheck_docs`,
  `verify_claims`, `docs_factcheck` (task_type); nombre directo
  `DocsVerifierAgent`. Keywords namespaced — van ANTES de los branches
  genéricos `verify`→TestExecutionAgent y `docs`→WorkspaceWriterAgent.
- **Rol**: verificación factual de claims/documentación propia contra el
  factcheck service del producto (`:8087 POST /api/v1/factcheck`) —
  dogfooding del servicio que se vende como API B2B. Detecta drift
  factual en `docs/`, `AGENTS.md` y contenido público.
- **Params**: `claims[]` explícitos, `text` libre, o `files[]`/`paths[]`/
  `file`/`path` (paths repo-relativos — solo extensiones de texto,
  sin `..` ni absolutos, canonicalizados dentro del workspace root,
  caps `max_files`/`max_file_kb`). `country`, `mode` (fast|llm),
  `max_claims` (≤20), `timeout_secs`, `write_report`.
- **Auth**: `x-api-key`+Bearer desde `BYEBUT_FACTCHECK_KEY` — debe
  existir en `BYEBUT_FACTCHECK_API_KEYS` del :8087 (si la env no está
  seteada el endpoint queda abierto en dev).
- **Salida**: reporte factcheck passthrough + `verdict_summary`
  (conteo por veredicto), `files_read`/`files_rejected`,
  `claim_review` schema.org; `write_report=true` →
  `reports/docs-verify-<ts>.json`.
- **Límites honestos**: `mode:"llm"` puede tardar minutos (segunda
  pasada semántica del LLM sidecar); sin evidencia suficiente el
  veredicto es `insufficient_evidence`, no "falso". Depende de :8087.
- **Contrato**: `agent_contracts.rs` → `write_scope=delegates_http`,
  smoke probe `doc_verify` con claim trivial.

## Subagent: ImprovementDiscoveryAgent (2026-11-24 — registry completo: **45 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/improvement_discovery_agent.rs`
- **Routing**: `improvement`, `improvements`, `code_improvement`,
  `innovation_scan`, `proposals`, `suggest_improvements`,
  `enhancement_scan`, `improvement_discovery`, `innovate` (task_type);
  nombre directo `ImprovementDiscoveryAgent`.
- **Rol**: motor de descubrimiento de mejoras **determinista (sin LLM)** —
  responde "iterá sobre el código y decime qué mejorar" con evidencia:
  escanea `rust-sidecar/src`, `rust-sidecar-core/src`,
  `rust-autonomous-sidecar/src`, `rust-shared-modules/src`, `server`,
  `landing-next/src`, `device-agent` (cap `max_files`, default 1500) y
  cruza señales objetivas con un catálogo de 10 patrones de mejora →
  proposal cards rankeadas por score determinístico
  (`impact × confianza ÷ esfuerzo`, ponderado por tasa de éxito histórica).
- **Señales propias**: módulos `DEPRECATED` aún referenciados, archivos
  > 800 líneas, nesting >12 espacios, `unwrap`/`unsafe`/TODO densos en
  > producción, `pub fn` sin tests, env vars leídas pero ausentes de
  > `.env.example`.
- **Señales consumidas** (no duplica sensores): `reports/
semantic-review-latest.json` (veredictos wire__/prune__),
  `orphan-analysis-latest.json` (módulos muertos),
  `doc-freshness-latest.json` (docs/learnings stale). `include_reports=false`
  las salta.
- **Aprendizaje sin LLM**: `mode=record_outcome` con `pattern_id` +
  `outcome` (implemented|rejected|failed) actualiza
  `reports/improvement-pattern-stats.json` → el multiplicador de éxito
  repondera el ranking en scans futuros (bandit puro, sin LLM).
- **Predictor**: cada proposal lleva `predicted_effect`, `verify_with`
  (agente real que la verifica: CompilerFixAgent, UnitTestAgent,
  EnvMeshAgent, SemanticReviewAgent, DocFreshnessAgent, PatchAgent,
  RepoInspectorAgent) y `record_outcome` (endpoint listo para POST).
  Cierra el loop predict→execute→learn vía PredictionValidationAgent :8087.
- **Params**: `mode` (scan|catalog|record_outcome), `max_files`,
  `max_proposals` (default 25), `min_score`, `include_reports`,
  `dirs`, `pattern_id`+`outcome`. Env: `IMPROVEMENT_MAX_FILES`,
  `IMPROVEMENT_MAX_PROPOSALS`, `IMPROVEMENT_STATS_PATH`,
  `BYEBUT_WORKSPACE_ROOT`.
- **Salida**: `reports/improvements-latest.json` (+ timestamped) y
  `top_proposals` en el result. `mode=catalog` devuelve el catálogo con
  success_rate por patrón sin escanear.
- **Contrato**: `agent_contracts.rs` → `GET /api/v1/subagents/contracts`;
  sonda de mantenimiento `mode=scan` acotada en `MAINTENANCE_PROBES`.

## Subagent: UptimeSentryAgent (2026-11-23 — registry completo: **44 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/uptime_sentry_agent.rs`
- **Routing**: nombre directo `UptimeSentryAgent`; task_types
  `uptime`, `status`, `sentry`, `availability`.
- **Scheduler**: cada `BYEBUT_UPTIME_INTERVAL_SECS` (default 60s, 0=off);
  kill-switch `BYEBUT_UPTIME_SENTRY=off`.
- **Qué hace**: sweep HTTP a `/health`/`/ready` de ~12 servicios del mesh
  (sidecars Rust, ws-server, landing, Express) → cada check se hashea
  SHA-256 + encadena con `prev_hash` del check anterior del mismo servicio
  → firma Ed25519 → POST batch a `POST :3002/api/v1/uptime/ingest`
  (header `x-internal-token` = `INTERNAL_QUEUE_TOKEN`).
- **Proof-of-Uptime**: cada fila de `public.uptime_checks` lleva
  `checkpoint_hash`, `prev_hash`, `signature` — cadena a prueba de
  manipulación verificable offline contra la clave pública expuesta en
  `GET :3002/api/v1/status` (`proof.public_key`, algoritmo
  "Ed25519 + SHA-256 hash-chain").
- **Output**: eventos `uptime.check` al bus `byebut:agent_events` +
  `agent.completed` estándar del orchestrator.
- **Estado**: verificado E2E 2026-11-23 — 10 servicios monitoreados,
  firmas verificadas (3/3 `hash=OK firma=OK` en `.local-runtime/verify-uptime.mjs`),
  tamper test detecta alteración de fila, ciclo down→up verificado con
  ws-server. Clave Ed25519: `UPTIME_SIGNING_KEY` (seed hex, seteada en
  `.env`) → clave pública estable `6ba549…e822` entre reinicios; la pubkey
  viaja en cada ingest y se persiste en `uptime_proof_meta`, expuesta en
  `GET :3002/api/v1/status → proof.public_key` para verificación offline.
- **Contrato**: `agent_contracts.rs` → `GET /api/v1/subagents/contracts`.

## Subagent: DiffReviewAgent (2026-11-20 — registry completo: **43 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/diff_review_agent.rs`
- **Routing**: nombre directo `DiffReviewAgent`; task_types `code_review`,
  `diff_review`, `review_changes`, `pr_review`.
- **Rol**: review de diffs reales vía ByeBut LLM Engine (`:8092`, `BYEBUT_REVIEW_MODEL` → `gemini-flash-lite-latest`) — cierra el gap detectado
  el 2026-11-20: `SemanticReviewAgent` es un analizador determinista de
  código muerto (orphans/dead code), NO un reviewer de "these changes".
- **Params**: `files` (array de paths relativos → `git diff HEAD -- files`),
  `diff` (string literal, prioridad sobre git), `range` (default `HEAD`),
  `instruction` (foco del review), `max_diff_bytes` (default 48KB, trunca
  head+tail), `model` (override por task).
- **Output**: `{verdict (approve|changes_requested|comment|null), issues[]
{severity,text}, summary, raw_review, diff_bytes, diff_truncated, model}`.
- **Límites honestos**: requiere `:8092` vivo (`BYEBUT_LLM_URL`); timeout 300s — acotar `files`/`max_diff_bytes` en diffs grandes. Tratar el output LLM como segunda opinión y verificar antes de actuar. `write_scope: read_only`.
- **Contrato**: `agent_contracts.rs` → `GET /api/v1/subagents/contracts`.

## Subagent: CasinoGameAgent (2026-11-19 — registry completo: **42 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/casino_game_agent.rs`
- **Routing**: keywords `casino|slot|roulette|crash_game|game_creator|
slot_machine` en task_type; nombre directo `CasinoGameAgent`.
- **Rol**: juegos de casino **play-money/B2B** — delega en
  `rust-game-dev-sidecar:8090` `POST /api/v1/game-dev/casino/*`
  (mismo patrón que WebSearchAgent → :8087). El motor es Rust
  determinista con RNG provably-fair (commit-reveal blake3) — el agente
  solo traduce tasks HTTP, nunca decide resultados.
- **Params**: `action` = generate|list|get|play|verify (default:
  generate si hay `prompt`, play si hay `game_id`, list si no).
  `game_type` (slots|roulette|crash), `bet`, `bets` (ruleta),
  `cashout` (crash, centi-mult), `client_seed`, `nonce`, `reveal`.
- **Spec completa**: `docs/CASINO_GAMES.md`.

## Subagent: SemanticReviewAgent (2026-11-18 — registry completo: **41 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/semantic_review_agent.rs`
- **Routing**: `semantic_review`, `dead_code_review`, `code_dead_review`
  - nombre directo (aliases agregados 2026-11-20 vía agent_contracts).
- **Rol**: review semántica de código "muerto" — la segunda pasada que el
  wiring audit no hace. Lee `reports/orphan-analysis-latest.json`
  (buckets `unreachable`/`dead_island`/`dead_undeclared_module`), escanea
  el header de cada archivo y clasifica por INTENCIÓN:
  `prune_deprecated | prune_fragment | prune_blocked | wire_learning |
wire_impact | wire_security | wire_studio | wire_devtools |
wire_observability | verify_wasm | keep_test | needs_review`.
- **Salida**: `reports/semantic-review-latest.json` (+ timestamped).
- **Params**: `report` (path alternativo al orphan-analysis),
  `max_files` (default 400, env `SEMANTIC_REVIEW_MAX_FILES`).
- **Verificado en vivo**: 44 archivos → 4 prune_fragment, 2
  prune_deprecated, 2 prune_blocked, 17 wire_* (learning 6, studio 5,
  devtools 3, security/impact/observability 1 c/u), 1 verify_wasm,
  4 keep_test, 14 needs_review.

## Learning loop cerrado (2026-11-18)

- **Productor**: `subagents/learning_hook.rs` — cada ejecución del
  `SubagentOrchestrator` (éxito Y falla, junto a `battery_hook`) postea a
  `:8080/api/v1/learning/metrics` con `X-Sidecar-Key`. Env:
  `BYEBUT_LEARNING_AGENT_HOOK=off` desactiva; `RUST_SIDECAR_URL` /
  `BYEBUT_SIDECAR_URL` override (default `http://127.0.0.1:8080`).
- **Consumidor**: `rust-sidecar/src/api/agent_learning.rs::
receive_learning_metrics` — antes solo logueaba y descartaba; ahora
  construye `AgentLearningEvent` y llama
  `global_bridge().submit_learning_event` → MultiAgentCapture +
  CrossAgentLearning + KnowledgeGraph (+patrón si quality>0.7, +lección
  si confidence≥0.8). Response incluye `"learned":true`.
- **Verificado E2E**: ejecución real de RepoInspectorAgent →
  `cohesion/status.total_events_processed` incrementó.
- **Payload**: `{latency, confidence, domain:"performance",
modality:"subagent_execution", success, agent_name, agent_domain:"swarm",
task_type, insight?, tags[]}` — campos nuevos opcionales
  (`agent_name`, `agent_domain`, `task_type`, `insight`, `tags`).

## Subagent: GuardianBriefingAgent (2026-11-17 — registry completo: **40 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/guardian_briefing_agent.rs`
- **Routing**: `guardian_briefing`, `briefing`, `owner_digest`, `daily_briefing`,
  `launch_readiness`, `status_digest`, `token_launch`, `executive_summary`
- **Rol**: agregador del estado del sistema para el operador humano —
  briefing criollo priorizado (NO es un agente trabajador; solo lee las
  salidas de los demás). Fuentes: `repair_policy::list`, `event_hub::
stats_snapshot`, `reports/{doc-freshness,envmesh,wiring-audit}-*.json`,
  `research_learnings.jsonl`, checklist legal/token $BYE (filesystem +
  `.env` presencia-sin-valores).
- **Salida**: `.agents/guardian/briefing-latest.json` + JSON en el result.
  Endpoint `GET /api/v1/subagents/guardian/briefing`; refresh via
  `POST /api/v1/subagents/execute`. Proxy Express
  `/api/v1/autonomous-rust/guardian/{briefing,refresh}`.
  UI `/admin/internal/guardian`.
- **Scheduler**: `spawn_guardian_briefing()` — `GUARDIAN_BRIEFING_INTERVAL_SECS`
  (default 6h), `GUARDIAN_BRIEFING=off` desactiva.
- **Regla de oro**: el launch_gate nunca declara el token "aprobado" —
  máximo `ready_for_legal_review` (la aprobación regulatoria es humana).

## Subagent: DocFreshnessAgent (2026-11-16 — registry completo: **38 agentes**)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/doc_freshness_agent.rs`
- **Routing**: `doc_freshness`, `docs_audit`, `stale_doc*`, `doc_drift`,
  `docs_outdated`, `documentation_freshness`, `learnings_dormant`,
  `forgotten_learning*`, `knowledge_resurface` (task_type/keywords).
- **Qué hace** (determinista, sin LLM — evidencia git/fs/disco):
  - `mode=docs`: inventaria `AGENTS.md` + `docs/*.md` (cap
    `DOC_FRESHNESS_MAX_DOCS`, default 200), extrae la fecha YYYY-MM-DD más
    reciente declarada **ignorando los addendums "Auditoría de frescura"
    generados por el propio agente** (`strip_generated_addendums` — si no,
    el marcador refrescaría la fecha y enmascararía la desactualización),
    y calcula frescura por `declared_date` (fallback git/mtime solo si no
    hay fecha declarada — un commit masivo no actualiza contenido).
    `broken_refs` solo marca tokens que parecen dirs reales del workspace
    (kebab-case con "sidecar" o en `EXTRA_KNOWN_DIRS`) y puertos `:8NNN`
    no declarados en `start-all-sidecars.ps1` + `docker-compose.yml` +
    `.env`.
  - `mode=learnings`: escanea
    `.agents/training/canonical/self_generated/*.jsonl` → records totales,
    newest/oldest, **`dormant_high_conf`** (confidence ≥0.7 sin timestamp
    en `DOC_FRESHNESS_DORMANT_DAYS`, default 30) — el "conocimiento en el
    olvido" a resurfacer vía battery regulator.
  - `mode=full` (default): ambos + `suggested_actions` (doc_addendum,
    doc_date_missing, doc_broken_ref, resurface_learning,
    learnings_parse_check, repo_very_active) + reporte
    `reports/doc-freshness-<ts>.json` + battery domain `docs:freshness`.
- **Scheduler**: `spawn_doc_freshness_drift()` en `main.rs` — cada
  `DOC_FRESHNESS_INTERVAL_SECS` (default 24h, mín 3600s), modo
  `DOC_FRESHNESS_MODE` (default `full`), off vía `DOC_FRESHNESS=off`.
  Publica evento al bus (`publish_agent_event`) y WARN si hay drift.
- **Params**: `mode`, `write_report`, `max_docs`, `stale_days` (30),
  `dormant_days` (30), `include_git` (default true; `DOC_FRESHNESS_NO_GIT=on`
  lo desactiva). `DOC_FRESHNESS_EXTRA_DOCS` = CSV de docs extra.
- **Cierre del loop — `apply_addendums` (2026-11-17, opt-in)**: con
  `parameters.apply_addendums=true` o `DOC_FRESHNESS_APPLY=on`, por cada doc
  `stale` con fecha declarada (cap `DOC_FRESHNESS_MAX_APPLY`, default 3) se
  AGREGA al final un bloque `## Auditoría de frescura — <fecha>
(DocFreshnessAgent)` con fecha declarada, último commit, commits del repo
  y path al reporte. Append-only, marcado como generado, dedup por día
  (no re-aplica si ya existe el marcador de hoy). Solo docs stale con
  fecha — nunca reescribe contenido ni toca `missing_date`/`broken_refs`
  (esas siguen siendo decisión humana o dispatch a DocumentationAgent/
  WorkspaceWriterAgent vía `POST /api/v1/subagents/execute`).
- **Circuit breaker (2026-11-17)**: estado en
  `.agents/doc_freshness_apply_state.json`. Por doc: máx
  `BREAKER_MAX_CONSECUTIVE_DAYS`=3 addendums en días consecutivos — si el
  doc sigue stale después de 3 marcas, se frena (marcarlo a diario no
  resuelve nada). Global: `BREAKER_MAX_TOTAL_APPLIED`=90 addendums
  acumulados → frena todo hasta reset manual del state file. Los frenados
  se reportan en `circuit_breaker_skipped` del resultado.
- **Tests**: `cargo test --lib doc_freshness` (7 tests: fechas, learnings,
  addendum append+dedup, state roundtrip, lifecycle E2E con breakers).
  Smoke real: `cargo test --lib live_repo_audit -- --ignored --nocapture`
  (audita el repo de verdad, escribe reporte + battery). Primera corrida
  real 2026-11-17: 200 docs, 16 stale, 45 sin fecha, 16 broken_refs
  (señal limpia tras calibrar falsos positivos).
- **Convención**: los docs se corrigen con ADDENDUMS fechados, nunca
  reescritura (disco > AGENTS.md > memoria).

## Event bus (2026-11-15)

- **`rust-shared-modules/src/events/`**: pub/sub sobre Redis Streams.
  - `AgentEvent` — envelope (event, source, task_id, agent_name, task_type,
    success, execution_time_ms, payload, timestamp RFC3339).
  - `publish()` — XADD a `BYEBUT_EVENTS_STREAM` (default `byebut:agent_events`,
    el stream histórico; campos retro-compatibles + `source`/`payload`).
  - `EventHub` — dispatcher in-process (`subscribe("*")` o por evento exacto).
  - `spawn_redis_consumer()` — XREAD BLOCK 5s → dispatch al hub, backoff
    1s→30s ante errores. `BYEBUT_EVENTS_FROM` = "$" (default) | "0" | ID.
- **`rust-autonomous-sidecar/src/event_hub.rs`**: runtime del sidecar.
  - `publish_agent_completed()` — dispatch local + XADD fire-and-forget.
  - Stats: totales, por tipo de evento, por agente (executions/successes/
  - failures/avg_ms), top failing (min 3 ejecuciones), últimos 100 eventos.
  - `GET /api/v1/subagents/events` y `/api/v1/autonomous/events`.

## Subagent: ObservabilityAgent (2026-11-15 — registry completo: **37 agentes** verificados vía `GET :8084/health` → `subagents_count` el 2026-11-16)

- **Archivo**: `rust-autonomous-sidecar/src/subagents/observability_agent.rs`
- **Routing**: `observability`, `sre`, `alert*`, `alertmanager`, `prometheus`,
  `oncall`, `incident`, `triage` (task_type).
- **Qué hace**: `GET {ALERTMANAGER_URL}/api/v2/alerts` (default
  `http://127.0.0.1:9093`) → alertas clasificadas por severidad +
  `suggested_tasks` mapeados a agentes reales (security→SecurityAgent,
  latency/perf→PerformanceTestAgent, test/coverage→TestExecutionAgent,
  debt→DebtTrackerAgent, disk/memory/cpu→PlanningAgent, resto→AutoRepairAgent).
  Incluye `agent_events` = stats del event bus (top failure_rate del swarm).
- **Auto-dispatch** (opt-in): `parameters.auto_dispatch=true` o
  `BYEBUT_OBSERVABILITY_AUTODISPATCH=on` → dispara remediación vía
  `POST {SELF_URL}/api/v1/subagents/execute` solo para alertas `critical`
  (máx `max_dispatch`, default 3, cap 10). Env: `ALERTMANAGER_URL`,
  `SELF_URL` (default `http://127.0.0.1:{RUST_AUTONOMOUS_SIDECAR_PORT|8084}`),
  `x-sidecar-key` propagado si `SIDECAR_API_KEY` está seteada.
- **Fail-open**: Alertmanager caído → `reachable:false` + stats del bus igual.

## Registry legacy (placeholder original)

- `AgentX`: `cpu_usage`, `memory_usage`, `disk_space`
- `AgentY`: `incoming_traffic`, `outgoing_traffic`, `port_usage`
- `AgentZ`: `user_creation`, `user_deletion`, `user_update`

## Capacidades operativas del swarm (2026-11-20 — verificadas en vivo)

- **CodeGenerationAgent post-gate**: `generate_and_write` ahora llama a
  `codegen_verifier::verify_written_files()` antes de reportar éxito —
  `.rs`→rustfmt parse, `.ts/.tsx/.jsx`→transpileModule TS (skip si no hay
  typescript), `.js`→node --check, `.py`→py_compile, `.json`→parse,
  vacío→error. Código que no compila devuelve `success=false` con
  diagnóstico. Límite: el check TS es solo sintaxis, no semántica.
- **PatchAgent EOL-tolerant**: `search`/`replace` se normalizan al fin de
  línea detectado en el archivo (CRLF↔LF en ambas direcciones). Antes fallaba
  con "aparece 0 veces" en archivos CRLF. Escritura atómica temp+rename —
  seguro para self-modification.
- **WriteEngine unificado** (`subagents/write_engine.rs`): PatchAgent y
  WorkspaceWriterAgent/DocumentWriterAgent delegan en el mismo ejecutor.
  Ops: `write` (create/overwrite/append), `patch` (search/replace),
  `insert_after`/`insert_before` (ancla única), `replace_lines`,
  `regex_replace`. A nivel plan: `dry_run` (diff unificado sin escribir),
  `verify` (codegen_verifier post-write con rollback automático),
  `atomic` (default true — todo-o-nada multi-archivo). Backups
  content-addressed + `rollback_entries[]` canónicas para
  `apply_duo_rollback`. El engine NUNCA inventa contenido: lo aportan
  callers vía `content`/`edits`/`ops` — la cadena de providers del goal
  pipeline (`resolve_write_content_providers`) los resuelve vía
  `content_provider` explícito u oráculo :8092 antes de caer en
  `non_executable` honesto (`BYEBUT_WRITE_CONTENT=off` apaga).
  Oráculo con archivos grandes (2026-12-17): `oracle_file_content` hace
  plan de chunks (`{chunks:N}`) y genera por partes (~10K chars c/u con
  cola de continuidad) — techo total 120K chars, sin el límite de 32KB
  por llamada de `generate_with_system` (4096 tokens / 64KB response).
  `oracle_patch_edits` recibe excerpt real del archivo
  (`oracle_file_excerpt`, head+tail ~24K) para anchors `search` grounded;
  writers cuyo `content` falla caen a `edits` grounded como fallback.
- **Rescue multi-repo en writers** (2026-12-17): el stage-2 strip del
  orchestrator mueve `workspace`/`workspace_root`/`root`/`repo_root` de
  `parameters` a `context`. PatchAgent y DocumentWriterAgent(engine path)
  rescatan desde context: nombre directo → `target_workspace`, o path →
  `WorkspaceRegistry::name_containing()` (solo roots registrados). Sin
  rescue, un caller que solo declaró `workspace`/`workspace_root`
  escribía silenciosamente en el PRIMARY — footgun cerrado con tests
  `context_workspace_*` en patch_agent.rs.
- **CompilerFixAgent es advisory**: parsea errores rustc y sugiere fixes
  (`fix_applied` = string de sugerencia), NO escribe archivos. Para aplicar
  fixes usar PatchAgent.
- **UnitTestAgent = gate de compilación**: `cargo test --lib` compila todo el
  lib — errores en archivos nuevos revientan el step. Retry `--lib`
  automático cuando el binario del sidecar bloquea el build (Windows os error 5).
- **Goal pipeline**: `classify_goal_type` separa goals code/noncode;
  `infer_allowed_files` exige extensión de archivo; paths se absolutizan
  contra workspace root. Goals no-code usan RepoInspector/Documentation/
  Insights/WebSearch — nunca boilerplate fast_step.
