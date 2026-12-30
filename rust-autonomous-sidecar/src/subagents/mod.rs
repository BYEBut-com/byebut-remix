//! Subagents Module - Autonomous Development Agents
//!
//! Estado verificado 2026-11-11 (v5): hasta 31 agentes ejecutables en
//! `SubagentOrchestrator.agents` — AutoDiscovery, Security/GUARDIAN,
//! TestExecution/OMNI-TEST, DocumentWriter, Insights, Technology,
//! Predictions, Workflow, Creativity, Market, CodeAnalysis, Nexus,
//! DebtTracker/DIANA, AutoRepair/SPARK, Planning, PredictionValidation,
//! Chronos, CodeGeneration (condicional) + 6 testing agents +
//! WebSearchAgent/DocumentationAgent reales (search_agents.rs → :8087
//! research/query) + CompilerFix/MigrationValidator/WarningCleaner
//! rescatados del attic. Código muerto en `subagents/_attic/` (fuera
//! del build): investigation.rs (stubs), orchestrator.rs, etc.

pub mod asset_discovery_agent;
pub mod gap_analyzer_agent;
pub mod revenue_validator_agent;
pub mod agent_instinct;
pub mod argos_agent;
pub mod autodiscovery;
pub mod auto_repair_agent;
pub mod battery_hook;
pub mod casino_game_agent;
pub mod learning_hook;
pub mod nervio_hook;
pub mod chronos_agent;
pub mod code_generation_agent;
pub mod compass_agent;
pub mod codegen_verifier;
pub mod command_exec_agent;
pub mod context_agent;
pub mod context_broker;
pub mod compiler_fix_agent;
pub mod deadline;
pub mod debt_tracker;
pub mod diff_review_agent;
pub mod doc_freshness_agent;
pub mod docs_verifier_agent;
/// DuoOrchestrator: cuando la resolución de crate falla (`find_crate_for_path` → `None`),
/// ya no se heredan silenciosamente los params del proposer para el verifier. Se
/// inyecta `duo_crate_resolution_failed: true` + el path intentado en el context del
/// verifier y se registra un `error_message` estructurado en el trace JSONL del dúo
/// ANTES de invocar al verifier, para que CompilerFixAgent/UnitTestAgent reciban
/// contexto honesto, el pipeline de métricas capture el motivo real en
/// 'errores recientes', y se pueda cortar la ronda temprano si el crate no resuelve.
pub mod duo;
pub mod inference_router;
pub mod document_writer_agent;
pub mod env_mesh_agent;
pub mod evolution;
pub mod fusion_delegate_agent;
pub mod git_agent;
pub mod game_dev_delegate_agent;
pub mod goal_pipeline;
pub mod ground_truth_agent;
pub mod guardian_briefing_agent;
pub mod import_manifest;
pub mod improvement_discovery_agent;
pub mod math_primitives_agent;
pub mod middleware;
pub mod migration_validator_agent;
pub mod mission_deducer;
pub mod nexus_agent;
pub mod observability_agent;
pub mod oracle_scribe_agent;
pub mod output_playbook;
pub mod output_postprocess;
pub mod output_transformer_agent;
pub mod patch_agent;
pub mod planning_agent;

#[cfg(test)]
mod planning_agent_tests;
pub mod prediction_validation_agent;
pub mod service_guardian_agent;
pub mod signal_analyst_agent;
pub mod sim_scenario_agent;
pub mod spec_agent;
pub mod duo_sim_agent;
pub mod supervisor;
pub mod predictions;
pub mod psique_agent;
pub mod repo_inspector_agent;
pub mod repo_profiler_agent;
pub mod patent_forge_agent;
pub mod browser_agent;
pub mod search_agents;
pub mod security_agent;
pub mod semantic_review_agent;
pub mod self_training;
pub mod spec_chunker;
pub mod staff_analysts;
pub mod staff_ops;
pub mod strategy_gate;
pub mod swarm_digest_agent;
pub mod swarm_trainer;
pub mod test_execution_agent;
pub mod testing;
pub mod uptime_sentry_agent;
pub mod warning_cleaner_agent;
pub mod wiring_audit_agent;
pub mod workspace_registry;
pub mod write_engine;

pub use document_writer_agent::{
    DocumentWriteResult, DocumentWriteTask, DocumentWriterAgent, WriteMode, WriteStatus,
    WorkspaceWriterAgent,
};
pub use goal_pipeline::{GoalRequest, PipelineStepRequest};
pub use mission_deducer::{list_missions, load_mission, missions_dir, MissionFile, MissionRunRequest};

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

use crate::cache::RedisCache;
use crate::cache::keys;
use crate::carbon::CarbonEngine;

/// Task for subagent execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub task_id: String,
    pub task_type: String,
    pub parameters: HashMap<String, serde_json::Value>,
    pub context: Option<HashMap<String, serde_json::Value>>,
    /// Capacidad explícita requerida (p.ej. "local_code_generation").
    /// Los agentes que la exigen rechazan tareas sin ella.
    #[serde(default)]
    pub required_capability: Option<String>,
    /// Agente explícito para esta tarea. Si es `Some`, `execute()` lo usa
    /// por encima del routing por `task_type` — necesario para pipelines
    /// donde cada step ya sabe qué agente lo ejecuta (planes de
    /// PlanningAgent, pipelines predefinidos).
    #[serde(default)]
    pub agent_name: Option<String>,
}

/// Result from subagent execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentResult {
    pub task_id: String,
    pub agent_name: String,
    pub success: bool,
    pub result: serde_json::Value,
    pub execution_time_ms: u64,
    pub error: Option<String>,
}

impl SubagentResult {
    pub fn success(task_id: String, agent_name: String, result: serde_json::Value, execution_time_ms: u64) -> Self {
        Self {
            task_id,
            agent_name,
            success: true,
            result,
            execution_time_ms,
            error: None,
        }
    }

    pub fn failure(task_id: String, agent_name: String, error: String, execution_time_ms: u64) -> Self {
        Self {
            task_id,
            agent_name,
            success: false,
            result: serde_json::Value::Null,
            execution_time_ms,
            error: Some(error),
        }
    }
}

/// Simple registry used by the autonomous sidecar.
///
/// The production architecture is broader, but this registry gives the service a
/// real, testable execution path without requiring the full monolithic dependency
/// graph to be re-integrated at once.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AgentRegistry {
    agents: HashMap<String, Vec<String>>,
}

impl AgentRegistry {
    pub fn new() -> Self {
        let mut agents = HashMap::new();
        agents.insert(
            "AutoDiscoveryAgent".to_string(),
            vec!["discover".to_string(), "discovery".to_string(), "scan".to_string()],
        );
        agents.insert(
            "SecurityAgent".to_string(),
            vec!["security".to_string(), "vulnerability".to_string(), "audit".to_string()],
        );
        agents.insert(
            "TestExecutionAgent".to_string(),
            vec!["test".to_string(), "verify".to_string(), "validation".to_string()],
        );
        // WorkspaceWriterAgent: escritura real acotada al workspace
        // (WriteScope::Workspace con exclusión de archivos sensibles).
        // Reemplaza al DocumentationAgent stub de investigation.rs.
        agents.insert(
            "WorkspaceWriterAgent".to_string(),
            vec!["document".to_string(), "docs".to_string(), "writeup".to_string(), "write_docs".to_string()],
        );
        // Fase 1: Agentes críticos
        agents.insert(
            "InsightsAgent".to_string(),
            vec!["insight".to_string(), "architecture".to_string(), "pattern".to_string(), "design".to_string()],
        );
        agents.insert(
            "TechnologyAgent".to_string(),
            vec!["technology".to_string(), "stack".to_string(), "tech".to_string(), "dependency".to_string()],
        );
        agents.insert(
            "NexusAgent".to_string(),
            vec!["route".to_string(), "routing".to_string(), "mesh".to_string(), "load_balance".to_string(), "microservice".to_string()],
        );
        // DIANA - Debt Tracking (CodeQualityAgent deshabilitado por dependencias faltantes)
        agents.insert(
            "DebtTrackerAgent".to_string(),
            vec!["debt".to_string(), "technical_debt".to_string(), "debt_tracking".to_string(), "debt_scan".to_string()],
        );
        agents.insert(
            "AutoRepairAgent".to_string(),
            vec!["repair".to_string(), "fix".to_string(), "auto".to_string(), "correction".to_string()],
        );
        agents.insert(
            "PlanningAgent".to_string(),
            vec!["plan".to_string(), "planning".to_string(), "strategy".to_string(), "roadmap".to_string()],
        );
        agents.insert(
            "PredictionValidationAgent".to_string(),
            vec!["validate_predictors".to_string(), "prediction_validation".to_string(), "no_speculation".to_string()],
        );
        agents.insert(
            "ChronosAgent".to_string(),
            vec!["chronos".to_string(), "build".to_string(), "dag".to_string(), "dependency_resolution".to_string(), "orchestrate_build".to_string()],
        );
        // Fase 1.1: Agentes de Testing REALES (reemplazando mocks)
        agents.insert(
            "IntegrationTestAgent".to_string(),
            vec!["integration".to_string(), "api_tests".to_string(), "db_tests".to_string(), "integration_tests".to_string()],
        );
        agents.insert(
            "E2ETestAgent".to_string(),
            vec!["e2e".to_string(), "end_to_end".to_string(), "playwright".to_string(), "cypress".to_string()],
        );
        agents.insert(
            "PerformanceTestAgent".to_string(),
            vec!["performance".to_string(), "perf".to_string(), "load_test".to_string(), "k6".to_string(), "artillery".to_string()],
        );
        agents.insert(
            "SecurityTestAgent".to_string(),
            vec!["security_scan".to_string(), "audit".to_string(), "vulnerability_scan".to_string()],
        );
        agents.insert(
            "AccessibilityTestAgent".to_string(),
            vec!["a11y".to_string(), "accessibility".to_string(), "wcag".to_string(), "axe".to_string()],
        );
        agents.insert(
            "UnitTestAgent".to_string(),
            vec!["unit".to_string(), "unit_tests".to_string()],
        );
        // Predicción y análisis
        agents.insert(
            "PredictionsAgent".to_string(),
            vec!["predict".to_string(), "prediction".to_string(), "bug_prediction".to_string()],
        );
        agents.insert(
            "CodeAnalysisAgent".to_string(),
            vec!["analyze".to_string(), "analysis".to_string(), "static_analysis".to_string(), "code_quality".to_string()],
        );
        agents.insert(
            "WorkflowAgent".to_string(),
            vec!["workflow".to_string(), "workflow_analysis".to_string(), "bottleneck".to_string()],
        );
        agents.insert(
            "CreativityAgent".to_string(),
            vec!["creativity".to_string(), "creative".to_string(), "refactor_suggest".to_string(), "innovation".to_string()],
        );
        agents.insert(
            "MarketAgent".to_string(),
            vec!["market".to_string(), "market_analysis".to_string(), "trend".to_string(), "benchmark".to_string(), "tam".to_string()],
        );
        agents.insert(
            "CodeGenerationAgent".to_string(),
            vec!["code_generation".to_string(), "generate_code".to_string(), "local_code_generation".to_string()],
        );
        // CommandExecAgent: comandos de SO acotados al workspace (cargo
        // build, ffmpeg, descargas, scripts) — el hueco entre "escribir
        // código" y "correr tests": sin esto el swarm no puede buildear
        // ni ejecutar binarios que él mismo genera.
        agents.insert(
            "CommandExecAgent".to_string(),
            vec!["shell".to_string(), "command".to_string(), "exec_command".to_string(), "run_command".to_string(), "terminal".to_string(), "process".to_string(), "subprocess".to_string(), "cargo_build".to_string(), "ffmpeg".to_string(), "download_file".to_string()],
        );
        // GitAgent: versionado real — status/diff/log/add/commit/push/
        // pull/branch scoped a workspaces. Sin esto el swarm escribía
        // código que nunca se commiteaba.
        agents.insert(
            "GitAgent".to_string(),
            vec!["git".to_string(), "git_status".to_string(), "git_diff".to_string(), "git_commit".to_string(), "git_push".to_string(), "git_pull".to_string(), "git_branch".to_string(), "git_log".to_string(), "version_control".to_string(), "vcs".to_string(), "commit_changes".to_string(), "push_changes".to_string()],
        );
        // ContextAgent: ensamblado de contexto canónico determinista (ms),
        // sin generación LLM — la alternativa rápida al pipeline RAG+Ollama.
        agents.insert(
            "ContextAgent".to_string(),
            vec!["context".to_string(), "context_assembly".to_string(), "retrieve".to_string(), "rag_context".to_string(), "context_pack".to_string()],
        );
        // ContextBrokerAgent: broker multi-fuente — canónico + web (:8087)
        // en paralelo, merge con provenance, handoff vía chain.
        agents.insert(
            "ContextBrokerAgent".to_string(),
            vec!["broker".to_string(), "deep_context".to_string(), "research_context".to_string(), "context_broker".to_string(), "full_context".to_string()],
        );
        agents.insert(
            "WorkspaceWriterAgent".to_string(),
            vec!["document_write".to_string(), "write_document".to_string(), "documentation_write".to_string()],
        );
        // OutputTransformerAgent - mierda → pastel (prioridad máxima)
        agents.insert(
            "OutputTransformerAgent".to_string(),
            vec!["transform_output".to_string(), "auto_route".to_string(), "output_transform".to_string(), "shit_to_cake".to_string()],
        );
        // ObservabilityAgent: cierra el loop write-only de Prometheus/
        // Alertmanager — lee alertas activas + stats del event bus y
        // propone (o dispara, opt-in) remediación en agentes reales.
        agents.insert(
            "ObservabilityAgent".to_string(),
            vec!["observability".to_string(), "sre".to_string(), "alert".to_string(), "alerts".to_string(), "alertmanager".to_string(), "prometheus".to_string(), "oncall".to_string(), "incident".to_string(), "triage".to_string()],
        );
        // ServiceGuardianAgent: auto-reparación real acotada — restart de
        // sidecars allowlisteados con circuit breaker persistido +
        // verificación /health. Nivel 2 del auto-dispatch de
        // ObservabilityAgent (BYEBUT_REPAIR_AUTODISPATCH=on).
        agents.insert(
            "ServiceGuardianAgent".to_string(),
            vec!["service_guardian".to_string(), "guardian".to_string(), "restart_service".to_string(), "self_healing".to_string(), "health_sweep".to_string(), "clear_stale_locks".to_string()],
        );
        // EnvMeshAgent: auditor de variables de entorno — drift entre
        // .env locales, Vercel y Railway contra envs/envs.json.
        agents.insert(
            "EnvMeshAgent".to_string(),
            vec!["env_mesh".to_string(), "env_audit".to_string(), "env_drift".to_string(), "env_sync".to_string(), "secrets_inventory".to_string(), "envvar".to_string(), "environment_variables".to_string(), "dotenv".to_string(), "vercel_envs".to_string(), "railway_vars".to_string()],
        );
        // GroundTruthAgent — corre/reporta el Ground Truth Engine
        // (valuación canónica verified/claimed/dead del repo).
        agents.insert(
            "GroundTruthAgent".to_string(),
            vec!["ground_truth".to_string(), "groundtruth".to_string(), "valuation".to_string(), "valuate".to_string(), "repo_valuation".to_string(), "project_eval".to_string(), "business_metrics".to_string()],
        );
        // DocFreshnessAgent — docs stale + learnings en el olvido.
        agents.insert(
            "DocFreshnessAgent".to_string(),
            vec!["doc_freshness".to_string(), "docs_audit".to_string(), "stale_docs".to_string(), "doc_drift".to_string(), "docs_outdated".to_string(), "documentation_freshness".to_string(), "learnings_dormant".to_string(), "forgotten_learnings".to_string(), "knowledge_resurface".to_string(), "agents_md".to_string()],
        );
        // DocsVerifierAgent — verificación factual de docs/claims propios
        // contra el factcheck service (:8087). Keywords namespaced para no
        // colisionar con "verify"/"validation"→TestExecution ni "docs"→Writer.
        agents.insert(
            "DocsVerifierAgent".to_string(),
            vec!["doc_verify".to_string(), "docs_verify".to_string(), "claim_check".to_string(), "factcheck_docs".to_string(), "verify_claims".to_string(), "docs_factcheck".to_string()],
        );
        agents.insert(
            "ImprovementDiscoveryAgent".to_string(),
            vec!["improvement".to_string(), "improvements".to_string(), "code_improvement".to_string(), "innovation_scan".to_string(), "proposals".to_string(), "suggest_improvements".to_string(), "enhancement_scan".to_string(), "improvement_discovery".to_string()],
        );
        // GuardianBriefingAgent — el "socio" del operador: agrega el
        // estado de TODO el sistema (approvals, event bus, reportes de
        // agentes, checklist legal/token) en un briefing criollo
        // priorizado. NO duplica a los demás agentes: solo lee sus
        // salidas. Determinista, solo lectura.
        agents.insert(
            "GuardianBriefingAgent".to_string(),
            vec!["guardian_briefing".to_string(), "briefing".to_string(), "owner_digest".to_string(), "daily_briefing".to_string(), "launch_readiness".to_string(), "status_digest".to_string(), "token_launch".to_string(), "executive_summary".to_string()],
        );
        // SwarmDigestAgent — síntesis de learnings/outcomes recientes:
        // alimenta el loop learn→plan→execute→learn (el digest aterriza
        // en la battery y rag_inject lo inyecta en tasks futuros).
        agents.insert(
            "SwarmDigestAgent".to_string(),
            vec!["swarm_digest".to_string(), "knowledge_digest".to_string(), "learnings_digest".to_string(), "swarm_learning".to_string(), "meta_learning_digest".to_string(), "battery_synthesis".to_string(), "learning_trends".to_string()],
        );
        agents.insert(
            "FusionDelegateAgent".to_string(),
            vec!["fusion".to_string(), "fusion_delegate".to_string(), "sidekick".to_string(), "multi_model".to_string(), "model_delegate".to_string()],
        );
        agents.insert(
            "AssetGeneratorAgent".to_string(),
            vec!["asset_generation".to_string(), "generate_asset".to_string(), "sprite".to_string(), "tileset".to_string(), "particle".to_string()],
        );
        agents.insert(
            "PluginBuilderAgent".to_string(),
            vec!["plugin_builder".to_string(), "godot_plugin".to_string(), "unity_plugin".to_string(), "game_plugin".to_string()],
        );
        // UptimeSentryAgent: Proof-of-Uptime — sweep de /health de los
        // servicios, firma Ed25519 + hash-chain por checkpoint, POST a
        // Express para el status page público. Scheduler propio
        // (BYEBUT_UPTIME_INTERVAL_SECS, default 60s).
        agents.insert(
            "UptimeSentryAgent".to_string(),
            vec!["uptime".to_string(), "sentry".to_string(), "status_probe".to_string(), "health_monitor".to_string(), "proof_of_uptime".to_string()],
        );
        agents.insert(
            "AssetDiscoveryAgent".to_string(),
            vec!["asset_discovery".to_string(), "inventory".to_string(), "repo_assets".to_string()],
        );
        agents.insert(
            "GapAnalyzerAgent".to_string(),
            vec!["gap_analysis".to_string(), "coverage_gaps".to_string(), "doc_gaps".to_string()],
        );
        agents.insert(
            "RevenueValidatorAgent".to_string(),
            vec!["revenue_validation".to_string(), "monetization_check".to_string(), "billing_readiness".to_string()],
        );
        // ── Staff agents (docs/AGENT_ROLES.md §capa organizativa) ──────
        agents.insert(
            "CoachAgent".to_string(),
            vec!["coach".to_string(), "dev_coach".to_string(), "where_stuck".to_string(), "friction_analysis".to_string(), "stuck_points".to_string()],
        );
        agents.insert(
            "DataAnalystAgent".to_string(),
            vec!["data_analyst".to_string(), "data_query".to_string(), "outcomes_query".to_string(), "dev_metrics".to_string()],
        );
        agents.insert(
            "CiDoctorAgent".to_string(),
            vec!["ci_doctor".to_string(), "flaky_tests".to_string(), "ci_health".to_string(), "build_health".to_string()],
        );
        agents.insert(
            "PerfOptimizerAgent".to_string(),
            vec!["perf_optimizer".to_string(), "latency_optimizer".to_string(), "metric_optimizer".to_string(), "slow_agents".to_string()],
        );
        agents.insert(
            "ComplianceAgent".to_string(),
            vec!["compliance".to_string(), "compliance_engineer".to_string(), "control_evidence".to_string(), "audit_evidence".to_string()],
        );
        agents.insert(
            "ChiefOfStaffAgent".to_string(),
            vec!["chief_of_staff".to_string(), "staff_chief".to_string(), "work_proposals".to_string(), "prioritize_work".to_string()],
        );
        agents.insert(
            "CodeHealthAgent".to_string(),
            vec!["code_health".to_string(), "deps_health".to_string(), "dependency_health".to_string(), "outdated_deps".to_string()],
        );
        agents.insert(
            "WorkflowImporterAgent".to_string(),
            vec!["workflow_importer".to_string(), "import_workflow".to_string(), "agent_import".to_string(), "relevamiento".to_string()],
        );
        agents.insert(
            "InternalToolsAgent".to_string(),
            vec!["internal_tools".to_string(), "tool_smith".to_string(), "internal_tool".to_string(), "scaffold_tool".to_string()],
        );
        agents.insert(
            "MigrationEngineerAgent".to_string(),
            vec!["migration_engineer".to_string(), "migration_exec".to_string(), "db_migration".to_string(), "apply_migration".to_string()],
        );
        agents.insert(
            "PrShepherdAgent".to_string(),
            vec!["pr_shepherd".to_string(), "pr_status".to_string(), "merge_pr".to_string(), "pull_request".to_string()],
        );
        agents.insert(
            "ReleaseTesterAgent".to_string(),
            vec!["release_tester".to_string(), "release_test".to_string(), "regression_suite".to_string(), "release_check".to_string()],
        );
        agents.insert(
            "OracleScribeAgent".to_string(),
            vec!["scribe_notes".to_string(), "decision_log".to_string()],
        );

        agents.insert(
            "ArgosAgent".to_string(),
            vec!["argos".to_string(), "social_guard".to_string(), "detect_manipulation".to_string(), "honeypot".to_string(), "fraud_check".to_string(), "psychological_analysis".to_string(), "assess_resistance".to_string(), "scan_batch".to_string()],
        );

        agents.insert(
            "MathPrimitivesAgent".to_string(),
            vec!["math_optimize_gd".to_string(), "math_bayes".to_string(), "math_least_squares".to_string(), "math_npv".to_string(), "math_kelly".to_string(), "math_montecarlo".to_string(), "math_integrate".to_string(), "math_vector".to_string(), "math_fft".to_string(), "math_pid".to_string(), "math_kirchhoff".to_string(), "math_genetic".to_string(), "math_bigint".to_string()],
        );

        agents.insert(
            "PsiqueAgent".to_string(),
            vec!["mind_model".to_string(), "belief".to_string(), "psique".to_string(), "actor_beliefs".to_string(), "env_signals".to_string(), "signal_sweep".to_string(), "memory".to_string(), "cognition".to_string()],
        );

        agents.insert(
            "SignalAnalystAgent".to_string(),
            vec!["signal_analysis".to_string(), "dataset".to_string(), "data_insight".to_string(), "open_analysis".to_string(), "research".to_string(), "jsonl".to_string(), "analysis".to_string()],
        );

        agents.insert(
            "SpecAgent".to_string(),
            vec!["spec_write".to_string(), "spec_review".to_string(), "capability_invent".to_string(), "spec_from_pendiente".to_string()],
        );

        Self { agents }
    }

