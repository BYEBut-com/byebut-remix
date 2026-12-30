//! Agent Contracts — contrato declarativo por subagente del swarm.
//!
//! Adaptación del patrón "skill" (núcleo corto + referencias + límites
//! operativos) a los agentes Rust del `SubagentOrchestrator`. Cada agente
//! registrado tiene UN contrato estático que describe:
//!
//! - `purpose`    — qué hace en una línea (el "núcleo").
//! - `task_types` — keywords de routing que lo seleccionan (espejo de
//!   `AgentRegistry` en `subagents/mod.rs`).
//! - `inputs`     — claves de `task.parameters`/`task.context` que consume.
//! - `outputs`    — claves del JSON de `result` que produce.
//! - `limits`     — límites operativos reales (timeouts, caps, kill-switches,
//!   opt-ins). Si no está acá, probablemente no existe.
//! - `write_scope`— `read_only` | `workspace_write` | `service_control` |
//!   `delegates_http` | `llm_generate`. Qué tan peligroso es invocarlo.
//! - `fallback`   — qué usar si el agente/servicio no está disponible.
//! - `references` — docs/skills del repo que detalan el comportamiento.
//!
//! Regla del repo: si el disco contradice un contrato, gana el disco —
//! actualizar el contrato en el mismo commit que cambia el agente.
//!
//! Cobertura forzada por test: `cargo test --lib agent_contracts` falla si
//! un agente registrado no tiene contrato (o viceversa).

use rust_shared_modules::common::DependencyGraph;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct AgentContract {
    pub agent: &'static str,
    pub purpose: &'static str,
    pub task_types: &'static [&'static str],
    pub inputs: &'static [&'static str],
    pub outputs: &'static [&'static str],
    pub limits: &'static [&'static str],
    pub write_scope: &'static str,
    pub fallback: Option<&'static str>,
    pub references: &'static [&'static str],
}

const REGISTRY_DOC: &str = "docs/SUBAGENT_REGISTRY.md";
const EXCELLENCE_SKILL: &str = ".agents/skills/byebut-excellence/SKILL.md";
const RUST_DOCTRINE_SKILL: &str = ".agents/skills/byebut-rust-doctrine/SKILL.md";

