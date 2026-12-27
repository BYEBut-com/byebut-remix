//! Planning Agent - Generación Automática de Planes Estratégicos
//!
//! Este agente analiza metas de alto nivel y genera planes estructurados
//! que pueden ser ejecutados por otros subagentes.
//!
//! Capacidades:
//! - Goal Analysis (NLP + contextual)
//! - Task Decomposition (breakdown en subtareas)
//! - Agent Assignment (routing a subagentes específicos)
//! - Plan Generation (output estructurado JSON)
//! - Cross-Orchestrator Coordination
//! - Integration con Prediction Engine (risk/cost/confidence assessment)

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use super::{Subagent, SubagentResult, Task};
use crate::modules::ollama_client::{OllamaClient, OllamaConfig};

/// Request de planificación estratégica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanningRequest {
    pub goal: String,
    pub domain: Option<String>,
    pub context: Option<HashMap<String, serde_json::Value>>,
    pub constraints: Option<PlanningConstraints>,
}

/// Restricciones de planificación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanningConstraints {
    pub max_parallel_tasks: Option<usize>,
    pub risk_tolerance: Option<f64>, // 0.0 - 1.0
    pub time_budget_hours: Option<f64>,
    pub cost_budget_usd: Option<f64>,
    pub require_prediction_check: Option<bool>,
}

/// Paso de plan generado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlannedStep {
    pub step_id: String,
    pub step_number: usize,
    pub title: String,
    pub description: String,
    pub assigned_agent: String,
    pub estimated_duration_hours: f64,
    pub estimated_cost_usd: f64,
    pub dependencies: Vec<String>, // step_ids que deben completarse primero
    pub priority: String, // "critical", "high", "medium", "low"
    pub acceptance_criteria: Vec<String>,
}

/// Plan estructurado generado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedPlan {
    pub plan_id: String,
    pub goal: String,
    pub domain: String,
    pub generated_at: DateTime<Utc>,
    pub total_steps: usize,
    pub total_estimated_duration_hours: f64,
    pub total_estimated_cost_usd: f64,
    pub overall_risk_score: f64, // 0.0 - 1.0
    pub confidence_score: f64, // 0.0 - 1.0
    pub steps: Vec<PlannedStep>,
    pub parallelization_opportunities: Vec<Vec<String>>, // Grupos de steps que pueden ejecutarse en paralelo
    pub recommendations: Vec<String>,
}

/// Nivel de precisión de planificación (GPU-inspired precision scaling)
/// FP16 (FullLLM): 100% accuracy, 1x speed, 10% de requests
/// FP8 (Template): 90% accuracy, 10x speed, 80% de requests
/// FP4 (Heuristic): 70% accuracy, 100x speed, 10% de requests
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlanningPrecision {
    /// Goals críticos: security, deployment, production - usa LLM completo
    FullLLM,
    /// Goals estándar: refactor, features - usa template determinista
    Template,
    /// Goals triviales: docs, formatting - usa heuristics simples
    Heuristic,
}

/// Planning Agent
pub struct PlanningAgent {
    agent_registry: Vec<String>,
    prediction_sidecar_url: String,
    ollama: OllamaClient,
}

impl PlanningAgent {
    /// Clasifica la criticalidad de un goal para determinar precision level
    /// Goals críticos (security, deploy, auth) → FullLLM (FP16)
    /// Goals estándar (refactor, features) → Template (FP8)
    /// Goals triviales (docs, formatting) → Heuristic (FP4)
    pub(crate) fn classify_criticality(&self, goal: &str) -> PlanningPrecision {
        let t = goal.to_ascii_lowercase();

        // Keywords críticos - requieren LLM completo
        const CRITICAL_KEYWORDS: &[&str] = &[
            "security", "deploy", "production", "auth",
            "vulnerability", "penetration", "audit", "compliance",
            "payment", "billing", "wallet", "identity", "key",
            "migrate", "database", "schema", "migration",
        ];

        // Keywords triviales - heuristics suficientes
        const TRIVIAL_KEYWORDS: &[&str] = &[
            "doc", "readme", "documentation", "comment",
            "format", "lint", "style", "naming",
            "rename", "move", "organize", "cleanup",
        ];

        // Match por token completo con stems simples: "auth" crítico pero
        // "authentication" no (substring bug — goals estándar de auth
        // module caían en FullLLM); "comments"/"docs"/"migrated" sí
        // matchean "comment"/"doc"/"migrate".
        const STEM_SUFFIXES: &[&str] = &["ing", "ed", "es", "s", "d"];
        fn contains_keyword(text: &str, kw: &str) -> bool {
            text.split(|c: char| !c.is_ascii_alphanumeric())
                .filter(|tok| !tok.is_empty())
                .any(|tok| {
                    tok == kw
                        || STEM_SUFFIXES
                            .iter()
                            .any(|s| tok.strip_suffix(s).is_some_and(|stem| stem == kw))
                })
        }

        if CRITICAL_KEYWORDS.iter().any(|k| contains_keyword(&t, k)) {
            PlanningPrecision::FullLLM
        } else if TRIVIAL_KEYWORDS.iter().any(|k| contains_keyword(&t, k)) {
            PlanningPrecision::Heuristic
        } else {
            PlanningPrecision::Template
        }
    }

    /// Descomposición heurística para FP4 (goals triviales)
    /// Reglas simples, sin LLM, sin template complejo
    pub(crate) fn decompose_goal_heuristic(&self, goal: &str, _domain: &str) -> Vec<PlannedStep> {
        let t = goal.to_ascii_lowercase();
        let short: String = t.chars().take(80).collect();

        // Heuristics simples basadas en el primer keyword detectado
        if t.contains("doc") || t.contains("readme") {
            return vec![PlannedStep {
                step_id: "heuristic_doc_1".to_string(),
                step_number: 1,
                title: format!("Crear documentación: {}", short),
                description: format!("Documentar el objetivo '{}'.", goal),
                assigned_agent: "WorkspaceWriterAgent".to_string(),
                estimated_duration_hours: 0.5,
                estimated_cost_usd: 0.0,
                dependencies: Vec::new(),
                priority: "low".to_string(),
                acceptance_criteria: vec!["Documentación creada".to_string()],
            }];
        }

        if t.contains("format") || t.contains("lint") || t.contains("style") {
            return vec![PlannedStep {
                step_id: "heuristic_format_1".to_string(),
                step_number: 1,
                title: format!("Formatear código: {}", short),
                description: format!("Aplicar formatting estándar a '{}'.", goal),
                assigned_agent: "WarningCleanerAgent".to_string(),
                estimated_duration_hours: 0.25,
                estimated_cost_usd: 0.0,
                dependencies: Vec::new(),
                priority: "low".to_string(),
                acceptance_criteria: vec!["Código formateado".to_string()],
            }];
        }

        // Fallback para triviales no clasificados
        vec![PlannedStep {
            step_id: "heuristic_fallback_1".to_string(),
            step_number: 1,
            title: format!("Procesar: {}", short),
            description: format!("Procesar solicitud trivial '{}'.", goal),
            assigned_agent: "AutoDiscoveryAgent".to_string(),
            estimated_duration_hours: 0.5,
            estimated_cost_usd: 0.0,
            dependencies: Vec::new(),
            priority: "low".to_string(),
            acceptance_criteria: vec!["Solicitud procesada".to_string()],
        }]
    }