    pub fn list_agents(&self) -> Vec<String> {
        let mut names: Vec<String> = self.agents.keys().cloned().collect();
        names.sort();
        names
    }

    /// Devuelve `None` cuando ningún agente registrado matchea el task_type —
    /// antes defaulteaba a WorkflowAgent, lo que ahora (agente real LLM)
    /// disparaba generaciones costosas para tasks sin match.
    pub fn resolve_agent(&self, task: &Task) -> Option<String> {
        self.resolve_agent_rule_based(task)
    }

    /// Rule-based routing determinista: la primera regla que matchea gana.
    ///
    /// NOTA (prediction routing): este método es síncrono y NO puede
    /// consultar al predictor — el routing prediction-based real vive en
    /// el path async del orchestrator (`execute_with_prediction` /
    /// `execute_for_agent`): PredictionClient para riesgo
    /// (bug_probability/performance_risk → fuerza AutoRepair/
    /// PerformanceTest) y PredictionBridge + `agent_instinct` (bandit
    /// sobre agent-performance de :8087) para el winner de familias
    /// sustituibles. Acá solo queda el fallback rule-based honesto.
    fn resolve_agent_rule_based(&self, task: &Task) -> Option<String> {
        let normalized = task.task_type.to_ascii_lowercase();

        if task.task_type.is_empty() {
            return None;
        }

        // OutputTransformerAgent - PRIORIDAD MÁXIMA (mierda → pastel)
        if normalized.contains("transform_output") || normalized.contains("auto_route")
            || normalized.contains("output_transform") || normalized.contains("shit_to_cake")
        {
            return Some("OutputTransformerAgent".to_string());
        }

        // ── Staff agents (docs/AGENT_ROLES.md §capa organizativa) ──────
        // ANTES de TODOS los branches genéricos: keywords namespaced que
        // colisionan con genéricos ("build_health"→build/Chronos,
        // "dependency_health"→dependency/Technology, "bottleneck"→
        // WorkflowAgent, "audit_evidence"→audit/Security, "migration_*"→
        // MigrationValidator, "regression_suite"→regression/Predictions,
        // "release_test"→test/TestExecution, "perf_*"→perf/PerformanceTest).
        if normalized.contains("chief_of_staff") || normalized.contains("staff_chief")
            || normalized.contains("work_proposals") || normalized.contains("prioritize_work")
        {
            return Some("ChiefOfStaffAgent".to_string());
        }
        if normalized.contains("coach") || normalized.contains("where_stuck")
            || normalized.contains("friction_analysis") || normalized.contains("stuck_points")
        {
            return Some("CoachAgent".to_string());
        }
        if normalized.contains("data_analyst") || normalized.contains("data_query")
            || normalized.contains("outcomes_query") || normalized.contains("dev_metrics")
        {
            return Some("DataAnalystAgent".to_string());
        }
        if normalized.contains("ci_doctor") || normalized.contains("flaky_tests")
            || normalized.contains("ci_health") || normalized.contains("build_health")
        {
            return Some("CiDoctorAgent".to_string());
        }
        if normalized.contains("perf_optimizer") || normalized.contains("latency_optimizer")
            || normalized.contains("metric_optimizer") || normalized.contains("slow_agents")
        {
            return Some("PerfOptimizerAgent".to_string());
        }
        if normalized.contains("compliance") || normalized.contains("control_evidence")
            || normalized.contains("audit_evidence")
        {
            return Some("ComplianceAgent".to_string());
        }
        if normalized.contains("code_health") || normalized.contains("deps_health")
            || normalized.contains("dependency_health") || normalized.contains("outdated_deps")
        {
            return Some("CodeHealthAgent".to_string());
        }
        if normalized.contains("workflow_importer") || normalized.contains("import_workflow")
            || normalized.contains("agent_import") || normalized == "relevamiento"
        {
            return Some("WorkflowImporterAgent".to_string());
        }
        if normalized.contains("internal_tool") || normalized.contains("tool_smith")
            || normalized.contains("scaffold_tool")
        {
            return Some("InternalToolsAgent".to_string());
        }
        if normalized.contains("migration_engineer") || normalized.contains("migration_exec")
            || normalized.contains("db_migration") || normalized.contains("apply_migration")
        {
            return Some("MigrationEngineerAgent".to_string());
        }
        if normalized.contains("pr_shepherd") || normalized.contains("pr_status")
            || normalized.contains("merge_pr") || normalized.contains("pull_request")
        {
            return Some("PrShepherdAgent".to_string());
        }
        if normalized.contains("release_tester") || normalized.contains("release_test")
            || normalized.contains("regression_suite") || normalized.contains("release_check")
        {
            return Some("ReleaseTesterAgent".to_string());
        }

        // OracleScribeAgent (forge 2026-12-09)
        if normalized.contains("scribe_notes") {
            return Some("OracleScribeAgent".to_string());
        }

        // ArgosAgent (forge 2026-12-11) — guardia de ingeniería social.
        // task_types namespaced: detect_manipulation, generate_honeypot,
        // assess_resistance, scan_batch + aliases social_guard/fraud_check.
        if normalized.contains("argos") || normalized.contains("social_guard")
            || normalized.contains("detect_manipulation") || normalized.contains("honeypot")
            || normalized.contains("fraud_check") || normalized.contains("psychological_analysis")
            || normalized.contains("assess_resistance") || normalized.contains("scan_batch")
        {
            return Some("ArgosAgent".to_string());
        }

        // MathPrimitivesAgent (2026-12-13) — primitivas ejecutables del
        // rust-math-engine. task_types namespaced math_*: matchean por
        // prefijo exacto para no colisionar con genéricos.
        if normalized.starts_with("math_") {
            return Some("MathPrimitivesAgent".to_string());
        }

        // SimScenarioAgent (fase 4 UniverseSim) — what-ifs del oráculo.
        // task_types namespaced sim_* / what_if: antes que cualquier
        // regla genérica ("simulation" podría colisionar).
        if normalized.starts_with("sim_") || normalized == "what_if" {
            return Some("SimScenarioAgent".to_string());
        }

        // DuoSimAgent — simulación del Duo Engine (dominio duo de UniverseSim).
        // task_types namespaced duo_sim_* / duo_what_if.
        if normalized.starts_with("duo_sim_") || normalized == "duo_what_if" {
            return Some("DuoSimAgent".to_string());
        }

        // PsiqueAgent (forge 2026-12-21)
        if normalized.contains("mind_model") {
            return Some("PsiqueAgent".to_string());
        }

        // SignalAnalystAgent (forge 2026-12-24)
        if normalized.contains("signal_analysis") {
            return Some("SignalAnalystAgent".to_string());
        }

        // SpecAgent (forge 2026-12-25)
        if normalized.contains("spec_write") {
            return Some("SpecAgent".to_string());
        }

        // Fase 1: Prioridad alta para agentes críticos
        if normalized.contains("route") || normalized.contains("routing") || normalized.contains("mesh") || normalized.contains("load_balance") || normalized.contains("microservice") {
            return Some("NexusAgent".to_string());
        }
        if normalized.contains("insight") || normalized.contains("architecture") || normalized.contains("pattern") || normalized.contains("design") {
            return Some("InsightsAgent".to_string());
        }
        // DIANA antes que TechnologyAgent: "technical_debt" contiene "tech"
        // y antes ruteaba incorrectamente a TechnologyAgent.
        if normalized.contains("debt") || normalized.contains("technical_debt") || normalized.contains("debt_tracking") || normalized.contains("debt_scan") {
            return Some("DebtTrackerAgent".to_string());
        }
        if normalized.contains("technology") || normalized.contains("stack") || normalized.contains("tech") || normalized.contains("dependency") {
            return Some("TechnologyAgent".to_string());
        }
        if normalized.contains("validate_predictors") || normalized.contains("prediction_validation") || normalized.contains("no_speculation") {
            return Some("PredictionValidationAgent".to_string());
        }
        if normalized.contains("chronos") || normalized.contains("orchestrate_build") || normalized.contains("dependency_resolution") {
            return Some("ChronosAgent".to_string());
        }
        // Broker ANTES que ContextAgent: "research_context"/"deep_context"
        // contienen "context" y deben rutear al multi-fuente, no al canónico.
        if normalized.contains("broker") || normalized.contains("deep_context")
            || normalized.contains("research_context") || normalized.contains("full_context")
        {
            return Some("ContextBrokerAgent".to_string());
        }
        if normalized.contains("context") || normalized.contains("rag_context")
            || normalized == "retrieve" || normalized.contains("context_pack")
        {
            return Some("ContextAgent".to_string());
        }
        // CommandExecAgent — ANTES del branch "build"→Chronos: "cargo_build"
        // contiene "build" y debe rutear al ejecutor de comandos, no al
        // orquestador de DAGs. "command"/"shell"/"terminal" son broad
        // pero ningún branch anterior los reclama.
        if normalized.contains("exec_command") || normalized.contains("run_command")
            || normalized.contains("cargo_build") || normalized.contains("ffmpeg")
            || normalized.contains("download_file") || normalized == "shell"
            || normalized == "terminal" || normalized == "subprocess"
            || normalized.contains("command")
        {
            return Some("CommandExecAgent".to_string());
        }
        if normalized.contains("build") || normalized.contains("dag") {
            return Some("ChronosAgent".to_string());
        }

        // Agentes rescatados — reglas específicas ANTES de los branches
        // genéricos ("validation"→TestExecution, "docs"→WorkspaceWriter,
        // "search" implícito). "migration_validation" contiene "validation"
        // y antes ruteaba erróneamente a TestExecutionAgent.
        if normalized.contains("migration") {
            return Some("MigrationValidatorAgent".to_string());
        }
        if normalized.contains("compiler_fix") || normalized.contains("fix_compile")
            || normalized.contains("compile_error") || normalized.contains("cargo_check")
        {
            return Some("CompilerFixAgent".to_string());
        }
        if normalized.contains("warning_clean") || normalized.contains("clippy_fix")
            || normalized.contains("clean_warnings")
        {
            return Some("WarningCleanerAgent".to_string());
        }
        if normalized.contains("code_patch") || normalized.contains("surgical_edit")
            || normalized.contains("apply_patch") || normalized == "patch"
        {
            return Some("PatchAgent".to_string());
        }
        if normalized.contains("repo_inspect") || normalized.contains("grep")
            || normalized.contains("code_verification") || normalized == "inspect"
        {
            return Some("RepoInspectorAgent".to_string());
        }
        // GitAgent — versionado real. OJO: NO usar contains("git") a
        // secas ("digitize"/"legitimate" colisionan). Prefijo "git_"
        // cubre git_status/diff/commit/push/pull/branch/log/add.
        if normalized == "git" || normalized.starts_with("git_")
            || normalized.contains("version_control") || normalized == "vcs"
            || normalized.contains("commit_changes") || normalized.contains("push_changes")
        {
            return Some("GitAgent".to_string());
        }
        // RepoProfilerAgent — ANTES de los branches genéricos ("audit"→
        // SecurityAgent, "test"→TestExecutionAgent): el perfil multi-repo
        // y el plan de auditoría son el primer paso de cualquier tasación
        // sobre un repo ajeno (Órbita, AbisaliS...).
        if normalized.contains("repo_profile") || normalized.contains("profile_repo")
            || normalized.contains("repo_domains") || normalized.contains("domain_map")
            || normalized.contains("audit_plan") || normalized.contains("repo_audit_plan")
            || normalized.contains("foreign_repo") || normalized.contains("repo_tasacion")
        {
            return Some("RepoProfilerAgent".to_string());
        }
        // PatentForgeAgent — scan de originalidad/prior-art vía
        // rust-patent-forge (subproceso local). ANTES de genéricos:
        // "patent"/"prior_art" no colisionan pero "originality" sí
        // podría caer en genéricos de análisis.
        if normalized.contains("patent") || normalized.contains("prior_art")
            || normalized.contains("prior-art") || normalized.contains("originality")
            || normalized.contains("ip_scan") || normalized.contains("forge_scan")
        {
            return Some("PatentForgeAgent".to_string());
        }
        if normalized.contains("web_search") || normalized.contains("search_web")
            || normalized.contains("research_web")
        {
            return Some("WebSearchAgent".to_string());
        }
        if normalized.contains("doc_search") || normalized.contains("documentation_search")
            || normalized.contains("api_docs") || normalized.contains("crate_docs")
        {
            return Some("DocumentationAgent".to_string());
        }

        // ObservabilityAgent — antes de los branches genéricos ("test",
        // "security", "performance"): una task "alert_triage" no debe
        // rutear a TestExecutionAgent por contener "triage"/"test".
        if normalized.contains("observability") || normalized.contains("alertmanager")
            || normalized.contains("prometheus") || normalized.contains("oncall")
            || normalized.contains("incident") || normalized.contains("alert_triage")
            || normalized.contains("alert_check") || normalized == "alerts"
            || normalized == "sre" || normalized.starts_with("sre_")
        {
            return Some("ObservabilityAgent".to_string());
        }

        // EnvMeshAgent — antes de branches genéricos: "env"/"secrets" no
        // deben caer en agentes de código. "env" solo por palabra clave
        // compuesta para no atrapar "environment" en otros contextos.
        if normalized.contains("envmesh") || normalized.contains("env_mesh")
            || normalized.contains("env_drift") || normalized.contains("env_audit")
            || normalized.contains("env_sync") || normalized.contains("envvars")
            || normalized.contains("environment_variable")
            || normalized.contains("dotenv") || normalized.contains("secrets_inventory")
            || normalized == "envs" || normalized.starts_with("env_")
        {
            return Some("EnvMeshAgent".to_string());
        }

        // GroundTruthAgent — antes de branches genéricos: "valuation" /
        // "ground_truth" no deben caer en Planning/DocFreshness.
        if normalized.contains("ground_truth") || normalized.contains("groundtruth")
            || normalized.contains("valuation") || normalized.contains("valuate")
            || normalized.contains("project_eval")
        {
            return Some("GroundTruthAgent".to_string());
        }

        // DocFreshnessAgent — antes de branches genéricos de docs/code:
        // "docs"/"documentation" a secas pueden ser DocumentationAgent;
        // acá solo freshness/stale/dormant explícitos.
        if normalized.contains("doc_freshness") || normalized.contains("docfreshness")
            || normalized.contains("docs_audit") || normalized.contains("stale_doc")
            || normalized.contains("doc_drift") || normalized.contains("docs_outdated")
            || normalized.contains("documentation_freshness")
            || normalized.contains("learnings_dormant") || normalized.contains("forgotten_learning")
            || normalized.contains("knowledge_resurface")
        {
            return Some("DocFreshnessAgent".to_string());
        }

        // DocsVerifierAgent — ANTES de los branches genéricos "verify"/
        // "validation"→TestExecutionAgent y "docs"→WorkspaceWriterAgent:
        // "verify_claims" contiene "verify" y "docs_verify" contiene "docs".
        if normalized.contains("doc_verify") || normalized.contains("docs_verify")
            || normalized.contains("claim_check") || normalized.contains("factcheck_docs")
            || normalized.contains("verify_claims") || normalized.contains("docs_factcheck")
        {
            return Some("DocsVerifierAgent".to_string());
        }

        // FusionDelegateAgent — ANTES de branches genéricos: "fusion"/
        // "sidekick"/"multi_model" no deben caer en otros agentes.
        if normalized.contains("fusion") || normalized.contains("sidekick")
            || normalized.contains("multi_model") || normalized.contains("model_delegate")
        {
            return Some("FusionDelegateAgent".to_string());
        }

        if normalized.contains("unity_plugin") || normalized.contains("godot_plugin")
            || normalized.contains("plugin_builder") || normalized.contains("game_plugin")
        {
            return Some("PluginBuilderAgent".to_string());
        }
        if normalized.contains("asset_generation") || normalized.contains("generate_asset")
            || normalized == "sprite" || normalized == "tileset" || normalized == "particle"
        {
            return Some("AssetGeneratorAgent".to_string());
        }

        // SwarmDigestAgent — antes del branch de GuardianBriefingAgent:
        // "swarm_digest"/"knowledge_digest" no deben confundir con el
        // briefing ejecutivo del operador (audiencia distinta).
        if normalized.contains("swarm_digest") || normalized.contains("knowledge_digest")
            || normalized.contains("learnings_digest") || normalized.contains("swarm_learning")
            || normalized.contains("meta_learning_digest") || normalized.contains("battery_synthesis")
            || normalized.contains("learning_trends")
        {
            return Some("SwarmDigestAgent".to_string());
        }

        // GuardianBriefingAgent — antes de los branches genéricos:
        // "briefing"/"digest"/"launch_readiness" no deben caer en
        // agentes de código/test. "guardian" a secas NO entra acá
        // (ese es ServiceGuardianAgent/SecurityAgent).
        if normalized.contains("guardian_briefing") || normalized.contains("briefing")
            || normalized.contains("owner_digest") || normalized.contains("daily_briefing")
            || normalized.contains("launch_readiness") || normalized.contains("status_digest")
            || normalized.contains("token_launch") || normalized == "briefing"
        {
            return Some("GuardianBriefingAgent".to_string());
        }

        // CasinoGameAgent — antes de los branches genéricos ("game" podría
        // caer en creativity/codegen; "crash"/"slot" no tienen branch propio).
        // Play-money/B2B únicamente.
        if normalized.contains("casino") || normalized.contains("slot")
            || normalized.contains("roulette") || normalized.contains("crash_game")
            || normalized.contains("game_creator") || normalized.contains("slot_machine")
        {
            return Some("CasinoGameAgent".to_string());
        }

        // Agentes de testing especializados — antes del branch genérico
        // "test" (que rutea a TestExecutionAgent/OMNI-TEST).
        // "unit" solo con límites de palabra: "community"/"opportunity"
        // contienen "unit" como substring y NO deben rutear acá.
        let is_unit_task = normalized == "unit"
            || normalized.starts_with("unit_")
            || normalized.ends_with("_unit")
            || normalized.contains("unit_test")
            || normalized.contains("unittest")
            || normalized.contains("unit-test")
            || normalized.contains("unit test");
        if is_unit_task {
            return Some("UnitTestAgent".to_string());
        }
        if normalized.contains("integration") {
            return Some("IntegrationTestAgent".to_string());
        }
        if normalized.contains("e2e") || normalized.contains("end_to_end") || normalized.contains("playwright") || normalized.contains("cypress") {
            return Some("E2ETestAgent".to_string());
        }
        if normalized.contains("performance") || normalized.contains("perf") || normalized.contains("load_test") || normalized.contains("k6") || normalized.contains("artillery") {
            return Some("PerformanceTestAgent".to_string());
        }
        if normalized.contains("security_scan") || normalized.contains("vulnerability_scan") {
            return Some("SecurityTestAgent".to_string());
        }
        if normalized.contains("a11y") || normalized.contains("accessibility") || normalized.contains("wcag") || normalized.contains("axe") {
            return Some("AccessibilityTestAgent".to_string());
        }

        // Panel de predicciones (predictions.rs) — antes implementados
        // pero inalcanzables por HTTP.
        if normalized.contains("analyze") || normalized.contains("analysis") || normalized.contains("static_analysis") || normalized.contains("code_quality") || normalized.contains("complexity") {
            return Some("CodeAnalysisAgent".to_string());
        }
        if normalized.contains("predict") || normalized.contains("bug_prediction") || normalized.contains("regression") {
            return Some("PredictionsAgent".to_string());
        }
        if normalized.contains("workflow") || normalized.contains("bottleneck") {
            return Some("WorkflowAgent".to_string());
        }
        if normalized.contains("creativ") || normalized.contains("refactor") {
            return Some("CreativityAgent".to_string());
        }
        if normalized.contains("market") || normalized.contains("trend") || normalized.contains("benchmark") || normalized.contains("tam") {
            return Some("MarketAgent".to_string());
        }
        if normalized.contains("code_generation") || normalized.contains("generate_code") || normalized.contains("local_code_generation") {
            return Some("CodeGenerationAgent".to_string());
        }

        // ImprovementDiscoveryAgent — antes de los branches genéricos:
        // "improvement"/"innovation"/"proposals" no deben caer en
        // InsightsAgent ("insight"/"pattern") ni CreativityAgent.
        if normalized.contains("improvement") || normalized.contains("code_improvement")
            || normalized.contains("innovation_scan") || normalized.contains("proposals")
            || normalized.contains("suggest_improvements") || normalized.contains("enhancement_scan")
            || normalized == "innovate"
        {
            return Some("ImprovementDiscoveryAgent".to_string());
        }

        // CompassAgent — ANTES de branches genéricos: "compass"/"heading"/
        // "network_health" no deben caer en agentes de código/test.
        if normalized.contains("compass") || normalized.contains("network_compass")
            || normalized.contains("strategic_heading") || normalized.contains("swarm_compass")
            || normalized == "compass_state" || normalized == "compass_sweep"
        {
            return Some("CompassAgent".to_string());
        }

        if normalized.contains("asset_discovery") || normalized == "inventory" || normalized == "repo_assets" {
            return Some("AssetDiscoveryAgent".to_string());
        }
        if normalized.contains("gap_analysis") || normalized.contains("coverage_gaps") || normalized.contains("doc_gaps") {
            return Some("GapAnalyzerAgent".to_string());
        }
        if normalized.contains("revenue_validation") || normalized.contains("monetization_check") || normalized.contains("billing_readiness") {
            return Some("RevenueValidatorAgent".to_string());
        }

        // WiringAuditAgent / SemanticReviewAgent — ANTES del branch
        // genérico "audit"→SecurityAgent: "wiring_audit" contiene "audit"
        // y antes caía en SecurityAgent (bug detectado por agent_contracts
        // 2026-11-20). SemanticReviewAgent no tenía aliases de routing.
        if normalized.contains("wiring_audit") || normalized.contains("wiring")
            || normalized == "audit_wiring"
        {
            return Some("WiringAuditAgent".to_string());
        }
        if normalized.contains("semantic_review") || normalized.contains("dead_code_review")
            || normalized.contains("code_dead_review")
        {
            return Some("SemanticReviewAgent".to_string());
        }
        // code_review genérico (auditoría 2026-12-20: "No agent matches
        // task_type 'code_review'"). SemanticReviewAgent es el reviewer
        // de código no-diff; diffs específicos siguen yendo a
        // DiffReviewAgent (branch propio más abajo).
        if normalized == "code_review" || normalized == "review_code" {
            return Some("SemanticReviewAgent".to_string());
        }

        // Agentes registrados en el keyword-map que no tenían branch de
        // routing (auditoría 2026-12-20: task_type explícito → 404).
        // Keywords acotados a las namespaced del registry — nada de
        // "fix"/"auto"/"scan" a secas (demasiado broad, colisionan).
        if normalized.contains("auto_repair") || normalized.contains("self_repair")
            || normalized == "repair" || normalized.contains("correction")
        {
            return Some("AutoRepairAgent".to_string());
        }
        if normalized.contains("planning") || normalized == "plan"
            || normalized.contains("roadmap") || normalized == "strategy"
            || normalized.contains("decompose_goal")
        {
            return Some("PlanningAgent".to_string());
        }
        if normalized.contains("service_guardian") || normalized == "guardian"
            || normalized.contains("restart_service") || normalized.contains("self_healing")
            || normalized.contains("health_sweep") || normalized.contains("clear_stale_locks")
        {
            return Some("ServiceGuardianAgent".to_string());
        }
        if normalized.contains("uptime") || normalized.contains("sentry")
            || normalized.contains("status_probe") || normalized.contains("health_monitor")
            || normalized.contains("proof_of_uptime")
        {
            return Some("UptimeSentryAgent".to_string());
        }
        if normalized.contains("diff_review") || normalized.contains("review_diff") {
            return Some("DiffReviewAgent".to_string());
        }
        if normalized.contains("browser") {
            return Some("BrowserAgent".to_string());
        }
        if normalized.contains("auto_discovery") || normalized.contains("discover")
            || normalized.contains("discovery")
        {
            return Some("AutoDiscoveryAgent".to_string());
        }

        // WorkspaceWriterAgent modo generativo (rehab codegen 2026-12-22):
        // task_types namespaced para pedir archivos autorados por LLM
        // (:8092) sin colisionar con CodeGenerationAgent (grado C bloqueado
        // por silicon). Requiere parameters.generate=true + instruction.
        if normalized.starts_with("llm_write") || normalized.starts_with("file_generate")
            || normalized.starts_with("author_file") || normalized.starts_with("generate_file")
        {
            return Some("WorkspaceWriterAgent".to_string());
        }

        if normalized.contains("security") || normalized.contains("vulnerability") || normalized.contains("audit") {
            return Some("SecurityAgent".to_string());
        }
        if normalized.contains("test") || normalized.contains("verify") || normalized.contains("validation") {
            return Some("TestExecutionAgent".to_string());
        }
        if normalized.contains("document") || normalized.contains("readme") || normalized.contains("docs") || normalized.contains("write") {
            return Some("WorkspaceWriterAgent".to_string());
        }

        None
    }