/// Tabla canónica de contratos — una fila por agente registrado en
/// `SubagentOrchestrator::with_prediction_bridge`. Mantener ordenada por
/// nombre de agente para diff legible.
pub const CONTRACTS: &[AgentContract] = &[
    AgentContract {
        agent: "AccessibilityTestAgent",
        purpose: "Auditoría de accesibilidad (WCAG) sobre el workspace con runners reales.",
        task_types: &["a11y", "accessibility", "wcag", "axe"],
        inputs: &["target_path", "parameters (runner options)"],
        outputs: &["passed", "output", "violations"],
        limits: &[
            "Ejecuta runners reales (axe/lighthouse) con timeout",
            "No corrige código: solo reporta",
        ],
        write_scope: "read_only",
        fallback: Some("Lighthouse manual / revisión manual WCAG"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "AssetDiscoveryAgent",
        purpose: "Descubre rutas, subagentes y componentes no trackeados del workspace.",
        task_types: &["asset_discovery", "inventory", "repo_assets"],
        inputs: &["scan_dirs[]", "max_files"],
        outputs: &["discovered[]", "scanned_files", "by_type", "next_step"],
        limits: &["Solo lectura dentro del workspace root", "Determinista, sin LLM"],
        write_scope: "read_only",
        fallback: Some("AutoDiscoveryAgent para scan general de repositorio"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "AutoDiscoveryAgent",
        purpose: "Scan de descubrimiento del repo: dependencias, cobertura de tests, gaps de arquitectura, config y vulnerabilidades.",
        task_types: &["discover", "discovery", "scan"],
        inputs: &["target_path"],
        outputs: &["findings", "coverage", "gaps"],
        limits: &["Solo lectura del filesystem", "Sin LLM: análisis determinista"],
        write_scope: "read_only",
        fallback: Some("WiringAuditAgent para wiring, RepoInspectorAgent para grep puntual"),
        references: &[REGISTRY_DOC, "docs/DEPENDENCY_ANALYSIS_42_SUBAGENTS_2026-10-24.md"],
    },
    AgentContract {
        agent: "BrowserAgent",
        purpose: "Browser headless real via Playwright: navigate, screenshot, console logs, eval JS, click/type/hover — QA visual y verificación de páginas del swarm.",
        task_types: &["browser", "screenshot", "web_page", "playwright", "qa_visual", "page_check"],
        inputs: &["url", "action (navigate|screenshot|console|eval|click|type|text|hover)", "selector", "script", "text", "viewport", "full_page", "timeout_ms", "wait_until"],
        outputs: &["ok", "action", "url", "title", "console_logs[]", "screenshot_path", "artifacts[]", "value|text|clicked (según action)"],
        limits: &[
            "Requiere node + playwright instalados (scripts/browser-agent.mjs)",
            "Timeout driver = timeout_ms + 30s (clamp 120s)",
            "Escribe screenshots en .agents/data/browser-artifacts/",
            "No persiste sesión entre ejecuciones (browser nuevo por task)",
        ],
        write_scope: "delegates_http",
        fallback: Some("WebSearchAgent para fetch sin render JS; DocsVerifierAgent para verificar claims"),
        references: &[REGISTRY_DOC, "docs/AGENT_CONTRACTS.md"],
    },
    AgentContract {
        agent: "AutoRepairAgent",
        purpose: "SPARK: pipeline de análisis y propuestas accionables de reparación (lee workspace real, detecta unwrap/TODO/leaks/OOM y propone parches). Modos extra: restart_service (pm2, uptime healing) y verify_repair (patch + verificación rustfmt antes de escribir).",
        task_types: &["repair", "fix", "auto", "correction"],
        inputs: &["mode (scan|propose|pipeline|apply|full|restart_service|verify_repair)", "file_path", "target_path", "content", "patches[]", "service_name", "task.context"],
        outputs: &["optimization_findings", "suggested_patches", "circuit_breaker_status", "next_step", "repair_type", "verified"],
        limits: &[
            "scan/propose son read-only; apply/pipeline/full/verify_repair pasan por repair_policy y requieren paths Nervio",
            "restart_service pasa por repair_policy y valida nombres PM2 antes de invocar el proceso manager",
            "Modos desconocidos se clasifican destructive y no usan auto-aprobación smart/all",
        ],
        write_scope: "service_control",
        fallback: Some("CompilerFixAgent para errores rustc puntuales"),
        references: &[REGISTRY_DOC, "docs/AGENTES_DIANA_SPARK_OMNITEST_MAPEO_2026-11-03.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "CasinoGameAgent",
        purpose: "Juegos de casino play-money/B2B: delega en rust-game-dev-sidecar:8090 (motor determinista, RNG provably-fair commit-reveal).",
        task_types: &["casino", "slot", "roulette", "crash_game", "game_creator", "slot_machine"],
        inputs: &["action (generate|list|get|play|verify)", "game_type (slots|roulette|crash|dice|baccarat)", "game_id", "bet", "bets", "cashout", "pick", "baccarat_bets", "client_seed", "nonce", "reveal", "prompt", "with_assets", "timeout_secs"],
        outputs: &["game", "result", "commit", "reveal"],
        limits: &[
            "Play-money únicamente — nunca dinero real",
            "Depende de :8090 vivo; fail si el sidecar no responde",
        ],
        write_scope: "delegates_http",
        fallback: Some("rust-game-dev-sidecar caído → ninguna (fail explícito)"),
        references: &[REGISTRY_DOC, "docs/CASINO_GAMES.md", "docs/CASINO_B2B_PLAYBOOK.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "AssetGeneratorAgent",
        purpose: "Generación de assets de juego mediante rust-game-dev-sidecar:8090 y media-sidecar:8083.",
        task_types: &["asset_generation", "generate_asset", "sprite", "tileset", "particle"],
        inputs: &["prompt", "engine", "format", "quality", "output_type", "genre", "timeout_secs"],
        outputs: &["asset_id", "asset_data", "metadata"],
        limits: &["Depende de :8090/:8083 vivos", "No escribe archivos directamente", "No admite resultados simulados"],
        write_scope: "delegates_http",
        fallback: Some("rust-game-dev-sidecar caído → fail explícito"),
        references: &[REGISTRY_DOC, "docs/GAME_DEV_SIDECAR.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "PluginBuilderAgent",
        purpose: "Construye manifiestos de integración Unity/Godot delegando generación base a rust-game-dev-sidecar:8090.",
        task_types: &["plugin_builder", "godot_plugin", "unity_plugin", "game_plugin"],
        inputs: &["engine (unity|godot)", "prompt", "plugin_name", "timeout_secs"],
        outputs: &["engine", "asset", "manifest"],
        limits: &["Solo Unity/Godot", "No genera paquetes binarios fuera del sidecar", "Depende de :8090 vivo"],
        write_scope: "delegates_http",
        fallback: Some("engine no soportado → caller_error explícito"),
        references: &[REGISTRY_DOC, "docs/GAME_DEV_SIDECAR.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "ChiefOfStaffAgent",
        purpose: "Propone trabajo priorizado al swarm agregando briefing + improvements + doc-freshness + outcomes. Escribe .agents/staff/proposals-latest.json. NO ejecuta — solo propone.",
        task_types: &["chief_of_staff", "staff_chief", "work_proposals", "prioritize_work"],
        inputs: &["max_proposals"],
        outputs: &["proposals", "sources", "report_path", "write_error"],
        limits: &[
            "lee .agents/guardian/briefing-latest.json, reports/*-latest.json y dev_outcomes.jsonl (fail-open si no existen)",
            "escribe solo .agents/staff/proposals-latest.json",
            "las propuestas quedan a cargo del orquestador/humano — este agente no las ejecuta",
        ],
        write_scope: "workspace_write",
        fallback: Some("GuardianBriefingAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "ChronosAgent",
        purpose: "Orquestación de builds: resolución de dependencias, predicción de conflictos, DAG y manifiesto BICC (default auto_workspace si no se pasan inputs manuales).",
        task_types: &["chronos", "build", "dag", "dependency_resolution", "orchestrate_build"],
        inputs: &["mode (plan_build|check_cycles|workspace_graph)", "task.parameters (workspace/target)", "auto_workspace", "strict"],
        outputs: &["dag", "conflicts", "build_plan", "bicc_manifest", "workspace_crates", "workspace_dag"],
        limits: &["Análisis de workspace, no ejecuta el build final"],
        write_scope: "read_only",
        fallback: Some("cargo check manual / CompilerFixAgent"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "CiDoctorAgent",
        purpose: "Salud de CI desde el dev-outcome stream: tests flaky/broken y builds lentas agrupados por agente|lenguaje, con propuestas de fix.",
        task_types: &["ci_doctor", "flaky_tests", "ci_health", "build_health"],
        inputs: &["limit", "slow_build_ms", "slow_test_ms"],
        outputs: &["test_health", "build_health", "proposals", "events_read"],
        limits: &[
            "fuente única: rust-prediction-sidecar/data/dev_outcomes.jsonl (override BYEBUT_DEV_OUTCOMES_PATH)",
            "sin nombres de test individuales — flaky se infiere por fail_rate intermedio con runs>=4",
            "read_only total: solo lee el stream",
        ],
        write_scope: "read_only",
        fallback: Some("TestExecutionAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "CoachAgent",
        purpose: "Detecta dónde se atasca el trabajo de desarrollo: fallos y latencia por agente desde dev_outcomes + top failure_kinds + stuck_points heurísticos.",
        task_types: &["coach", "dev_coach", "where_stuck", "friction_analysis", "stuck_points"],
        inputs: &["limit"],
        outputs: &["agents", "top_failure_kinds", "stuck_points", "events_read", "signals"],
        limits: &[
            "fuente única: dev_outcomes.jsonl (fail-open si no existe → events_read=0)",
            "stuck_points son heurísticas (fail_rate>=30% con runs>=5, p95>=120s) — no telemetría de fricción del operador humano",
            "read_only total",
        ],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "CodeAnalysisAgent",
        purpose: "Análisis estático del repo: complejidad, deuda, métricas AST (panel de predicciones).",
        task_types: &["analyze", "analysis", "static_analysis", "code_quality", "complexity"],
        inputs: &["task.parameters (target/scope)"],
        outputs: &["metrics", "complexity", "debt_signals"],
        limits: &["Determinista/regex+AST, sin LLM", "Complementa a DebtTrackerAgent (DIANA)"],
        write_scope: "read_only",
        fallback: Some("DebtTrackerAgent para deuda profunda"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "CodeGenerationAgent",
        purpose: "Generación de código local vía Ollama + digestión determinista de specs grandes con subtareas por sección y escritura acotada al workspace.",
        task_types: &["code_generation", "generate_code", "local_code_generation"],
        inputs: &["task.parameters (prompt/spec)", "allowed_files", "parameters.paths", "parameters.evidence_files (solo lectura)"],
        outputs: &["files_written", "fixed_files", "verification"],
        limits: &[
            "Solo paths relativos no sensibles dentro del workspace root",
            "Requiere capability `local_code_generation` para codegen normal o `large_spec_handling` para subtareas de specs digestadas",
            "Context injection: archivos existentes se inyectan en el prompt (el modelo edita sobre la realidad, no reescribe a ciegas)",
            "Post-gate: codegen_verifier compila/parsea + verifica preservación de exports públicos vs baseline",
            "Capability `large_spec_handling`: acepta instrucciones por sección <=2048 bytes y evidencia de solo lectura validada dentro del workspace",
            "evidence_files: máximo 8 archivos, 16KB por archivo y 32KB combinados",
            "Digestión de specs grandes y delegación por secciones vía scripts/strategy/large-spec-workflow.mjs",
            "Overwrite de archivo >64KB se rechaza: usar PatchAgent para edits quirúrgicos",
            "Antes de escribir declara allowed_files a Nervio; la médula reserva los paths y rechaza escrituras solapadas hasta el fin de ejecución",
            "Gate Nervio bloqueante por defecto; enviar nervio_cell si el path no permite inferir ownership",
            "Registro condicional: si falla new() no se registra",
        ],
        write_scope: "workspace_write",
        fallback: Some("Si no está registrado: WorkspaceWriterAgent para docs, PatchAgent para ediciones"),
        references: &[
            REGISTRY_DOC,
            "docs/STUDIO.md",
            "rust-autonomous-sidecar/src/subagents/nervio_hook.rs",
            RUST_DOCTRINE_SKILL,
        ],
    },
    AgentContract {
        agent: "CodeHealthAgent",
        purpose: "Deriva de dependencias: npm outdated por package.json del monorepo + cargo outdated (fail-open si no está instalado). Reporta — no actualiza.",
        task_types: &["code_health", "deps_health", "dependency_health", "outdated_deps"],
        inputs: &["max_dirs", "include_audit"],
        outputs: &["npm", "cargo", "total_outdated_npm"],
        limits: &[
            "spawnea npm outdated --json (timeout 90s) y cargo outdated --depth 1 (timeout 120s) — solo lectura",
            "npm outdated sale con exit 1 cuando HAY outdated — se parsea stdout igual",
            "outdated ≠ vulnerable: seguridad de deps es SecurityTestAgent (Cerbero)",
        ],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "CommandExecAgent",
        purpose: "Ejecución de comandos de SO acotada al workspace: cargo build/add, ffmpeg, descargas (curl), scripts one-shot — el puente entre escribir código y correrlo.",
        task_types: &["shell", "command", "exec_command", "run_command", "terminal", "process", "subprocess", "cargo_build", "ffmpeg", "download_file"],
        inputs: &["command (string 'prog args' u objeto {command, args[]})", "cwd (opcional, scoped a WorkspaceRegistry)", "timeout_secs (10..=600, default 300)"],
        outputs: &["exit_code", "timed_out", "duration_ms", "output_tail", "success"],
        limits: &[
            "Spawn directo sin shell — sin interpolación de metacaracteres",
            "cwd debe resolver dentro de un workspace root registrado",
            "Denylist catastrófica in-agent (rm -rf /, format, shutdown, dd if=, fork bomb) + policy engine HTTP (config/policy_lists.json) escanea parameters.command",
            "Wrappers .cmd/.bat/npm/npx pasan por cmd /c en Windows",
            "No es shell interactivo: stdin null, output capped al tail",
        ],
        write_scope: "workspace_write",
        fallback: Some("UnitTestAgent para test runners; CompilerFixAgent para cargo check"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "CompassAgent",
        purpose: "Delegate del ByeBut Compass (Express /api/v1/compass/*): sentido direccional del swarm — estado, sweep, gaps, estrategia, acciones. Auth service-to-service x-sidecar-key.",
        task_types: &["compass", "compass_state", "compass_sweep", "network_compass", "strategic_heading", "swarm_compass", "network_health", "gap_detection"],
        inputs: &["parameters.mode (state|sweep|network|history|actions|mode_get|fields)", "parameters.limit (history)"],
        outputs: &["fields", "heading", "gaps", "actions", "strategy", "services", "verdict"],
        limits: &[
            "delegates_http a Express :3102 — scope service: GET + POST /sweep solamente",
            "Mutations del compass (mode, approve) requieren admin JWT — NO accesibles con sidecar key",
            "GET /state puede disparar sweep (~10s) si el último tiene >60s",
            "BYEBUT_API_URL/API_URL override; default http://127.0.0.1:3102",
        ],
        write_scope: "delegates_http",
        fallback: Some("GET /api/v1/compass/state directo con JWT admin"),
        references: &[REGISTRY_DOC, "docs/COMPASS.md"],
    },
    AgentContract {
        agent: "CompilerFixAgent",
        purpose: "Parsea UN error de rustc/cargo puntual y sugiere el fix — NO es un runner genérico de cargo check.",
        task_types: &["compiler_fix", "fix_compile", "compile_error", "cargo_check"],
        inputs: &["file_path", "error_message", "workspace_path", "run_cargo_check"],
        outputs: &["errors", "suggested_fixes", "fix_applied"],
        limits: &[
            "ADVISORY: devuelve sugerencias, NO escribe archivos — aplicar con PatchAgent",
            "Requiere toolchain Rust en el host",
        ],
        write_scope: "read_only",
        fallback: Some("PatchAgent para aplicar el fix sugerido"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "ComplianceAgent",
        purpose: "Evidencia estructural de controles: docs/schema/telemetría/tests del repo → controls[] con status evidence|gap + score_pct. NO es auditoría ISO/SOC2.",
        task_types: &["compliance", "compliance_engineer", "control_evidence", "audit_evidence"],
        inputs: &[],
        outputs: &["controls", "score_pct", "evidence", "gaps", "controls_total"],
        limits: &[
            "checks deterministas sobre filesystem: AGENTS.md, docs/STATE.md, envs/envs.json, supabase/migrations, dev_outcomes.jsonl, .agents/*",
            "evidencia de tests = success rate de eventos test_result en el stream (gap si no hay datos)",
            "read_only total",
        ],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "ContextAgent",
        purpose: "Ensamblado de contexto canónico determinista (~ms, sin LLM): few-shot listo desde el dataset canónico.",
        task_types: &["context", "context_assembly", "retrieve", "rag_context", "context_pack"],
        inputs: &["query", "focus", "k (default 8, max 25)", "semantic"],
        outputs: &["context", "examples", "count"],
        limits: &[
            "Determinista, sin generación LLM",
            "Si :8087 está caído sigue funcionando (canónico local)",
        ],
        write_scope: "read_only",
        fallback: Some("ContextBrokerAgent si se necesita también evidencia web"),
        references: &[REGISTRY_DOC, EXCELLENCE_SKILL],
    },
    AgentContract {
        agent: "ContextBrokerAgent",
        purpose: "Broker multi-fuente: canónico + web (:8087 research/query) en paralelo, merge con provenance y handoff vía chain.",
        task_types: &["broker", "deep_context", "research_context", "context_broker", "full_context"],
        inputs: &["query", "k", "semantic", "web", "learn"],
        outputs: &["assembled_context", "canonical_examples", "web_findings", "web_sources", "web_degraded"],
        limits: &[
            "Degrada a solo-canónico si :8087 no responde (web_degraded)",
            "Más lento que ContextAgent (fan-out HTTP)",
        ],
        write_scope: "delegates_http",
        fallback: Some("ContextAgent (solo canónico, ~22ms)"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "CreativityAgent",
        purpose: "Sugerencias creativas de refactor y patrones alternativos fundamentadas en el corpus canónico (PanelRag).",
        task_types: &["creativity", "creative", "refactor_suggest", "innovation"],
        inputs: &["task.parameters (context/query)"],
        outputs: &["creative_suggestions_markdown"],
        limits: &["RAG + Ollama local (byebut-mistral): latencia de LLM", "Sugiere, no implementa"],
        write_scope: "llm_generate",
        fallback: Some("PlanningAgent para planear la implementación"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "DataAnalystAgent",
        purpose: "Responde preguntas sobre datos del swarm: mode summary|query|top sobre dev_outcomes con filtros agent_name/event_type/success/since.",
        task_types: &["data_analyst", "data_query", "outcomes_query", "dev_metrics"],
        inputs: &["mode", "agent_name", "event_type", "success", "since", "limit", "cap", "n", "sort"],
        outputs: &["mode", "matched", "events", "by_event_type", "by_agent", "filters", "success", "failed"],
        limits: &[
            "fuente única: dev_outcomes.jsonl (fail-open → matched=0)",
            "query cap default 100 máx 1000; summary/top devuelven agregados",
            "read_only total",
        ],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "DebtTrackerAgent",
        purpose: "DIANA: tracking de deuda técnica — scan AST, cálculo, priorización y reporting.",
        task_types: &["debt", "technical_debt", "debt_tracking", "debt_scan"],
        inputs: &["target_path", "llm_summary"],
        outputs: &["debt_items", "priorities", "summary"],
        limits: &["Read-only sobre el workspace", "llm_summary opcional enriquece vía Ollama"],
        write_scope: "read_only",
        fallback: Some("CodeAnalysisAgent para métricas rápidas"),
        references: &[REGISTRY_DOC, "docs/AGENTES_DIANA_SPARK_OMNITEST_MAPEO_2026-11-03.md"],
    },
    AgentContract {
        agent: "DiffReviewAgent",
        purpose: "Review de diffs reales vía ByeBut LLM Engine (:8092): git diff / diff literal / files-scoped → veredicto + issues con severidad. Cubre el rol 'review these changes' que SemanticReviewAgent no cubre.",
        task_types: &["code_review", "diff_review", "review_changes", "pr_review"],
        inputs: &["files (array, paths relativos)", "diff (string literal)", "range (default HEAD)", "instruction", "max_diff_bytes (default 48KB)", "model (override BYEBUT_REVIEW_MODEL)"],
        outputs: &["verdict (approve|changes_requested|comment)", "issues[]", "summary", "raw_review", "diff_bytes"],
        limits: &[
            "Requiere :8092 vivo (BYEBUT_LLM_URL); timeout 300s — acotar files/max_diff_bytes en diffs grandes",
            "Review con LLM: útil como segunda opinión, verificar antes de actuar",
            "Read-only: nunca modifica archivos",
        ],
        write_scope: "read_only",
        fallback: Some("Revisión manual / SemanticReviewAgent para dead-code (rol distinto)"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "DocFreshnessAgent",
        purpose: "Auditoría de frescura: docs canónicos vs actividad real del repo + learnings dormidos en la battery.",
        task_types: &["doc_freshness", "docs_audit", "stale_docs", "doc_drift", "docs_outdated", "documentation_freshness", "learnings_dormant", "forgotten_learnings", "knowledge_resurface", "agents_md"],
        inputs: &["mode (docs|learnings|full)", "write_report", "max_docs", "stale_days", "dormant_days", "include_git", "apply_addendums"],
        outputs: &["docs_stale", "docs_missing_date", "broken_refs", "dormant_high_conf", "suggested_actions", "circuit_breaker_skipped"],
        limits: &[
            "Determinista (git/fs/disco), sin LLM",
            "apply_addendums opt-in: append-only, máx 3/doc-consecutivos y 90 total (breaker)",
            "Scheduler propio cada DOC_FRESHNESS_INTERVAL_SECS (default 24h)",
        ],
        write_scope: "workspace_write",
        fallback: Some("Edición manual con convención addendum fechado"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "DocsVerifierAgent",
        purpose: "Verificación factual E2E de claims/docs propios contra :8087 /api/v1/factcheck + propuestas de corrección y registro en battery.",
        task_types: &["doc_verify", "docs_verify", "claim_check", "factcheck_docs", "verify_claims", "docs_factcheck"],
        inputs: &["claims[]", "text", "files[]/paths[]/file/path", "country", "action/mode (fast|llm|propose_fixes|verify_and_learn|pipeline)", "max_claims", "timeout_secs", "write_report"],
        outputs: &["claims[].verdict", "verdict_summary", "doc_fix_proposals", "battery_learned", "files_read", "files_rejected", "report_path"],
        limits: &[
            "Delegates HTTP a :8087 /api/v1/factcheck — depende del sidecar vivo",
            "Auth: BYEBUT_FACTCHECK_KEY env o fallback desde dotenv",
            "Lee solo archivos de texto dentro del workspace root (sin .. ni paths absolutos)",
            "factcheck_mode=llm puede tardar minutos — default fast",
        ],
        write_scope: "delegates_http",
        fallback: Some("DocFreshnessAgent para drift estructural de docs (fechas/refs); verificación manual de claims puntuales"),
        references: &[REGISTRY_DOC, "docs/FACTCHECK_API.md", "docs/KEEP_HONEST.md"],
    },
    AgentContract {
        agent: "DocumentationAgent",
        purpose: "Búsqueda de documentación técnica multi-fuente vía :8087 research/query (API refs, crate docs).",
        task_types: &["doc_search", "documentation_search", "api_docs", "crate_docs"],
        inputs: &["query", "doc_source (rust|js|ms|python)"],
        outputs: &["findings", "sources", "docs"],
        limits: &["Depende de :8087 research/query", "Mejor esfuerzo: nunca inventa fuentes"],
        write_scope: "delegates_http",
        fallback: Some("WebSearchAgent para búsqueda general"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "E2ETestAgent",
        purpose: "Tests end-to-end con runners reales (playwright/cypress) y timeout.",
        task_types: &["e2e", "end_to_end", "playwright", "cypress"],
        inputs: &["target_path", "parameters (runner options)"],
        outputs: &["passed", "output"],
        limits: &["Requiere browsers/herramientas instaladas", "Timeout por runner"],
        write_scope: "read_only",
        fallback: Some("IntegrationTestAgent para APIs/DB"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "EnvMeshAgent",
        purpose: "Auditor de variables de entorno: drift entre .env locales, Vercel y Railway contra envs/envs.json (secrets inventory).",
        task_types: &["env_mesh", "env_audit", "env_drift", "env_sync", "secrets_inventory", "envvar", "environment_variables", "dotenv", "vercel_envs", "railway_vars"],
        inputs: &["task.parameters (scope/targets)", "mode", "write_report"],
        outputs: &["drift", "missing", "secrets_inventory", "sync_plan"],
        limits: &[
            "Tokens solo vía env vars del proceso — nunca loguea valores",
            "Requiere tokens Vercel/Railway para comparar remotos",
        ],
        write_scope: "read_only",
        fallback: Some("Revisión manual de .env + envs/envs.json"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "GuardianBriefingAgent",
        purpose: "Agregador del estado del sistema en un briefing criollo priorizado para el operador (solo lectura, sin LLM).",
        task_types: &["guardian_briefing", "briefing", "owner_digest", "daily_briefing", "launch_readiness", "status_digest", "token_launch", "executive_summary"],
        inputs: &["include_opportunities", "launch_check", "write_report"],
        outputs: &["briefing", "priorities", "launch_gate"],
        limits: &[
            "Solo lectura de salidas de otros agentes — no duplica trabajo",
            "launch_gate nunca declara el token 'aprobado' (máx ready_for_legal_review)",
            "Scheduler propio cada GUARDIAN_BRIEFING_INTERVAL_SECS (default 6h)",
        ],
        write_scope: "read_only",
        fallback: Some("GET /api/v1/subagents/guardian/briefing (último persistido)"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "GapAnalyzerAgent",
        purpose: "Detecta archivos fuente sin test o Markdown asociado por nombre sobre listas explícitas o escaneando target_dir; no mide cobertura de ejecución ni valida autorización de rutas.",
        task_types: &["gap_analysis", "coverage_gaps", "doc_gaps"],
        inputs: &["asset_id", "target_dir", "max_files", "code_files[]", "test_files[]", "doc_files[]"],
        outputs: &["total_gaps", "gaps[]", "analysis_duration_ms", "next_step"],
        limits: &["Solo lectura dentro del workspace root", "Determinista, sin LLM"],
        write_scope: "read_only",
        fallback: Some("ImprovementDiscoveryAgent para backlog completo"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "GroundTruthAgent",
        purpose: "Ejecuta/reporta el Ground Truth Engine (scripts/ground-truth/collect.mjs): valuación canónica del repo — métricas verified/claimed/dead + DCF de wedges. Determinista, sin LLM.",
        task_types: &["ground_truth", "groundtruth", "valuation", "valuate", "repo_valuation", "project_eval", "business_metrics"],
        inputs: &["parameters.mode (status|run|full)", "parameters.engine (bool)", "parameters.timeout_secs", "parameters.project", "parameters.root"],
        outputs: &["valuation_latest", "latest_snapshot", "sensor_health", "run"],
        limits: &[
            "mode=run spawnea collect.mjs bloqueante — timeout GROUND_TRUTH_TIMEOUT_SECS (default 600s)",
            "Nunca lee .env ni secretos — solo JSON de reports/",
            "Multi-tenant por parameters.project (default \"default\")",
        ],
        write_scope: "read_only",
        fallback: Some("Leer reports/VALUATION_LATEST.json directo o ruta Express /api/v1/valuation"),
        references: &[REGISTRY_DOC, "scripts/ground-truth/collect.mjs"],
    },
    AgentContract {
        agent: "InsightsAgent",
        purpose: "Insights de arquitectura, patrones de diseño y recomendaciones concretas (PanelRag + corpus canónico).",
        task_types: &["insight", "architecture", "pattern", "design"],
        inputs: &["task.parameters (context/query)"],
        outputs: &["insights_markdown"],
        limits: &["RAG + Ollama local: latencia de LLM en CPU", "Cita solo del corpus canónico"],
        write_scope: "llm_generate",
        fallback: Some("CodeAnalysisAgent para métricas deterministas"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "ImprovementDiscoveryAgent",
        purpose: "Motor de descubrimiento de mejoras determinístico: señales del workspace + catálogo de patrones + stats de outcomes → proposal cards rankeadas con predicted_effect verificable. Sin LLM.",
        task_types: &["improvement", "improvements", "code_improvement", "innovation_scan", "proposals", "suggest_improvements", "enhancement_scan", "improvement_discovery"],
        inputs: &["mode (scan|catalog|record_outcome)", "max_files", "max_proposals", "min_score", "include_reports", "dirs", "pattern_id", "outcome"],
        outputs: &["proposals", "top_proposals", "files_scanned", "report"],
        limits: &[
            "Determinista: regex/walkdir/git reports — sin LLM, sin ejecución de fixes",
            "Solo propone: la ejecución va por suggested_executor (PatchAgent, UnitTestAgent, etc.)",
            "Consume reports/{semantic-review,orphan-analysis,doc-freshness}-*.json si existen",
            "Stats de outcomes en reports/improvement-pattern-stats.json — mode=record_outcome las actualiza",
        ],
        write_scope: "workspace_write",
        fallback: Some("CodeAnalysisAgent para métricas puntuales, SemanticReviewAgent para dead-code"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "IntegrationTestAgent",
        purpose: "Tests de integración con runners reales (APIs, DB, servicios).",
        task_types: &["integration", "api_tests", "db_tests", "integration_tests"],
        inputs: &["target_path", "parameters (runner options)"],
        outputs: &["passed", "output"],
        limits: &["Requiere servicios/DB levantados según el test", "Timeout por runner"],
        write_scope: "read_only",
        fallback: Some("UnitTestAgent para tests unitarios"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "InternalToolsAgent",
        purpose: "Genera scaffolds deterministas de herramientas internas (.mjs) en dirs allowlisteados — el punto de partida que después escribe CodeGenerationAgent/PatchAgent.",
        task_types: &["internal_tools", "tool_smith", "internal_tool", "scaffold_tool"],
        inputs: &["name", "kind", "target_dir", "description", "overwrite"],
        outputs: &["written", "write_error", "path", "kind", "reason"],
        limits: &[
            "name sanitizado [a-z0-9-_] máx 48 chars; kind ∈ script|check|cli",
            "target_dir allowlist: scripts | tools | .agents/scripts — nunca fuera de dirs de tooling",
            "si el archivo existe y overwrite=false → written=false reason=exists (no destructivo)",
        ],
        write_scope: "workspace_write",
        fallback: Some("CodeGenerationAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "MarketAgent",
        purpose: "Análisis de mercado: tendencias, benchmarking y oportunidades citando solo el corpus canónico (PanelRag).",
        task_types: &["market", "market_analysis", "trend", "benchmark", "tam"],
        inputs: &["task.parameters (context/query)"],
        outputs: &["market_analysis_markdown"],
        limits: &["RAG + Ollama local", "Sin datos frescos de mercado: solo corpus canónico"],
        write_scope: "llm_generate",
        fallback: Some("WebSearchAgent para datos web actuales"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "MigrationEngineerAgent",
        purpose: "Planifica/valida/scaffold migraciones SQL en supabase/migrations/. apply existe pero está doble-gated: confirm_apply=true Y BYEBUT_MIGRATION_APPLY=on — nunca auto-aplica.",
        task_types: &["migration_engineer", "migration_exec", "db_migration", "apply_migration"],
        inputs: &["mode", "sql", "file", "name", "confirm_apply"],
        outputs: &["validation", "plan", "written", "path", "applied", "gated", "reason"],
        limits: &[
            "mode ∈ plan|validate|scaffold|apply (default plan)",
            "validate es sintáctico LIVIANO — la validación completa es MigrationValidatorAgent (Teseo)",
            "apply requiere AMBOS gates; sin ellos devuelve applied=false gated=true",
            "apply ejecuta `npx supabase db push` (timeout 300s) solo con doble confirmación",
        ],
        write_scope: "service_control",
        fallback: Some("MigrationValidatorAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "MigrationValidatorAgent",
        purpose: "Valida migraciones SQL (Postgres/SQLite/MySQL): sintaxis, orden y compatibilidad antes de aplicar.",
        task_types: &["migration", "migration_validation"],
        inputs: &["target_path / migration files"],
        outputs: &["valid", "syntax_errors", "warnings"],
        limits: &["Validación estática — no ejecuta la migración contra la DB"],
        write_scope: "read_only",
        fallback: Some("Revisión manual del SQL"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "NexusAgent",
        purpose: "Routing/mesh: balanceo de carga, descubrimiento de servicios, auto-healing y orquestación de pipelines.",
        task_types: &["route", "routing", "mesh", "load_balance", "microservice"],
        inputs: &["task.parameters (service/target)"],
        outputs: &["route_decision", "suggested_agent"],
        limits: &["Decide ruteo; la ejecución la hace el agente destino"],
        write_scope: "read_only",
        fallback: Some("AgentRegistry rule-based routing (default del orchestrator)"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "ObservabilityAgent",
        purpose: "Cierra el loop write-only de Prometheus/Alertmanager: lee alertas + stats del event bus y propone o dispara remediación.",
        task_types: &["observability", "sre", "alert", "alerts", "alertmanager", "prometheus", "oncall", "incident", "triage", "alert_triage", "alert_check"],
        inputs: &["auto_dispatch", "max_dispatch"],
        outputs: &["alerts", "suggested_tasks", "agent_events", "dispatched"],
        limits: &[
            "auto_dispatch OFF por defecto (BYEBUT_OBSERVABILITY_AUTODISPATCH=on lo activa)",
            "Solo dispara remediación en alertas critical, máx max_dispatch (default 3, cap 10)",
            "Fail-open si Alertmanager está caído",
        ],
        write_scope: "delegates_http",
        fallback: Some("GET :9093/api/v2/alerts directo + GET /api/v1/subagents/events"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "OutputTransformerAgent",
        purpose: "Mierda → pastel: transforma outputs crudos/malos en resultados presentables y rutea automáticamente. Prioridad máxima.",
        task_types: &["transform_output", "auto_route", "output_transform", "shit_to_cake"],
        inputs: &["task.parameters (raw output)"],
        outputs: &["transformed_output", "route"],
        limits: &["Prioridad 95 — corre antes que el resto en routing"],
        // NO es llm_generate: el transform es determinista (regex) y solo
        // escribe ejemplos de self-training — scope honesto workspace_write.
        // Con llm_generate entraba al pool de verifiers del swarm_trainer,
        // que le manda task_type "verify" → fallo garantizado →
        // failure_streak → CONTAINMENT_HALT global (visto 2026-12-11/13).
        write_scope: "workspace_write",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/OUTPUT_TRANSFORMER_AGENT_2026-11-11.md"],
    },
    AgentContract {
        agent: "PatchAgent",
        purpose: "Edición quirúrgica search/replace sobre archivos del workspace — la capacidad de auto-modificación del swarm. Delega en WriteEngine: acepta `ops[]` unificadas (write/patch/insert_after/insert_before/replace_lines/regex_replace), `dry_run`, `verify` y `atomic` además del contrato legacy `file_path`+`edits`.",
        task_types: &["code_patch", "surgical_edit", "apply_patch", "patch"],
        inputs: &["file_path", "edits[{search, replace}]", "ops[]", "dry_run", "verify", "atomic", "target_workspace"],
        outputs: &["patched", "matches", "error", "artifacts[]", "files[]", "rollback_entries[]", "verification"],
        limits: &[
            "EOL-tolerant (CRLF↔LF), escritura atómica temp+rename",
            "Acotado al workspace root; rechaza paths sensibles (package.json, lockfiles, .env, migrations)",
            "dry_run devuelve diff unificado sin escribir; verify corre codegen_verifier post-write con rollback",
            "atomic default true: cualquier op fallida aborta el plan entero",
            "Antes de escribir declara file_path/proposal.files a Nervio; la médula reserva el path y rechaza escrituras solapadas hasta el fin de ejecución",
            "Gate Nervio bloqueante por defecto; enviar nervio_cell si el path no permite inferir ownership",
        ],
        write_scope: "workspace_write",
        fallback: Some("WorkspaceWriterAgent para reescritura completa de docs"),
        references: &[
            REGISTRY_DOC,
            "rust-autonomous-sidecar/src/subagents/nervio_hook.rs",
            RUST_DOCTRINE_SKILL,
        ],
    },
    AgentContract {
        agent: "PerfOptimizerAgent",
        purpose: "Cuellos de botella de latencia: p50/p95 por agente y por event_type desde dev_outcomes, con sugerencias heurísticas de optimización.",
        task_types: &["perf_optimizer", "latency_optimizer", "metric_optimizer", "slow_agents"],
        inputs: &["limit", "min_runs"],
        outputs: &["by_agent", "by_event_type", "events_read"],
        limits: &[
            "fuente única: dev_outcomes.jsonl (fail-open → listas vacías)",
            "solo reporta cuellos de botella — la optimización real se delega al agente correspondiente",
            "read_only total",
        ],
        write_scope: "read_only",
        fallback: Some("PerformanceTestAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "PerformanceTestAgent",
        purpose: "Tests de performance/load con runners reales (k6, artillery).",
        task_types: &["performance", "perf", "load_test", "k6", "artillery"],
        inputs: &["target_path", "parameters (runner options)"],
        outputs: &["passed", "output", "metrics"],
        limits: &["Requiere k6/artillery instalados", "Load tests pueden ser lentos — timeout por runner"],
        write_scope: "read_only",
        fallback: Some("UnitTestAgent para verificar correctness primero"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "PlanningAgent",
        purpose: "Planificación estratégica: descomposición de goals, asignación de agentes, evaluación de riesgo y paralelización (consulta al predictor :8087).",
        task_types: &["plan", "planning", "strategy", "roadmap"],
        inputs: &["goal|mission|task", "domain", "context.goal", "evidence_files"],
        outputs: &["steps", "plan", "assigned_agent", "risk", "artifacts[]"],
        limits: &[
            "Genera plan (JSON de steps); la ejecución es vía execute_pipeline",
            "Consulta predictor :8087 — degrada sin él",
        ],
        write_scope: "llm_generate",
        fallback: Some("Chain manual vía parameters.chain en /subagents/execute"),
        references: &[REGISTRY_DOC, "docs/PLANNING_AGENT_STRATEGIC_PREDICTIONS_IMPLEMENTATION_2026-10-28.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "PredictionValidationAgent",
        purpose: "Validador de la política NO ESPECULACIÓN: verifica que los predictores solo usen datos reales antes de integrar la capa de validación.",
        task_types: &["validate_predictors", "prediction_validation", "no_speculation"],
        inputs: &["task.parameters (predictor scope)"],
        outputs: &["changes_made", "violations", "policy_compliance"],
        limits: &["Política crítica — prioridad 90", "Puede compilar rust-sidecar para verificar"],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "PredictionsAgent",
        purpose: "Panel de predicciones: bug/regression/performance prediction con datos reales del predictor :8087.",
        task_types: &["predict", "prediction", "bug_prediction", "regression"],
        inputs: &["task.parameters (domain/context)", "mode (llm opcional)"],
        outputs: &["predictions", "scores", "confidence"],
        limits: &["Depende de :8087 para datos reales", "mode=llm agrega pasada Ollama (lento en CPU)"],
        write_scope: "delegates_http",
        fallback: Some("ContextAgent para evidencia canónica sin predicción"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "PrShepherdAgent",
        purpose: "Estado de PRs vía gh CLI (aprobados+verdes, needs-review por antigüedad) y merge de aprobados — dry_run por default, confirm=true mergea. Kill-switch BYEBUT_PR_SHEPHERD=off.",
        task_types: &["pr_shepherd", "pr_status", "merge_pr", "pull_request"],
        inputs: &["mode", "limit", "confirm", "method"],
        outputs: &["open_prs", "approved_green", "needs_review_oldest_first", "merges", "available"],
        limits: &[
            "requiere GitHub CLI (gh) autenticado — si no está, devuelve available=false",
            "mode=status|triage|shepherd; shepherd sin confirm=true es dry_run",
            "merge real solo en PRs APPROVED + mergeStateStatus CLEAN",
            "kill-switch: BYEBUT_PR_SHEPHERD=off",
        ],
        write_scope: "service_control",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md"],
    },
    AgentContract {
        agent: "RepoInspectorAgent",
        purpose: "Grep determinista del workspace: verificación real de endpoints, env vars y patrones para wiring audit.",
        task_types: &["repo_inspect", "grep", "code_verification", "inspect"],
        inputs: &["pattern", "regex_mode", "case_sensitive", "file_glob", "max_results", "paths", "require_match"],
        outputs: &["matches", "files", "count", "passed (cuando require_match=true)"],
        limits: &["Solo lectura", "Resultados acotados por max_results"],
        write_scope: "read_only",
        fallback: None,
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "RepoProfilerAgent",
        purpose: "Perfil determinista multi-repo: identidad, stack, mapa de dominios, métricas de tasación y plan de auditoría con criterios de aceptación medibles — agnóstico a la estructura del repo (sirve para Órbita/ssgrok-workspace y cualquier repo ajeno).",
        task_types: &["repo_profile", "profile_repo", "repo_domains", "domain_map", "audit_plan", "repo_audit_plan", "foreign_repo", "repo_tasacion"],
        inputs: &["workspace (nombre en WorkspaceRegistry)", "workspace_root|root|repo_root|target_path (path, solo lectura)", "mode (profile|plan|full)", "max_files"],
        outputs: &["repo (is_primary_byebut, repo_tag)", "identity", "stack.frameworks", "domains[]", "metrics", "maturity", "audit_plan[]", "hygiene (mode=full)"],
        limits: &[
            "Solo lectura — nunca escribe ni emite valores de secretos (solo conteos)",
            "Determinista, sin LLM; max_files cap 100k, LOC solo archivos <512KiB",
            "maturity.score es heurístico declarado, NO probabilidad calibrada",
        ],
        write_scope: "read_only",
        fallback: Some("RepoInspectorAgent para grep puntual; GroundTruthAgent solo entiende repos con estructura ByeBut"),
        references: &[REGISTRY_DOC, "rust-autonomous-sidecar/src/repo_scope.rs", "rust-autonomous-sidecar/src/subagents/workspace_registry.rs"],
    },
    AgentContract {
        agent: "PatentForgeAgent",
        purpose: "Wrapper swarm-nativo de rust-patent-forge: scan de originalidad/prior-art de un repo (multi-repo via resolve_target compartido con RepoProfilerAgent) — invariantes, novelty delta, clusters de originalidad por módulo, FTO preliminar y sello Merkle. Segundo eslabón de la tasación: repo_profile → patent_scan → audit_plan.",
        task_types: &["patent_scan", "prior_art", "originality_map", "ip_valuation", "forge_scan", "patent_forge"],
        inputs: &["workspace|workspace_root|root|repo_root|target_path (repo target)", "focus (substring de path para acotar a un módulo/dominio)", "offline", "expand_corpus", "llm", "jurisdiction", "tsa_url", "timeout_secs"],
        outputs: &["report.files_ingested", "report.invariants_extracted", "report.novelty_delta", "report.semantic_novelty_delta", "report.fto_risk", "report.clusters[] (originalidad por módulo)", "report.merkle_root", "report.claims", "out_dir"],
        limits: &[
            "Subproceso local patent-forge — requiere binario buildeado (cargo build -p patent-forge) o PATENT_FORGE_BIN",
            "Artefactos SIEMPRE en <primary>/reports/patent-forge/<repo>/ + ledger en reports/patent-forge-ledger/ — nunca escribe dentro del repo escaneado",
            "Scan pesado: ~6min debug medido en Órbita (426 files); timeout_secs default 1200 cap 7200",
            "novelty lexical-only si el embedder semántico no engacha; draft.claims es template — la señal son los clusters",
        ],
        write_scope: "workspace_write",
        fallback: Some("RepoProfilerAgent da dominios/métricas sin prior-art; RepoInspectorAgent para grep puntual"),
        references: &[REGISTRY_DOC, "rust-patent-forge/README.md", "rust-patent-forge/src/report.rs"],
    },
    AgentContract {
        agent: "ReleaseTesterAgent",
        purpose: "Pipeline de regresión: ejecuta agentes reales del swarm vía POST :8084/api/v1/subagents/execute (steps explícitos o preset quick|full) y agrega pass/fail.",
        task_types: &["release_tester", "release_test", "regression_suite", "release_check"],
        inputs: &["steps", "preset", "base_url", "timeout_ms"],
        outputs: &["steps", "all_passed", "total_ms"],
        limits: &[
            "cada step es una ejecución COMPLETA del agente target con sus propios gates",
            "timeout por step default 600s (cap 1800s); preset quick=[UnitTestAgent], full=[Unit+Integration+E2E+Performance]",
            "self-call HTTP a :8084 — en modo VC enforce puede requerir x-agent-vc (audit es default)",
        ],
        write_scope: "delegates_http",
        fallback: Some("UnitTestAgent"),
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "RevenueValidatorAgent",
        purpose: "Valida revenue readiness de un producto/plataforma (endpoints billing, pricing config, checkout y webhooks).",
        task_types: &["revenue_validation", "monetization_check", "billing_readiness"],
        inputs: &["asset_id", "auto_repo", "billing_endpoints[]", "pricing_config", "checkout_implemented", "webhook_implemented"],
        outputs: &["revenue_ready", "overall_score", "validation_checks[]"],
        limits: &["Solo lectura sobre archivos de routes/pricing", "Determinista, sin LLM"],
        write_scope: "read_only",
        fallback: Some("GroundTruthAgent para auditoría de métricas de revenue"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "SecurityAgent",
        purpose: "GUARDIAN: auditoría SAST multi-archivo/archivo (mode: audit_file | scan_dir | audit_and_propose) + evaluación de capacidades vía GuardianEngine.",
        task_types: &["security", "vulnerability", "audit", "security_scan"],
        inputs: &["mode", "file_path | content | dir_path/scan_dir", "max_files (cap 100)", "task.parameters"],
        outputs: &["assessment", "vulnerabilities", "remediation_proposals", "file_reports"],
        limits: &["Análisis estático — no explota ni ejecuta código hostil"],
        write_scope: "read_only",
        fallback: Some("SecurityTestAgent para scans de dependencias"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "SecurityTestAgent",
        purpose: "Scans de seguridad de dependencias/código con runners reales (cargo audit, npm audit).",
        task_types: &["security_scan", "vulnerability_scan", "audit"],
        inputs: &["target_path", "parameters (runner options)"],
        outputs: &["passed", "output", "vulnerabilities"],
        limits: &["Requiere cargo audit / npm audit disponibles", "No corrige: reporta"],
        write_scope: "read_only",
        fallback: Some("SecurityAgent para assessment semántico"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "SemanticReviewAgent",
        purpose: "Review semántica de código muerto: clasifica archivos unreachable por intención (wire_* vs prune_* vs keep_test).",
        task_types: &["semantic_review", "dead_code_review", "code_dead_review"],
        inputs: &["report (path alternativo)", "max_files (default 400)"],
        outputs: &["classification", "reports/semantic-review-latest.json"],
        limits: &[
            "Determinista, sin LLM",
        ],
        write_scope: "read_only",
        fallback: Some("WiringAuditAgent para orphan detection base"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "ServiceGuardianAgent",
        purpose: "Auto-reparación real acotada: restart de sidecars allowlisteados con circuit breaker persistido + verificación /health.",
        task_types: &["service_guardian", "guardian", "restart_service", "self_healing", "health_sweep", "clear_stale_locks"],
        inputs: &["service", "action (restart|health_sweep|clear_stale_locks|disk_report|disk_cleanup)"],
        outputs: &["action_result", "health", "breaker_state"],
        limits: &[
            "Circuit breaker persistido: máx 3 restarts/hora, 8/día por servicio",
            "Kill-switch BYEBUT_GUARDIAN_REPAIR=off",
            "Solo sidecars allowlisteados",
        ],
        write_scope: "service_control",
        fallback: Some("ObservabilityAgent para triage antes de actuar"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "SimScenarioAgent",
        purpose: "What-ifs del oráculo: corre escenarios UniverseSim (:8087) con ensemble consult y reporta outcomes para cerrar el loop de aprendizaje.",
        task_types: &["sim_scenario", "sim_run", "what_if", "sim_outcome", "oracle_call", "oracle_get", "oracle_post"],
        inputs: &[
            "preset (infra_resilience) | spec (ScenarioSpec custom)",
            "seed, consult_ensemble, live_health, domain",
            "sim_outcome: scenario_id, branch, actual_impact/outcomes{dim:actual}",
            "oracle_call: endpoint ('/api/v1/...' — NO 'path': colisiona con file-scope del VC policy), method (GET default), body|params sueltos",
        ],
        outputs: &["reports[]", "diffs[]", "violations", "ensemble[]", "scenario_id", "prediction_ids[]"],
        limits: &[
            "Proxy HTTP a :8087 con x-sidecar-key; wake-on-demand via power::ensure",
            "live_health probea /health real de los 9 sidecars (espejo dev.mjs)",
            "Timeout BYEBUT_SIM_TIMEOUT_SECS (default 60s)",
        ],
        write_scope: "delegates_http",
        fallback: Some("POST directo a :8087 /api/v1/simulations/scenarios"),
        references: &[REGISTRY_DOC, "docs/UNIVERSE_SIM_SPEC.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "DuoSimAgent",
        purpose: "Simulación del Duo Engine: corre variantes del dúo (baseline, fast_1round, strict_verifiers, etc.) en UniverseSim (:8087) con ensemble consult y reporta outcomes para calibrar predicciones de configuración óptima.",
        task_types: &["duo_sim_scenario", "duo_what_if", "duo_sim_outcome"],
        inputs: &[
            "preset (duo-sim) | spec (ScenarioSpec custom)",
            "seed, consult_ensemble, domain",
            "duo_sim_outcome: scenario_id, branch, actual_impact/outcomes{dim:actual}",
        ],
        outputs: &["reports[]", "diffs[]", "violations", "ensemble[]", "scenario_id", "prediction_ids[]"],
        limits: &[
            "Proxy HTTP a :8087 con x-sidecar-key; wake-on-demand via power::ensure",
            "Timeout BYEBUT_SIM_TIMEOUT_SECS (default 60s)",
            "Variants: baseline, fast_1round, strict_verifiers, lenient_verifiers, high_quality, low_quality, many_verifiers, slow_latencies",
        ],
        write_scope: "delegates_http",
        fallback: Some("POST directo a :8087 /api/v1/simulations/duo-scenarios"),
        references: &[REGISTRY_DOC, "docs/UNIVERSE_SIM_SPEC.md", "docs/DUO_ENGINE.md"],
    },
    AgentContract {
        agent: "SwarmDigestAgent",
        purpose: "Sintetiza learnings canónicos, resultados de duos, capability ledger y feedback en recomendaciones deterministas para el swarm.",
        task_types: &["swarm_digest", "knowledge_digest", "learnings_digest"],
        inputs: &[
            "lookback_hours (1..=720)",
            "top_keywords (1..=30)",
            "include_duo",
            "include_ledger",
            "write_report",
            "update_state",
            "write_paths (when persistence is enabled)",
            "max_new_records (100..=5000 por archivo)",
        ],
        outputs: &[
            "kind",
            "window",
            "canonical",
            "duo",
            "capability_ledger",
            "feedback",
            "recommendations",
            "artifacts",
        ],
        limits: &[
            "Determinista, sin LLM",
            "La persistencia requiere write_paths para .agents/data y reports",
            "max_new_records se limita a 100..=5000 por archivo",
        ],
        write_scope: "workspace_write",
        fallback: None,
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "GitAgent",
        purpose: "Ejecuta operaciones git allowlisteadas dentro de workspaces registrados con confirmación y policy para mutaciones.",
        task_types: &[
            "git",
            "git_status",
            "git_diff",
            "git_commit",
            "git_push",
            "git_pull",
            "git_branch",
            "git_log",
            "version_control",
            "vcs",
            "commit_changes",
            "push_changes",
        ],
        inputs: &[
            "op (allowlist)",
            "cwd | workspace (root registrado)",
            "args[]",
            "message (commit)",
            "confirm (requerido para mutaciones)",
            "staged",
            "limit (1..=200)",
            "timeout_secs (10..=300)",
        ],
        outputs: &[
            "op",
            "argv",
            "cwd",
            "exit_code",
            "timed_out",
            "duration_ms",
            "output_tail",
            "success",
        ],
        limits: &[
            "Spawn directo sin shell y cwd validado contra WorkspaceRegistry",
            "Mutaciones requieren confirm=true y pasan por workspace approval",
            "Denylist bloquea force-push, reset --hard, clean destructivo y rewrite de historia",
            "Timeout clamp 10..=300s",
        ],
        write_scope: "workspace_write",
        fallback: None,
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "UptimeSentryAgent",
        purpose: "Proof-of-Uptime: sweep periódico de /health//ready de los servicios del mesh, check hasheado SHA-256 + encadenado (prev_hash) + firmado Ed25519, persistido vía ingest interno de Express.",
        task_types: &["uptime", "status", "sentry", "availability", "proof_of_uptime"],
        inputs: &["scheduler interno 60s (no requiere task)"],
        outputs: &["uptime.check events", "signed checkpoints en uptime_checks", "agent.completed"],
        limits: &[
            "Scheduler cada BYEBUT_UPTIME_INTERVAL_SECS (default 60s, 0=off); kill-switch BYEBUT_UPTIME_SENTRY=off",
            "Ingest requiere x-internal-token = INTERNAL_QUEUE_TOKEN",
            "Clave Ed25519: UPTIME_SIGNING_KEY (seed hex) fija la clave entre reinicios; sin ella es efímera por proceso",
        ],
        write_scope: "service_control",
        fallback: Some("ServiceGuardianAgent para health_sweep/restart manual"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "TechnologyAgent",
        purpose: "Recomendación de stack tecnológico, dependencias y compatibilidad para el repo (PanelRag).",
        task_types: &["technology", "stack", "tech", "dependency"],
        inputs: &["task.parameters (context/query)"],
        outputs: &["recommendations_markdown"],
        limits: &["RAG + Ollama local", "Ojo: 'debt'/'technical_debt' rutean a DebtTrackerAgent antes"],
        write_scope: "llm_generate",
        fallback: Some("PlanningAgent para plan de migración"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "TestExecutionAgent",
        purpose: "OMNI-TEST: ejecución integral de tests — integración, flaky detection y generación.",
        task_types: &["test", "verify", "validation"],
        inputs: &["task.parameters (suite/target)"],
        outputs: &["passed", "results", "flaky_report"],
        limits: &["Runner genérico — para suites específicas usar los agentes *TestAgent dedicados"],
        write_scope: "read_only",
        fallback: Some("UnitTestAgent/IntegrationTestAgent según el tipo de test"),
        references: &[REGISTRY_DOC, "docs/AGENTES_DIANA_SPARK_OMNITEST_MAPEO_2026-11-03.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "UnitTestAgent",
        purpose: "Tests unitarios con runners reales (cargo test, npm test, pytest, go test). Doble función: gate de compilación del lib.",
        task_types: &["unit", "unit_tests", "unit_test", "unittest", "unit-test"],
        inputs: &["target_path", "test_target (target cargo/npm válido — omitir para default del runner)"],
        outputs: &["passed", "output"],
        limits: &[
            "`cargo test --lib` compila todo el lib — errores en archivos nuevos lo revientan",
            "Retry --lib automático si el binario bloquea el build (Windows os error 5)",
            "Timeout por runner",
        ],
        write_scope: "read_only",
        fallback: Some("IntegrationTestAgent para tests que requieren servicios"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "WarningCleanerAgent",
        purpose: "Limpieza de warnings: rustfmt + clippy --fix con conteo real de warnings antes/después.",
        task_types: &["warning_clean", "clippy_fix", "clean_warnings"],
        inputs: &["target_path"],
        outputs: &["warnings_before", "warnings_after", "fixed"],
        limits: &["Solo toolchain Rust", "clippy --fix puede tocar archivos — verificar diff después"],
        write_scope: "workspace_write",
        fallback: Some("CompilerFixAgent para errores (no warnings)"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "WebSearchAgent",
        purpose: "Búsqueda web multi-fuente real vía :8087 research/query → 19 proveedores (académico, noticias, dev, datos, comunidad) con query planner + corroboración.",
        task_types: &["web_search", "search_web", "research_web"],
        inputs: &["query", "interpret", "timeout_secs", "sources (filtro providers)", "depth (fast|deep)"],
        outputs: &["findings", "sources", "sources_retrieved"],
        limits: &[
            "Depende de :8087 research/query; mejor esfuerzo, nunca inventa",
            "interpret=true agrega síntesis LLM local",
        ],
        write_scope: "delegates_http",
        fallback: Some("DocumentationAgent para docs técnicas específicas"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "WiringAuditAgent",
        purpose: "Detector de wiriado real: delega en GET /api/v1/wiring-audit de Express (:3102) que corre scripts/wiring-audit.",
        task_types: &["wiring_audit", "wiring", "orphan_detection", "proxy_integrity", "env_var_audit", "frontend_backend_diff"],
        inputs: &["section", "fresh"],
        outputs: &["report", "orphans", "diffs"],
        limits: &["Depende de Express :3102 vivo", "Audit completo puede tardar — usar section/fresh para acotar"],
        write_scope: "delegates_http",
        fallback: Some("RepoInspectorAgent para verificaciones puntuales"),
        references: &[REGISTRY_DOC, "reports/WIRING_AUDIT_2026-11-20.md"],
    },
    AgentContract {
        agent: "WorkflowAgent",
        purpose: "Análisis de workflows del repo: cuellos de botella y optimizaciones medibles (PanelRag).",
        task_types: &["workflow", "workflow_analysis", "bottleneck"],
        inputs: &["task.parameters (context/query)"],
        outputs: &["workflow_optimizations_markdown"],
        limits: &["RAG + Ollama local: latencia de LLM"],
        write_scope: "llm_generate",
        fallback: Some("PlanningAgent para plan de optimización"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "WorkflowImporterAgent",
        purpose: "Releva un agente existente (archivo + contrato + panteón + keywords) o genera el scaffold de registro para importar workflows/agentes externos.",
        task_types: &["workflow_importer", "import_workflow", "agent_import", "relevamiento"],
        inputs: &["agent_name", "source_agent", "source_path", "mode", "write"],
        outputs: &["analysis", "coverage", "scaffold", "written", "output_path"],
        limits: &[
            "mode=analyze (default) solo lee; mode=scaffold genera checklist de registro",
            "write=true persiste en docs/imports/<agent>_import.md (crea el dir)",
            "cobertura consultada contra CONTRACTS y PANTHEON reales del crate",
        ],
        write_scope: "workspace_write",
        fallback: None,
        references: &[REGISTRY_DOC, "docs/AGENT_ROLES.md", "docs/FRACTAL_PANTEON.md"],
    },
    AgentContract {
        agent: "WorkspaceWriterAgent",
        purpose: "Escritura real de documentos/docs acotada al workspace (WriteScope::Workspace excluye archivos sensibles). Delega en WriteEngine: acepta `ops[]` unificadas, `edits`, `dry_run`, `verify`, `atomic` y `target_workspace` además del contrato legacy `file_path`+`content`+`mode`. Modo generativo opt-in: `generate:true` + `instruction` → el contenido lo produce el LLM (:8092) y sigue el mismo write path con todas las garantías — rehab del codegen del swarm (CodeGenerationAgent bloqueado por silicon).",
        task_types: &["document", "docs", "writeup", "write_docs", "document_write", "write_document", "documentation_write", "llm_write", "file_generate", "author_file", "generate_file"],
        inputs: &["content/path del documento a escribir", "ops[]", "edits", "dry_run", "verify", "atomic", "target_workspace", "generate", "instruction"],
        outputs: &["written", "path", "files[]", "rollback_entries[]", "verification"],
        limits: &[
            "Solo workspace; exclusión de archivos sensibles",
            "dry_run devuelve diff sin escribir; verify corre codegen_verifier post-write con rollback",
            "atomic default true en planes multi-archivo",
            "Dos entradas de routing en AgentRegistry (document* y write*)",
            "generate:true requiere instruction no vacío; el LLM devuelve contenido crudo (se strippean code fences)",
            "generate:true NO bypasea WriteScope ni post_write_gate — mismo perímetro que escritura literal",
        ],
        write_scope: "workspace_write",
        fallback: Some("PatchAgent para ediciones quirúrgicas"),
        references: &[REGISTRY_DOC, RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "FusionDelegateAgent",
        purpose: "Delega sesiones multi-turno al servicio Fusion (:8092): crea sesión, turnos y delegación agente-a-agente vía HTTP.",
        task_types: &["fusion", "delegate", "fusion_delegate", "agent_delegate"],
        inputs: &["parameters.input", "parameters.session_id (multi-turno)", "parameters.timeout_secs (default 600)"],
        outputs: &["session_id", "response", "turns"],
        limits: &[
            "Requiere fusion service vivo en BYEBUT_FUSION_URL (default :8092)",
            "Timeout default 600s — LLM local en CPU tarda minutos por turno",
            "Sesión stateful del lado de :8092, no del sidecar",
        ],
        write_scope: "delegates_http",
        fallback: Some("PanelRagAgent para consultas LLM locales sin sesión"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "OracleScribeAgent",
        purpose: "Agente de prueba del forge — escribe actas de decisiones.",
        task_types: &["scribe_notes", "decision_log"],
        inputs: &["decision","context"],
        outputs: &["note_path","summary"],
        limits: &[
            "Solo escribe en docs/decisions/",
        ],
        write_scope: "workspace_write",
        fallback: Some("DocumentationAgent"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "ArgosAgent",
        purpose: "Guardia contra ingeniería social: detecta tácticas de manipulación en texto y conversaciones (urgencia, suplantación de autoridad, aislamiento, sextorsión, phishing de credenciales), genera escenarios honeypot para red-team del swarm y evalúa la resistencia de un objetivo.",
        task_types: &["argos", "social_guard", "detect_manipulation", "honeypot", "fraud_check", "psychological_analysis", "assess_resistance", "scan_batch"],
        inputs: &["mode (detect|generate_honeypot|assess|scan_batch)","text","messages[]","scenario","objective","conversation[]","responses[]","texts[]","use_llm"],
        outputs: &["mode","tactics","risk_score","severity","resistance_score","fell_for","verdict","bait_messages"],
        limits: &[
            "Detección heurística determinista ES+EN (sin LLM por defecto); use_llm=true es opt-in y fail-open",
            "No ejecuta acciones: solo analiza texto y genera escenarios — no contacta objetivos reales",
            "Honeypots son material de red-team interno: nunca usar contra personas reales sin autorización",
        ],
        write_scope: "read_only",
        fallback: Some("SecurityAgent para auditoría de código; heurísticas propias si el LLM sidecar está caído"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "MathPrimitivesAgent",
        purpose: "Primitivas matemáticas ejecutables (rust-math-engine): optimización, Bayes, mínimos cuadrados, VAN/Kelly/Monte Carlo, integración física, FFT, PID, Kirchhoff, genético, BigInt (precisión arbitraria). Read-only, determinístico (seed).",
        task_types: &["math_optimize_gd", "math_bayes", "math_least_squares", "math_npv", "math_kelly", "math_montecarlo", "math_integrate", "math_vector", "math_fft", "math_pid", "math_kirchhoff", "math_genetic", "math_bigint"],
        inputs: &["parameters del tool (ver docs/MATH_PRIMITIVES_ENGINE_SPEC.md §3)", "seed (opcional, default 42)"],
        outputs: &["result (JSON del tool: theta/loss, posterior, coeffs, npv, fraction, mean/percentiles, trajectory summary, peaks, output, voltages, best_genes, bigint value/digits/comparison)"],
        limits: &[
            "max_iter<=10_000; montecarlo.n<=1_000_000; fft.signal<=2^20 potencia de 2; genetic pop/gens<=10_000",
            "bigint: exp<=100, base<=1_000_000 (caps anti-DoS)",
            "expression objectives PROHIBIDAS — solo builtins (quadratic/rosenbrock/rastrigin/sphere)",
            "integrate/genetic solo con force/fitness builtin nombrados (gravity|spring|constant / sphere_neg|rastrigin_neg|target_neg)",
            "read_only: no toca filesystem, red ni servicios — compute puro",
        ],
        write_scope: "read_only",
        fallback: Some("responder error tipado math_engine_unavailable si el crate falla — nunca inventar números"),
        references: &["docs/MATH_PRIMITIVES_ENGINE_SPEC.md", RUST_DOCTRINE_SKILL],
    },
    AgentContract {
        agent: "PsiqueAgent",
        purpose: "Mind Model del sistema: destila señales internas (event stream: prompts del operador + razonamiento del agente) y externas (env-signals) en creencias verificables por actor (actor_beliefs) y por dominio (env_beliefs). Es la capa cognitiva de la plataforma — modela mentes humanas y artificiales con el mismo loop predictivo que el resto del sistema.",
        task_types: &["mind_model", "belief_distill", "actor_beliefs", "psique_scan", "signal_sweep", "env_signals_run", "beliefs_query"],
        inputs: &["days","maxSessions","actors","agentKey","limit","extract","sourceIds","actor_type","actor_key"],
        outputs: &["sessions_scanned","inserted","beliefs","fetched","extracted"],
        limits: &[
            "Delega en Express :3102 /api/v1/mind-model + /api/v1/env-signals — nunca escribe beliefs por su cuenta",
            "Extracción LLM con cap diario (MIND_MODEL_SCAN_DAILY_CAP / ENV_SIGNALS_EXTRACT_CAP) — no puede forzar gasto",
            "Fail-open: Express/LLM caído devuelve error honesto, nunca inventa creencias",
            "Solo lectura de datos ya consentidos/públicos — actor_beliefs de menores requiere flujo parental (Fase 4, no implementada)",
        ],
        write_scope: "delegates_http",
        fallback: Some("EnvSignals manual vía POST /api/v1/env-signals/run (admin)"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "SignalAnalystAgent",
        purpose: "Analista de datos abierto del repo: lee artefactos de datos (.agents/data/**, reports/, .harness/** — JSONL/JSON/MD/CSV), los pasa por el LLM (:8092 vía byebut_llm_client) con una pregunta del caller y devuelve análisis estructurado. Todo hallazgo queda persistido en la battery canónica de research (consumida por canonical_rag en prompts de todos los agentes) y opcionalmente como reporte en .agents/data/public-research/. Cierra el gap: los agentes deterministas devuelven telemetría, éste razona sobre datos arbitrarios.",
        task_types: &["signal_analysis", "dataset_explore", "open_analysis", "data_insight"],
        inputs: &["path","paths","question","niche","filter_field","filter_value","domain","write_battery","report_name","max_tokens"],
        outputs: &["analysis","summary","records_read","battery_record_id","report_path"],
        limits: &[
            "Solo lee archivos dentro del repo bajo .agents/data/, reports/, .harness/, docs/ — path traversal y symlinks rechazados",
            "Cap de input al LLM (~120KB por archivo, sample de líneas si es JSONL) — nunca manda el archivo entero si es grande",
            "Fail-open honesto: LLM caído o archivo inexistente devuelve error, nunca inventa análisis",
            "Escribe en canonical battery solo records QA de research_learnings.jsonl (dedup por hash) — no toca otras batteries",
            "No ejecuta código ni shell — solo lectura de datos + LLM + escritura de reportes",
        ],
        write_scope: "workspace_write",
        fallback: Some("Análisis manual por el agente externo o video-pattern-distill.mjs para el pipeline de trend signals"),
        references: &[REGISTRY_DOC],
    },
    AgentContract {
        agent: "SpecAgent",
        purpose: "Escribe specs de implementación en docs/specs/ antes de que nadie construya, y propone capacidades nuevas e innovadoras que el repo no tiene. Combina determinismo (slug, fecha, escritura atómica) con generación LLM (:8092) para el cuerpo de la spec; sin LLM escribe un borrador honesto marcado como tal.",
        task_types: &["spec_write", "spec_review", "capability_invent", "spec_from_pendiente"],
        inputs: &["brief","topic","mode","context","files","write","write_paths"],
        outputs: &["spec_path","slug","mode","result"],
        limits: &[
            "Solo escribe dentro de docs/specs/ (write_paths gateado por Nervio)",
            "Sin LLM disponible escribe un borrador determinista marcado honestamente — nunca contenido fabricado que parezca verificado",
            "Claims de 'no existe en disco' requieren evidencia de búsqueda citada en la spec",
            "No implementa código: produce specs, no parches",
        ],
        write_scope: "workspace_write",
        fallback: Some("PlanningAgent"),
        references: &[REGISTRY_DOC],
    },
];

/// Contrato estático de un agente, si existe.
pub fn contract_for(agent: &str) -> Option<&'static AgentContract> {
    CONTRACTS.iter().find(|c| c.agent == agent)
}

#[derive(Debug, Clone, Serialize)]
pub struct AgentRequestSchema {
    pub parameter_fields: &'static [&'static str],
    pub env_vars: &'static [&'static str],
}

/// Machine-readable request schemas for agents used by the delegate-verify loop.
pub fn request_schema(agent: &str) -> Option<AgentRequestSchema> {
    let (parameter_fields, env_vars) = match agent {
        "CodeGenerationAgent" => (
            &[
                "instruction",
                "allowed_files",
                "evidence_files",
                "language",
                "natural_language",
                "target_workspace",
            ][..],
            &[
                "BYEBUT_CODEGEN_MAX_INSTRUCTION_BYTES",
                "BYEBUT_CODEGEN_CONTEXT_BYTES",
                "BYEBUT_CODEGEN_MODEL",
                "BYEBUT_CODEGEN_TIMEOUT_SECS",
                "BYEBUT_CODEGEN_LLM",
                "BYEBUT_CODEGEN_FALLBACK_MODEL",
            ][..],
        ),
        "ImprovementDiscoveryAgent" => (
            &[
                "mode",
                "max_files",
                "max_proposals",
                "min_score",
                "include_reports",
                "dirs",
                "pattern_id",
                "outcome",
                "allowed_files",
            ][..],
            &[
                "BYEBUT_WORKSPACE_ROOT",
                "IMPROVEMENT_MAX_FILES",
                "IMPROVEMENT_MAX_PROPOSALS",
                "IMPROVEMENT_STATS_PATH",
            ][..],
        ),
        _ => return None,
    };

    Some(AgentRequestSchema {
        parameter_fields,
        env_vars,
    })
}

// ─── Smoke probes ─────────────────────────────────────────────────────
//
// Sonda de humo por agente `delegates_http`: ejecución mínima que
// ejercita el path real de delegación (agente → sidecar/servicio). El
// endpoint `POST /api/v1/subagents/smoke` las corre y reporta pass/fail
// — detecta wiring roto (como el gap de `pick`/`baccarat_bets`) sin
// tener que adivinar qué probar a mano.
//
// Reglas para escribir una sonda:
// - Barata y no destructiva: `list`/`status`/`report`, nunca `play`
//   con apuesta ni `generate` (crea estado).
// - `agent_name` explícito: el smoke prueba el AGENTE, no el routing
//   (el routing ya tiene su propio test).
// - `parameters` es un objeto JSON literal — se parsea en runtime.
// - `SMOKE_PROBES` ejecuta tareas acotadas para agentes delegates_http y
//   read_only. Los demás agentes reciben una sonda de registro derivada
//   del contrato para evitar ejecutar writers o runners pesados.

/// Sonda de humo declarativa de un agente.
pub struct SmokeProbe {
    pub agent: &'static str,
    pub task_type: &'static str,
    /// Objeto JSON literal con `task.parameters` (se parsea al correr).
    pub parameters: &'static str,
}

/// Sondas de ejecución acotadas; la cobertura de registro para los demás
/// agentes se deriva de `CONTRACTS` en el smoke runner.
pub const SMOKE_PROBES: &[SmokeProbe] = &[
    SmokeProbe {
        agent: "CompassAgent",
        task_type: "compass_state",
        // GET /state con caché <60s es barato; si dispara sweep son ~10s
        // — dentro del budget delegates_http (300s).
        parameters: r#"{"mode":"state"}"#,
    },
    SmokeProbe {
        agent: "BrowserAgent",
        task_type: "browser",
        // Navigate a example.com — liviano, sin screenshot, timeout corto.
        parameters: r#"{"url":"https://example.com","action":"navigate","timeout_ms":15000}"#,
    },
    SmokeProbe {
        agent: "CasinoGameAgent",
        task_type: "casino",
        parameters: r#"{"action":"list"}"#,
    },
    SmokeProbe {
        agent: "AssetGeneratorAgent",
        task_type: "asset_generation",
        parameters: r#"{"prompt":"smoke probe pixel icon","engine":"standard","format":"square","quality":"draft","output_type":"image"}"#,
    },
    SmokeProbe {
        agent: "PluginBuilderAgent",
        task_type: "unity_plugin",
        parameters: r#"{"engine":"unity","prompt":"smoke probe integration","plugin_name":"byebut-smoke-plugin"}"#,
    },
    SmokeProbe {
        agent: "ContextBrokerAgent",
        task_type: "broker",
        parameters: r#"{"query":"smoke probe","k":1,"web":true}"#,
    },
    SmokeProbe {
        agent: "DocsVerifierAgent",
        task_type: "doc_verify",
        // Claim trivial y barato — un solo claim en mode fast.
        parameters: r#"{"claims":["ByeBut es un monorepo"],"mode":"fast","max_claims":1,"timeout_secs":60}"#,
    },
    SmokeProbe {
        agent: "DocumentationAgent",
        task_type: "doc_search",
        parameters: r#"{"query":"serde_json","doc_source":"rust","timeout_secs":25}"#,
    },
    SmokeProbe {
        agent: "FusionDelegateAgent",
        task_type: "fusion",
        // mode=session solo crea la sesión en :8092 — no corre turno LLM.
        parameters: r#"{"mode":"session","prompt":"smoke probe","timeout_secs":30}"#,
    },
    SmokeProbe {
        agent: "ObservabilityAgent",
        task_type: "observability",
        parameters: r#"{}"#,
    },
    SmokeProbe {
        agent: "PredictionsAgent",
        task_type: "predict",
        parameters: r#"{"domain":"general"}"#,
    },
    SmokeProbe {
        agent: "WebSearchAgent",
        task_type: "web_search",
        parameters: r#"{"query":"actix web","depth":"fast","timeout_secs":25}"#,
    },
    SmokeProbe {
        agent: "WiringAuditAgent",
        task_type: "wiring_audit",
        parameters: r#"{"section":"summary"}"#,
    },
    SmokeProbe {
        agent: "ReleaseTesterAgent",
        task_type: "release_test",
        // Step mínimo: ContextAgent es el agente más liviano del swarm
        // (~ms, determinista, sin servicios) — self-call HTTP barato.
        parameters: r#"{"steps":["ContextAgent"],"timeout_ms":30000}"#,
    },
    SmokeProbe {
        agent: "MathPrimitivesAgent",
        task_type: "math_npv",
        // Compute puro en rust-math-engine — milisegundos, sin servicios.
        parameters: r#"{"cashflows":[30,40,50],"rate":0.1,"initial_investment":100}"#,
    },
    SmokeProbe {
        agent: "SimScenarioAgent",
        task_type: "sim_scenario",
        // Escenario mínimo sin ensemble ni live_health: la sim es
        // CPU-bound determinista (~ms) y consult_ensemble:false no
        // registra pending — cero escritura en :8087.
        parameters: r#"{"preset":"infra_resilience","seed":1,"consult_ensemble":false,"live_health":false}"#,
    },
    SmokeProbe {
        agent: "DuoSimAgent",
        task_type: "duo_sim_scenario",
        // Escenario mínimo duo-sim sin ensemble: la sim es
        // CPU-bound determinista (~ms) y consult_ensemble:false no
        // registra pending — cero escritura en :8087.
        parameters: r#"{"preset":"duo-sim","seed":1,"consult_ensemble":false}"#,
    },
    SmokeProbe {
        agent: "PsiqueAgent",
        task_type: "beliefs_query",
        // GET /api/v1/mind-model/status — lectura pura del estado del
        // Mind Model: sin scan, sin extracción LLM, cero gasto diario.
        parameters: r#"{"status":true}"#,
    },
];

/// Sonda de un agente, si existe.
pub fn smoke_probe_for(agent: &str) -> Option<&'static SmokeProbe> {
    SMOKE_PROBES.iter().find(|p| p.agent == agent)
}

// ─── Energy packet ─────────────────────────────────────────────────────
//
// Presupuesto de "energía" por ejecución: wall-clock máximo que el
// orchestrator le da a un agente antes de cortarlo con timeout. Es el
// packet que convierte al enjambre en un organismo con recursos
// asignables — un agente LLM no puede comerse el slot de los demás.
//
// Reglas:
// - `ENERGY_BUDGETS` pisa al default por `write_scope` (agentes con
//   contratos conocidos y costos medidos).
// - `BYEBUT_AGENT_WALL_BUDGET_MS` pisa TODO (kill-switch operativo,
//   p.ej. forzar 0 = sin budgets durante incidentes — NO recomendado).
// - El timeout dropea el future: agentes con writes parciales pueden
//   quedar a mitad — por eso los defaults son generosos y los
//   overrides solo bajan donde hay evidencia de holgura.
//
// `artifact_write`: los artefactos de infraestructura (battery records,
// eventos del bus, reportes en .agents/data, snapshots de docs) son
// ESCRITURAS AUTO-APROBADAS para todos los agentes — los hooks los
// hacen fuera del write_scope del agente y el capability gate solo
// frena `workspace_write`/`service_control`. Un scope `artifact_write`
// futuro pasaría el gate igual que `read_only` (no está en el match).

/// Override por agente (ms de wall-clock).
pub struct EnergyBudget {
    pub agent: &'static str,
    pub wall_budget_ms: u64,
}

/// Defaults por write_scope cuando no hay override. Calibrados contra
/// los timeouts internos reales de los agentes (research 180s, LLM
/// CPU ~minutos, tests con runners).
fn scope_default_wall_ms(scope: &str) -> u64 {
    match scope {
        "read_only" => 120_000,
        "service_control" => 60_000,
        "workspace_write" => 180_000,
        "delegates_http" => 300_000,
        "llm_generate" => 600_000,
        _ => 180_000,
    }
}

/// Overrides con evidencia: agentes cuyo costo real medido difiere del
/// default de su scope.
pub const ENERGY_BUDGETS: &[EnergyBudget] = &[
    // FusionDelegateAgent: turnos LLM main↔sidekick, timeout interno 600s.
    EnergyBudget {
        agent: "FusionDelegateAgent",
        wall_budget_ms: 620_000,
    },
    // PanelRagAgent ×5: modo LLM con dataset canónico + Ollama CPU.
    EnergyBudget {
        agent: "PanelRagAgent",
        wall_budget_ms: 600_000,
    },
    // DocumentationAgent/WebSearchAgent: research/query hasta 19
    // providers en paralelo, timeout param default 180s + margen.
    EnergyBudget {
        agent: "DocumentationAgent",
        wall_budget_ms: 300_000,
    },
    EnergyBudget {
        agent: "WebSearchAgent",
        wall_budget_ms: 300_000,
    },
    EnergyBudget {
        agent: "ContextBrokerAgent",
        wall_budget_ms: 300_000,
    },
    // DiffReviewAgent: review de diffs vía Ollama local con timeout
    // interno de 300s; diffs grandes en CPU lo exceden — el default
    // read_only (120s) lo cortaba antes de que el LLM respondiera
    // ("wall_budget exceeded: 120000ms" en DLQ).
    EnergyBudget {
        agent: "DiffReviewAgent",
        wall_budget_ms: 320_000,
    },
    // UnitTestAgent/IntegrationTestAgent: vitest/cargo test en frío
    // exceden los 120s del default read_only — medido en missions agro
    // 2026-12-08 ("wall_budget exceeded: 120000ms" tras codegen OK).
    // 2026-12-16: con CPU ~100%/RAM ~90% el p95 real roza los 300s —
    // "wall_budget exceeded: 300000ms" en tasks sin target_path (caen
    // al contrato). 600s da margen; un test colgado igual muere.
    EnergyBudget {
        agent: "UnitTestAgent",
        wall_budget_ms: 600_000,
    },
    EnergyBudget {
        agent: "IntegrationTestAgent",
        wall_budget_ms: 600_000,
    },
    // CommandExecAgent: cargo build/descargas ffmpeg pueden tardar minutos;
    // el timeout interno clamp es 600s — el wall necesita margen sobre eso.
    EnergyBudget {
        agent: "CommandExecAgent",
        wall_budget_ms: 900_000,
    },
];

/// Wall-clock budget efectivo para un agente (ms). None = sin budget
/// (agente sin contrato y sin default — no debería pasar).
pub fn wall_budget_ms(agent: &str) -> Option<u64> {
    if let Ok(v) = std::env::var("BYEBUT_AGENT_WALL_BUDGET_MS") {
        if let Ok(ms) = v.trim().parse::<u64>() {
            return Some(ms);
        }
    }
    if let Some(b) = ENERGY_BUDGETS.iter().find(|b| b.agent == agent) {
        return Some(b.wall_budget_ms);
    }
    contract_for(agent).map(|c| scope_default_wall_ms(c.write_scope))
}

/// Sondas de mantenimiento — una por agente subutilizado (0 exec en el
/// último swarm calibration). Tasks read_only/análisis: NUNCA write_scope
/// (workspace_write/service_control) ni runners pesados de browser/load.
/// Dan demanda real a los agentes para que ejecuten, aprendan y reporten.
pub const MAINTENANCE_PROBES: &[SmokeProbe] = &[
    SmokeProbe {
        agent: "PlanningAgent",
        task_type: "plan",
        parameters: r#"{"goal":"revisar salud del swarm y proponer próximos pasos","source":"maintenance_sweep"}"#,
    },
    SmokeProbe {
        agent: "AutoDiscoveryAgent",
        task_type: "discover",
        parameters: r#"{"scope":"repo"}"#,
    },
    SmokeProbe {
        agent: "AutoRepairAgent",
        task_type: "repair",
        parameters: r#"{"mode":"scan"}"#,
    },
    SmokeProbe {
        agent: "CodeAnalysisAgent",
        task_type: "analyze",
        parameters: r#"{"path":"src"}"#,
    },
    SmokeProbe {
        agent: "GapAnalyzerAgent",
        task_type: "gap_analysis",
        parameters: r#"{"asset_id":"maintenance-smoke","target_dir":"scripts/audit","max_files":5}"#,
    },
    SmokeProbe {
        agent: "CompilerFixAgent",
        task_type: "compiler_fix",
        parameters: r#"{"file_path":"src/main.rs","error_message":"error[E0425]: cannot find value `x` in this scope\n --> src/main.rs:10:5","workspace_path":".","run_cargo_check":false}"#,
    },
    SmokeProbe {
        agent: "ContextAgent",
        task_type: "context",
        parameters: r#"{"query":"estado actual del proyecto ByeBut"}"#,
    },
    SmokeProbe {
        agent: "DebtTrackerAgent",
        task_type: "debt",
        parameters: r#"{"scope":"repo"}"#,
    },
    SmokeProbe {
        agent: "GroundTruthAgent",
        task_type: "ground_truth",
        parameters: r#"{"mode":"status","engine":false,"project":"maintenance-smoke"}"#,
    },
    SmokeProbe {
        agent: "EnvMeshAgent",
        task_type: "env_mesh",
        parameters: r#"{"mode":"local","write_report":false}"#,
    },
    SmokeProbe {
        agent: "GuardianBriefingAgent",
        task_type: "guardian_briefing",
        parameters: r#"{"include_opportunities":false,"launch_check":false,"write_report":false}"#,
    },
    SmokeProbe {
        agent: "InsightsAgent",
        task_type: "insight",
        parameters: r#"{"topic":"arquitectura del monorepo"}"#,
    },
    SmokeProbe {
        agent: "MarketAgent",
        task_type: "market",
        parameters: r#"{"query":"factcheck API competitors pricing"}"#,
    },
    SmokeProbe {
        agent: "MigrationValidatorAgent",
        task_type: "migration",
        parameters: r#"{"migration_file":"supabase/migrations/20261123000001_uptime_checks.sql","db_type":"postgres","dry_run":true}"#,
    },
    SmokeProbe {
        agent: "NexusAgent",
        task_type: "route",
        parameters: r#"{"task_type":"analyze"}"#,
    },
    SmokeProbe {
        agent: "RepoInspectorAgent",
        task_type: "repo_inspect",
        parameters: r#"{"pattern":"TODO|FIXME|HACK","scope":"src"}"#,
    },
    SmokeProbe {
        agent: "SecurityAgent",
        task_type: "security",
        parameters: r#"{"content":"fn main() { let api_key = \"sk-123\"; println!(\"{}\", api_key); }"}"#,
    },
    SmokeProbe {
        agent: "TechnologyAgent",
        task_type: "technology",
        parameters: r#"{"stack":"rust"}"#,
    },
    SmokeProbe {
        agent: "WorkflowAgent",
        task_type: "workflow",
        parameters: r#"{"analysis":"bottlenecks"}"#,
    },
    SmokeProbe {
        agent: "CreativityAgent",
        task_type: "creativity",
        parameters: r#"{"prompt":"sugerir una mejora de DX para el IDE interno"}"#,
    },
    // OutputTransformerAgent QUEDA AFUERA del sweep: su write_scope
    // honesto es workspace_write (append_example de self-training en cada
    // transform_output) — un probe de mantenimiento mutaría el dataset.
    // Agentes event-driven/gated que SÍ admiten modo read-only — el
    // sweep les da demanda real sin mutar nada. Los que quedan afuera
    // a propósito: WarningCleanerAgent (rustfmt/clippy --fix escribe),
    // OutputTransformerAgent (append_example de self-training escribe),
    // ServiceGuardian restart_sidecar (process_control), y los runners
    // pesados Accessibility/E2E/Integration/PerformanceTest (browser/
    // load — necesitan demanda humana, no sweep).
    SmokeProbe {
        agent: "ChronosAgent",
        task_type: "chronos",
        parameters: r#"{"auto_workspace":true}"#,
    },
    SmokeProbe {
        agent: "DiffReviewAgent",
        task_type: "code_review",
        parameters: r#"{"files":["scripts/strategy/capability-ledger.mjs"],"instruction":"smoke probe: revisar sintaxis y obvios"}"#,
    },
    SmokeProbe {
        agent: "AssetDiscoveryAgent",
        task_type: "asset_discovery",
        parameters: r#"{"scan_dirs":["scripts/strategy"],"max_files":50}"#,
    },
    SmokeProbe {
        agent: "RevenueValidatorAgent",
        task_type: "revenue_validation",
        parameters: r#"{"asset_id":"maintenance-smoke","auto_repo":false,"billing_endpoints":[],"pricing_config":"maintenance-smoke","checkout_implemented":false,"webhook_implemented":false}"#,
    },
];

/// Sonda de mantenimiento de un agente, si existe.
pub fn maintenance_probe_for(agent: &str) -> Option<&'static SmokeProbe> {
    MAINTENANCE_PROBES.iter().find(|p| p.agent == agent)
}

/// Todos los contratos registrados.
pub fn all() -> &'static [AgentContract] {
    CONTRACTS
}

/// JSON serializable de un contrato (para endpoints).
pub fn contract_json(agent: &str) -> Option<serde_json::Value> {
    contract_for(agent).map(|c| serde_json::json!(c))
}

// ─── Duo pairs (proposer ↔ verifier) ──────────────────────────────────
//
// Pares declarativos para el DuoOrchestrator (`subagents/duo/`): un
// agente PROPONE (ejecuta, puede mutar si su write_scope lo permite) y
// uno o más VERIFIERS lo auditan con herramientas reales — nunca otro
// LLM opionando en el aire. El verificador debe tener write_scope que
// no mute el workspace (`read_only` | `llm_generate` | `delegates_http`);
// el test `every_duo_verifier_is_safe` lo fuerza.
//
// `task_types` son keywords NAMESPACEADAS (`duo_*`) a propósito: el
// routing normal no debe secuestrar task_types genéricos — el dúo es
// opt-in vía `parameters.duo`, `task_type:"duo"` o estas keywords.

/// Par proposer↔verifier del DuoOrchestrator.
pub struct DuoPair {
    pub name: &'static str,
    /// Keywords que resuelven este par automáticamente (namespace `duo_`).
    pub task_types: &'static [&'static str],
    /// Agente que propone/ejecuta la tarea (cualquier write_scope).
    pub proposer: &'static str,
    /// Agentes que verifican — todos read_only/llm_generate/delegates_http.
    pub verifiers: &'static [&'static str],
    /// Rondas máx. por defecto (el request puede bajarlo/subirlo hasta 5).
    pub max_rounds: u8,
    pub notes: &'static str,
}

/// Pares canónicos — ordenados por nombre. Agregar un par ⇒ proposer y
/// verifiers DEBEN existir en CONTRACTS (forzado por test).
pub const DUO_PAIRS: &[DuoPair] = &[
    DuoPair {
        name: "analysis-duo",
        task_types: &["duo_analysis", "debate_analysis"],
        proposer: "CodeAnalysisAgent",
        verifiers: &["DebtTrackerAgent", "RepoInspectorAgent"],
        max_rounds: 2,
        notes: "Análisis estático cruzado: métricas regex/AST vs deuda DIANA vs evidencia grep real. Sin mutación — el dúo más barato.",
    },
    DuoPair {
        name: "codegen-verify",
        task_types: &[
            "duo_codegen",
            "debate_codegen",
            "duo_code_verification",
        ],
        proposer: "CodeGenerationAgent",
        verifiers: &["DiffReviewAgent", "UnitTestAgent", "CompilerFixAgent"],
        max_rounds: 3,
        notes: "Codegen verificado en hasta 3 rondas: DiffReview cuestiona imports, estructura y casos límite; UnitTest corre tests reales y CompilerFix verifica compilación cuando aplica. Requiere capability local_code_generation en el request.",
    },
    DuoPair {
        name: "docs-duo",
        task_types: &["duo_docs", "debate_docs"],
        proposer: "WorkspaceWriterAgent",
        verifiers: &["DocumentationAgent"],
        max_rounds: 2,
        notes: "Docs generadas verificadas contra documentación real de APIs/crates (:8087). Verifier único — la frescura de docs la audita DocFreshnessAgent por fuera (es workspace_write).",
    },
    DuoPair {
        name: "facts-duo",
        task_types: &["duo_facts", "debate_facts", "duo_research"],
        proposer: "PredictionsAgent",
        verifiers: &["DocumentationAgent", "WebSearchAgent"],
        max_rounds: 2,
        notes: "Afirmaciones del panel RAG verificadas contra docs de APIs y búsqueda web real — el análogo local del fact-checker (:8087 /factcheck queda como verifier_mode futuro).",
    },
    DuoPair {
        name: "patch-verify",
        task_types: &["duo_patch", "debate_patch"],
        proposer: "PatchAgent",
        verifiers: &["CompilerFixAgent", "UnitTestAgent"],
        max_rounds: 3,
        notes: "Edición quirúrgica search/replace verificada por cargo check + tests reales. El camino más corto entre 'proponer un fix' y 'saber que compila'.",
    },
    DuoPair {
        name: "plan-verify",
        task_types: &["duo_plan", "debate_plan"],
        proposer: "PlanningAgent",
        verifiers: &["RepoInspectorAgent", "ChronosAgent"],
        max_rounds: 2,
        notes: "El plan se verifica contra el código real (grep de archivos/símbolos citados) y la factibilidad de build (DAG/conflictos CHRONOS).",
    },
    DuoPair {
        name: "security-duo",
        task_types: &["duo_security", "debate_security"],
        proposer: "SecurityAgent",
        verifiers: &["SecurityTestAgent", "WiringAuditAgent"],
        max_rounds: 2,
        notes: "Hallazgos de seguridad contrastados con tests de seguridad reales y el wiring audit del repo — un finding sin evidencia de código no pasa.",
    },
    DuoPair {
        name: "improvement-verify",
        task_types: &["duo_improvement", "debate_improvement"],
        proposer: "ImprovementDiscoveryAgent",
        verifiers: &["SemanticReviewAgent", "RepoInspectorAgent"],
        max_rounds: 2,
        notes: "Propuestas de mejora contrastadas con revisión semántica y evidencia real del workspace.",
    },
    DuoPair {
        name: "workspace-wiring",
        task_types: &["duo_workspace", "debate_workspace"],
        proposer: "WorkspaceWriterAgent",
        verifiers: &["WiringAuditAgent", "DocumentationAgent"],
        max_rounds: 2,
        notes: "Escrituras de workspace verificadas por wiring y documentación reales.",
    },
    DuoPair {
        name: "env-codegen",
        task_types: &["duo_env", "debate_env"],
        proposer: "CodeGenerationAgent",
        verifiers: &["EnvMeshAgent", "DiffReviewAgent"],
        max_rounds: 2,
        notes: "Codegen verifica variables de entorno y diff antes de aprobar.",
    },
    DuoPair {
        name: "gap-test",
        task_types: &["duo_gap", "debate_gap"],
        proposer: "GapAnalyzerAgent",
        verifiers: &["UnitTestAgent", "WiringAuditAgent"],
        max_rounds: 2,
        notes: "Gaps detectados se verifican contra tests y wiring reales.",
    },
];

/// Par por nombre exacto.
pub fn duo_pair_for_name(name: &str) -> Option<&'static DuoPair> {
    DUO_PAIRS.iter().find(|p| p.name == name)
}

/// Par por task_type namespaced (`duo_*`/`debate_*`).
pub fn duo_pair_for_task_type(task_type: &str) -> Option<&'static DuoPair> {
    DUO_PAIRS.iter().find(|p| p.task_types.contains(&task_type))
}

/// Par cuyo proposer es el agente dado (para `agent_name` explícito + duo).
pub fn duo_pair_for_proposer(agent: &str) -> Option<&'static DuoPair> {
    DUO_PAIRS.iter().find(|p| p.proposer == agent)
}

/// write_scope permitido para un VERIFIER de dúo: todo lo que no mute el
/// workspace local. `delegates_http`/`llm_generate` generan o consultan —
/// la escritura queda fuera de su alcance por contrato.
pub fn duo_verifier_scope_allowed(scope: &str) -> bool {
    matches!(scope, "read_only" | "llm_generate" | "delegates_http")
}

/// Reporte JSON de los pares para `GET /api/v1/subagents/duo/pairs`:
/// contratos resueltos + scopes + config de entorno efectiva.
pub fn duo_pairs_report() -> serde_json::Value {
    let pairs: Vec<serde_json::Value> = DUO_PAIRS
        .iter()
        .map(|p| {
            let proposer = contract_for(p.proposer);
            let verifiers: Vec<serde_json::Value> = p
                .verifiers
                .iter()
                .map(|v| {
                    let c = contract_for(v);
                    serde_json::json!({
                        "agent": v,
                        "write_scope": c.map(|c| c.write_scope),
                        "purpose": c.map(|c| c.purpose),
                        "verifier_safe": c.map(|c| duo_verifier_scope_allowed(c.write_scope)),
                    })
                })
                .collect();
            serde_json::json!({
                "name": p.name,
                "task_types": p.task_types,
                "proposer": {
                    "agent": p.proposer,
                    "write_scope": proposer.map(|c| c.write_scope),
                    "purpose": proposer.map(|c| c.purpose),
                },
                "verifiers": verifiers,
                "max_rounds": p.max_rounds,
                "notes": p.notes,
            })
        })
        .collect();
    serde_json::json!({
        "pairs": pairs,
        "config": {
            "BYEBUT_DUO": std::env::var("BYEBUT_DUO").unwrap_or_else(|_| "on".to_string()),
            "BYEBUT_DUO_MAX_ROUNDS": std::env::var("BYEBUT_DUO_MAX_ROUNDS").unwrap_or_else(|_| "3".to_string()),
            "BYEBUT_DUO_TIMEOUT_MS": std::env::var("BYEBUT_DUO_TIMEOUT_MS").unwrap_or_else(|_| "600000".to_string()),
            "BYEBUT_DUO_AUTO": std::env::var("BYEBUT_DUO_AUTO").unwrap_or_else(|_| "off".to_string()),
        },
    })
}

// ─── Dependencias agente→agente (alloy 3e) ────────────────────────────
//
// `depends_on` REAL: qué agentes consumen output de otros. Solo deps
// verificadas contra el código — no se declaran aristas "porque suena
// bien". Dos fuentes:
//
// 1. **DUO_PAIRS** (`subagents/duo/orchestrator.rs`): cada verifier
//    ejecuta después del proposer y recibe su output en la ronda —
//    verifier depends_on proposer. Se deriva de DUO_PAIRS en runtime
//    para no duplicar la fuente de verdad.
// 2. **REPORT_DEPENDENCIES**: agentes que leen los `reports/*.json`
//    que otros agentes ya escribieron (verificado en cada consumidor).

/// Deps por consumo de reportes persistidos. Cada entrada fue verificada
/// leyendo el código del agente consumidor:
/// - `guardian_briefing_agent.rs`: lee `reports/doc-freshness-*.json`
///   (DocFreshnessAgent), `reports/envmesh-*.json` (EnvMeshAgent),
///   `reports/wiring-audit-*.json` (WiringAuditAgent) y
///   `research_learnings.jsonl` (señales que WebSearchAgent/
///   ContextBrokerAgent alimentan vía :8087 `learn=true`).
/// - `improvement_discovery_agent.rs`: lee `semantic-review-latest.json`
///   y `orphan-analysis-*.json` (SemanticReviewAgent) y
///   `doc-freshness-latest.json` (DocFreshnessAgent).
const REPORT_DEPENDENCIES: &[(&str, &[&str])] = &[
    (
        "GuardianBriefingAgent",
        &[
            "DocFreshnessAgent",
            "EnvMeshAgent",
            "WiringAuditAgent",
            "WebSearchAgent",
            "ContextBrokerAgent",
        ],
    ),
    (
        "ImprovementDiscoveryAgent",
        &["SemanticReviewAgent", "DocFreshnessAgent"],
    ),
];

/// Deps directas de `agent` (nombres de agentes, orden de aparición,
/// deduplicadas). Vacío si el agente no consume output de otro.
pub fn agent_dependencies(agent: &str) -> Vec<&'static str> {
    let mut deps: Vec<&'static str> = Vec::new();
    deps.extend(duo_dependencies(agent));
    deps.extend(report_dependencies(agent));
    let mut seen = std::collections::HashSet::new();
    deps.retain(|d| seen.insert(*d));
    deps
}

/// Aristas duo: `agent` como verifier depende del proposer del par
/// (orden de ejecución intra-tarea).
fn duo_dependencies(agent: &str) -> Vec<&'static str> {
    let mut deps: Vec<&'static str> = Vec::new();
    for pair in DUO_PAIRS {
        if pair.verifiers.contains(&agent) {
            deps.push(pair.proposer);
        }
    }
    deps
}

/// Aristas de reportes persistidos: `agent` consume `reports/*.json`
/// que otro agente escribe (dependencia de datos entre ejecuciones).
fn report_dependencies(agent: &str) -> Vec<&'static str> {
    let mut deps: Vec<&'static str> = Vec::new();
    for (a, ds) in REPORT_DEPENDENCIES {
        if *a == agent {
            deps.extend_from_slice(ds);
        }
    }
    deps
}

/// Grafo de dependencias del registry completo: un nodo por contrato +
/// las aristas declaradas. `topo_order()` da el orden de "arranque"
/// conceptual (deps primero) — hoy es declarativo: los agentes se
/// registran todos juntos, las deps documentan quién consume a quién.
///
/// Las deps de reportes persistidos se cargan primero y tienen prioridad:
/// son consumo de datos real entre ejecuciones. Las aristas duo
/// (verifier→proposer) solo ordenan la ejecución dentro de una misma
/// tarea, así que se descartan cuando cerrarían un ciclo con las deps de
/// reportes (p.ej. ImprovementDiscoveryAgent↔SemanticReviewAgent: uno
/// consume el reporte del otro y además se verifican mutuamente en el
/// dúo `improvement-verify` — ambas relaciones son reales, pero el grafo
/// topo necesita una jerarquía y gana la dependencia de datos).
pub fn agent_dependency_graph() -> DependencyGraph<String> {
    let mut g = DependencyGraph::new();
    for c in CONTRACTS {
        g.add_node(c.agent.to_string());
    }
    // Adjacencia propia (agent → deps) para el chequeo de ciclos duo.
    let mut adj: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    for c in CONTRACTS {
        let deps: Vec<String> = report_dependencies(c.agent)
            .iter()
            .map(|d| d.to_string())
            .collect();
        adj.insert(c.agent.to_string(), deps.clone());
        g.depends_on(&c.agent.to_string(), deps);
    }
    // DFS: ¿`from` alcanza a `to` siguiendo aristas de dependencia?
    fn reaches(adj: &std::collections::HashMap<String, Vec<String>>, from: &str, to: &str) -> bool {
        let mut seen = std::collections::HashSet::new();
        let mut stack = vec![from.to_string()];
        while let Some(n) = stack.pop() {
            if n == to {
                return true;
            }
            if !seen.insert(n.clone()) {
                continue;
            }
            if let Some(ds) = adj.get(&n) {
                stack.extend(ds.iter().cloned());
            }
        }
        false
    }
    for c in CONTRACTS {
        for dep in duo_dependencies(c.agent) {
            let dep = dep.to_string();
            // Agregar c.agent → dep cerraría ciclo si dep ya alcanza a c.agent.
            if !reaches(&adj, &dep, c.agent) {
                adj.entry(c.agent.to_string())
                    .or_default()
                    .push(dep.clone());
                g.depends_on(&c.agent.to_string(), vec![dep]);
            }
        }
    }
    g
}

/// Valida el grafo de deps UNA vez por proceso (los contratos son
/// estáticos — re-validar en cada `build_orchestrator` sería ruido).
/// `topo_order` debe resolver sin ciclos ni deps faltantes; cualquier
/// problema se loguea como warn y NO rompe el arranque — las deps son
/// declarativas, el runtime no las fuerza.
pub fn ensure_agent_dependencies_validated() {
    static ONCE: std::sync::Once = std::sync::Once::new();
    ONCE.call_once(|| {
        let g = agent_dependency_graph();
        match g.topo_order() {
            Ok(order) => {
                tracing::info!(
                    "agent dependency graph OK: {} agentes, orden de deps: {:?}",
                    order.len(),
                    order
                );
            }
            Err(e) => {
                tracing::warn!(
                    "agent dependency graph inválido (no rompe el arranque, deps son declarativas): {e}"
                );
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::subagents::SubagentOrchestrator;
    use std::collections::HashSet;

    /// Cobertura bidireccional: todo agente registrado tiene contrato y
    /// todo contrato corresponde a un agente registrado. Si alguien agrega
    /// un agente al orchestrator sin contrato, este test falla — esa es la
    /// fricción que el contrato elimina.
    #[test]
    fn every_registered_agent_has_contract() {
        let registered = SubagentOrchestrator::new().list_agents();
        let registered_set: HashSet<&str> = registered.iter().map(String::as_str).collect();
        let contracted: HashSet<&str> = CONTRACTS.iter().map(|c| c.agent).collect();

        let missing: Vec<_> = registered
            .iter()
            .filter(|a| contract_for(a).is_none())
            .cloned()
            .collect();
        assert!(missing.is_empty(), "agentes sin contrato: {:?}", missing);

        let unknown: Vec<_> = contracted.difference(&registered_set).copied().collect();
        assert!(
            unknown.is_empty(),
            "contratos de agentes no registrados: {:?}",
            unknown
        );
    }

    #[test]
    fn contracts_are_unique() {
        let mut seen = HashSet::new();
        for c in CONTRACTS {
            assert!(seen.insert(c.agent), "contrato duplicado: {}", c.agent);
        }
    }

    #[test]
    fn code_generation_contract_declares_large_spec_evidence_support() {
        let contract = contract_for("CodeGenerationAgent").expect("CodeGenerationAgent contract");
        assert!(contract
            .inputs
            .iter()
            .any(|input| input.contains("evidence_files")));
        assert!(contract
            .limits
            .iter()
            .any(|limit| limit.contains("large_spec_handling")));
    }

    #[test]
    fn git_agent_contract_keeps_mutations_behind_workspace_approval() {
        let contract = contract_for("GitAgent").expect("GitAgent contract");
        assert_eq!(contract.write_scope, "workspace_write");
        assert!(contract
            .limits
            .iter()
            .any(|limit| limit.contains("workspace approval")));
    }

    #[test]
    fn auto_repair_contract_declares_its_mutating_scope() {
        let contract = contract_for("AutoRepairAgent").expect("AutoRepairAgent contract");
        assert_eq!(contract.write_scope, "service_control");
        assert!(contract
            .limits
            .iter()
            .any(|limit| limit.contains("scan/propose son read-only")));
        assert!(contract
            .limits
            .iter()
            .any(|limit| limit.contains("restart_service")));
    }

    #[test]
    fn asset_and_revenue_maintenance_probes_match_read_only_contracts() {
        for (agent, task_type) in [
            ("AssetDiscoveryAgent", "asset_discovery"),
            ("RevenueValidatorAgent", "revenue_validation"),
        ] {
            let probe = maintenance_probe_for(agent).expect("maintenance probe");
            let contract = contract_for(agent).expect("registered contract");
            assert_eq!(probe.task_type, task_type);
            assert!(contract.task_types.contains(&task_type));
            assert_eq!(contract.write_scope, "read_only");
            assert!(serde_json::from_str::<serde_json::Value>(probe.parameters).is_ok());
        }
    }

    #[tokio::test]
    async fn asset_discovery_and_revenue_maintenance_probes_execute() {
        let orchestrator = SubagentOrchestrator::new();
        for agent in ["AssetDiscoveryAgent", "RevenueValidatorAgent"] {
            let probe = maintenance_probe_for(agent).expect("maintenance execution probe");
            let parameters: std::collections::HashMap<String, serde_json::Value> =
                serde_json::from_str(probe.parameters).expect("valid probe parameters");
            let task = crate::subagents::Task {
                task_id: format!("smoke-test-{agent}"),
                task_type: probe.task_type.to_string(),
                parameters,
                context: None,
                required_capability: None,
                agent_name: Some(agent.to_string()),
            };
            let result = orchestrator.execute_for_agent(&task, Some(agent)).await;
            assert!(
                result.success,
                "{agent} smoke probe failed: {:?}",
                result.error
            );
        }
    }

    #[tokio::test]
    async fn bounded_read_only_maintenance_probes_execute_without_writes() {
        let orchestrator = SubagentOrchestrator::new();
        for agent in [
            "EnvMeshAgent",
            "GapAnalyzerAgent",
            "GroundTruthAgent",
            "GuardianBriefingAgent",
        ] {
            let probe = maintenance_probe_for(agent).expect("maintenance probe");
            let parameters: std::collections::HashMap<String, serde_json::Value> =
                serde_json::from_str(probe.parameters).expect("valid probe parameters");
            let task = crate::subagents::Task {
                task_id: format!("maintenance-smoke-{agent}"),
                task_type: probe.task_type.to_string(),
                parameters,
                context: None,
                required_capability: None,
                agent_name: Some(agent.to_string()),
            };
            let result = orchestrator.execute_for_agent(&task, Some(agent)).await;
            assert!(
                result.success,
                "{agent} maintenance probe failed: {:?}",
                result.error
            );
            if agent == "GuardianBriefingAgent" {
                assert!(result.result["generated_at"].as_str().is_some());
            }
        }
    }

    /// Todo agente que delega HTTP debe tener sonda de humo: es la clase
    /// de agente donde el wiring se rompe en silencio (parámetros que el
    /// agente no forwardea, sidecar caído, endpoint movido).
    #[test]
    fn every_delegates_http_agent_has_smoke_probe() {
        let mut missing = Vec::new();
        for c in CONTRACTS
            .iter()
            .filter(|c| c.write_scope == "delegates_http")
        {
            if smoke_probe_for(c.agent).is_none() {
                missing.push(c.agent);
            }
        }
        assert!(
            missing.is_empty(),
            "agentes delegates_http sin smoke probe: {:?}",
            missing
        );
        // Las sondas solo pueden delegar, leer o generar análisis; nunca mutar
        // el workspace ni controlar procesos.
        for p in SMOKE_PROBES.iter().chain(MAINTENANCE_PROBES) {
            let c = contract_for(p.agent)
                .unwrap_or_else(|| panic!("smoke probe de agente sin contrato: {}", p.agent));
            let safe_scope = matches!(
                c.write_scope,
                "delegates_http" | "read_only" | "llm_generate"
            );
            let safe_auto_repair_probe = p.agent == "AutoRepairAgent"
                && serde_json::from_str::<serde_json::Value>(p.parameters)
                    .ok()
                    .and_then(|params| {
                        params
                            .get("mode")
                            .and_then(serde_json::Value::as_str)
                            .map(|mode| matches!(mode, "scan" | "propose"))
                    })
                    .unwrap_or(false);
            assert!(
                safe_scope || safe_auto_repair_probe,
                "smoke probe {} tiene scope mutante o de control: {}",
                p.agent,
                c.write_scope
            );
        }
    }

    #[test]
    fn delegate_agents_publish_machine_readable_parameter_and_environment_schemas() {
        let codegen = request_schema("CodeGenerationAgent").expect("CodeGenerationAgent schema");
        assert!(codegen.parameter_fields.contains(&"evidence_files"));
        assert!(codegen
            .env_vars
            .contains(&"BYEBUT_CODEGEN_MAX_INSTRUCTION_BYTES"));

        let improvement =
            request_schema("ImprovementDiscoveryAgent").expect("ImprovementDiscoveryAgent schema");
        assert!(improvement.parameter_fields.contains(&"pattern_id"));
        assert!(improvement.env_vars.contains(&"IMPROVEMENT_STATS_PATH"));
        assert!(request_schema("UnitTestAgent").is_none());
    }

    #[test]
    fn smoke_probe_task_types_are_declared_by_contracts() {
        for probe in SMOKE_PROBES.iter().chain(MAINTENANCE_PROBES) {
            let contract = contract_for(probe.agent)
                .unwrap_or_else(|| panic!("probe de agente sin contrato: {}", probe.agent));
            assert!(
                contract.task_types.contains(&probe.task_type),
                "probe {} usa task_type no declarado: {}",
                probe.agent,
                probe.task_type
            );
        }
    }

    #[test]
    fn every_contract_can_back_a_registry_probe() {
        let registered: HashSet<String> = SubagentOrchestrator::new()
            .list_agents()
            .into_iter()
            .collect();
        for contract in CONTRACTS {
            assert!(
                !contract.task_types.is_empty(),
                "{} no tiene task_type para su sonda de registro",
                contract.agent
            );
            assert!(
                registered.contains(contract.agent),
                "{} no está registrado para su sonda de registro",
                contract.agent
            );
        }
    }

    /// Drift doc↔código (referencias): cada `references[]` de un contrato
    /// debe ser un archivo existente en el workspace. Si renombrás un doc,
    /// este test falla hasta actualizar el contrato — la referencia nunca
    /// queda apuntando a un archivo fantasma.
    #[test]
    fn contract_references_exist_on_disk() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("workspace root")
            .to_path_buf();
        let mut missing = Vec::new();
        for c in CONTRACTS {
            for r in c.references {
                if !root.join(r).exists() {
                    missing.push(format!("{} -> {}", c.agent, r));
                }
            }
        }
        assert!(
            missing.is_empty(),
            "referencias de contrato rotas: {:?}",
            missing
        );
    }

    /// Drift doc↔código (casino): `docs/CASINO_GAMES.md` es la fuente de
    /// verdad de los parámetros de play/verify. Todo parámetro documentado
    /// debe estar cubierto por `inputs` del contrato de CasinoGameAgent —
    /// si el doc agrega un campo (como pasó con `pick`/`baccarat_bets`)
    /// y el agente no lo forwardea, este test lo detecta en CI, no en
    /// producción.
    #[test]
    fn casino_doc_params_covered_by_contract() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("workspace root")
            .to_path_buf();
        let doc = std::fs::read_to_string(root.join("docs/CASINO_GAMES.md"))
            .expect("docs/CASINO_GAMES.md debe existir");

        // Universo de params que el API casino podría documentar.
        // Si el doc menciona uno, el contrato debe declararlo en inputs.
        let param_universe = [
            "bet",
            "client_seed",
            "nonce",
            "bets",
            "cashout",
            "pick",
            "baccarat_bets",
            "game_type",
            "reveal",
            "game_id",
            "action",
            "prompt",
            "with_assets",
            "timeout_secs",
        ];

        // Tokeniza un input del contrato en palabras [a-z0-9_].
        fn tokens(s: &str) -> Vec<String> {
            s.split(|ch: char| !(ch.is_ascii_alphanumeric() || ch == '_'))
                .filter(|t| !t.is_empty())
                .map(|t| t.to_string())
                .collect()
        }

        let contract = contract_for("CasinoGameAgent").expect("casino contract");
        let covered: std::collections::HashSet<String> =
            contract.inputs.iter().flat_map(|i| tokens(i)).collect();

        let mut undocumented = Vec::new();
        for param in param_universe {
            // ¿El doc lo menciona como palabra completa?
            let mentioned = doc
                .split(|ch: char| !(ch.is_ascii_alphanumeric() || ch == '_'))
                .any(|t| t == param);
            if mentioned && !covered.contains(param) {
                undocumented.push(param);
            }
        }
        assert!(
            undocumented.is_empty(),
            "params documentados en CASINO_GAMES.md sin cobertura en el contrato de CasinoGameAgent: {:?}",
            undocumented
        );
    }

    #[test]
    fn smoke_probe_parameters_are_valid_json_objects() {
        for p in SMOKE_PROBES.iter().chain(MAINTENANCE_PROBES) {
            let v: serde_json::Value = serde_json::from_str(p.parameters)
                .unwrap_or_else(|e| panic!("probe {} parameters JSON inválido: {}", p.agent, e));
            assert!(
                v.is_object(),
                "probe {} parameters debe ser objeto",
                p.agent
            );
        }
    }

    /// Cobertura del DuoOrchestrator: todo par referencia agentes con
    /// contrato, los verifiers tienen scope no-mutante y los nombres de
    /// par/task_type son únicos. Un par mal declarado rompe el debate en
    /// runtime — mejor fallar acá.
    #[test]
    fn every_duo_pair_is_valid() {
        let mut pair_names = HashSet::new();
        let mut task_types = HashSet::new();
        for p in DUO_PAIRS {
            assert!(pair_names.insert(p.name), "par duo duplicado: {}", p.name);
            assert!(!p.verifiers.is_empty(), "par {} sin verifiers", p.name);
            // El proposer puede tener cualquier write_scope (es quien
            // ejecuta/muta) — solo necesita contrato propio.
            contract_for(p.proposer)
                .unwrap_or_else(|| panic!("proposer {} sin contrato", p.proposer));
            for v in p.verifiers {
                let c = contract_for(v)
                    .unwrap_or_else(|| panic!("verifier {} del par {} sin contrato", v, p.name));
                assert!(
                    duo_verifier_scope_allowed(c.write_scope),
                    "verifier {} del par {} tiene scope mutante: {}",
                    v,
                    p.name,
                    c.write_scope
                );
                assert_ne!(
                    *v, p.proposer,
                    "par {}: verifier igual al proposer (mismo sesgo)",
                    p.name
                );
            }
            for tt in p.task_types {
                assert!(task_types.insert(*tt), "task_type duo duplicada: {}", tt);
                assert!(
                    tt.starts_with("duo_") || tt.starts_with("debate_"),
                    "task_type duo fuera de namespace: {}",
                    tt
                );
            }
        }
    }

    #[test]
    fn code_verification_task_type_resolves_to_codegen_pair() {
        let pair = duo_pair_for_task_type("duo_code_verification")
            .expect("duo_code_verification debe resolver un par canónico");
        assert_eq!(pair.name, "codegen-verify");
        assert_eq!(pair.proposer, "CodeGenerationAgent");
        assert!(pair.verifiers.contains(&"DiffReviewAgent"));
    }

    #[test]
    fn task_types_match_registry_keywords() {
        // Spot-check de las keywords más propensas a colisión: las del
        // registry deben aparecer en task_types del contrato correspondiente.
        let registry = crate::subagents::AgentRegistry::new();
        let task = crate::subagents::Task {
            task_id: "t".into(),
            task_type: "wiring_audit".into(),
            parameters: Default::default(),
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let resolved = registry.resolve_agent(&task);
        assert_eq!(resolved.as_deref(), Some("WiringAuditAgent"));
        let c = contract_for("WiringAuditAgent").expect("contract");
        assert!(c.task_types.contains(&"wiring_audit"));
    }

    /// Toda dep declarada apunta a un agente con contrato — una arista a
    /// un nombre fantasma es un typo de wiring que el grafo reportaría
    /// como MissingDependencies en runtime.
    #[test]
    fn agent_dependencies_reference_existing_contracts() {
        for c in CONTRACTS {
            for dep in agent_dependencies(c.agent) {
                assert!(
                    contract_for(dep).is_some(),
                    "{} depends_on '{}' sin contrato",
                    c.agent,
                    dep
                );
            }
        }
    }

    /// El grafo completo resuelve topológicamente: un ciclo o dep
    /// faltante rompería `ensure_agent_dependencies_validated` con warn.
    #[test]
    fn agent_dependency_graph_is_acyclic_and_complete() {
        let g = agent_dependency_graph();
        let order = g
            .topo_order()
            .expect("agent dep graph debe ser acíclico y completo");
        assert_eq!(order.len(), CONTRACTS.len());
    }

    /// Spot-check de las dos fuentes de deps: duo (verifier→proposer)
    /// y reportes (consumidor→productor del .json).
    #[test]
    fn agent_dependencies_match_verified_edges() {
        // Duo codegen-verify + patch-verify: UnitTestAgent verifica ambos.
        let deps = agent_dependencies("UnitTestAgent");
        assert!(deps.contains(&"CodeGenerationAgent"));
        assert!(deps.contains(&"PatchAgent"));
        // Reportes: GuardianBriefingAgent consume doc-freshness/envmesh/
        // wiring-audit reports + learnings de búsqueda.
        let deps = agent_dependencies("GuardianBriefingAgent");
        for expected in [
            "DocFreshnessAgent",
            "EnvMeshAgent",
            "WiringAuditAgent",
            "WebSearchAgent",
            "ContextBrokerAgent",
        ] {
            assert!(deps.contains(&expected), "falta dep {expected}");
        }
        // ImprovementDiscoveryAgent consume semantic-review + doc-freshness.
        let deps = agent_dependencies("ImprovementDiscoveryAgent");
        assert!(deps.contains(&"SemanticReviewAgent"));
        assert!(deps.contains(&"DocFreshnessAgent"));
        // Un agente sin consumo de output ajeno no tiene deps.
        assert!(agent_dependencies("AutoDiscoveryAgent").is_empty());
    }
}