    pub fn new() -> Self {
        Self {
            // Registry REAL del SubagentOrchestrator — 41 agentes
            // Sincronizado con GET /api/v1/subagents/agents (75 agentes,
            // 2026-12-19 — antes estaban 34 agentes registrados pero
            // invisibles para el planner). Si se registra un agente
            // nuevo, agregarlo aquí también.
            agent_registry: vec![
                "AccessibilityTestAgent".to_string(),
                "ArgosAgent".to_string(),
                "AssetDiscoveryAgent".to_string(),
                "AssetGeneratorAgent".to_string(),
                "AutoDiscoveryAgent".to_string(),
                "AutoRepairAgent".to_string(),
                "BrowserAgent".to_string(),
                "CasinoGameAgent".to_string(),
                "ChiefOfStaffAgent".to_string(),
                "ChronosAgent".to_string(),
                "CiDoctorAgent".to_string(),
                "CoachAgent".to_string(),
                "CodeAnalysisAgent".to_string(),
                "CodeGenerationAgent".to_string(),
                "CodeHealthAgent".to_string(),
                "CommandExecAgent".to_string(),
                "CompassAgent".to_string(),
                "CompilerFixAgent".to_string(),
                "ComplianceAgent".to_string(),
                "ContextAgent".to_string(),
                "ContextBrokerAgent".to_string(),
                "CreativityAgent".to_string(),
                "DataAnalystAgent".to_string(),
                "DebtTrackerAgent".to_string(),
                "DiffReviewAgent".to_string(),
                "DocFreshnessAgent".to_string(),
                "DocsVerifierAgent".to_string(),
                "DocumentationAgent".to_string(),
                "DuoSimAgent".to_string(),
                "E2ETestAgent".to_string(),
                "EnvMeshAgent".to_string(),
                "FusionDelegateAgent".to_string(),
                "GapAnalyzerAgent".to_string(),
                "GroundTruthAgent".to_string(),
                "GuardianBriefingAgent".to_string(),
                "ImprovementDiscoveryAgent".to_string(),
                "InsightsAgent".to_string(),
                "IntegrationTestAgent".to_string(),
                "InternalToolsAgent".to_string(),
                "MarketAgent".to_string(),
                "MathPrimitivesAgent".to_string(),
                "MigrationEngineerAgent".to_string(),
                "MigrationValidatorAgent".to_string(),
                "NexusAgent".to_string(),
                "ObservabilityAgent".to_string(),
                "OracleScribeAgent".to_string(),
                "OutputTransformerAgent".to_string(),
                "PatchAgent".to_string(),
                "PatentForgeAgent".to_string(),
                "PerfOptimizerAgent".to_string(),
                "PerformanceTestAgent".to_string(),
                "PlanningAgent".to_string(),
                "PluginBuilderAgent".to_string(),
                "PrShepherdAgent".to_string(),
                "PredictionValidationAgent".to_string(),
                "PredictionsAgent".to_string(),
                "ReleaseTesterAgent".to_string(),
                "RepoInspectorAgent".to_string(),
                "RepoProfilerAgent".to_string(),
                "RevenueValidatorAgent".to_string(),
                "SecurityAgent".to_string(),
                "SecurityTestAgent".to_string(),
                "SemanticReviewAgent".to_string(),
                "ServiceGuardianAgent".to_string(),
                "SimScenarioAgent".to_string(),
                "TechnologyAgent".to_string(),
                "TestExecutionAgent".to_string(),
                "UnitTestAgent".to_string(),
                "UptimeSentryAgent".to_string(),
                "WarningCleanerAgent".to_string(),
                "WebSearchAgent".to_string(),
                "WiringAuditAgent".to_string(),
                "WorkflowAgent".to_string(),
                "WorkflowImporterAgent".to_string(),
                "WorkspaceWriterAgent".to_string(),
            ],
            prediction_sidecar_url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                .unwrap_or_else(|_| "http://localhost:8087".to_string()),
            ollama: OllamaClient::new(OllamaConfig {
                model: std::env::var("BYEBUT_PLANNING_MODEL")
                    .ok()
                    .filter(|v| !v.trim().is_empty())
                    // byebut-mistral borrado de Ollama — default vivo:
                    // claude-sonnet-5 (ecosystem BYEBUT_PLANNING_MODEL).
                    .unwrap_or_else(|| "anthropic/claude-sonnet-5@default".to_string()),
                ..OllamaConfig::default()
            }),
        }
    }

    /// Obtener lista de agentes registrados
    pub fn agent_registry(&self) -> &[String] {
        &self.agent_registry
    }

    /// Mapear nombres aspiracionales de decompose_goal a agentes REALMENTE
    /// registrados en el SubagentOrchestrator. Sin esto los planes asignan
    /// pasos a agentes que no existen y fallan al ejecutarse.
    fn resolve_registered_agent(&self, name: &str) -> String {
        // CodeGenerationAgent está en el banco de suplentes (silicon
        // grade C < B en enforce mode): todo paso de escritura se
        // redirige al WriteEngine. Su `content`/`edits` los resuelve
        // la cadena de content-providers del goal pipeline (oráculo
        // :8092), no el planner.
        if name == "CodeGenerationAgent" {
            return "WorkspaceWriterAgent".to_string();
        }
        const MAP: &[(&str, &str)] = &[
            // Nombres aspiracionales → agentes reales registrados.
            ("DocumentWriterAgent", "WorkspaceWriterAgent"),
            ("DocumentationAgent", "WorkspaceWriterAgent"),
            ("DataVizAgent", "WorkspaceWriterAgent"),
            ("DependencyFixAgent", "ChronosAgent"),
            ("CodeReviewAgent", "DebtTrackerAgent"),
        ];
        if self.agent_registry.iter().any(|a| a == name) {
            return name.to_string();
        }
        MAP.iter()
            .find(|(from, _)| *from == name)
            .map(|(_, to)| (*to).to_string())
            .unwrap_or_else(|| "AutoDiscoveryAgent".to_string())
    }