    /// Extrae el dominio de predicción desde el task_type para consultas al predictor.
    /// IP #3: Multi-Agent Coordination con Prediction-Based Routing.
    fn extract_domain_from_task(&self, task_type: &str) -> String {
        let normalized = task_type.to_ascii_lowercase();

        // Mapeo de task_types a dominios de predicción
        if normalized.contains("debt") || normalized.contains("technical_debt") {
            "technical_debt".to_string()
        } else if normalized.contains("test") || normalized.contains("verify") || normalized.contains("validation") {
            "testing".to_string()
        } else if normalized.contains("performance") || normalized.contains("perf") {
            "performance".to_string()
        } else if normalized.contains("security") || normalized.contains("vulnerability") {
            "security".to_string()
        } else if normalized.contains("build") || normalized.contains("compile") {
            "build".to_string()
        } else if normalized.contains("predict") || normalized.contains("bug") {
            "bug_prediction".to_string()
        } else {
            "general".to_string()
        }
    }
}

/// Sugiere continuaciones concretas tras la ejecución de un agente.
/// Cada paso referencia un agente/engine REAL del registry — nada de
/// placeholders. El formato es ejecutable: `via` indica el endpoint.
fn next_steps_for(agent_name: &str, success: bool, result: &serde_json::Value) -> Vec<serde_json::Value> {
    let mut steps: Vec<serde_json::Value> = Vec::new();
    let push = |steps: &mut Vec<serde_json::Value>, action: &str, via: &str, hint: &str| {
        steps.push(serde_json::json!({
            "action": action,
            "via": via,
            "hint": hint,
        }));
    };

    if !success {
        push(&mut steps,
            "Revisar el error y reintentar con parámetros corregidos",
            "POST /api/v1/subagents/execute",
            "El resultado incluye `error` — ajustar task_type/parameters o pasar agent_name explícito");
        return steps;
    }

    match agent_name {
        "AutoDiscoveryAgent" => {
            push(&mut steps, "Analizar deuda técnica del repo", "POST /api/v1/subagents/engine/debt/execute", "DebtTrackerAgent (DIANA) escanea AST");
            push(&mut steps, "Auditar seguridad", "POST /api/v1/subagents/engine/guardian/execute", "SecurityAgent/GUARDIAN");
        }
        "DebtTrackerAgent" => {
            push(&mut steps, "Planificar remediación priorizada", "POST /api/v1/subagents/execute {\"agent_name\":\"PlanningAgent\"}", "PlanningAgent consulta al predictor :8087");
            push(&mut steps, "Verificar que los fixes no rompan tests", "POST /api/v1/subagents/engine/unit-test/execute {\"parameters\":{\"target_path\":\".\"}}", "UnitTestAgent ejecuta cargo/npm/pytest real");
        }
        "CodeAnalysisAgent" => {
            push(&mut steps, "Escaneo AST profundo de deuda", "POST /api/v1/subagents/engine/debt/execute", "DIANA complementa las métricas regex");
            push(&mut steps, "Validar migraciones SQL si hay cambios de schema", "POST /api/v1/subagents/engine/migration-validator/execute", "MigrationValidatorAgent");
        }
        "CompilerFixAgent" => {
            push(&mut steps, "Aplicar el fix sugerido y re-verificar", "POST /api/v1/subagents/engine/compiler-fix/execute", "Reenviar con run_cargo_check=true tras editar");
            push(&mut steps, "Limpiar warnings restantes", "POST /api/v1/subagents/engine/warning-cleaner/execute", "WarningCleanerAgent (rustfmt+clippy --fix)");
        }
        "WarningCleanerAgent" => {
            push(&mut steps, "Re-ejecutar cargo check para confirmar 0 errores", "POST /api/v1/subagents/engine/compiler-fix/execute", "CompilerFixAgent valida compilación");
        }
        "MigrationValidatorAgent" => {
            if result.get("valid").and_then(|v| v.as_bool()) == Some(false) {
                push(&mut steps, "Corregir los syntax_errors reportados y re-validar", "POST /api/v1/subagents/engine/migration-validator/execute", "Leer result.syntax_errors");
            } else {
                push(&mut steps, "Aplicar la migración y correr tests de integración", "POST /api/v1/subagents/engine/integration-test/execute", "IntegrationTestAgent");
            }
        }
        "UnitTestAgent" | "IntegrationTestAgent" | "E2ETestAgent" | "PerformanceTestAgent" | "AccessibilityTestAgent" | "TestExecutionAgent" => {
            let passed = result.get("passed").or_else(|| result.get("all_passed")).and_then(|v| v.as_bool()).unwrap_or(false);
            if passed {
                push(&mut steps, "Registrar el resultado en el loop de aprendizaje", "POST :8087 /api/v1/predictions/agent-performance/record", "Automático vía PredictionBridge; el score mejora las próximas rutas");
            } else {
                push(&mut steps, "Depurar el fallo: output tail en result.output", "POST /api/v1/subagents/engine/compiler-fix/execute", "Si es error de compilación, CompilerFixAgent lo parsea");
            }
        }
        "ContextBrokerAgent" => {
            push(&mut steps, "Generar respuesta con el contexto ensamblado", "chain: ContextBrokerAgent → PredictionsAgent con context_from_previous:true", "result.context ya incluye canónico + evidencia web deduplicada");
            push(&mut steps, "Solo canónico (sin web) si :8087 está caído", "POST /api/v1/subagents/execute {\"agent_name\":\"ContextAgent\"}", "~22ms; el broker ya degrada solo pero esto es más directo");
        }
        "ContextAgent" => {
            push(&mut steps, "Sintetizar el contexto con un LLM (opcional, lento en CPU)", "POST /api/v1/subagents/execute {\"agent_name\":\"PredictionsAgent\",\"parameters\":{\"mode\":\"llm\"}}", "Solo si se necesita texto generado; result.context ya es el few-shot listo");
            push(&mut steps, "Reintentar con más ejemplos o semantic=true", "POST /api/v1/subagents/execute {\"agent_name\":\"ContextAgent\",\"parameters\":{\"k\":15,\"semantic\":true}}", "k default 8 (max 25); semantic usa embeddings nomic-embed-text");
        }
        "PredictionsAgent" => {
            push(&mut steps, "Profundizar con interpretación LLM", "POST :8087 /api/v1/predictions/research/query {\"interpret\":true}", "Síntesis + autocrítica sobre los findings");
        }
        "PlanningAgent" => {
            if let Some(steps_json) = result.get("steps").or_else(|| result.get("plan")).and_then(|v| v.as_array()) {
                if !steps_json.is_empty() {
                    push(&mut steps, "Ejecutar el plan paso a paso vía execute_pipeline", "POST /api/v1/subagents/pipeline", "Cada step referencia un agente registrado");
                }
            }
        }
        "CodeGenerationAgent" | "WorkspaceWriterAgent" => {
            push(&mut steps, "Verificar el código generado", "POST /api/v1/subagents/engine/compiler-fix/execute", "cargo check sobre el workspace");
            push(&mut steps, "Correr tests del archivo generado", "POST /api/v1/subagents/engine/unit-test/execute", "UnitTestAgent con target_path");
        }
        "SecurityAgent" | "SecurityTestAgent" => {
            push(&mut steps, "Priorizar y remediar vulnerabilidades", "POST /api/v1/subagents/engine/spark/execute", "AutoRepairAgent genera findings accionables");
        }
        "NexusAgent" => {
            push(&mut steps, "Ejecutar la tarea ruteada en el agente sugerido", "POST /api/v1/subagents/execute", "Usar agent_name del resultado de routing");
        }
        "WebSearchAgent" => {
            push(&mut steps, "Profundizar con interpretación LLM + destilar al dataset", "POST :8087 /api/v1/predictions/research/query {\"interpret\":true}", "Síntesis + autocrítica; learn=true alimenta research_learnings.jsonl");
            push(&mut steps, "Buscar documentación técnica específica", "POST /api/v1/subagents/engine/documentation/execute", "DocumentationAgent con doc_source=rust|js|ms|python");
        }
        "DocumentationAgent" => {
            push(&mut steps, "Interpretar los hallazgos con el LLM local", "POST :8087 /api/v1/predictions/research/query {\"interpret\":true}", "Genera síntesis en español y la registra como learning");
        }
        "ChronosAgent" => {
            push(&mut steps, "Resolver conflictos de dependencias detectados", "POST /api/v1/subagents/execute {\"task_type\":\"dependency_resolution\"}", "ChronosAgent auto_workspace");
        }
        "PredictionValidationAgent" => {
            push(&mut steps, "Revisar changes_made y aplicar validación", "ver result.changes_made por predictor", "Política NO ESPECULACIÓN: solo datos reales");
        }
        "ImprovementDiscoveryAgent" => {
            if let Some(props) = result.get("top_proposals").and_then(|v| v.as_array()) {
                if let Some(top) = props.first() {
                    let pid = top.get("pattern_id").and_then(|v| v.as_str()).unwrap_or("?");
                    let exec = top.get("suggested_executor").and_then(|v| v.as_str()).unwrap_or("?");
                    push(&mut steps, &format!("Ejecutar la propuesta top ({pid}) con {}", exec), "POST /api/v1/subagents/execute", "La card incluye files/evidence/predicted_effect — verificar antes de actuar");
                    push(&mut steps, "Tras ejecutar, registrar outcome para aprender", "mode=record_outcome con pattern_id + outcome", "Cierra el loop: el score del patrón se pondera por éxito histórico");
                    push(&mut steps, "Re-correr el scan para ver el ranking actualizado", "POST /api/v1/subagents/execute {\"agent_name\":\"ImprovementDiscoveryAgent\"}", "reports/improvements-latest.json se regenera");
                }
            }
        }
        "CompassAgent" => {
            push(&mut steps, "Leer el rumbo y los gaps del último sweep", "parameters.mode=\"fields\"", "CompassState: heading + 4 scores + gaps con evidencia");
            push(&mut steps, "Si hay gaps accionables, encadenar con el agente del área", "POST /api/v1/subagents/execute", "wiring→WiringAuditAgent, docs→DocFreshnessAgent, co-producción→duo pairs");
            push(&mut steps, "Para forzar lectura fresca de todo el stack", "parameters.mode=\"sweep\"", "POST /api/v1/compass/sweep vía CompassAgent (~10s)");
        }
        "DocFreshnessAgent" => {
            push(&mut steps, "Para cada doc stale: agregar ADDENDUM fechado (nunca reescribir)", "editar docs/*.md + AGENTS.md", "Convención del repo: disco > AGENTS.md > memoria");
            push(&mut steps, "Para learnings dormidos de alta confianza: pasarlos a la watchlist del battery regulator", "POST :8087 /api/v1/battery/balance (body opcional {\"domains\":[\"<dominio>\"]}) o revisar battery_regulator.rs", "El regulator equilibra dominios bajo BYEBUT_BATTERY_MIN_DOMAIN");
            push(&mut steps, "Re-correr el audit tras los addendums", "POST /api/v1/subagents/execute {\"agent_name\":\"DocFreshnessAgent\"}", "Verificar que docs_stale baja en reports/doc-freshness-*.json");
        }
        "FusionDelegateAgent" => {
            push(&mut steps, "Continuar la sesión fusion con más turnos", "POST /api/v1/subagents/execute {\"agent_name\":\"FusionDelegateAgent\",\"parameters\":{\"session_id\":\"<id>\",\"input\":\"...\"}}", "result.session_id permite multi-turno; el main+sidekick mantienen contexto en :8092");
            push(&mut steps, "Delegación pura al sidekick barato", "mode=\"delegate\" en parameters", "Salta el loop del main — más rápido para subtareas mecánicas");
        }
        "DocsVerifierAgent" => {
            push(&mut steps, "Si hay claims contradichos, auditar freshness estructural", "POST /api/v1/subagents/execute {\"agent_name\":\"DocFreshnessAgent\"}", "Cruzar docs vs disco y registry");
            push(&mut steps, "Registrar learnings de verificación en battery", "mode=\"verify_and_learn\" en parameters", "Guarda learnings verificados en docs:factcheck");
        }
        "AssetDiscoveryAgent" => {
            push(&mut steps, "Analizar gaps de cobertura y documentación sobre activos descubiertos", "POST /api/v1/subagents/execute {\"agent_name\":\"GapAnalyzerAgent\"}", "Calcula código sin tests ni docs");
        }
        "GapAnalyzerAgent" => {
            push(&mut steps, "Cubrir archivos sin tests detectados", "POST /api/v1/subagents/execute {\"agent_name\":\"UnitTestAgent\"}", "Aumentar cobertura verificable");
        }
        "RevenueValidatorAgent" => {
            push(&mut steps, "Verificar claims públicos de pricing/billing con factcheck", "POST /api/v1/subagents/execute {\"agent_name\":\"DocsVerifierAgent\"}", "Doctrina KeepHonest sobre pricing");
        }
        name if name.ends_with("Agent") => {
            // Fallback genérico para agentes del panel RAG y futuros:
            push(&mut steps, "Encadenar con un agente complementario", "POST /api/v1/subagents/execute", "Ver /api/v1/subagents/agents para el registry completo");
        }
        _ => {}
    }

    steps
}

