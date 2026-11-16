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

/// Planning Agent
pub struct PlanningAgent {
    agent_registry: Vec<String>,
    prediction_sidecar_url: String,
    ollama: OllamaClient,
}

impl PlanningAgent {
    pub fn new() -> Self {
        Self {
            // Registry REAL del SubagentOrchestrator (rust-autonomous-sidecar,
            // subagents/mod.rs — 27 agentes verificados 2026-11-11). Si se
            // registra un agente nuevo, agregarlo aquí también.
            agent_registry: vec![
                "AccessibilityTestAgent".to_string(),
                "AutoDiscoveryAgent".to_string(),
                "AutoRepairAgent".to_string(),
                "ChronosAgent".to_string(),
                "CodeAnalysisAgent".to_string(),
                "CodeGenerationAgent".to_string(),
                "CompilerFixAgent".to_string(),
                "CreativityAgent".to_string(),
                "DebtTrackerAgent".to_string(),
                "DocumentationAgent".to_string(),
                "E2ETestAgent".to_string(),
                "InsightsAgent".to_string(),
                "IntegrationTestAgent".to_string(),
                "MarketAgent".to_string(),
                "MigrationValidatorAgent".to_string(),
                "NexusAgent".to_string(),
                "PatchAgent".to_string(),
                "PerformanceTestAgent".to_string(),
                "PlanningAgent".to_string(),
                "PredictionValidationAgent".to_string(),
                "PredictionsAgent".to_string(),
                "SecurityAgent".to_string(),
                "SecurityTestAgent".to_string(),
                "TechnologyAgent".to_string(),
                "TestExecutionAgent".to_string(),
                "UnitTestAgent".to_string(),
                "WarningCleanerAgent".to_string(),
                "WebSearchAgent".to_string(),
                "WorkflowAgent".to_string(),
                "WorkspaceWriterAgent".to_string(),
            ],
            prediction_sidecar_url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                .unwrap_or_else(|_| "http://localhost:8087".to_string()),
            ollama: OllamaClient::new(OllamaConfig {
                model: std::env::var("BYEBUT_PLANNING_MODEL")
                    .ok()
                    .filter(|v| !v.trim().is_empty())
                    .unwrap_or_else(|| "byebut-mistral:latest".to_string()),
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
    async fn llm_decompose(&self, goal: &str, domain: &str) -> Option<Vec<PlannedStep>> {
        let agents = self.agent_registry.join(", ");
        let prompt = format!(
            "Decompose this software-engineering goal into 3 to 6 executable steps.              Respond with ONLY a JSON object: {{\"steps\":[{{\"title\":string,\"description\":string,             \"assigned_agent\":string,\"priority\":\"critical|high|medium|low\",             \"estimated_duration_hours\":number}}]}}.              assigned_agent MUST be one of: {agents}. Domain: {domain}.

Goal: {goal}"
        );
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
    fn infer_step_agent(text: &str) -> Option<String> {
        let t = text.to_lowercase();
        const TEST: &[&str] = &["test", "verif", "validat", "qa "];
        const CODE: &[&str] = &[
            "implement", "creat", "writ", "add ", "build", "endpoint",
            "function", "module", " code", "integrat", "refactor", "fix ",
        ];
        const ANALYZE: &[&str] = &["analy", "research", "predict", "assess", "audit"];
        const DOCS: &[&str] = &["document", "readme"];
        if TEST.iter().any(|k| t.contains(k)) {
            return Some("UnitTestAgent".to_string());
        }
        if CODE.iter().any(|k| t.contains(k)) {
            return Some("CodeGenerationAgent".to_string());
        }
        if ANALYZE.iter().any(|k| t.contains(k)) {
            return Some("CodeAnalysisAgent".to_string());
        }
        if DOCS.iter().any(|k| t.contains(k)) {
            return Some("CodeGenerationAgent".to_string());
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

        const INTENTS: &[(&[&str], &str, &'static str, f64, &'static str)] = &[
            (&["endpoint", "api", "ruta", "handler", "rest"], "Implementar endpoint/API", "CodeGenerationAgent", 4.0, "high"),
            (&["crear", "generar", "write", "implement", "add ", "nuevo", "archivo", ".rs", ".ts", ".md", ".py", ".json", ".tsx"], "Crear/implementar artefacto", "CodeGenerationAgent", 4.0, "high"),
            (&["test", "testear", "verificar", "qa"], "Verificar con tests", "UnitTestAgent", 2.0, "high"),
            (&["documento", "document", "readme"], "Redactar documento/archivo", "CodeGenerationAgent", 1.5, "medium"),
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
        // Dedupe: un solo step de codegen por plan — cada uno cuesta
        // ~min de generación LLM y allowed_files admite hasta 5 archivos.
        let mut seen_codegen = false;
        specs.retain(|spec| {
            if spec.2 == "CodeGenerationAgent" {
                if seen_codegen {
                    return false;
                }
                seen_codegen = true;
            }
            true
        });
        if specs.len() == 1 {
            specs.push((
                format!("Implementar: {}", short),
                format!("Implementar el objetivo '{}'.", goal),
                "CodeGenerationAgent",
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

    /// Generar plan completo
    pub async fn generate_plan(&self, request: &PlanningRequest) -> GeneratedPlan {
        let domain = request.domain.clone().unwrap_or_else(|| self.analyze_domain(&request.goal));
        // Fast path por defecto (~0ms): descomposición determinista
        // goal-aware por keywords — mismo principio que el predictor
        // (rápido porque no genera tokens). BYEBUT_PLANNING_MODE=llm
        // habilita el modo generativo (~90-130s en CPU) con fallback.
        let mode = std::env::var("BYEBUT_PLANNING_MODE")
            .unwrap_or_else(|_| "fast".to_string());
        let mut steps = match mode.as_str() {
            "llm" => match self.llm_decompose(&request.goal, &domain).await {
                Some(steps) if !steps.is_empty() => steps,
                _ => self.decompose_goal_fast(&request.goal, &domain),
            },
            _ => self.decompose_goal_fast(&request.goal, &domain),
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

        // Parse task parameters
        let goal = task.parameters.get("goal")
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown goal")
            .to_string();

        let domain = task.parameters.get("domain")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let context = task.parameters.get("context")
            .and_then(|v| v.as_object())
            .map(|obj| {
                obj.iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect()
            });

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