    /// Consultar al predictor para obtener risk/cost/confidence assessment
    async fn consult_predictor(&self, goal: &str, domain: &str) -> Option<(f64, f64, f64)> {
        let client = reqwest::Client::new();
        let url = format!("{}/api/v1/predictions/strategic-query", self.prediction_sidecar_url);

        let body = serde_json::json!({
            "query": goal,
            "domain": domain,
            "analysis_depth": "standard"
        });

        crate::power::ensure_url(&self.prediction_sidecar_url).await;
        let mut req = client.post(&url).json(&body);
        // :8087 exige X-Sidecar-Key en /api/v1/predictions/* — sin header da 401.
        if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
            req = req.header("X-Sidecar-Key", key);
        }
        match req.send().await {
            Ok(response) => {
                if response.status().is_success() {
                    if let Ok(data) = response.json::<serde_json::Value>().await {
                        let confidence = data["confidence"].as_f64().unwrap_or(0.8);
                        let risk_score = data["risk_assessment"]["overall_risk"].as_f64().unwrap_or(0.5);
                        let impact_score = data["impact_assessment"]["overall_score"].as_f64().unwrap_or(65.0) / 100.0;
                        return Some((confidence, risk_score, impact_score));
                    }
                }
                None
            }
            Err(_) => None, // Predictor unavailable, use fallback
        }
    }

    /// Analizar el goal y determinar el dominio
    fn analyze_domain(&self, goal: &str) -> String {
        let lower = goal.to_ascii_lowercase();

        if lower.contains("email") || lower.contains("correo") || lower.contains("wallet") || lower.contains("billetera") || lower.contains("identity") || lower.contains("identidad") {
            "identity_wallet".to_string()
        } else if lower.contains("blockchain") || lower.contains("crypto") || lower.contains("token") || lower.contains("byebut chain") {
            "blockchain".to_string()
        } else if lower.contains("esg") || lower.contains("carbon") || lower.contains("co2") || lower.contains("impact") {
            "esg_sustainability".to_string()
        } else if lower.contains("media") || lower.contains("video") || lower.contains("image") || lower.contains("generación") {
            "media_generation".to_string()
        } else if lower.contains("security") || lower.contains("audit") || lower.contains("vulnerability") {
            "security".to_string()
        } else if lower.contains("performance") || lower.contains("optimization") || lower.contains("cache") {
            "performance".to_string()
        } else if lower.contains("test") || lower.contains("testing") || lower.contains("validation") {
            "testing".to_string()
        } else if lower.contains("debt") || lower.contains("technical debt") || lower.contains("refactor") {
            "technical_debt".to_string()
        } else {
            "general".to_string()
        }
    }

    /// Descomposición LLM del goal vía Ollama local (byebut-mistral por
    /// defecto, override con BYEBUT_PLANNING_MODEL). Devuelve None si el
    /// modelo no está disponible o la respuesta no es JSON válido — el
    /// caller cae al template determinista.
    async fn llm_decompose(
        &self,
        goal: &str,
        domain: &str,
        few_shot: Option<&str>,
    ) -> Option<Vec<PlannedStep>> {
        let agents = self.agent_registry.join(", ");
        // Battery push: few-shot canónico inyectado por el orchestrator
        // (context.battery_context) — grounding del plan en ejemplos reales.
        let rag_block = few_shot
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| format!("\n\n{s}"))
            .unwrap_or_default();
        let prompt = format!(
            "Decompose this software-engineering goal into 3 to 6 executable steps.              Respond with ONLY a JSON object: {{\"steps\":[{{\"title\":string,\"description\":string,             \"assigned_agent\":string,\"priority\":\"critical|high|medium|low\",             \"estimated_duration_hours\":number}}]}}.              assigned_agent MUST be one of: {agents}. Domain: {domain}.              Agent roles: CodeGenerationAgent creates NEW files or implements features (it generates the full file content via LLM) — use it for every step that produces or modifies code; PatchAgent is ONLY for surgical edits to an existing file when you can provide concrete search/replace edits in the step description; WorkspaceWriterAgent is ONLY for standalone documents (.md/.txt); CommandExecAgent runs OS commands inside the workspace (cargo build, ffmpeg, downloads, scripts) — use it for every step that builds, runs, or downloads; RepoInspectorAgent/CodeAnalysisAgent are read-only exploration. Never assign a writer agent to an exploratory step.{rag_block}

Goal: {goal}"
        );
        // Pre-flight: si el LLM local no responde en 3s, caer directo al
        // template determinista en vez de quemar el wall_budget en
        // timeouts de Ollama (CPU: minutos por generación).
        let healthy = tokio::time::timeout(
            std::time::Duration::from_secs(3),
            self.ollama.health_check(),
        )
        .await;
        if !matches!(healthy, Ok(Ok(true))) {
            return None;
        }
        let raw = self
            .ollama
            .generate_with_max_tokens(&prompt, 1024)
            .await
            .ok()?;

        // Extraer el primer objeto JSON (el modelo puede agregar fences/prosa).
        let start = raw.find('{')?;
        let end = raw.rfind('}')?;
        if end <= start {
            return None;
        }
        let parsed: serde_json::Value = serde_json::from_str(&raw[start..=end]).ok()?;
        let steps_json = parsed.get("steps")?.as_array()?;

        let mut steps = Vec::with_capacity(steps_json.len());
        for (i, s) in steps_json.iter().enumerate() {
            let title = s.get("title").and_then(|v| v.as_str()).unwrap_or("Step").to_string();
            let description = s
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or(&title)
                .to_string();
            let llm_agent = s.get("assigned_agent").and_then(|v| v.as_str());
            let text = format!("{} {}", title, description);
            let assigned_agent = self.resolve_registered_agent(
                Self::infer_step_agent(&text)
                    .as_deref()
                    .or(llm_agent)
                    .unwrap_or("AutoDiscoveryAgent"),
            );
            let priority = s
                .get("priority")
                .and_then(|v| v.as_str())
                .unwrap_or("medium")
                .to_string();
            let duration = s
                .get("estimated_duration_hours")
                .and_then(|v| v.as_f64())
                .unwrap_or(4.0);
            steps.push(PlannedStep {
                step_id: format!("llm_step_{}", i + 1),
                step_number: i + 1,
                title,
                description,
                assigned_agent,
                estimated_duration_hours: duration,
                estimated_cost_usd: 0.0,
                dependencies: Vec::new(),
                priority,
                acceptance_criteria: Vec::new(),
            });
        }
        if steps.is_empty() {
            None
        } else {
            Some(steps)
        }
    }

    /// Inferencia determinista del ejecutor según el contenido del step.
    /// El LLM propone, pero los keywords mandan: un step de implementación
    /// no puede terminar asignado a un agente de testing.
    /// OJO keywords: "verif"/"validat" NO son test — en goals de auditoría
    /// ("verificar contra código", "validar hallazgos") matcheaban TEST y
    /// mandaban steps de análisis a UnitTestAgent → timeouts de 300s
    /// (goal cbb3bdfa, 2026-12-09). Verificar/comprobar en contexto de
    /// auditoría es ANÁLISIS, no ejecución de tests.
    fn infer_step_agent(text: &str) -> Option<String> {
        let t = text.to_lowercase();
        const TEST: &[&str] = &[
            "unit test", "integration test", "test suite", "pytest", "jest",
            "cargo test", "npm test", "run tests", "qa ",
        ];
        const CODE: &[&str] = &[
            "implement", "creat", "writ", "add ", "build", "endpoint",
            "function", "module", " code", "integrat", "refactor", "fix ",
        ];
        const ANALYZE: &[&str] = &[
            "analy", "research", "predict", "assess", "audit", "verif",
            "validat", "check", "inspect", "investig", "revis",
        ];
        const DOCS: &[&str] = &["document", "readme", "informe", "report"];
        if TEST.iter().any(|k| t.contains(k)) {
            return Some("UnitTestAgent".to_string());
        }
        if CODE.iter().any(|k| t.contains(k)) {
            // CodeGenerationAgent está en el banco de suplentes (silicon
            // grade C): el WriteEngine es PatchAgent (edits quirúrgicos)
            // y su contenido lo resuelve el content-provider chain del
            // goal pipeline (oráculo :8092). Crear un archivo NUEVO va a
            // WorkspaceWriterAgent (write completo); modificar código
            // existente va a PatchAgent (search/replace).
            const CREATE: &[&str] =
                &["creat", "new file", "generat", "write", "nuevo"];
            if CREATE.iter().any(|k| t.contains(k)) {
                return Some("WorkspaceWriterAgent".to_string());
            }
            return Some("PatchAgent".to_string());
        }
        if ANALYZE.iter().any(|k| t.contains(k)) {
            return Some("CodeAnalysisAgent".to_string());
        }
        if DOCS.iter().any(|k| t.contains(k)) {
            return Some("WorkspaceWriterAgent".to_string());
        }
        None
    }

    /// Descomposición determinista goal-aware (~0ms). Detecta intents por
    /// keywords y emite steps específicos del goal con el agente correcto.
    /// Es el modo por defecto: el LLM genera ~600 tokens en CPU (~90-130s)
    /// mientras el predictor responde en ~2s con matemática — la velocidad
    /// exige planning no-generativo salvo opt-in explícito.
    fn decompose_goal_fast(&self, goal: &str, _domain: &str) -> Vec<PlannedStep> {
        let t = goal.to_lowercase();
        let short: String = t.chars().take(80).collect();
        let mut specs: Vec<(String, String, &'static str, f64, &'static str)> = Vec::new();

        specs.push((
            format!("Analizar requerimientos: {}", short),
            format!(
                "Descomponer el objetivo '{}' en unidades ejecutables y validar supuestos.",
                goal
            ),
            "CodeAnalysisAgent",
            1.0,
            "high",
        ));

        const INTENTS: &[(&[&str], &str, &str, f64, &str)] = &[
            (&["endpoint", "api", "ruta", "handler", "rest"], "Implementar endpoint/API", "PatchAgent", 4.0, "high"),
            (&["crear", "generar", "write", "implement", "add ", "nuevo", "archivo", ".rs", ".ts", ".md", ".py", ".json", ".tsx"], "Crear/implementar artefacto", "WorkspaceWriterAgent", 4.0, "high"),
            (&["test", "testear", "verificar", "qa"], "Verificar con tests", "UnitTestAgent", 2.0, "high"),
            (&["documento", "document", "readme"], "Redactar documento/archivo", "WorkspaceWriterAgent", 1.5, "medium"),
            (&["seguridad", "security", "vulnerab"], "Auditar seguridad", "SecurityAgent", 2.0, "medium"),
            (&["performance", "rendimiento", "latencia", "optim"], "Medir y optimizar performance", "PerformanceTestAgent", 2.0, "medium"),
            (&["migrat", "database", "esquema", "sql"], "Validar migración/esquema", "MigrationValidatorAgent", 3.0, "high"),
            (&["deploy", "devops", "ci/cd"], "Verificar pipeline CI/CD", "WorkflowAgent", 1.5, "medium"),
            (&["bug", "error", "fix", "rompe"], "Reparar defecto", "AutoRepairAgent", 3.0, "high"),
        ];
        for (keys, title, agent, hours, prio) in INTENTS {
            if keys.iter().any(|k| t.contains(k)) {
                specs.push((
                    format!("{}: {}", title, short),
                    format!("{}. Objetivo: '{}'.", title, goal),
                    agent,
                    *hours,
                    prio,
                ));
            }
        }
        // Dedupe por agente escritor: un solo step writer del MISMO tipo
        // por plan — cada uno cuesta una llamada al oráculo de contenido
        // y allowed_files/files se pisan entre steps duplicados.
        let mut seen_writers: std::collections::HashSet<&str> =
            std::collections::HashSet::new();
        specs.retain(|spec| {
            if matches!(spec.2, "PatchAgent" | "WorkspaceWriterAgent") {
                if !seen_writers.insert(spec.2) {
                    return false;
                }
            }
            true
        });
        if specs.len() == 1 {
            specs.push((
                format!("Implementar: {}", short),
                format!("Implementar el objetivo '{}'.", goal),
                "WorkspaceWriterAgent",
                4.0,
                "high",
            ));
            specs.push((
                format!("Verificar: {}", short),
                format!("Verificar que '{}' funciona correctamente.", goal),
                "UnitTestAgent",
                2.0,
                "high",
            ));
        }
        specs.push((
            format!("Reporte final: {}", short),
            format!("Consolidar outputs y reportar cumplimiento de '{}'.", goal),
            "InsightsAgent",
            0.5,
            "low",
        ));

        specs
            .iter()
            .enumerate()
            .map(|(i, (title, desc, agent, hours, prio))| PlannedStep {
                step_id: format!("fast_step_{}", i + 1),
                step_number: i + 1,
                title: title.clone(),
                description: desc.clone(),
                assigned_agent: agent.to_string(),
                estimated_duration_hours: *hours,
                estimated_cost_usd: 0.0,
                dependencies: Vec::new(),
                priority: prio.to_string(),
                acceptance_criteria: Vec::new(),
            })
            .collect()
    }

    /// Fallback para cuando LLM falla o no está disponible
    pub(crate) fn fallback_decompose(&self, goal: &str, domain: &str) -> Vec<PlannedStep> {
        if Self::classify_goal_type(goal) == "noncode" {
            self.decompose_goal_nocode(goal, domain)
        } else {
            self.decompose_goal_fast(goal, domain)
        }
    }

    /// Clasificación determinista del tipo de goal. Los goals de
    /// contenido/ops/auditoría no deben heredar el template de código
    /// (CodeGenerationAgent + UnitTestAgent) — visto en goals 5f7f4861,
    /// d0d36f16 y e5b393c5 (2026-11-19): plan boilerplate + writes sobre
    /// directorios + suite de tests irrelevante.
    fn classify_goal_type(goal: &str) -> &'static str {
        let t = goal.to_lowercase();
        // Quitar tokens que son paths/archivos (contienen '/' o '.'):
        // "docs/CASINO_GAME_FEEL_RESEARCH.md" no debe disparar el intent
        // "research" y mandar el goal de código al branch noncode
        // (observado en goal f8eaded9 — plan de 3 steps sin código).
        let cleaned = t
            .split_whitespace()
            .filter(|tok| !tok.contains('/') && !tok.contains('.'))
            .collect::<Vec<_>>()
            .join(" ");
        let hay = if cleaned.trim().is_empty() {
            t.as_str()
        } else {
            cleaned.as_str()
        };
        const NONCODE: &[&str] = &[
            "markdown", "llms.txt", "llms-full", "sitemap", "seo", "aeo",
            "documento", "document", "informe", "report", "redactar",
            "copy", "contenido", "content", "blog", "artículo", "articulo",
            "métrica", "metrica", "metricas", "metrics", "kpi",
            "auditoría", "auditoria", "audit", "investig", "research",
            "analizar sitio", "analizar el sitio", "analizar landing",
            "propuesta", "proposal", "resumen", "summary",
        ];
        // Intención de código tiene precedencia sobre keywords no-code:
        // un goal "auditar X y corregir Y" es trabajo de implementación,
        // no de contenido — si NONCODE ganara, el plan salía solo con
        // pasos de análisis y el goal nunca escribía nada (visto
        // 2026-12-27: 6 goals de fix/audit delegados al swarm produjeron
        // planes 100% read-only).
        const CODE: &[&str] = &[
            "fix", "corregir", "corregí", "arreglar", "implement", "resolver",
            "reparar", "repair", "patch", "migrar", "migrate", "refactor",
            "deploy", "endpoint", "handler", "bug", "crate", "sidecar",
            "error", "mover", "actualizar", "update", "write_paths",
        ];
        if CODE.iter().any(|k| hay.contains(k)) {
            return "code";
        }
        if NONCODE.iter().any(|k| hay.contains(k)) {
            "noncode"
        } else {
            "code"
        }
    }

    /// Descomposición para goals no-code: agentes de contenido/análisis,
    /// nunca CodeGenerationAgent ni UnitTestAgent.
    fn decompose_goal_nocode(&self, goal: &str, _domain: &str) -> Vec<PlannedStep> {
        let t = goal.to_lowercase();
        let short: String = t.chars().take(80).collect();
        let mut specs: Vec<(String, String, &'static str, f64, &'static str)> = vec![
            (
                format!("Analizar requerimientos y contexto: {}", short),
                format!(
                    "Descomponer el objetivo '{}' en unidades ejecutables y validar supuestos.",
                    goal
                ),
                "RepoInspectorAgent",
                1.0,
                "high",
            ),
        ];
        const NONCODE_INTENTS: &[(&[&str], &str, &str, f64, &str)] = &[
            (&["markdown", "llms", "sitemap", "documento", "document", "informe", "report", "redactar", "contenido", "content", "blog", "artículo", "articulo", "propuesta", "proposal", "resumen", "summary"], "Redactar/actualizar artefactos de contenido", "DocumentationAgent", 2.0, "high"),
            (&["métrica", "metrica", "metricas", "metrics", "kpi", "instrument", "telemetry", "tracking"], "Implementar instrumentación de métricas", "CodeGenerationAgent", 3.0, "high"),
            (&["seo", "aeo", "posicionamiento", "visibilidad", "agentes ia", "ai agents"], "Optimizar visibilidad para agentes/motores de respuesta", "InsightsAgent", 2.0, "medium"),
            (&["auditoría", "auditoria", "audit", "investig", "research", "analizar"], "Auditar/investigar y reportar hallazgos", "WebSearchAgent", 2.0, "high"),
        ];
        let mut seen_codegen = false;
        for (keys, title, agent, hours, prio) in NONCODE_INTENTS {
            if keys.iter().any(|k| t.contains(k)) {
                // Un solo step de codegen — la instrumentación de métricas
                // sí es código, pero va con allowed_files inferidos.
                if *agent == "CodeGenerationAgent" {
                    if seen_codegen {
                        continue;
                    }
                    seen_codegen = true;
                }
                specs.push((
                    format!("{}: {}", title, short),
                    format!("{}. Objetivo: '{}'.", title, goal),
                    agent,
                    *hours,
                    prio,
                ));
            }
        }
        if specs.len() == 1 {
            specs.push((
                format!("Ejecutar objetivo: {}", short),
                format!("Ejecutar el objetivo '{}'.", goal),
                "DocumentationAgent",
                2.0,
                "high",
            ));
        }
        specs.push((
            format!("Reporte final: {}", short),
            format!("Consolidar outputs y reportar cumplimiento de '{}'.", goal),
            "InsightsAgent",
            0.5,
            "low",
        ));
        specs
            .iter()
            .enumerate()
            .map(|(i, (title, desc, agent, hours, prio))| PlannedStep {
                step_id: format!("noncode_step_{}", i + 1),
                step_number: i + 1,
                title: title.clone(),
                description: desc.clone(),
                assigned_agent: agent.to_string(),
                estimated_duration_hours: *hours,
                estimated_cost_usd: 0.0,
                dependencies: Vec::new(),
                priority: prio.to_string(),
                acceptance_criteria: Vec::new(),
            })
            .collect()
    }

    /// Descomponer el goal en pasos
    fn decompose_goal(&self, goal: &str, domain: &str) -> Vec<PlannedStep> {
        let _lower = goal.to_ascii_lowercase();
        let mut steps = Vec::new();
        let mut step_counter = 1;

        // Domain-specific decomposition
        match domain {
            "identity_wallet" => {
                // Email + Wallet + Identity Integration
                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Analyze Requirements & Market Research".to_string(),
                    description: "Research existing solutions (Coinbase, Para, Openfort, ZK Email, Reown) and identify ByeBut differentiation opportunities".to_string(),
                    assigned_agent: "PredictionsAgent".to_string(),
                    estimated_duration_hours: 4.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec![],
                    priority: "high".to_string(),
                    acceptance_criteria: vec![
                        "Market analysis document completed".to_string(),
                        "Competitive matrix created".to_string(),
                        "ByeBut differentiation strategy defined".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Design Email Infrastructure".to_string(),
                    description: "Design email service architecture (IMAP/SMTP integration, storage in Supabase, encryption with Post-Quantum Lattice)".to_string(),
                    assigned_agent: "CodeAnalysisAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 50.0,
                    dependencies: vec!["step_1".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Architecture diagram created".to_string(),
                        "Storage schema designed".to_string(),
                        "Encryption strategy defined".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Implement Email Service Backend".to_string(),
                    description: "Implement email service in Express backend with Supabase integration and Post-Quantum encryption".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 16.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_2".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Email API endpoints implemented".to_string(),
                        "Supabase Storage integration working".to_string(),
                        "Post-Quantum encryption applied".to_string(),
                        "Unit tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Design Deterministic Wallet System".to_string(),
                    description: "Design wallet deterministics architecture (similar to Openfort but open source, integrated with ByeBut Chain L1)".to_string(),
                    assigned_agent: "CodeAnalysisAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_1".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Wallet deterministics spec created".to_string(),
                        "ByeBut Chain L1 integration points defined".to_string(),
                        "Key management strategy designed".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Implement Wallet Backend".to_string(),
                    description: "Implement deterministic wallet service with $BYE token integration and ByeBut Chain L1 smart contract integration".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 24.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_4".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Wallet API endpoints implemented".to_string(),
                        "$BYE token integration working".to_string(),
                        "ByeBut Chain L1 integration working".to_string(),
                        "Unit tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Implement Identity Layer".to_string(),
                    description: "Implement identity layer (email + wallet + digital identity + Proof-of-Impact) with biomimetic device-agent integration".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 20.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_3".to_string(), "step_5".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Identity API endpoints implemented".to_string(),
                        "Device-agent integration working".to_string(),
                        "Proof-of-Impact integration working".to_string(),
                        "Unit tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Security Audit & Post-Quantum Encryption".to_string(),
                    description: "Comprehensive security audit with GUARDIAN engine and apply Post-Quantum Lattice encryption".to_string(),
                    assigned_agent: "SecurityAgent".to_string(),
                    estimated_duration_hours: 12.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_6".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec![
                        "Security audit completed".to_string(),
                        "Vulnerabilities fixed".to_string(),
                        "Post-Quantum encryption verified".to_string(),
                        "Security tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Test Implementation & Validation".to_string(),
                    description: "Comprehensive testing with OMNI-TEST engine (unit, integration, E2E)".to_string(),
                    assigned_agent: "TestExecutionAgent".to_string(),
                    estimated_duration_hours: 16.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_7".to_string()],
                    priority: "high".to_string(),
                    acceptance_criteria: vec![
                        "Unit tests > 80% coverage".to_string(),
                        "Integration tests passing".to_string(),
                        "E2E tests passing".to_string(),
                        "Performance tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Frontend Implementation".to_string(),
                    description: "Implement frontend UI for email, wallet, and identity management".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 24.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_3".to_string(), "step_5".to_string(), "step_6".to_string()],
                    priority: "high".to_string(),
                    acceptance_criteria: vec![
                        "Email UI implemented".to_string(),
                        "Wallet UI implemented".to_string(),
                        "Identity UI implemented".to_string(),
                        "UI tests passing".to_string(),
                    ],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Documentation & Deployment".to_string(),
                    description: "Create comprehensive documentation and deploy to staging".to_string(),
                    assigned_agent: "DocumentWriterAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_8".to_string(), "step_9".to_string()],
                    priority: "medium".to_string(),
                    acceptance_criteria: vec![
                        "API documentation completed".to_string(),
                        "User guide completed".to_string(),
                        "Deployment to staging successful".to_string(),
                    ],
                });
            }
            "blockchain" => {
                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Analyze Blockchain Requirements".to_string(),
                    description: "Analyze blockchain requirements and design architecture".to_string(),
                    assigned_agent: "PredictionsAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec![],
                    priority: "high".to_string(),
                    acceptance_criteria: vec!["Requirements analysis completed".to_string()],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Implement Blockchain Core".to_string(),
                    description: "Implement blockchain core consensus and state management".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 40.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_1".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec!["Blockchain core implemented".to_string()],
                });
            }
            _ => {
                // Generic decomposition
                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Analyze Requirements".to_string(),
                    description: "Analyze requirements and create specification".to_string(),
                    assigned_agent: "PredictionsAgent".to_string(),
                    estimated_duration_hours: 4.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec![],
                    priority: "high".to_string(),
                    acceptance_criteria: vec!["Requirements analysis completed".to_string()],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Design Solution".to_string(),
                    description: "Design solution architecture".to_string(),
                    assigned_agent: "CodeAnalysisAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_1".to_string()],
                    priority: "high".to_string(),
                    acceptance_criteria: vec!["Architecture designed".to_string()],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Implement Solution".to_string(),
                    description: "Implement the solution".to_string(),
                    assigned_agent: "CodeGenerationAgent".to_string(),
                    estimated_duration_hours: 16.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_2".to_string()],
                    priority: "critical".to_string(),
                    acceptance_criteria: vec!["Solution implemented".to_string()],
                });
                step_counter += 1;

                steps.push(PlannedStep {
                    step_id: format!("step_{}", step_counter),
                    step_number: step_counter,
                    title: "Test & Validate".to_string(),
                    description: "Test and validate the implementation".to_string(),
                    assigned_agent: "TestExecutionAgent".to_string(),
                    estimated_duration_hours: 8.0,
                    estimated_cost_usd: 0.0,
                    dependencies: vec!["step_3".to_string()],
                    priority: "high".to_string(),
                    acceptance_criteria: vec!["Tests passing".to_string()],
                });
            }
        }

        steps
    }

    /// Identificar oportunidades de paralelización
    fn identify_parallelization(&self, steps: &[PlannedStep]) -> Vec<Vec<String>> {
        let mut parallel_groups = Vec::new();

        // Simple heuristic: steps that share no dependencies can run in parallel
        for i in 0..steps.len() {
            let mut group = vec![steps[i].step_id.clone()];
            for j in (i + 1)..steps.len() {
                if steps[i].dependencies.is_empty() && steps[j].dependencies.is_empty() {
                    group.push(steps[j].step_id.clone());
                }
            }
            if group.len() > 1 {
                parallel_groups.push(group);
            }
        }

        parallel_groups
    }

    /// Calcular risk score del plan
    fn calculate_risk_score(&self, steps: &[PlannedStep]) -> f64 {
        let critical_count = steps.iter().filter(|s| s.priority == "critical").count();
        let total = steps.len();
        if total == 0 {
            return 0.0;
        }
        (critical_count as f64) / (total as f64)
    }

    /// Calcular confidence score del plan
    fn calculate_confidence_score(&self, domain: &str) -> f64 {
        match domain {
            "identity_wallet" => 0.87,
            "blockchain" => 0.75,
            "esg_sustainability" => 0.82,
            "media_generation" => 0.90,
            "security" => 0.85,
            _ => 0.80,
        }
    }

    /// Generar recomendaciones
    fn generate_recommendations(&self, goal: &str, domain: &str, steps: &[PlannedStep]) -> Vec<String> {
        let mut recommendations = Vec::new();

        recommendations.push(format!(
            "Goal '{}' in domain '{}' decomposed into {} steps",
            goal,
            domain,
            steps.len()
        ));

        if domain == "identity_wallet" {
            recommendations.push("Consider using Post-Quantum Lattice for all encryption".to_string());
            recommendations.push("Integrate with existing Ecosystem Fusion for $BYE rewards".to_string());
            recommendations.push("Leverage ByeBut Chain L1 for Proof-of-Impact on-chain identity".to_string());
            recommendations.push("Use Supabase Auth as base for email authentication".to_string());
        }

        if steps.iter().any(|s| s.priority == "critical") {
            recommendations.push("Critical steps require human approval before execution".to_string());
        }

        recommendations.push("Execute prediction engine check before starting implementation".to_string());
        recommendations.push("Enable Observer to track predictions vs actual results".to_string());

        recommendations
    }

    // ─── Evidencia desde disco (2026-11-18) ─────────────────────────────
    //
    // El planning genérico por keywords no sirve para misiones reales:
    // "conectá los módulos WIRE_IT" necesita los verdicts del
    // SemanticReviewAgent, no una plantilla. Este bloque deja que el
    // agente lea los archivos de evidencia que el caller declara
    // (`parameters.evidence_files` o `context.inputs|evidence|reports`)
    // y descomponga el plan a partir del CONTENIDO, no del título.

    fn workspace_root() -> PathBuf {
        std::env::var("BYEBUT_WORKSPACE_ROOT")
            .map(PathBuf::from)
            .ok()
            .or_else(|| {
                Path::new(env!("CARGO_MANIFEST_DIR"))
                    .parent()
                    .map(|p| p.to_path_buf())
            })
            .unwrap_or_else(|| PathBuf::from("."))
    }

    /// Junta paths de evidencia declarados en parameters/context.
    fn collect_evidence_paths(task: &Task) -> Vec<String> {
        let mut paths: Vec<String> = Vec::new();
        let mut push = |v: &serde_json::Value| {
            if let Some(s) = v.as_str() {
                if !s.trim().is_empty() {
                    paths.push(s.to_string());
                }
            } else if let Some(arr) = v.as_array() {
                for item in arr {
                    if let Some(s) = item.as_str() {
                        if !s.trim().is_empty() {
                            paths.push(s.to_string());
                        }
                    }
                }
            }
        };
        if let Some(files) = task.parameters.get("evidence_files") {
            push(files);
        }
        if let Some(obj) = task.parameters.get("context").and_then(|v| v.as_object()) {
            for key in ["inputs", "evidence", "reports", "files"] {
                if let Some(v) = obj.get(key) {
                    push(v);
                }
            }
        }
        if let Some(map) = task.context.as_ref() {
            for key in ["inputs", "evidence", "reports", "files"] {
                if let Some(v) = map.get(key) {
                    push(v);
                }
            }
        }
        paths.sort();
        paths.dedup();
        paths.truncate(12);
        paths
    }

    /// Lee la evidencia: JSON se parsea entero (los reportes son chicos);
    /// texto se recorta a preview. Nunca sigue paths fuera del workspace.
    fn load_evidence(paths: &[String]) -> serde_json::Value {
        let root = Self::workspace_root();
        let mut files = Vec::new();
        for rel in paths {
            let abs = root.join(rel);
            // Guard de path traversal: el archivo debe quedar bajo root.
            let Ok(canon) = abs.canonicalize() else { continue };
            let Ok(root_canon) = root.canonicalize() else { continue };
            if !canon.starts_with(&root_canon) {
                continue;
            }
            let Ok(raw) = fs::read_to_string(&canon) else { continue };
            let is_json = rel.ends_with(".json");
            let content = if is_json {
                serde_json::from_str::<serde_json::Value>(&raw).unwrap_or_else(|_| {
                    serde_json::Value::String(raw.chars().take(6_000).collect())
                })
            } else {
                let preview: String = raw.lines().take(60).collect::<Vec<_>>().join("\n");
                serde_json::Value::String(preview.chars().take(6_000).collect())
            };
            files.push(serde_json::json!({
                "path": rel,
                "kind": if is_json { "json" } else { "text" },
                "content": content,
            }));
        }
        serde_json::json!({ "files": files, "loaded_at": Utc::now().to_rfc3339() })
    }

    /// Descompone un plan a partir de la evidencia semántica — en
    /// particular el output de SemanticReviewAgent (`verdict_counts` +
    /// `by_verdict`). Devuelve None si la evidencia no es accionable.
    fn decompose_from_evidence(
        &self,
        evidence: &serde_json::Value,
        domain: &str,
    ) -> Option<Vec<PlannedStep>> {
        let files = evidence.get("files")?.as_array()?;
        // Buscar el payload de semantic-review entre la evidencia.
        let review = files.iter().find_map(|f| {
            let c = f.get("content")?;
            c.get("verdict_counts").map(|_| c)
        })?;
        let by_verdict = review.get("by_verdict")?.as_array()?;

        let mut steps: Vec<PlannedStep> = Vec::new();
        let mut n = 0usize;
        macro_rules! push_step {
            ($title:expr, $desc:expr, $agent:expr, $prio:expr, $deps:expr $(,)?) => {{
                n += 1;
                let id = format!("evidence_step_{}", n);
                steps.push(PlannedStep {
                    step_id: id.clone(),
                    step_number: n,
                    title: $title.to_string(),
                    description: $desc,
                    assigned_agent: $agent.to_string(),
                    estimated_duration_hours: 2.0,
                    estimated_cost_usd: 0.0,
                    dependencies: $deps,
                    priority: $prio.to_string(),
                    acceptance_criteria: vec!["cargo check del crate afectado pasa".to_string()],
                });
                id
            }};
        }

        // 1. wire_* agrupados por crate (primer segmento del path).
        let mut wire_by_crate: HashMap<String, Vec<String>> = HashMap::new();
        let mut prune_files: Vec<String> = Vec::new();
        let mut needs_review = 0usize;
        for group in by_verdict {
            let verdict = group.get("verdict").and_then(|v| v.as_str()).unwrap_or("");
            let gfiles: Vec<String> = group
                .get("files")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|f| f.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            if verdict.starts_with("wire_") || verdict == "verify_wasm" {
                for f in gfiles {
                    let crate_name = f.split('/').next().unwrap_or("repo").to_string();
                    wire_by_crate.entry(crate_name).or_default().push(f);
                }
            } else if verdict.starts_with("prune_") {
                prune_files.extend(gfiles);
            } else if verdict == "needs_review" {
                needs_review += gfiles.len();
            }
        }

        let mut impl_step_ids: Vec<String> = Vec::new();
        for (crate_name, mut flist) in wire_by_crate {
            flist.sort();
            flist.dedup();
            let shown: Vec<String> = flist.iter().take(12).cloned().collect();
            let more = if flist.len() > 12 {
                format!(" (+{} más)", flist.len() - 12)
            } else {
                String::new()
            };
            let desc = format!(
                "Conectar capacidades WIRE_IT del crate {} ({} archivos). \
                 Evidencia: reports/semantic-review-latest.json. \
                 Archivos: {}{}. \
                 Acción: adaptar cada módulo a su consumidor natural \
                 (routes API, orchestrator o adapter), sin romper APIs \
                 públicas existentes.",
                crate_name,
                flist.len(),
                shown.join(", "),
                more
            );
            let id = push_step!(
                &format!("Wire capacidades {}", crate_name),
                desc,
                "WorkspaceWriterAgent",
                "high",
                Vec::new(),
            );
            impl_step_ids.push(id);
        }

        if !prune_files.is_empty() {
            prune_files.sort();
            prune_files.dedup();
            let shown: Vec<String> = prune_files.iter().take(15).cloned().collect();
            let more = if prune_files.len() > 15 {
                format!(" (+{} más)", prune_files.len() - 15)
            } else {
                String::new()
            };
            let desc = format!(
                "Eliminar {} archivos con veredicto PRUNE verificado \
                 (deprecated/fragment/blocked). Archivos: {}{}. \
                 Regla: solo los listados en semantic-review; verificar \
                 `cargo check -p <crate>` por cada crate tocado antes de \
                 dar por cerrado.",
                prune_files.len(),
                shown.join(", "),
                more
            );
            let id = push_step!(
                "Poda segura de archivos PRUNE",
                desc,
                "WorkspaceWriterAgent",
                "medium",
                Vec::new(),
            );
            impl_step_ids.push(id);
        }

        if needs_review > 0 {
            push_step!(
                "Re-review semántica de needs_review",
                format!(
                    "{} archivos quedaron en needs_review (sin señales \
                     claras). Re-correr SemanticReviewAgent con \
                     max_files ampliado y contexto de módulo para \
                     resolverlos.",
                    needs_review
                ),
                "SemanticReviewAgent",
                "low",
                Vec::new(),
            );
        }

        // Validación final — depende de todos los pasos de implementación.
        let deps = impl_step_ids.clone();
        push_step!(
            "Re-auditar wiring post-conexión",
            "Correr WiringAuditAgent + wiring-contract gate para medir \
             la reducción real de dead items y confirmar que ninguna \
             conexión rompió rutas existentes."
                .to_string(),
            "WiringAuditAgent",
            "high",
            deps,
        );

        let _ = domain;
        Some(steps)
    }

    /// Generar plan completo
    pub async fn generate_plan(&self, request: &PlanningRequest) -> GeneratedPlan {
        let domain = request.domain.clone().unwrap_or_else(|| self.analyze_domain(&request.goal));

        // Precision Scaling: clasificar criticality del goal
        let precision = self.classify_criticality(&request.goal);

        // Override manual si el caller especifica BYEBUT_PLANNING_MODE
        let manual_mode = std::env::var("BYEBUT_PLANNING_MODE").ok();

        // Evidencia primero: si el caller pasó reportes/archivos, el plan
        // se descompone desde el CONTENIDO (verdicts, métricas) — no desde
        // keywords del título. Fallback al modo fast/llm de siempre.
        let evidence_steps = request
            .context
            .as_ref()
            .and_then(|c| c.get("evidence"))
            .and_then(|ev| self.decompose_from_evidence(ev, &domain));

        let mut steps = match evidence_steps {
            Some(s) => s,
            None => {
                // Precision Scaling Decision Tree
                // Log precision level para monitoreo
                tracing::info!(
                    "[PlanningAgent] Precision Scaling: goal='{}', precision={:?}, manual_mode={:?}",
                    request.goal,
                    precision,
                    manual_mode
                );

                match (manual_mode.as_deref(), precision) {
                    // Manual override: llm mode forzado
                    (Some("llm"), _) => {
                        let few_shot = request
                            .context
                            .as_ref()
                            .and_then(|c| c.get("battery_context"))
                            .and_then(|b| b.get("few_shot"))
                            .and_then(|v| v.as_str());
                        match self.llm_decompose(&request.goal, &domain, few_shot).await {
                            Some(steps) if !steps.is_empty() => steps,
                            _ => self.fallback_decompose(&request.goal, &domain),
                        }
                    }
                    // Critical goals (FP16): usa LLM
                    (_, PlanningPrecision::FullLLM) => {
                        let few_shot = request
                            .context
                            .as_ref()
                            .and_then(|c| c.get("battery_context"))
                            .and_then(|b| b.get("few_shot"))
                            .and_then(|v| v.as_str());
                        match self.llm_decompose(&request.goal, &domain, few_shot).await {
                            Some(steps) if !steps.is_empty() => steps,
                            _ => self.fallback_decompose(&request.goal, &domain),
                        }
                    }
                    // Standard goals (FP8): usa template determinista
                    (_, PlanningPrecision::Template) => {
                        if Self::classify_goal_type(&request.goal) == "noncode" {
                            self.decompose_goal_nocode(&request.goal, &domain)
                        } else {
                            self.decompose_goal_fast(&request.goal, &domain)
                        }
                    }
                    // Trivial goals (FP4): usa heuristics
                    (_, PlanningPrecision::Heuristic) => {
                        self.decompose_goal_heuristic(&request.goal, &domain)
                    }
                }
            }
        };
        // Alinear assigned_agent con el registry real del orchestrator
        for step in steps.iter_mut() {
            step.assigned_agent = self.resolve_registered_agent(&step.assigned_agent);
        }
        let parallelization = self.identify_parallelization(&steps);
        let total_duration: f64 = steps.iter().map(|s| s.estimated_duration_hours).sum();
        let total_cost: f64 = steps.iter().map(|s| s.estimated_cost_usd).sum();

        // Consultar predictor para obtener risk/cost/confidence assessment
        let (confidence_score, risk_score, _impact_score) = match self.consult_predictor(&request.goal, &domain).await {
            Some((conf, risk, impact)) => {
                tracing::info!("[PlanningAgent] Used predictor assessment: conf={:.2}, risk={:.2}, impact={:.2}", conf, risk, impact);
                (conf, risk, impact)
            }
            None => {
                tracing::warn!("[PlanningAgent] Predictor unavailable, using fallback assessment");
                (self.calculate_confidence_score(&domain), self.calculate_risk_score(&steps), 0.65)
            }
        };

        let recommendations = self.generate_recommendations(&request.goal, &domain, &steps);

        GeneratedPlan {
            plan_id: uuid::Uuid::new_v4().to_string(),
            goal: request.goal.clone(),
            domain,
            generated_at: Utc::now(),
            total_steps: steps.len(),
            total_estimated_duration_hours: total_duration,
            total_estimated_cost_usd: total_cost,
            overall_risk_score: risk_score,
            confidence_score,
            steps,
            parallelization_opportunities: parallelization,
            recommendations,
        }
    }
}