/// Execution orchestrator for dispatching a task to the correct agent.
///
/// # Excellence Level
/// - Consulta predictor antes de cada ejecución (<500ms)
/// - Si predictor indica riesgo crítico: bloquea y reporta
/// - Ejecución secuencial en pipeline (Ford assembly line pattern)
/// - Caché Redis para resultados (Fase 2: Scalability)
/// - PredictionBridge integration for routing optimization
pub struct SubagentOrchestrator {
    registry: AgentRegistry,
    agents: HashMap<String, Box<dyn Subagent>>,
    predictor: Option<crate::services::PredictorService>,
    prediction_bridge: Option<Arc<crate::learning::PredictionBridge>>,
    cache: Option<Arc<RedisCache>>,
    carbon_engine: Arc<CarbonEngine>,
    /// Strategy Gate: portfolio de objetivos de negocio (.harness/strategy).
    /// `None` si el archivo falta o no parsea — el gate degrada a advisory
    /// sin bloquear nada.
    strategy_gate: Option<strategy_gate::StrategyGate>,
}

// Carbon engine global para tracking persistente
pub static GLOBAL_CARBON_ENGINE: std::sync::OnceLock<Arc<CarbonEngine>> = std::sync::OnceLock::new();

impl SubagentOrchestrator {
    pub fn new() -> Self {
        Self::with_prediction_bridge(None)
    }

    pub fn with_prediction_bridge(bridge: Option<Arc<crate::learning::PredictionBridge>>) -> Self {
        let mut agents: HashMap<String, Box<dyn Subagent>> = HashMap::new();

        // Registrar agentes disponibles (MVP - expandir a 41 gradualmente)
        agents.insert("AutoDiscoveryAgent".to_string(), Box::new(autodiscovery::AutoDiscoveryAgent));
        agents.insert("SecurityAgent".to_string(), Box::new(security_agent::SecurityAgent::new()));
        // TestExecutionAgent real: integración OMNI-TEST (rust_shared_modules::omni_test).
        agents.insert("TestExecutionAgent".to_string(), Box::new(test_execution_agent::TestExecutionAgent::new()));
        // Panel de predicciones (predictions.rs): agentes RAG/Llm reales que
        // estaban implementados pero NO registrados → inalcanzables por HTTP.
        agents.insert("CodeAnalysisAgent".to_string(), Box::new(predictions::CodeAnalysisAgent));
        agents.insert("PredictionsAgent".to_string(), Box::new(predictions::PredictionsAgent::new()));
        agents.insert("WorkflowAgent".to_string(), Box::new(predictions::PanelRagAgent::workflow()));
        agents.insert("CreativityAgent".to_string(), Box::new(predictions::PanelRagAgent::creativity()));
        // Agentes de testing especializados (testing.rs): ejecutan runners
        // reales (cargo/npm/pytest/go) con timeout — el header "[SIMULATED]"
        // del archivo está desactualizado.
        agents.insert("UnitTestAgent".to_string(), Box::new(testing::UnitTestAgent));
        // CommandExecAgent: spawn directo de comandos con cwd scoping por
        // WorkspaceRegistry + denylist catastrofica + timeout clamp.
        agents.insert("CommandExecAgent".to_string(), Box::new(command_exec_agent::CommandExecAgent));
        // GitAgent: ops git allowlisteadas scoped a WorkspaceRegistry +
        // denylist destructiva + confirm obligatorio en ops mutantes.
        // Cierra el loop write→commit→push que faltaba para PR workflow.
        agents.insert("GitAgent".to_string(), Box::new(git_agent::GitAgent));
        agents.insert("IntegrationTestAgent".to_string(), Box::new(testing::IntegrationTestAgent));
        agents.insert("E2ETestAgent".to_string(), Box::new(testing::E2ETestAgent));
        agents.insert("PerformanceTestAgent".to_string(), Box::new(testing::PerformanceTestAgent));
        agents.insert("SecurityTestAgent".to_string(), Box::new(testing::SecurityTestAgent));
        agents.insert("AccessibilityTestAgent".to_string(), Box::new(testing::AccessibilityTestAgent));
        // Agentes de búsqueda reales (:8087 research/query → 19 proveedores públicos).
        // Reemplazan los stubs hardcodeados de investigation.rs (_attic/).
        agents.insert("WebSearchAgent".to_string(), Box::new(search_agents::WebSearchAgent));
        agents.insert("DocumentationAgent".to_string(), Box::new(search_agents::DocumentationAgent));
        // WiringAuditAgent: detector de wiriado real → GET /api/v1/wiring-audit
        // en Express (:3102), que corre scripts/wiring-audit/audit-wiring.mjs.
        agents.insert("WiringAuditAgent".to_string(), Box::new(wiring_audit_agent::WiringAuditAgent));
        // CompassAgent: delegate del ByeBut Compass (Express
        // /api/v1/compass/*, auth x-sidecar-key) — el "sentido
        // direccional" del swarm: estado, sweep, gaps, estrategia.
        agents.insert("CompassAgent".to_string(), Box::new(compass_agent::CompassAgent));
        // SemanticReviewAgent: review semántica de código muerto —
        // clasifica archivos unreachable/dead por INTENCIÓN (header +
        // path) en wire_learning/impact/security/studio/devtools vs
        // prune_deprecated/fragment/blocked. Determinista, sin LLM.
        agents.insert(
            "SemanticReviewAgent".to_string(),
            Box::new(semantic_review_agent::SemanticReviewAgent),
        );
        // ImprovementDiscoveryAgent: motor de descubrimiento de mejoras
        // determinístico — señales del workspace + catálogo de patrones +
        // stats de outcomes → proposal cards rankeadas con predicted_effect
        // verificable. Sin LLM; alimenta el loop predict→execute→learn.
        agents.insert(
            "ImprovementDiscoveryAgent".to_string(),
            Box::new(improvement_discovery_agent::ImprovementDiscoveryAgent),
        );
        // DiffReviewAgent: review de diffs reales vía Ollama local —
        // cubre el rol "review these changes" que SemanticReviewAgent
        // (dead-code analyzer) no cubre (gap detectado 2026-11-20).
        agents.insert(
            "DiffReviewAgent".to_string(),
            Box::new(diff_review_agent::DiffReviewAgent::new()),
        );
        // RepoInspectorAgent: grep determinista del workspace — verificación
        // real de endpoints/env vars para el wiring audit (2026-11-13).
        agents.insert("RepoInspectorAgent".to_string(), Box::new(repo_inspector_agent::RepoInspectorAgent));
        // RepoProfilerAgent: perfil determinista multi-repo (identidad,
        // stack, dominios, métricas) + plan de auditoría con criterios de
        // aceptación medibles — agnóstico a la estructura del repo, para
        // tasar repos ajenos (Órbita/ssgrok-workspace, AbisaliS...).
        agents.insert("RepoProfilerAgent".to_string(), Box::new(repo_profiler_agent::RepoProfilerAgent));
        // PatentForgeAgent: wrapper del crate rust-patent-forge — scan de
        // originalidad/prior-art con sello Merkle por repo (multi-repo via
        // resolve_target compartido). Artefactos a reports/, nunca dentro
        // del repo escaneado (--out/--ledger-dir).
        agents.insert("PatentForgeAgent".to_string(), Box::new(patent_forge_agent::PatentForgeAgent));
        // BrowserAgent: browser headless via Playwright (scripts/browser-agent.mjs)
        // — navigate/screenshot/console/eval/click/type. QA visual del swarm.
        agents.insert("BrowserAgent".to_string(), Box::new(browser_agent::BrowserAgent));
        // Panel de predicciones unificado (PanelRagAgent — 5 instancias del
        // mismo código con foco distinto; antes 5 structs duplicados).
        agents.insert("InsightsAgent".to_string(), Box::new(predictions::PanelRagAgent::insights()));
        agents.insert("TechnologyAgent".to_string(), Box::new(predictions::PanelRagAgent::technology()));
        agents.insert("MarketAgent".to_string(), Box::new(predictions::PanelRagAgent::market()));
        // ContextAgent: retrieval canónico determinista sin LLM (~ms) —
        // devuelve contexto ensamblado para consumo directo o como
        // few-shot de un LLM externo/opcional.
        agents.insert("ContextAgent".to_string(), Box::new(context_agent::ContextAgent));
        // ContextBrokerAgent: delega en paralelo a canónico + web (:8087)
        // y devuelve el paquete de contexto unificado para handoff.
        agents.insert("ContextBrokerAgent".to_string(), Box::new(context_broker::ContextBrokerAgent));
        agents.insert("NexusAgent".to_string(), Box::new(nexus_agent::NexusAgent::new()));
        // DIANA - DebtTrackerAgent (CodeQualityAgent deshabilitado por dependencias faltantes)
        agents.insert("DebtTrackerAgent".to_string(), Box::new(debt_tracker::DebtTrackerAgent::new()));
        // Fase 2: Agentes adicionales (solo los que no requieren dependencias complejas)
        agents.insert("AutoRepairAgent".to_string(), Box::new(auto_repair_agent::AutoRepairAgent::new()));
        agents.insert("PlanningAgent".to_string(), Box::new(planning_agent::PlanningAgent::new()));
        // Prediction Validation Agent - NO ESPECULACIÓN policy
        agents.insert("PredictionValidationAgent".to_string(), Box::new(prediction_validation_agent::PredictionValidationAgent::new()));
        // CHRONOS - orquestación de builds (resolution + conflictos + DAG + BICC)
        agents.insert("ChronosAgent".to_string(), Box::new(chronos_agent::ChronosAgent::new()));
        // WorkspaceRegistry: roots de escritura autorizados. Default =
        // un solo root (el monorepo) — idéntico a antes. Con
        // BYEBUT_WORKSPACE_ROOTS se agregan roots extra (productos-sonda:
        // AbisaliS, ConsenShield...) seleccionables por `parameters.workspace`.
        let workspace_registry = workspace_registry::WorkspaceRegistry::from_env();
        if workspace_registry.len() > 1 {
            tracing::info!(
                "workspace_registry: {} roots registrados: {:?}",
                workspace_registry.len(),
                workspace_registry.names()
            );
        }
        // CodeGenerationAgent: generación local vía Ollama + escritura real acotada
        // (WorkspaceWriterAgent con WriteScope::Workspace + allowlist explícita por tarea).
        // Solo escribe paths relativos no sensibles dentro del workspace root.
        let workspace_root = workspace_registry.primary();
        match code_generation_agent::CodeGenerationAgent::with_registry(workspace_registry.clone()) {
            Ok(agent) => {
                agents.insert("CodeGenerationAgent".to_string(), Box::new(agent));
            }
            Err(error) => {
                tracing::warn!("CodeGenerationAgent no registrado: {error}");
            }
        }
        // Agentes rescatados de código muerto (2026-11-11): capacidades únicas
        // verificadas — parseo de errores rustc + cargo check, validación SQL
        // de migraciones, rustfmt + clippy --fix con conteo real de warnings.
        agents.insert(
            "CompilerFixAgent".to_string(),
            Box::new(compiler_fix_agent::CompilerFixAgent::new(
                workspace_root.to_string_lossy().to_string(),
            )),
        );
        agents.insert(
            "MigrationValidatorAgent".to_string(),
            Box::new(migration_validator_agent::MigrationValidatorAgent::new(
                workspace_root.to_string_lossy().to_string(),
            )),
        );
        agents.insert(
            "WarningCleanerAgent".to_string(),
            Box::new(warning_cleaner_agent::WarningCleanerAgent::new(
                workspace_root.to_string_lossy().to_string(),
            )),
        );
        // PatchAgent: edición quirúrgica search/replace — la capacidad que
        // permite al swarm modificar su propio código (auto-modificación).
        // Generado por el propio swarm vía CodeGenerationAgent (2026-11-11).
        agents.insert(
            "PatchAgent".to_string(),
            Box::new(patch_agent::PatchAgent::with_registry(workspace_registry.clone())),
        );
        // DocumentWriterAgent: escritura real de docs acotada al workspace
        // (WriteScope::Workspace excluye archivos sensibles). Reemplaza al
        // DocumentationAgent stub de investigation.rs (JSON hardcodeado).
        match document_writer_agent::DocumentWriterAgent::new_workspace_registry(
            workspace_registry.clone(),
        ) {
            Ok(agent) => {
                agents.insert("WorkspaceWriterAgent".to_string(), Box::new(agent));
            }
            Err(error) => {
                tracing::warn!("WorkspaceWriterAgent no registrado: {error}");
            }
        }
        // OutputTransformerAgent - mierda → pastel (innovación de mercado 2026-11-11)
        agents.insert(
            "OutputTransformerAgent".to_string(),
            Box::new(output_transformer_agent::OutputTransformerAgent::new()),
        );
        // ObservabilityAgent: consume Alertmanager (:9093) + stats del
        // event bus → remediación sugerida/auto-dispatch (opt-in).
        agents.insert(
            "ObservabilityAgent".to_string(),
            Box::new(observability_agent::ObservabilityAgent::new()),
        );
        // EnvMeshAgent: schema declarativo envs/envs.json → auditoría de
        // drift local↔Vercel↔Railway. Tokens solo por env vars del proceso.
        agents.insert(
            "EnvMeshAgent".to_string(),
            Box::new(env_mesh_agent::EnvMeshAgent::new()),
        );
        // GroundTruthAgent: ejecuta/reporta scripts/ground-truth/collect.mjs
        // — valuación canónica del repo con provenance verified/claimed.
        // Determinista (fs/spawn node), sin LLM.
        agents.insert(
            "GroundTruthAgent".to_string(),
            Box::new(ground_truth_agent::GroundTruthAgent),
        );
        // DocFreshnessAgent: docs canonicos (AGENTS.md, docs/*.md) vs
        // actividad real del repo + learnings dormidos en la battery.
        // Determinista (git/fs/disco), sin LLM.
        agents.insert(
            "DocFreshnessAgent".to_string(),
            Box::new(doc_freshness_agent::DocFreshnessAgent),
        );
        // DocsVerifierAgent: verificación factual de docs propios contra
        // :8087 /api/v1/factcheck — dogfooding del producto factcheck.
        // Delegates HTTP puro, sin LLM propio.
        agents.insert(
            "DocsVerifierAgent".to_string(),
            Box::new(docs_verifier_agent::DocsVerifierAgent),
        );
        // ServiceGuardianAgent: reparación real — restart_sidecar con
        // pre-check /health + circuit breaker persistido (máx 3/h,
        // 8/día) + verificación post-restart. Kill-switch
        // BYEBUT_GUARDIAN_REPAIR=off.
        agents.insert(
            "ServiceGuardianAgent".to_string(),
            Box::new(service_guardian_agent::ServiceGuardianAgent),
        );
        // UptimeSentryAgent: medición firmada de disponibilidad —
        // sweep read-only + record (firma Ed25519, hash-chain, POST a
        // Express). No repara nada: solo mide y prueba.
        agents.insert(
            "UptimeSentryAgent".to_string(),
            Box::new(uptime_sentry_agent::UptimeSentryAgent),
        );
        // GuardianBriefingAgent: agregador del estado del sistema en un
        // briefing priorizado para el operador (solo lectura, sin LLM).
        // Persiste .agents/guardian/briefing-latest.json para la UI.
        agents.insert(
            "GuardianBriefingAgent".to_string(),
            Box::new(guardian_briefing_agent::GuardianBriefingAgent),
        );
        // SwarmDigestAgent: digest de learnings/outcomes para el swarm
        // (machine-facing). Determinista, solo filesystem; su output
        // vuelve a la battery vía battery_hook → cierra el loop.
        agents.insert(
            "SwarmDigestAgent".to_string(),
            Box::new(swarm_digest_agent::SwarmDigestAgent),
        );
        // FusionDelegateAgent: puente al ByeBut Fusion de :8092
        // (rust-llm-sidecar) — sesiones multi-modelo main+sidekick con
        // delegación y cambio de modelo mid-session. Sin LLM propio:
        // delega la orquestación al sidecar de inferencia.
        agents.insert(
            "FusionDelegateAgent".to_string(),
            Box::new(fusion_delegate_agent::FusionDelegateAgent),
        );
        agents.insert(
            "AssetGeneratorAgent".to_string(),
            Box::new(game_dev_delegate_agent::AssetGeneratorAgent),
        );
        agents.insert(
            "PluginBuilderAgent".to_string(),
            Box::new(game_dev_delegate_agent::PluginBuilderAgent),
        );
        // CasinoGameAgent: juegos de casino play-money/B2B — delega en
        // rust-game-dev-sidecar:8090 /api/v1/game-dev/casino/* (motor Rust
        // determinista, RNG provably-fair commit-reveal). Play-money only.
        agents.insert(
            "CasinoGameAgent".to_string(),
            Box::new(casino_game_agent::CasinoGameAgent),
        );
        agents.insert(
            "AssetDiscoveryAgent".to_string(),
            Box::new(asset_discovery_agent::AssetDiscoveryAgent::new()),
        );
        agents.insert(
            "GapAnalyzerAgent".to_string(),
            Box::new(gap_analyzer_agent::GapAnalyzerAgent::new()),
        );
        agents.insert(
            "RevenueValidatorAgent".to_string(),
            Box::new(revenue_validator_agent::RevenueValidatorAgent::new()),
        );

        // ── Staff agents (capa organizativa, docs/AGENT_ROLES.md) ──────
        // Analistas read_only: leen dev_outcomes + reports + filesystem.
        agents.insert("CoachAgent".to_string(), Box::new(staff_analysts::CoachAgent::new()));
        agents.insert("DataAnalystAgent".to_string(), Box::new(staff_analysts::DataAnalystAgent::new()));
        agents.insert("CiDoctorAgent".to_string(), Box::new(staff_analysts::CiDoctorAgent::new()));
        agents.insert("PerfOptimizerAgent".to_string(), Box::new(staff_analysts::PerfOptimizerAgent::new()));
        agents.insert("ComplianceAgent".to_string(), Box::new(staff_analysts::ComplianceAgent::new()));
        // Ops: escriben reportes, spawnean comandos, delegan HTTP/gh/DB.
        agents.insert("ChiefOfStaffAgent".to_string(), Box::new(staff_ops::ChiefOfStaffAgent::new()));
        agents.insert("CodeHealthAgent".to_string(), Box::new(staff_ops::CodeHealthAgent::new()));
        agents.insert("WorkflowImporterAgent".to_string(), Box::new(staff_ops::WorkflowImporterAgent::new()));
        agents.insert("InternalToolsAgent".to_string(), Box::new(staff_ops::InternalToolsAgent::new()));
        agents.insert("MigrationEngineerAgent".to_string(), Box::new(staff_ops::MigrationEngineerAgent::new()));
        agents.insert("PrShepherdAgent".to_string(), Box::new(staff_ops::PrShepherdAgent::new()));
        agents.insert("ReleaseTesterAgent".to_string(), Box::new(staff_ops::ReleaseTesterAgent::new()));

        agents.insert("OracleScribeAgent".to_string(), Box::new(oracle_scribe_agent::OracleScribeAgent::new()));

        agents.insert("ArgosAgent".to_string(), Box::new(argos_agent::ArgosAgent::new()));

        agents.insert("MathPrimitivesAgent".to_string(), Box::new(math_primitives_agent::MathPrimitivesAgent::new()));

        agents.insert("SimScenarioAgent".to_string(), Box::new(sim_scenario_agent::SimScenarioAgent::new()));

        agents.insert("DuoSimAgent".to_string(), Box::new(duo_sim_agent::DuoSimAgent::new()));

        agents.insert("PsiqueAgent".to_string(), Box::new(psique_agent::PsiqueAgent::new()));

        agents.insert("SignalAnalystAgent".to_string(), Box::new(signal_analyst_agent::SignalAnalystAgent::new()));

        agents.insert("SpecAgent".to_string(), Box::new(spec_agent::SpecAgent::new()));

        // Alloy 3e: validar el grafo de deps agente→agente una vez por
        // proceso (topo_order sin ciclos ni deps faltantes; warn-only,
        // las deps son declarativas y no bloquean el registro).
        crate::agent_contracts::ensure_agent_dependencies_validated();

        Self {
            registry: AgentRegistry::new(),
            agents,
            predictor: Some(crate::services::PredictorService::default()),
            prediction_bridge: bridge,
            cache: None,
            carbon_engine: GLOBAL_CARBON_ENGINE.get_or_init(|| Arc::new(CarbonEngine::new())).clone(),
            strategy_gate: match strategy_gate::StrategyGate::load() {
                Ok(gate) => Some(gate),
                Err(e) => {
                    tracing::warn!("StrategyGate disabled (advisory off): {e}");
                    None
                }
            },
        }
    }