impl Default for PlanningAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for PlanningAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Parse task parameters — goal con fallback chain: el caller puede
        // mandar goal/mission/task en parameters o en context (task-level
        // o parameters.context). Antes un mission mal ubicada caía a
        // "Unknown goal" y el plan era una plantilla genérica.
        let str_field = |v: Option<&serde_json::Value>| {
            v.and_then(|x| x.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        };
        let goal = str_field(task.parameters.get("goal"))
            .or_else(|| str_field(task.parameters.get("mission")))
            .or_else(|| str_field(task.parameters.get("task")))
            .or_else(|| {
                task.parameters
                    .get("context")
                    .and_then(|c| c.get("goal").or_else(|| c.get("mission")))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
            })
            .or_else(|| {
                task.context
                    .as_ref()
                    .and_then(|c| c.get("goal").or_else(|| c.get("mission")))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
            })
            .unwrap_or_else(|| task.task_type.clone());

        let domain = task.parameters.get("domain")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        // Context: parameters.context + task.context merged (parameters
        // gana en conflicto de keys).
        let mut context: Option<HashMap<String, serde_json::Value>> = task
            .parameters
            .get("context")
            .and_then(|v| v.as_object())
            .map(|obj| {
                obj.iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect()
            });
        if let Some(tc) = task.context.as_ref() {
            let entry = context.get_or_insert_with(HashMap::new);
            for (k, v) in tc {
                entry.entry(k.clone()).or_insert_with(|| v.clone());
            }
        }

        // Evidencia: cargar los archivos declarados y meterlos en context
        // para que generate_plan pueda descomponer desde el contenido real.
        let evidence_paths = Self::collect_evidence_paths(task);
        if !evidence_paths.is_empty() {
            let digest = Self::load_evidence(&evidence_paths);
            context
                .get_or_insert_with(HashMap::new)
                .insert("evidence".to_string(), digest);
        }

        let request = PlanningRequest {
            goal,
            domain,
            context,
            constraints: None,
        };

        let plan = self.generate_plan(&request).await;
        let execution_time_ms = start.elapsed().as_millis() as u64;

        SubagentResult::success(
            task.task_id.clone(),
            "PlanningAgent".to_string(),
            serde_json::to_value(plan).unwrap_or(serde_json::Value::Null),
            execution_time_ms,
        )
    }

    fn name(&self) -> String {
        "PlanningAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "strategic_planning".to_string(),
            "goal_decomposition".to_string(),
            "task_breakdown".to_string(),
            "agent_assignment".to_string(),
            "plan_generation".to_string(),
            "risk_assessment".to_string(),
            "parallelization_detection".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        95 // High priority - strategic planning is critical
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new())
    }
}

#[cfg(test)]
mod tests {
    use super::PlanningAgent;

    /// Regresión goal f8eaded9 (2026-11-20): un goal de CÓDIGO que
    /// menciona un archivo "*_RESEARCH.md" no debe clasificarse noncode
    /// por la substring "research" — los tokens path/archivo se excluyen.
    #[test]
    fn classify_ignora_keywords_dentro_de_archivos() {
        let g = "Implementar los items P0 de docs/CASINO_GAME_FEEL_RESEARCH.md en landing-next/src/components/ide/casino y src/lib/casinoAudio.ts";
        assert_eq!(PlanningAgent::classify_goal_type(g), "code");
    }

    #[test]
    fn classify_noncode_real_sigue_noncode() {
        let g = "Redactar un informe de research de mercado para el blog";
        assert_eq!(PlanningAgent::classify_goal_type(g), "noncode");
    }
}