    /// Crear orchestrator con caché Redis habilitado (Fase 2: Scalability)
    pub async fn with_cache() -> Result<Self, anyhow::Error> {
        Self::with_cache_and_bridge(None).await
    }

    /// Orchestrator con caché Redis + PredictionBridge opcional.
    /// El bridge cierra el loop predict→execute→learn contra :8087.
    pub async fn with_cache_and_bridge(
        bridge: Option<Arc<crate::learning::PredictionBridge>>,
    ) -> Result<Self, anyhow::Error> {
        let mut orchestrator = Self::with_prediction_bridge(bridge);
        let cache = RedisCache::new().await?;
        // Probe real: si Redis está caído, cada cache.get/set pagaría ~2s
        // de timeout por operación — mejor deshabilitar la cache que
        // cobrar ~4s de penalidad en CADA tarea.
        match cache.ping().await {
            Ok(()) => {
                orchestrator.cache = Some(Arc::new(cache));
            }
            Err(e) => {
                tracing::warn!(
                    "Redis cache disabled (ping failed: {}); proceeding bridge-only",
                    e
                );
            }
        }
        Ok(orchestrator)
    }

    pub fn new_without_predictor() -> Self {
        let mut orchestrator = Self::new();
        orchestrator.predictor = None;
        orchestrator
    }

    pub fn list_agents(&self) -> Vec<String> {
        let mut names: Vec<String> = self.agents.keys().cloned().collect();
        names.sort();
        names
    }

    pub fn resolve_agent(&self, task: &Task) -> Option<String> {
        self.registry.resolve_agent(task)
    }

    /// Ejecuta una tarea con predicción integrada y caché Redis
    ///
    /// # Pipeline (Ford Assembly Line Pattern + Redis Cache + PredictionBridge)
    /// 1. Verificar caché Redis (si habilitado) - <10ms
    /// 2. Consultar predictor (si disponible) - <500ms
    /// 3. Consultar PredictionBridge para routing optimizado - <100ms
    /// 4. Si riesgo crítico: bloquear y reportar
    /// 5. Ejecutar agente seleccionado
    /// 6. Guardar resultado en caché Redis (si habilitado)
    /// 7. Enviar feedback a PredictionBridge - <50ms
    /// 8. Retornar resultado con metadata de predicción
    ///
    /// # Fase 3: Performance Optimization
    /// - Instrumentación con tracing para profiling
    /// - Métricas de tiempo por etapa del pipeline
    pub async fn execute(&self, task: &Task) -> SubagentResult {
        // Deadline propagation (alloys B6, FASE 3d): `deadline_ms` en
        // parameters fija el presupuesto TOTAL del request; se convierte
        // UNA vez a deadline absoluto (`deadline_at_ms`) que viaja en
        // parameters y se propaga a cada hijo — chain (explícito por
        // step), dúo (vía stripped_parameters) y ejecución directa.
        let deadline_scoped;
        let task = match deadline::absolute_task(task) {
            Some(t) => {
                deadline_scoped = t;
                &deadline_scoped
            }
            None => task,
        };
        // Inference Triad (Fase 4): router opt-in — task_type infer_*
        // o parameters.infer_classify → tipa y rutea maquinaria
        // (abductive inyecta parameters.duo → lo toma el check de abajo).
        // Devuelve None → task intacto, cero regresión.
        let inference_scoped;
        let task = match inference_router::apply(task) {
            Some(t) => {
                inference_scoped = t;
                &inference_scoped
            }
            None => task,
        };
        // Duo proposer↔verifier: parameters.duo, task_type "duo"/"debate"
        // o DUO_PAIRS namespaced (duo_*). Mismo slot que chain — cada
        // ronda pasa por execute_for_agent con todos los hooks.
        if duo::is_duo_request(task) {
            return self.execute_duo(task).await;
        }
        // Chain multi-agente: parameters.chain = [{agent_name?|task_type?,
        // parameters?, context?}]. Ejecuta la tarea base y luego cada paso
        // encadenado en secuencia — handoff agente→agente real dentro del
        // proceso. Cada paso pasa por todo el pipeline (predictor, cache,
        // feedback a :8087).
        if let Some(chain) = task
            .parameters
            .get("chain")
            .and_then(|v| v.as_array())
            .filter(|c| !c.is_empty())
        {
            return self.execute_chain(task, chain).await;
        }
        // Auto-dúo (`BYEBUT_DUO_AUTO`): si el agente efectivo del task es
        // proposer de un par permitido, se envuelve en debate sin opt-in.
        // Explícito (duo/chain) siempre gana — este check va último.
        if let Some(pair) =
            duo::auto_duo_pair_for(task, self.registry.resolve_agent(task).as_deref())
        {
            let mut auto_task = task.clone();
            auto_task.parameters.insert(
                "duo".to_string(),
                serde_json::json!({ "pair": pair.name, "auto": true }),
            );
            return self.execute_duo(&auto_task).await;
        }
        self.execute_for_agent(task, task.agent_name.as_deref()).await
    }

    /// Ejecuta task + pasos encadenados. Devuelve un SubagentResult sintético
    /// con `chain_results` (array de resultados por paso) — nunca falla el
    /// conjunto si un paso falla: se reporta por paso.
    async fn execute_chain(&self, task: &Task, chain: &[serde_json::Value]) -> SubagentResult {
        let start = std::time::Instant::now();
        let mut results = Vec::with_capacity(chain.len() + 1);

        // Paso 0: la tarea base — respeta task.agent_name si fue explícito.
        let base = self
            .execute_for_agent(task, task.agent_name.as_deref())
            .await;
        let base_success = base.success;
        let mut previous_agent = Some(base.agent_name.clone());
        results.push(serde_json::json!({
            "step": 0,
            "agent_name": base.agent_name,
            "success": base.success,
            "execution_time_ms": base.execution_time_ms,
            "error": base.error,
            "result": base.result,
        }));

        // ── Superscalar: los pasos SIN context_from_previous no dependen
        // del resultado anterior — son ILP gratis y corren en paralelo
        // (join_all sobre &self, sin spawn). Un paso con
        // context_from_previous es barrera: espera al resultado previo.
        let mut i = 0usize;
        let mut parallel_batches = 0usize;
        while i < chain.len() {
            let step = &chain[i];
            let wants_previous = step
                .get("context_from_previous")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);

            if wants_previous {
                // Barrera: un solo paso, secuencial, con previous_result.
                let (chained_task, agent_name, next_agent) =
                    match self.build_chain_step(task, step, i, &results) {
                        Ok(v) => v,
                        Err(resp) => return resp,
                    };
                if let Some(from_agent) = previous_agent.as_deref() {
                    if let Err(error) =
                        nervio_hook::handoff(task, from_agent, &next_agent).await
                    {
                        return SubagentResult::failure(
                            task.task_id.clone(),
                            "ChainOrchestrator".to_string(),
                            format!("NERVIO HANDOFF: no se pudo registrar {from_agent} → {next_agent}: {error}"),
                            start.elapsed().as_millis() as u64,
                        );
                    }
                }
                let step_result = self
                    .execute_for_agent(&chained_task, agent_name.as_deref())
                    .await;
                previous_agent = Some(step_result.agent_name.clone());
                results.push(chain_step_json(i + 1, &step_result));
                i += 1;
                continue;
            }

            // Batch paralelo: todos los pasos consecutivos no-barrera.
            let mut batch: Vec<(usize, Task, Option<String>, String)> = Vec::new();
            while i < chain.len() {
                let st = &chain[i];
                let barrier = st
                    .get("context_from_previous")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if barrier {
                    break;
                }
                match self.build_chain_step(task, st, i, &results) {
                    Ok((ct, an, na)) => batch.push((i, ct, an, na)),
                    Err(resp) => return resp,
                }
                i += 1;
            }
            parallel_batches += 1;

            // Handoffs del batch (evento Nervio por paso, desde el
            // último agente completado — semántica secuencial preservada).
            for (_, _, _, next_agent) in &batch {
                if let Some(from_agent) = previous_agent.as_deref() {
                    if let Err(error) = nervio_hook::handoff(task, from_agent, next_agent).await {
                        return SubagentResult::failure(
                            task.task_id.clone(),
                            "ChainOrchestrator".to_string(),
                            format!("NERVIO HANDOFF: no se pudo registrar {from_agent} → {next_agent}: {error}"),
                            start.elapsed().as_millis() as u64,
                        );
                    }
                }
            }

            // Ejecución concurrente: join_all preserva el orden del batch.
            let futs: Vec<_> = batch
                .iter()
                .map(|(_, ct, an, _)| self.execute_for_agent(ct, an.as_deref()))
                .collect();
            let step_results = futures_util::future::join_all(futs).await;
            for ((idx, _, _, _), step_result) in batch.iter().zip(step_results.into_iter()) {
                previous_agent = Some(step_result.agent_name.clone());
                results.push(chain_step_json(*idx + 1, &step_result));
            }
        }

        let all_success = base_success && results.iter().skip(1).all(|r| r["success"].as_bool().unwrap_or(false));
        SubagentResult {
            task_id: task.task_id.clone(),
            agent_name: "ChainOrchestrator".to_string(),
            success: all_success,
            result: serde_json::json!({
                "simulated": false,
                "chain_length": chain.len() + 1,
                "chain_results": results,
                "parallel_batches": parallel_batches,
            }),
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: if all_success {
                None
            } else {
                Some("One or more chain steps failed — see chain_results".to_string())
            },
        }
    }

    /// Construye el Task encadenado de un paso de `execute_chain`:
    /// task_type/parameters/context propios del step, inyección de
    /// `previous_result` cuando `context_from_previous` está activo, y
    /// propagación del deadline absoluto del request padre.
    /// Devuelve `(chained_task, requested_agent, resolved_agent)`.
    fn build_chain_step(
        &self,
        task: &Task,
        step: &serde_json::Value,
        index: usize,
        results: &[serde_json::Value],
    ) -> Result<(Task, Option<String>, String), SubagentResult> {
        let agent_name = step.get("agent_name").and_then(|v| v.as_str());
        let task_type = step
            .get("task_type")
            .and_then(|v| v.as_str())
            .unwrap_or(task.task_type.as_str());
        let parameters = step
            .get("parameters")
            .and_then(|v| v.as_object())
            .map(|m| {
                m.iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect::<HashMap<_, _>>()
            })
            .unwrap_or_default();
        let mut context = step
            .get("context")
            .and_then(|v| v.as_object())
            .map(|m| {
                m.iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect::<HashMap<_, _>>()
            });

        if step
            .get("context_from_previous")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            if let Some(prev) = results.last() {
                let ctx = context.get_or_insert_with(HashMap::new);
                if let Some(payload) = prev.get("result") {
                    ctx.insert("previous_result".to_string(), payload.clone());
                    if let Some(c) = payload.get("assembled_context")
                        .or_else(|| payload.get("context"))
                        .and_then(|v| v.as_str())
                    {
                        ctx.insert("assembled_context".to_string(), serde_json::json!(c));
                    }
                }
            }
        }

        let mut chained_task = Task {
            task_id: format!("{}-chain-{}", task.task_id, index + 1),
            task_type: task_type.to_string(),
            parameters,
            context,
            required_capability: None,
            agent_name: agent_name.map(str::to_string),
        };
        // B6: el step hereda el deadline absoluto del request — su
        // wall_budget efectivo será min(contrato, restante) y si ya
        // expiró execute_for_agent fast-fallea con deadline_exceeded.
        deadline::propagate(task, &mut chained_task);
        let next_agent = self
            .registry
            .resolve_agent(&chained_task)
            .unwrap_or_else(|| task_type.to_string());
        Ok((chained_task, agent_name.map(str::to_string), next_agent))
    }

    /// Wrapper: scopea `LLM_TASK_TYPE` con el task_type del Task para
    /// que TODA inferencia LLM del subagente (vía rust-shared-modules
    /// /api/generate) llegue a :8092 etiquetada → alimenta el routing
    /// aprendido UCB1 (`llm_requests.task_type` → `model_stats`).
    /// Chain/duo pasan por acá por paso, así que cada step hereda su
    /// propio task_type.
    pub async fn execute_for_agent(
        &self,
        task: &Task,
        requested_agent: Option<&str>,
    ) -> SubagentResult {
        let task_type = task.task_type.clone();
        rust_shared_modules::llm::ollama::LLM_TASK_TYPE
            .scope(task_type, self.execute_for_agent_inner(task, requested_agent))
            .await
    }

    async fn execute_for_agent_inner(
        &self,
        task: &Task,
        requested_agent: Option<&str>,
    ) -> SubagentResult {
        let span = tracing::span!(tracing::Level::INFO, "agent_execution", task_id = %task.task_id);
        let _enter = span.enter();

        let start = std::time::Instant::now();

        // Deadline propagation (alloys B6): `deadline_ms` suelto se
        // convierte a deadline absoluto (fallback para callers directos
        // que no pasan por execute()); `deadline_at_ms` ya propagado
        // tiene precedencia. Después: rechazo O(1) si expiró — antes de
        // pagar routing/predictor/cache (B6.3).
        let deadline_scoped;
        let task = match deadline::absolute_task(task) {
            Some(t) => {
                deadline_scoped = t;
                &deadline_scoped
            }
            None => task,
        };
        if let Some(d) = deadline::deadline_of(task) {
            if d.expired() {
                let agent_label = requested_agent
                    .map(str::to_string)
                    .or_else(|| task.agent_name.clone())
                    .unwrap_or_else(|| task.task_type.clone());
                return deadline::exceeded_result(
                    task,
                    &agent_label,
                    start.elapsed().as_millis() as u64,
                );
            }
        }

        // Silicon prefetch (branch prediction del silicio): resolver un
        // hint barato de agente y despertar su sidecar delegable EN
        // PARALELO con el prediction bridge — el wake se solapa con la
        // latencia del predictor en vez de pagarse en el camino crítico.
        // Solo agentes con puertos delegables (delegate_probe_ports) y
        // services dormibles; fire-and-forget, nunca bloquea.
        {
            let hint = requested_agent
                .map(str::to_string)
                .or_else(|| self.resolve_agent(task));
            let explicit = requested_agent.is_some();
            crate::silicon::speculate_wake(hint.as_deref(), &task.task_type, explicit);
        }

        // IP #3: Prediction-Based Routing - consultar predictor antes de rutear.
        // Solo para routing implícito (sin agent_name explícito): la llamada a
        // /predictions/generate es pesada (~segundos) y sus umbrales podían
        // secuestrar un agente pedido explícitamente. Con agent_name dado se
        // resuelve directo en el else (rule-based) sin pagar el HTTP.
        let prediction_start = std::time::Instant::now();
        let (agent_name, _prediction_used) =
            if requested_agent.is_none() && self.prediction_bridge.is_some() {
            // Extraer dominio para predicción
            let domain = self.registry.extract_domain_from_task(&task.task_type);
            
            // Crear cliente de predicción
            let client_result = crate::services::init_prediction_client_with_url("http://localhost:8087");
            
            match client_result {
                Ok(client) => {
                    // Consultar predictor (async)
                    let prediction = crate::services::fetch_with_retry(
                        &client,
                        &domain,
                        3,
                        None, // metrics opcional
                    ).await;

                    match prediction {
                        Ok(pred) => {
                            tracing::info!(
                                "[PredictionRouting] task='{}' → bug_prob={:.2} perf_risk={:.2} ({}ms)",
                                task.task_type,
                                pred.bug_probability,
                                pred.performance_risk,
                                prediction_start.elapsed().as_millis()
                            );

                            // Si predictor indica alto riesgo, forzar routing a agente especializado
                            if pred.bug_probability > 0.7 {
                                let forced_agent = "AutoRepairAgent".to_string();
                                tracing::warn!(
                                    "[PredictionRouting] HIGH RISK → forcing agent='{}' (bug_prob={:.2})",
                                    forced_agent,
                                    pred.bug_probability
                                );
                                (Some(forced_agent), Some(pred))
                            } else if pred.performance_risk > 0.6 {
                                let forced_agent = "PerformanceTestAgent".to_string();
                                tracing::warn!(
                                    "[PredictionRouting] HIGH PERF RISK → forcing agent='{}' (perf_risk={:.2})",
                                    forced_agent,
                                    pred.performance_risk
                                );
                                (Some(forced_agent), Some(pred))
                            } else {
                                // Usar routing normal (requested_agent o rule-based)
                                let normal_agent = match requested_agent {
                                    Some(name) if self.agents.contains_key(name) => Some(name.to_string()),
                                    Some(name) => {
                                        tracing::warn!("Agent '{}' not registered, falling back to rule-based", name);
                                        self.resolve_agent(task)
                                    }
                                    None => self.resolve_agent(task),
                                };
                                (normal_agent, Some(pred))
                            }
                        }
                        Err(e) => {
                            tracing::warn!("[PredictionRouting] Failed to fetch prediction: {}, using rule-based routing", e);
                            // Fallback a rule-based routing
                            let normal_agent = match requested_agent {
                                Some(name) if self.agents.contains_key(name) => Some(name.to_string()),
                                Some(name) => {
                                    tracing::warn!("Agent '{}' not registered, falling back to rule-based", name);
                                    self.resolve_agent(task)
                                }
                                None => self.resolve_agent(task),
                            };
                            (normal_agent, None)
                        }
                    }
                }
                Err(e) => {
                    tracing::warn!("[PredictionRouting] Failed to init prediction client: {}, using rule-based routing", e);
                    let normal_agent = match requested_agent {
                        Some(name) if self.agents.contains_key(name) => Some(name.to_string()),
                        Some(name) => {
                            tracing::warn!("Agent '{}' not registered, falling back to rule-based", name);
                            self.resolve_agent(task)
                        }
                        None => self.resolve_agent(task),
                    };
                    (normal_agent, None)
                }
            }
        } else {
            // Sin PredictionBridge - usar rule-based routing tradicional
            let normal_agent = match requested_agent {
                Some(name) if self.agents.contains_key(name) => Some(name.to_string()),
                Some(name) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        name.to_string(),
                        format!("Agent '{}' is not registered in orchestrator", name),
                        start.elapsed().as_millis() as u64,
                    );
                }
                None => self.resolve_agent(task),
            };
            (normal_agent, None)
        };

        // Silicon NoC: latencia de routing (entrada → agente resuelto).
        // Es la métrica que decide si el bus único aguanta o hace falta
        // jerarquía de interconexión — ver docs/MICROCHIP_ARCHITECTURE.md.
        crate::silicon::note_route(&task.task_type, start.elapsed().as_millis() as u64);

        let mut agent_name = match agent_name {
            Some(name) => name,
            None => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    "unassigned".to_string(),
                    format!(
                        "No agent matches task_type '{}'. Registra el agente o pasa agent_name explícito. Agentes: {}",
                        task.task_type,
                        self.list_agents().join(", ")
                    ),
                    start.elapsed().as_millis() as u64,
                );
            }
        };
        let routing_ms = prediction_start.elapsed().as_millis() as u64;

        if !self.agents.contains_key(&agent_name) {
            return SubagentResult::failure(
                task.task_id.clone(),
                agent_name.clone(),
                format!("Agent '{}' is not registered in orchestrator", agent_name),
                start.elapsed().as_millis() as u64,
            );
        }

        // Agent Instinct: cuando el rule router eligió el agente genérico
        // de una familia (p.ej. TestExecutionAgent para "run tests"), el
        // bandit compara el performance histórico de todos los candidatos
        // vía PredictionBridge (:8087 /agent-performance) y puede
        // sobreescribir la elección. Nunca toca routing explícito
        // (requested_agent) ni keywords específicos (esos ganan antes).
        let instinct_start = std::time::Instant::now();
        let instinct_decision = if requested_agent.is_none() {
            match &self.prediction_bridge {
                Some(bridge) => {
                    agent_instinct::decide(task, &agent_name, &self.agents, bridge)
                        .await
                }
                None => None,
            }
        } else {
            None
        };
        let instinct_ms = instinct_start.elapsed().as_millis() as u64;
        if let Some(decision) = &instinct_decision {
            if decision.overridden {
                tracing::info!(
                    task_type = %task.task_type,
                    from = %decision.winner,
                    to = %decision.chosen,
                    reason = %decision.reason,
                    "[AgentInstinct] override de routing"
                );
                agent_name = decision.chosen.clone();
            } else {
                tracing::debug!(reason = %decision.reason, "[AgentInstinct] mantiene ganador");
            }
        }

        // Containment gate (2026-12-11): halt global + budgets de volumen
        // + cap de profundidad de orquestación. Va ANTES del capability
        // gate y aplica a TODO agente (incluido ServiceGuardianAgent, que
        // se auto-excluye del gate de repair_policy). Fail-fast: un Mutex
        // + HashMap, sin I/O en el hot path salvo trip/reset/audit.
        match crate::containment::check(
            &agent_name,
            &task.task_type,
            &task.task_id,
            task.context.as_ref(),
            &task.parameters,
        ) {
            crate::containment::Verdict::Allow => {}
            crate::containment::Verdict::Halted { reason } => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    agent_name.clone(),
                    format!("CONTAINMENT HALT: {}", reason),
                    start.elapsed().as_millis() as u64,
                );
            }
            crate::containment::Verdict::Throttled => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    agent_name.clone(),
                    "CONTAINMENT THROTTLED: global exec budget exhausted for this window".to_string(),
                    start.elapsed().as_millis() as u64,
                );
            }
            crate::containment::Verdict::Rejected { reason } => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    agent_name.clone(),
                    format!("CONTAINMENT REJECTED: {}", reason),
                    start.elapsed().as_millis() as u64,
                );
            }
        }

        // Silicon gate (binning + thermal shed): el agente debe tener
        // el grado mínimo que el task_type exige (A=crítico, B=estándar,
        // C=trivial). Default `report` — cuenta would-rejects en
        // /silicon/status sin rechazar; `BYEBUT_BINNING_MODE=enforce`
        // lo vuelve vinculante. Bajo throttle térmico se sheddean
        // primero las tareas triviales (DVFS).
        //
        // Failover (branch-to-fallback): un rechazo por grado/riesgo
        // (bin_*) NO mata la task si el routing fue implícito — el
        // silicio rerutea al siguiente mejor die que cumpla (segunda
        // oportunidad del yield). thermal_shed y routing explícito
        // (requested_agent) sí rechazan: son decisiones, no debilidad
        // estadística del agente.
        if let Some(reason) =
            crate::silicon::precheck(&agent_name, &task.task_type, &task.task_id)
        {
            let mut rerouted = false;
            if requested_agent.is_none()
                && (reason.starts_with("bin_grade") || reason.starts_with("bin_risk"))
            {
                for cand in
                    crate::silicon::failover_candidates(&task.task_type, &agent_name)
                {
                    if !self.agents.contains_key(&cand) || cand == agent_name {
                        continue;
                    }
                    // El candidato también debe pasar containment + silicon.
                    if !matches!(
                        crate::containment::check(
                            &cand,
                            &task.task_type,
                            &task.task_id,
                            task.context.as_ref(),
                            &task.parameters,
                        ),
                        crate::containment::Verdict::Allow
                    ) {
                        continue;
                    }
                    if crate::silicon::precheck(&cand, &task.task_type, &task.task_id)
                        .is_some()
                    {
                        continue;
                    }
                    tracing::info!(
                        from = %agent_name,
                        to = %cand,
                        reason = %reason,
                        "[SiliconFailover] reroute por grado/riesgo insuficiente"
                    );
                    agent_name = cand;
                    rerouted = true;
                    break;
                }
            }
            if !rerouted {
                let coach_mode = std::env::var("BYEBUT_SILICON_COACH_MODE")
                    .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "on" | "yes"))
                    .unwrap_or(false);
                if coach_mode
                    && (reason.starts_with("bin_grade") || reason.starts_with("bin_risk"))
                {
                    tracing::warn!(
                        agent = %agent_name,
                        task_type = %task.task_type,
                        reason = %reason,
                        coaching_mode = true,
                        "[SiliconCoach] permitiendo ejecución supervisada para recuperación de grado"
                    );
                } else {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        agent_name.clone(),
                        format!("SILICON REJECTED: {}", reason),
                        start.elapsed().as_millis() as u64,
                    );
                }
            }
        }

        // Capability gate central: agentes cuyo contrato declara
        // write_scope `workspace_write` o `service_control` pasan por
        // repair_policy::gate — read_only/safe_write auto-pasan, el resto
        // crea una aprobación humana persistida (dedup por fingerprint,
        // consumo único vía approval_id en parameters). ServiceGuardianAgent
        // se excluye: ya se auto-gatea por acción (health_sweep read_only,
        // disk_cleanup destructive) y un gate genérico por task_type le
        // marcaría TODO como destructive.
        if agent_name != "ServiceGuardianAgent" {
            if let Some(contract) = crate::agent_contracts::contract_for(&agent_name) {
                if matches!(contract.write_scope, "workspace_write" | "service_control") {
                    // duo_pass: nonce emitido por el DuoOrchestrator cuando
                    // el dúo completo ya pasó el capability gate — UNA
                    // aprobación humana cubre todas las rondas. Sin esto
                    // cada ronda generaba su propia approval y la
                    // re-ejecución re-entraba al dúo (loop infinito).
                    let duo_passed = task
                        .context
                        .as_ref()
                        .and_then(|c| c.get("duo_pass"))
                        .and_then(|v| v.as_str())
                        .map(|n| crate::repair_policy::duo_pass_valid(n, &agent_name))
                        .unwrap_or(false);
                    if !duo_passed {
                        let params_val =
                            serde_json::to_value(&task.parameters).unwrap_or_default();
                        match crate::repair_policy::gate(
                            &agent_name,
                            &task.task_type,
                            &params_val,
                            Some(&task.task_id),
                        ) {
                            crate::repair_policy::GateOutcome::Allow => {}
                            crate::repair_policy::GateOutcome::Pending { approval_id } => {
                                // Speculative transactional (commit
                                // protocol): un write workspace_write
                                // con par de dúo NO espera humano —
                                // corre como transacción: proposer
                                // muta, verifier commitea o rollback.
                                // service_control queda gated: sus
                                // efectos no son reversibles por
                                // backup de archivos.
                                if duo::tx_writes_enabled()
                                    && contract.write_scope == "workspace_write"
                                {
                                    if let Some(pair) =
                                        crate::agent_contracts::duo_pair_for_proposer(
                                            &agent_name,
                                        )
                                    {
                                        tracing::info!(
                                            agent = %agent_name,
                                            pair = %pair.name,
                                            approval_id = %approval_id,
                                            "[TxCommit] write escalado a dúo transaccional"
                                        );
                                        let mut tx_task = task.clone();
                                        tx_task.parameters.insert(
                                            "duo".to_string(),
                                            serde_json::json!({
                                                "pair": pair.name,
                                                "auto": true,
                                            }),
                                        );
                                        tx_task
                                            .context
                                            .get_or_insert_with(HashMap::new)
                                            .insert(
                                                "tx_commit".to_string(),
                                                serde_json::json!(true),
                                            );
                                        // Box::pin: execute_duo →
                                        // execute_for_agent → aquí es
                                        // un ciclo async — sin la
                                        // indirección el future sería
                                        // de tamaño infinito.
                                        return Box::pin(self.execute_duo(&tx_task)).await;
                                    }
                                }
                                tracing::info!(
                                    agent = %agent_name,
                                    approval_id = %approval_id,
                                    "[CapabilityGate] pending_approval"
                                );
                                return SubagentResult {
                                    task_id: task.task_id.clone(),
                                    agent_name: agent_name.clone(),
                                    success: false,
                                    result: serde_json::json!({
                                        "status": "pending_approval",
                                        "approval_id": approval_id,
                                        "agent": agent_name,
                                        "task_type": task.task_type,
                                        "next": format!(
                                            "POST /api/v1/subagents/repair-approvals/{}/decision {{\"decision\":\"approve\"}}",
                                            approval_id
                                        ),
                                    }),
                                    execution_time_ms: start.elapsed().as_millis() as u64,
                                    error: Some(format!("pending_approval:{}", approval_id)),
                                };
                            }
                            crate::repair_policy::GateOutcome::Denied { reason } => {
                                return SubagentResult::failure(
                                    task.task_id.clone(),
                                    agent_name.clone(),
                                    format!("capability gate denied: {}", reason),
                                    start.elapsed().as_millis() as u64,
                                );
                            }
                        }
                    }
                }
            }
        }

        // approval_id es metadata del capability gate, no del agente: los
        // agentes parsean `parameters` con schemas estrictos
        // (deny_unknown_fields) y fallarían con el campo extra en la
        // re-ejecución post-aprobación. Se consume en gate() y se elimina
        // acá antes de despachar.
        let stripped_task;
        let task = if task.parameters.contains_key("approval_id") {
            let mut t = (*task).clone();
            t.parameters.remove("approval_id");
            stripped_task = t;
            &stripped_task
        } else {
            task
        };

        // CodeGenerationAgent exige opt-in explícito de capability
        // (`local_code_generation`/`large_spec_handling`). Si el routing
        // ya resolvió ESTE agente — por task_type del caller o por
        // agent_name explícito — la intención de codegen es inequívoca:
        // el campo es un formality que la mayoría de los callers internos
        // (missions, chains, duo, probes) no conoce y morían con
        // "debe solicitar explícitamente..." antes de siquiera parsear
        // params. Se inyecta `local_code_generation` (el tier estándar);
        // el capability gate de write_scope (pending_approval humano)
        // sigue aplicando igual arriba — esto NO bypassea seguridad,
        // solo alinea el contrato que el agente ya asume.
        let capability_task;
        let task = if agent_name == "CodeGenerationAgent"
            && task.required_capability.is_none()
        {
            let mut t = (*task).clone();
            t.required_capability = Some("local_code_generation".to_string());
            capability_task = t;
            &capability_task
        } else {
            task
        };

        tracing::info!(task_type = %task.task_type, agent_name = %agent_name, "Executing task");

        // 1. Verificar caché Redis (Fase 2: Scalability)
        let cache_check_start = std::time::Instant::now();
        if let Some(cache) = &self.cache {
            let cache_key = format!("{}{}:{}", keys::AGENT_RESULT, task.task_id, agent_name);
            if let Ok(cached_result) = cache.get::<SubagentResult>(&cache_key).await {
                if let Some(result) = cached_result {
                    let cache_latency = cache_check_start.elapsed().as_millis();
                    tracing::info!("Cache hit for task {} ({}ms)", task.task_id, cache_latency);
                    return result;
                }
            }
        }

        let cache_check_ms = cache_check_start.elapsed().as_millis() as u64;

        // 2. Consultar PredictionBridge para routing optimizado
        // Se guarda la predicción completa (score+confidence) para reportar
        // el outcome real a /predictions/feedback tras la ejecución.
        let mut agent_perf_prediction: Option<crate::learning::AgentPerfPrediction> = None;
        let prediction_latency = if let Some(bridge) = &self.prediction_bridge {
            let pred_start = std::time::Instant::now();
            match bridge
                .predict_agent_performance_detail(&agent_name, &task.task_type)
                .await
            {
                Ok(prediction) => {
                    agent_perf_prediction = Some(prediction);
                    tracing::info!("PredictionBridge predicts agent performance for task type: {}", task.task_type);
                    Some(pred_start.elapsed().as_millis())
                }
                Err(e) => {
                    tracing::warn!("PredictionBridge prediction failed, using default routing: {}", e);
                    None
                }
            }
        } else {
            None
        };
        // La predicción también forma parte de la salida auditable. El valor
        // original se conserva aparte porque el clon se mueve al feedback
        // asíncrono que alimenta el predictor después de ejecutar.
        let agent_perf_prediction_output = agent_perf_prediction.clone();

        // 2b. Costo estimado del task_type → TimingPredictor de :8087.
        // Se usa para enriquecer el resultado y cerrar el loop con
        // record_timing_feedback tras la ejecución (predicho vs real).
        let mut timing_prediction: Option<(f64, f64)> = None;
        let step_timing_start = std::time::Instant::now();
        if let Some(bridge) = &self.prediction_bridge {
            match bridge.predict_step_timing(&task.task_type).await {
                Ok(Some((ms, conf))) => timing_prediction = Some((ms, conf)),
                Ok(None) => {}
                Err(e) => {
                    tracing::debug!(error = %e, "step timing predict failed (non-blocking)");
                }
            }
        }
        let step_timing_ms = step_timing_start.elapsed().as_millis() as u64;

        tracing::info!(task_type = %task.task_type, agent_name = %agent_name, prediction_latency_ms = ?prediction_latency, "Executing task");

        // 3. Consultar predictor (Máxima Excelencia: en TODO momento)
        let predictor_start = std::time::Instant::now();
        let prediction_metadata = if let Some(predictor) = &self.predictor {
            match self.predict_before_execution(predictor, task, &agent_name).await {
                Ok(meta) => Some(meta),
                Err(e) => {
                    tracing::warn!(error = %e, "Predictor unavailable, proceeding without prediction");
                    None
                }
            }
        } else {
            None
        };
        let predictor_ms = predictor_start.elapsed().as_millis() as u64;
        tracing::debug!(predictor_latency_ms = predictor_ms, "Prediction check completed");

        // 4. Verificar riesgo crítico
        if let Some(predictor) = &self.predictor {
            if let Some(meta) = &prediction_metadata {
                if predictor.is_critical_risk(meta) {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        agent_name,
                        format!(
                            "CRITICAL RISK DETECTED: {}. Execution blocked.",
                            predictor.format_recommendation(meta)
                        ),
                        start.elapsed().as_millis() as u64,
                    );
                }
            }
        }

        // 3.5 Nervio gate: toda escritura requiere paths declarados y
        // admisión de la médula antes de ejecutar; el default es fail-closed.
        let nervio_intent_start = std::time::Instant::now();
        let nervio_admitted = nervio_hook::maybe_intent(task, &agent_name).await;
        let nervio_intent_ms = nervio_intent_start.elapsed().as_millis() as u64;
        if let Err(reason) = nervio_admitted {
            let detail = match reason.as_str() {
                "no_declared_paths" => "sin paths declarados — si la tarea no escribe, declarà parameters.nervio_intent='read'; si escribe, 'write' + write_paths".to_string(),
                r if r.starts_with("unreachable:") => format!(
                    "médula inaccesible tras retries ({})",
                    r.trim_start_matches("unreachable:").trim()
                ),
                r if r.starts_with("rejected:") => format!(
                    "rechazado por la médula ({})",
                    r.trim_start_matches("rejected:").trim()
                ),
                other => other.to_string(),
            };
            return SubagentResult::failure(
                task.task_id.clone(),
                agent_name,
                format!("NERVIO GATE: write_intent {detail}"),
                start.elapsed().as_millis() as u64,
            );
        }

        // 4. Ejecutar agente — con wall_budget del energy packet:
        // el orchestrator corta al agente que excede su presupuesto de
        // wall-clock (default por write_scope, overrides en
        // agent_contracts::ENERGY_BUDGETS, global en
        // BYEBUT_AGENT_WALL_BUDGET_MS). Sin contrato → sin timeout.
        //
        // Stage-2 strip: los agentes con schema estricto
        // (`deny_unknown_fields`) rechazan keys de metadata del
        // orquestador que viajan en `parameters` (repo_scope, nervio,
        // chains, duo). Los hooks de arriba ya consumieron `task`
        // completa — el agente recibe una vista limpia. Mismo patrón
        // que el strip de `approval_id` (stage-1, pre-gate).
        let agent_task_storage;
        let agent_task = {
            const META_KEYS: &[&str] = &[
                "approval_id",
                "nervio_cell",
                "context_from_previous",
                "chain",
                "duo",
                // Deadline propagation (B6): metadata de presupuesto —
                // la consume el orchestrator/middleware, nunca el agente.
                "deadline_ms",
                "deadline_at_ms",
                // repo_scope::REPO_KEYS + ROOT_KEYS — metadata de
                // namespacing multi-repo, no params de agente.
                "repo",
                "workspace",
                "project",
                "repo_name",
                "workspace_root",
                "root",
                "repo_root",
            ];
            if task
                .parameters
                .keys()
                .any(|k| META_KEYS.contains(&k.as_str()))
            {
                let mut t = (*task).clone();
                for k in META_KEYS {
                    t.parameters.remove(*k);
                }
                agent_task_storage = t;
                &agent_task_storage
            } else {
                task
            }
        };
        // Espejo multi-repo: el stage-2 strip de META_KEYS limpia
        // `parameters` para agentes con schema estricto, pero
        // workspace/root/repo son la ÚNICA declaración del repo target —
        // sin espejo en `context` (que no se strippea) los agentes
        // multi-repo (RepoProfiler/PatentForge) resolvían siempre el
        // primary. Se copian las keys de namespacing a context SIN pisar
        // valores ya declarados ahí (parameters gana sobre context).
        let ws_mirror_storage;
        let agent_task = {
            const WS_MIRROR_KEYS: &[&str] = &[
                "repo",
                "workspace",
                "project",
                "repo_name",
                "workspace_root",
                "root",
                "repo_root",
                "target_path",
                "target_workspace",
            ];
            let mirrored: Vec<(String, serde_json::Value)> = WS_MIRROR_KEYS
                .iter()
                .filter_map(|k| task.parameters.get(*k).map(|v| ((*k).to_string(), v.clone())))
                .collect();
            if mirrored.is_empty() {
                agent_task
            } else {
                let mut t = (*agent_task).clone();
                let ctx = t.context.get_or_insert_with(Default::default);
                for (k, v) in mirrored {
                    ctx.entry(k).or_insert(v);
                }
                ws_mirror_storage = t;
                &ws_mirror_storage
            }
        };
        // Battery push (Fase C.2): inyección automática de few-shot
        // canónico en task.context — ver `rag_inject_context`.
        let rag_task_storage;
        let agent_task = match rag_inject_context(agent_task, &agent_name).await {
            Some(t) => {
                rag_task_storage = t;
                &rag_task_storage
            }
            None => agent_task,
        };
        let agent_start = std::time::Instant::now();
        // Supervisor (alloys F3.2/A2.3): el agente corre en una task
        // spawneada — un panic se aísla como JoinError y se reintenta
        // con RestartBudget + backoff exponencial con jitter, en vez de
        // tumbar el futuro del orchestrator. wall_budget se aplica por
        // intento (abort = cancelación real, mismo efecto que el drop
        // del future que había antes).
        let result = if let Some(agent) = self.agents.get(&agent_name) {
            let agent_template = agent.clone_box();
            let task_owned = agent_task.clone();
            let wall_budget_ms = match agent_name.as_str() {
                "UnitTestAgent" => testing::unit_test_task_wall_budget_ms(agent_task),
                "WarningCleanerAgent" => {
                    warning_cleaner_agent::task_wall_budget_ms(agent_task)
                }
                _ => None,
            };
            let wall_budget_ms = wall_budget_ms
                .or_else(|| crate::agent_contracts::wall_budget_ms(&agent_name));
            // Middleware stack (alloys cluster #19 / I1.4 CPS): timing →
            // audit hash-chain → retry transitorio → core supervisado.
            // Cubre TODA ejecución por este choke point (directa, chain
            // y dúo pasan por execute_for_agent). Kill-switch:
            // BYEBUT_AGENT_MIDDLEWARE=off vuelve a execute_guarded puro.
            middleware::run_agent(
                middleware::AgentRunSpec {
                    agent_name: agent_name.clone(),
                    task_id: task.task_id.clone(),
                    task_type: task.task_type.clone(),
                    wall_budget_ms,
                    // B6: deadline absoluto del request — el core del
                    // middleware lo combina con wall_budget_ms por
                    // intento (min(contrato, restante)).
                    deadline: deadline::deadline_of(task),
                },
                move || -> supervisor::AgentFuture {
                    let agent = agent_template.clone_box();
                    let task = task_owned.clone();
                    Box::pin(async move { agent.execute(&task).await })
                },
            )
            .await
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                agent_name.clone(),
                format!("Agent '{}' not registered in orchestrator", agent_name),
                start.elapsed().as_millis() as u64,
            )
        };
        let agent_latency = agent_start.elapsed().as_millis();
        tracing::info!(agent_latency_ms = agent_latency, success = result.success, "Agent execution completed");

        // Fase 4: Carbon Footprint - Registrar métricas de carbon
        let hooks_start = std::time::Instant::now();
        self.carbon_engine.record_execution(&agent_name, agent_latency as u64);

        // Knowledge flywheel: ejecución exitosa → ejemplo SFT al dataset
        // canónico vía :8087 /api/v1/battery/record. Fire-and-forget —
        // los 30 agentes se enchufan desde este único punto de convergencia
        // (los chains también pasan por execute_for_agent por paso).
        battery_hook::maybe_record(task, &agent_name, &result);

        // Evolution feed: ImprovementDiscoveryAgent → proposal cards al
        // ledger de evolución (dedup por pattern_id; respeta el gate
        // humano — solo crea propuestas en estado `proposed`).
        evolution::maybe_feed_discovery(&agent_name, &result);

        // Learning loop: cada ejecución (éxito Y falla) se reporta a
        // :8080 /api/v1/learning/metrics → CohesionBridge →
        // MultiAgentCapture + CrossAgentLearning + KnowledgeGraph.
        // Es el productor que faltaba del loop de aprendizaje (2026-11-18).
        learning_hook::maybe_report(task, &agent_name, &result);

        // Nervio: cada ejecución (éxito Y falla) emite `agent:execute` a
        // .nervio/events.jsonl vía :8080 — telemetría del enjambre en el
        // sistema nervioso. Fire-and-forget, nunca bloquea.
        nervio_hook::maybe_report(task, &agent_name, &result);

        // Containment: outcome real alimenta la racha de fallos —
        // K fallos consecutivos del mismo (agente, task_type) auto-disparan
        // el halt global. Un éxito resetea la racha.
        crate::containment::record_outcome(&agent_name, &task.task_type, result.success);

        // Silicon ledger: ficha técnica del agente (bins), presupuesto
        // energético diario (wattage) y contadores de senescencia.
        // Mismo punto que containment::record_outcome — una sola
        // fuente de verdad del outcome real.
        crate::silicon::record(
            &agent_name,
            &task.task_type,
            result.execution_time_ms,
            result.success,
            (!result.success)
                .then(|| classify_failure_kind(result.error.as_deref())),
        );
        let hooks_ms = hooks_start.elapsed().as_millis() as u64;

        // 5. Guardar resultado en caché Redis (Fase 2: Scalability)
        let mut cache_write_ms = 0u64;
        if let Some(cache) = &self.cache {
            if result.success {
                let cache_write_start = std::time::Instant::now();
                let cache_key = format!("{}{}:{}", keys::AGENT_RESULT, task.task_id, agent_name);
                let _ = cache.set_with_ttl(&cache_key, &result, 300).await; // 5 minutos TTL
                cache_write_ms = cache_write_start.elapsed().as_millis() as u64;
                tracing::debug!(cache_write_latency_ms = cache_write_ms, "Cached result for task");
            }
        }

        // 6. Feedback real a PredictionBridge → :8087 — fire-and-forget.
        // Antes eran ~1.9s de awaits secuenciales DENTRO del wall clock
        // (stage_timings_ms mostró bridge_feedback dominando ~90% del
        // overhead). Es telemetría predict→execute→learn: no debe demorar
        // la respuesta. Se clonan los datos y se spawnpea; los errores se
        // loguean adentro y nunca bloquean ni alteran el resultado.
        let feedback_ms = 0u64;
        if let Some(bridge) = self.prediction_bridge.clone() {
            let agent_name_fb = agent_name.clone();
            let task_type_fb = task.task_type.clone();
            let task_id_fb = task.task_id.clone();
            let success_fb = result.success;
            let exec_ms_fb = result.execution_time_ms;
            let failure_kind_fb = (!result.success)
                .then(|| classify_failure_kind(result.error.as_deref()).to_string());
            let timing_prediction_fb = timing_prediction;
            let agent_perf_prediction_fb = agent_perf_prediction.take();
            tokio::spawn(async move {
                let agent_name = agent_name_fb;
                let task_type = task_type_fb;
                let task_id = task_id_fb;
                let success = success_fb;
                let exec_ms = exec_ms_fb;
                let failure_kind = failure_kind_fb;
                let timing_prediction = timing_prediction_fb;
                let agent_perf_prediction = agent_perf_prediction_fb;
                let bridge = bridge;

            let feedback_start = std::time::Instant::now();
            if let Err(e) = bridge
                .record_execution(
                    &agent_name,
                    &task_type,
                    success,
                    exec_ms,
                    Some(&task_id),
                    failure_kind.as_deref(),
                )
                .await
            {
                tracing::debug!(error = %e, "agent-performance feedback failed (non-blocking)");
            }
            tracing::debug!(feedback_latency_ms = feedback_start.elapsed().as_millis(), "Feedback sent to PredictionBridge");

            // 6a. Timing real → :8087 TimingPredictor. Cada ejecución de
            // agente alimenta step_stats con su duración medida — el
            // predictor de duración aprende de workloads reales, no solo
            // de las sondas self-play.
            if let Err(e) = bridge
                .record_timing(&task_type, exec_ms)
                .await
            {
                tracing::debug!(error = %e, "timing record failed (non-blocking)");
            }

            // 6a-bis. Outcome del timing predicho → /predictions/feedback.
            // Par predicho-vs-real por task_type: ground truth para
            // calibrar el TimingPredictor con ejecuciones reales de
            // agentes (no solo sondas self-play).
            if let Some((pred_ms, conf_pct)) = timing_prediction {
                let error_ms = (exec_ms as f64 - pred_ms).abs();
                let acc_pct = if pred_ms > 0.0 {
                    (100.0 - (error_ms / pred_ms * 100.0).min(100.0)).max(0.0)
                } else {
                    0.0
                };
                let prediction_id = format!(
                    "agenttiming:{}:{}:{}",
                    task_type, agent_name, task_id
                );
                if let Err(e) = bridge
                    .record_timing_feedback(
                        &prediction_id,
                        &feedback_domain("agent_timing", &agent_name, &task_type),
                        pred_ms,
                        exec_ms as f64,
                        acc_pct,
                        serde_json::json!({
                            "agent_name": agent_name,
                            "task_type": task_type,
                            "predicted_ms": pred_ms,
                            "actual_ms": exec_ms,
                            "error_ms": error_ms,
                            "timing_confidence_pct": conf_pct,
                        }),
                    )
                    .await
                {
                    tracing::debug!(error = %e, "timing feedback failed (non-blocking)");
                }
            }

            // 6b. Ground truth SFT: reportar predicción→outcome real a
            // /predictions/feedback → prediction_feedback.jsonl.
            // A diferencia del record en memoria (routing), esto persiste
            // el par como ejemplo de entrenamiento (conf 0.8, source
            // "feedback") y alimenta el learning engine del :8087.
            // Solo si hubo predicción con base real (no prior_uninformed).
            // Incluye FALLOS — son el outcome más valioso para calibrar.
            if let Some(pred) = agent_perf_prediction {
                if pred.source != "prior_uninformed" {
                    // actual_impact replica la fórmula del predictor:
                    // 0.75·success_rate + 0.25·speed_score (1 sample).
                    let success_component = if success { 1.0 } else { 0.0 };
                    let speed_score =
                        (1.0 - (exec_ms as f64 / 30_000.0)).clamp(0.0, 1.0);
                    let actual_score =
                        (0.75 * success_component + 0.25 * speed_score).clamp(0.0, 1.0);
                    let prediction_id = format!(
                        "agentperf:{}:{}:{}",
                        agent_name, task_type, task_id
                    );
                    let fb_start = std::time::Instant::now();
                    if let Err(e) = bridge
                        .record_feedback(
                            &prediction_id,
                            &feedback_domain("agent_perf", &agent_name, &task_type),
                            pred.score * 100.0,
                            actual_score * 100.0,
                            success,
                            pred.confidence * 100.0,
                            serde_json::json!({
                                "agent_name": agent_name,
                                "task_type": task_type,
                                "prediction_samples": pred.samples,
                                "prediction_source": pred.source,
                                "execution_time_ms": exec_ms,
                            }),
                        )
                        .await
                    {
                        tracing::debug!(error = %e, "prediction feedback failed (non-blocking)");
                    }
                    tracing::debug!(feedback_latency_ms = fb_start.elapsed().as_millis(), "Prediction feedback sent");
                }
            }
            });
        }

        // 6c. Learning engine global: cada ejecución real alimenta
        // AutonomousLearningEngine (dominio AgentExecution) — antes solo lo
        // hacía SwarmTrainer (OFF por sanitización 2026-12-25) y
        // /learning/metrics devolvía domains:{} pese a miles de tasks.
        // Independiente del PredictionBridge: si no hay bridge, el engine
        // igual aprende. Fire-and-forget, nunca bloquea el resultado.
        {
            let engine = crate::learning::global_engine();
            let agent_name_le = agent_name.clone();
            let task_type_le = task.task_type.clone();
            let task_id_le = task.task_id.clone();
            let success_le = result.success;
            let exec_ms_le = result.execution_time_ms;
            tokio::spawn(async move {
                if let Some(engine) = engine {
                    engine
                        .record_event(crate::learning::AutonomousLearningEvent {
                            domain: crate::learning::AutonomousLearningDomain::AgentExecution,
                            agent_name: agent_name_le,
                            task_id: task_id_le,
                            task_type: task_type_le,
                            execution_time_ms: exec_ms_le,
                            success: success_le,
                            quality_score: None,
                            was_routed_correctly: None,
                            prediction_accuracy: None,
                            learned_at: chrono::Utc::now(),
                        })
                        .await;
                }
            });
        }


        // 7. Enriquecer resultado con metadata de predicción + next_steps.
        // next_steps: sugerencias de continuación concretas y ejecutables —
        // el humano (o el propio swarm) puede encadenar el siguiente paso sin
        // interpretar el output. Solo referencia agentes/engines REALES.
        let mut enriched_result = result;
        let steps = next_steps_for(&agent_name, enriched_result.success, &enriched_result.result);
        if let Some(result_value) = enriched_result.result.as_object_mut() {
            result_value.insert(
                "agent_selection_mode".to_string(),
                serde_json::json!(if requested_agent.is_some() {
                    "explicit"
                } else if instinct_decision.is_some() {
                    "prediction_based"
                } else {
                    "rule_based"
                }),
            );
            if let Some(prediction) = agent_perf_prediction_output {
                result_value.insert(
                    "agent_performance_prediction".to_string(),
                    serde_json::json!({
                        "agent_name": agent_name.clone(),
                        "task_type": task.task_type.clone(),
                        "score": prediction.score,
                        "confidence": prediction.confidence,
                        "samples": prediction.samples,
                        "source": prediction.source,
                    }),
                );
            }
            if let Some((predicted_ms, confidence)) = timing_prediction {
                let actual_ms = enriched_result.execution_time_ms as f64;
                result_value.insert(
                    "timing_prediction".to_string(),
                    serde_json::json!({
                        "predicted_ms": predicted_ms,
                        "actual_ms": actual_ms,
                        "confidence": confidence,
                        "absolute_error_ms": (actual_ms - predicted_ms).abs(),
                    }),
                );
            }
            if let Some(meta) = prediction_metadata {
                result_value.insert(
                    "prediction_metadata".to_string(),
                    serde_json::json!({
                        "confidence": meta.confidence,
                        "risk_level": meta.risk_level,
                        "suggested_action": meta.suggested_action,
                        "technical_debt_score": meta.technical_debt_score,
                    }),
                );
            }
            if let Some(decision) = &instinct_decision {
                result_value.insert(
                    "agent_instinct".to_string(),
                    serde_json::json!({
                        "winner": decision.winner,
                        "chosen": decision.chosen,
                        "overridden": decision.overridden,
                        "reason": decision.reason,
                        "candidates": decision.candidates,
                    }),
                );
            }
            result_value.insert("next_steps".to_string(), serde_json::json!(steps));

            // Desglose de latencia por etapa — todo medido con Instant,
            // nada estimado. unattributed_ms es el residual honesto:
            // serialización, enrich y lo que no se pudo atribuir.
            let total_so_far = start.elapsed().as_millis() as u64;
            let known_ms: u64 = routing_ms
                + instinct_ms
                + cache_check_ms
                + prediction_latency.map(|v| v as u64).unwrap_or(0)
                + step_timing_ms
                + predictor_ms
                + nervio_intent_ms
                + agent_latency as u64
                + hooks_ms
                + cache_write_ms
                + feedback_ms;
            result_value.insert(
                "stage_timings_ms".to_string(),
                serde_json::json!({
                    "routing": routing_ms,
                    "agent_instinct": instinct_ms,
                    "cache_check": cache_check_ms,
                    "agent_perf_predict": prediction_latency.map(|v| v as u64),
                    "step_timing_predict": step_timing_ms,
                    "predictor": predictor_ms,
                    "nervio_intent": nervio_intent_ms,
                    "agent_execute": agent_latency as u64,
                    "post_hooks": hooks_ms,
                    "cache_write": cache_write_ms,
                    "bridge_feedback": feedback_ms,
                    "unattributed": total_so_far.saturating_sub(known_ms),
                }),
            );
        }

        let total_latency = start.elapsed().as_millis();
        tracing::info!(total_latency_ms = total_latency, "Task execution completed");

        enriched_result
    }

    /// Consulta al predictor antes de ejecutar
    async fn predict_before_execution(
        &self,
        predictor: &crate::services::PredictorService,
        task: &Task,
        agent_name: &str,
    ) -> Result<crate::services::PredictionResponse, anyhow::Error> {
        let code_context = serde_json::to_string(task).unwrap_or_default();

        let request = crate::services::PredictionRequest {
            code_context,
            task_type: task.task_type.clone(),
            agent_context: agent_name.to_string(),
            domain: "autonomous_execution".to_string(),
        };

        predictor.predict_before_execution(request).await
    }

    /// Ejecuta un pipeline secuencial de tareas (Ford Assembly Line)
    ///
    /// # Pattern
    /// - Task 1 → completa → Task 2 → completa → Task 3 → ...
    /// - Cada paso espera al anterior (no paralelo)
    /// - Si un paso falla: reporta error pero NO detiene pipeline completo
    pub async fn execute_pipeline(&self, pipeline: Vec<Task>) -> Vec<SubagentResult> {
        let mut results = Vec::new();

        for (index, task) in pipeline.iter().enumerate() {
            tracing::info!("Executing pipeline step {}/{}", index + 1, pipeline.len());

            let result = self.execute(task).await;
            results.push(result);

            // Si falla, log pero continuar con siguiente paso (resilience)
            if !results.last().map(|r| r.success).unwrap_or(true) {
                tracing::warn!("Pipeline step {} failed, continuing with next step", index + 1);
            }
        }

        results
    }
}

impl Default for SubagentOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

/// Subagent trait - base for all autonomous agents
/// Inyección automática de contexto canónico (battery push — Fase C.2).
///
/// TODO task que pasa por `execute_for_agent` recibe few-shot del dataset
/// canónico en `task.context["battery_context"]` — los agentes
/// generativos (Planning/Codegen/PanelRag/docs) lo consumen en sus prompts;
/// el resto lo ignora (context es mapa libre, no rompe schemas estrictos
/// que cuelgan de `parameters`).
///
/// Costo: una query FTS5 (~ms) por task. El path semántico (embed remoto
/// por task) queda detrás de `BYEBUT_RAG_INJECT_SEMANTIC=on`.
/// Kill-switch: `BYEBUT_RAG_INJECT=off`. Tunables: `BYEBUT_RAG_INJECT_K`
/// (default 3, clamp 1..=10).
/// Carga una vez el mapa de dominios y allowlist de inyección desde
/// `.harness/knowledge-domains.json`. Fail-open a defaults conservadores
/// (`CodeGenerationAgent`, `PlanningAgent` — los únicos que leen
/// `task.context["battery_context"]`).
fn rag_domain_policy() -> &'static (Vec<String>, std::collections::HashMap<String, Vec<String>>) {
    static POLICY: std::sync::OnceLock<(Vec<String>, std::collections::HashMap<String, Vec<String>>)> =
        std::sync::OnceLock::new();
    POLICY.get_or_init(|| {
        let mut allow = vec![
            "CodeGenerationAgent".to_string(),
            "PlanningAgent".to_string(),
        ];
        let mut map: std::collections::HashMap<String, Vec<String>> = std::collections::HashMap::new();
        let candidates = [
            std::path::PathBuf::from(".harness/knowledge-domains.json"),
            std::path::PathBuf::from("../.harness/knowledge-domains.json"),
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join(".harness")
                .join("knowledge-domains.json"),
        ];
        for path in candidates {
            if let Ok(raw) = std::fs::read_to_string(&path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                    if let Some(arr) = val.get("rag_inject_allowlist").and_then(|v| v.as_array()) {
                        let parsed: Vec<String> = arr
                            .iter()
                            .filter_map(|x| x.as_str().map(str::to_string))
                            .collect();
                        if !parsed.is_empty() {
                            allow = parsed;
                        }
                    }
                    if let Some(obj) = val.get("agent_domain_map").and_then(|v| v.as_object()) {
                        for (k, v) in obj {
                            if let Some(arr) = v.as_array() {
                                let doms: Vec<String> = arr
                                    .iter()
                                    .filter_map(|x| x.as_str().map(str::to_string))
                                    .collect();
                                if !doms.is_empty() {
                                    map.insert(k.clone(), doms);
                                }
                            }
                        }
                    }
                    break;
                }
            }
        }
        (allow, map)
    })
}

async fn rag_inject_context(task: &Task, agent_name: &str) -> Option<Task> {
    let disabled = std::env::var("BYEBUT_RAG_INJECT")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "0" | "off" | "false" | "no"))
        .unwrap_or(false);
    if disabled {
        return None;
    }
    // No contaminar métricas rag_impact ni ejecuciones sintéticas de training.
    if task.task_id.starts_with("train-") {
        return None;
    }
    // Solo inyectar a agentes que realmente consumen `context.battery_context`
    // (escape hatch BYEBUT_RAG_INJECT_ALL=on para experimentos).
    let inject_all = std::env::var("BYEBUT_RAG_INJECT_ALL")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "on" | "true" | "yes"))
        .unwrap_or(false);
    let (allowlist, domain_map) = rag_domain_policy();
    if !inject_all && !allowlist.iter().any(|a| a == agent_name) {
        return None;
    }
    if task
        .context
        .as_ref()
        .map(|c| c.contains_key("battery_context"))
        .unwrap_or(false)
    {
        return None;
    }
    let query = rag_query_for(task)?;
    if query.trim().len() < 8 {
        return None;
    }
    let ds = predictions::canonical_dataset().ok()?;
    let k = std::env::var("BYEBUT_RAG_INJECT_K")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(3)
        .clamp(1, 10);
    // Semántico opt-in: un embed remoto por task tiene costo real; FTS5
    // keyword ya da recall razonable.
    let semantic_on = std::env::var("BYEBUT_RAG_INJECT_SEMANTIC")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "on" | "true" | "yes"))
        .unwrap_or(false);
    let qvec = if semantic_on && ds.semantic_index_ready() {
        let base = std::env::var("BYEBUT_EMBED_URL")
            .ok()
            .filter(|u| !u.trim().is_empty())
            .or_else(|| std::env::var("BYEBUT_EMBED_OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
            .or_else(|| std::env::var("BYEBUT_LLM_URL").ok().filter(|u| !u.trim().is_empty()))
            .or_else(|| std::env::var("BYEBUT_OLLAMA_URL").ok().filter(|u| !u.trim().is_empty()))
            .unwrap_or_else(|| "http://127.0.0.1:8092".to_string());
        let model = std::env::var("BYEBUT_EMBED_MODEL")
            .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());
        rust_shared_modules::llm::canonical_rag::ollama_embed(&base, &model, std::slice::from_ref(&query))
            .await
            .ok()
            .and_then(|mut v| v.pop())
    } else {
        None
    };
    let scoped_prefixes: Vec<&str> = domain_map
        .get(agent_name)
        .map(|v| v.iter().map(|s| s.as_str()).collect())
        .unwrap_or_default();
    let examples = if qvec.is_none() && !scoped_prefixes.is_empty() {
        let mut scoped = ds.retrieve_scoped(&query, k, &scoped_prefixes);
        if scoped.is_empty() {
            scoped = ds.retrieve(&query, k);
        }
        scoped
    } else {
        ds.retrieve_hybrid(&query, k, qvec.as_deref())
    };
    if examples.is_empty() {
        return None;
    }
    let caller = format!("auto:{}", agent_name);
    // task_id en rag_usage → join con agent_perf por task para medir
    // impacto real de la inyección (battery_sense::rag_impact).
    let few_shot = ds.format_few_shot_task(&examples, Some(&caller), Some(&task.task_id));
    let mut t = task.clone();
    t.context
        .get_or_insert_with(HashMap::new)
        .insert(
            "battery_context".to_string(),
            serde_json::json!({
                "few_shot": few_shot,
                "examples": examples.len(),
                "domains": scoped_prefixes,
                "query": query,
            }),
        );
    Some(t)
}

/// Query de retrieval: el primer string con contenido entre las keys
/// semánticas habituales de `parameters`, si no `task_type + agent`.
/// Serializa un paso de chain al JSON canónico de `chain_results`.
fn chain_step_json(step: usize, r: &SubagentResult) -> serde_json::Value {
    serde_json::json!({
        "step": step,
        "agent_name": r.agent_name,
        "success": r.success,
        "execution_time_ms": r.execution_time_ms,
        "error": r.error,
        "result": r.result,
    })
}

fn rag_query_for(task: &Task) -> Option<String> {
    const KEYS: &[&str] = &[
        "goal", "instruction", "task", "prompt", "query", "description", "mission",
    ];
    for k in KEYS {
        if let Some(s) = task.parameters.get(*k).and_then(|v| v.as_str()) {
            let s = s.trim();
            if s.len() >= 8 {
                return Some(s.chars().take(500).collect());
            }
        }
    }
    // parameters anidados comunes (context.goal, request.goal…)
    for container in ["context", "request", "params"] {
        if let Some(obj) = task.parameters.get(container).and_then(|v| v.as_object()) {
            for k in KEYS {
                if let Some(s) = obj.get(*k).and_then(|v| v.as_str()) {
                    let s = s.trim();
                    if s.len() >= 8 {
                        return Some(s.chars().take(500).collect());
                    }
                }
            }
        }
    }
    None
}

#[async_trait]
pub trait Subagent: Send + Sync {
    /// Execute the subagent task
    async fn execute(&self, task: &Task) -> SubagentResult;

    /// Get the agent name
    fn name(&self) -> String;

    /// Get the agent capabilities
    fn capabilities(&self) -> Vec<String>;

    /// Get the agent priority (higher = more important)
    fn priority(&self) -> u32;

    /// Clone the agent as a boxed trait object
    fn clone_box(&self) -> Box<dyn Subagent>;
}

// Los 27 módulos muertos (stubs hardcodeados o dependencias del monolito
// rust-sidecar/ eliminado) viven en `subagents/_attic/` — fuera del build,
// preservados para rescate. Los únicos con capacidad única real fueron
// rescatados y registrados: compiler_fix_agent, migration_validator_agent,
// warning_cleaner_agent. Ver docs/SUBAGENT_REGISTRY.md.

/// Dominio canónico para el feedback agent_perf/agent_timing: `task_type`
/// puede ser texto libre del caller (queries, descripciones) y fragmenta
/// `domain_metrics` en cientos de dominios de 1 sample (221 dominios
/// relevados 2026-12-03). Si task_type es corto y canónico se conserva;
/// si es texto libre se bucketa por agente — la señal por-agente vale
/// más que el ruido por-query. El task_type crudo sigue viajando en
/// `context` para drill-down.
fn feedback_domain(prefix: &str, agent_name: &str, task_type: &str) -> String {
    let canonical = task_type.split_whitespace().count() <= 4 && task_type.len() <= 40;
    let key = if canonical {
        task_type.to_ascii_lowercase()
    } else {
        agent_name.to_ascii_lowercase()
    };
    format!("{}:{}", prefix, key)
}

/// Clasifica si un fallo fue violación de contrato del CALLER (params
/// inválidos/faltantes, capability no solicitada, overwrite protection,
/// spec duo malformada, gate de aprobación) en vez de falla real del
/// agente. Patrones relevados en agent_audit.jsonl (2026-12-03):
/// CodeGenerationAgent 24% y DuoOrchestrator 5.5% de "accuracy" eran
/// casi todo esto — ensuciaba la métrica de calidad del agente.
fn is_caller_error(err: Option<&str>) -> bool {
    let Some(e) = err else { return false };
    let e = e.to_lowercase();
    const PATTERNS: &[&str] = &[
        "parámetros inválidos",
        "parametros invalidos",
        "missing field",
        "unknown field",
        "invalid type",
        "no audit content",
        "debe solicitar explícitamente la capacidad",
        "la tarea debe",
        "la instrucción debe",
        "la instruccion debe",
        "ya existe",
        "sin inputs",
        "pending_approval",
        "capability gate denied",
        "duo_spec:",
        "unsupported task_type",
        "unknown task_type",
        // Agentes que rechazan task_type fuera de contrato en español
        // ("task_type no soportado: 'x' — usar prefijo math_*") — es
        // error del caller que inventó el tipo, no del agente.
        "task_type no soportado",
        "tipo de tarea no soportado",
        // Rechazos por input malformado del caller: parámetros
        // requeridos ausentes ("parameter 'x' requerido",
        // "requires parameters.pattern", "sin claims ni texto").
        "requerido",
        "requires parameters",
        "missing parameter",
        "parameter '",
        "sin claims",
        "parámetros faltantes",
        "parametros faltantes",
        "invalid parameters",
        "http 400",
        "http 401",
        "http 403",
        // El caller pidió un agente que no existe — error de routing,
        // no del agente (antes caía en agent_error y contaminaba B2).
        "not registered in orchestrator",
        // La allowlist/paths los infiere el PIPELINE (caller), no el
        // agente — un path sensible o fuera de allowlist es input
        // inválido del caller, no incapacidad del agente. Sin esto el
        // agente que RECHAZA correctamente un path malo sumaba
        // agent_error y caía a grado C (espiral observada 2026-12-19).
        "componente sensible",
        "allowlist",
    ];
    PATTERNS.iter().any(|p| e.contains(p))
}

/// Clasifica el resultado observado por el orquestador, no una causa raíz
/// ausente: los errores opacos se conservan explícitamente como unclassified.
pub fn classify_failure_kind(err: Option<&str>) -> &'static str {
    let Some(error) = err.map(str::trim).filter(|error| !error.is_empty()) else {
        return "unclassified";
    };

    if is_caller_error(Some(error)) {
        return "caller_error";
    }

    let normalized = error.to_ascii_lowercase();
    const INFRASTRUCTURE_MARKERS: &[&str] = &[
        "connection refused",
        "connection reset",
        "econnrefused",
        "econnreset",
        "broken pipe",
        "service unavailable",
        "upstream unavailable",
        "transport error",
        "http 429",
        "http 502",
        "http 503",
        "http 504",
        "bad gateway",
        "gateway timeout",
        "rate limit exceeded",
        "nervio handoff failed",
        // Errores reqwest/connect observados en agent_perf.jsonl —
        // dependencia caída, no falla del agente.
        "error sending request",
        "error trying to connect",
        "connection closed",
        "dns error",
        "tls handshake",
        "certificate",
        // Middleware/orquestador (no el agente): shed de carga,
        // circuit breaker propio y wall-clock budget. El agente no
        // produjo el error — la plataforma lo cortó o lo frenó.
        "rate_limited",
        "circuit_open",
        "wall_budget exceeded",
        "deadline exceeded",
        // Gate de coordinación Nervio: el write_intent fue rechazado
        // por leases/commitments de OTRO task — el agente ni siquiera
        // produjo el archivo. Es infraestructura de plataforma
        // (huérfanos de tasks matadas por restart), no falla del
        // agente. Sin esto cada reject envenenaba el grade hasta
        // SILICON REJECTED (CodeGenerationAgent → C, 2026-12-19).
        "nervio gate",
        "write_intent rechazado",
        "commitment",
        // Gates de grado/contenimiento: el agente NIET entró a ejecutar —
        // la plataforma lo frenó en precheck. Contarlo como fail del
        // agente genera doom loop (goal falla → celda baja → más rejects;
        // observado 2026-12-24 con SILICON REJECTED ×4 en goal norms/17025).
        "silicon rejected",
        "containment rejected",
    ];
    if INFRASTRUCTURE_MARKERS
        .iter()
        .any(|marker| normalized.contains(marker))
    {
        return "infra_error";
    }

    // Resultado de verificación negativo: un agente de tests/checks que
    // corrió la suite y reportó "tests fallaron" hizo SU trabajo — la
    // falla está en el código bajo prueba, no en el agente. Contarlo
    // como agent_error degrada el grade del verificador hasta bloquearlo
    // (UnitTestAgent cayó a C en la familia "plan" por reportar honestamente
    // un test roto del WorkspaceWriterAgent, 2026-12-17).
    const VERIFICATION_MARKERS: &[&str] = &[
        "tests fallaron",
        "test falló",
        "tests failed",
        "test suite failed",
        "failed suites",
        "failing tests",
    ];
    if VERIFICATION_MARKERS
        .iter()
        .any(|marker| normalized.contains(marker))
    {
        return "verification_negative";
    }

    const OPAQUE_FAILURES: &[&str] = &[
        "execution_failed",
        "execution failed",
        "failed",
        "failure",
        "error",
        "unknown",
        "unknown error",
    ];
    if OPAQUE_FAILURES.contains(&normalized.as_str()) {
        return "unclassified";
    }

    "agent_error"
}

#[cfg(test)]
mod failure_kind_tests {
    use super::classify_failure_kind;

    #[test]
    fn classifies_known_failure_kinds_and_preserves_opaque_errors() {
        assert_eq!(
            classify_failure_kind(Some("invalid input: missing field `task_type`")),
            "caller_error"
        );
        assert_eq!(
            classify_failure_kind(Some("No audit content: pass content or file_path")),
            "caller_error"
        );
        assert_eq!(
            classify_failure_kind(Some("HTTP 503 service unavailable")),
            "infra_error"
        );
        assert_eq!(
            classify_failure_kind(Some("panic in CodeGenerationAgent")),
            "agent_error"
        );
        assert_eq!(
            classify_failure_kind(Some("EXECUTION_FAILED")),
            "unclassified"
        );
        // Errores reqwest/connect — dependencia caída, no falla del agente.
        assert_eq!(
            classify_failure_kind(Some("error sending request for url (http://127.0.0.1:8087/)")),
            "infra_error"
        );
        assert_eq!(
            classify_failure_kind(Some("error trying to connect: tcp connect error")),
            "infra_error"
        );
        assert_eq!(
            classify_failure_kind(Some("dns error: failed to lookup address")),
            "infra_error"
        );
        assert_eq!(classify_failure_kind(None), "unclassified");
    }
}
