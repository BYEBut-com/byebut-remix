//! Subagent Integration — Conecta AIOrchestrator con SubagentOrchestrator
//!
//! Este módulo permite que el AIOrchestrator delegue tareas autónomamente
//! a subagentes especializados como DataVizAgent (FASE 5).
//!
//! COHESIÓN: Punto de integración entre decisión y ejecución de subagentes.
//! DISREGACIÓN: Ejecución asíncrona sin bloquear el pipeline principal.
//! INTUICIÓN: Reconoce patrones de solicitud y delega al subagente apropiado.

use crate::autonomous::subagents::{SubagentOrchestrator, Task};
use crate::modules::ai_orchestrator::decision_engine::{DecisionIntent, IntentClassification};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::info;

/// Resultado de delegación a subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentDelegationResult {
    pub task_id: String,
    pub subagent_name: String,
    pub success: bool,
    pub message: String,
    pub execution_time_ms: u64,
}

/// Integrador entre AIOrchestrator y SubagentOrchestrator
pub struct SubagentIntegration {
    subagent_orchestrator: Arc<SubagentOrchestrator>,
}

impl SubagentIntegration {
    /// Crear nueva integración
    pub fn new(subagent_orchestrator: Arc<SubagentOrchestrator>) -> Self {
        Self {
            subagent_orchestrator,
        }
    }

    /// Delegar tarea a subagente basado en intención
    pub async fn delegate_to_subagent(
        &self,
        classification: &IntentClassification,
        prompt: &str,
    ) -> Result<SubagentDelegationResult, String> {
        info!(
            "[SubagentIntegration] Delegating to subagent: intent={:?}, domain={}",
            classification.intent, classification.detected_domain
        );

        let start = std::time::Instant::now();

        match classification.intent {
            DecisionIntent::DataVisualization => {
                self.delegate_dataviz_task(prompt).await
            }
            DecisionIntent::NlpAnalysis => {
                self.delegate_analysis_task(prompt, "nlp").await
            }
            DecisionIntent::KnowledgeRetrieval => {
                self.delegate_analysis_task(prompt, "knowledge").await
            }
            DecisionIntent::MediaGenerationVideo => {
                self.delegate_generation_task(prompt, "video").await
            }
            DecisionIntent::MediaGenerationImage => {
                self.delegate_generation_task(prompt, "image").await
            }
            DecisionIntent::PredictionAnalysis => {
                self.delegate_prediction_task(prompt).await
            }
            DecisionIntent::AutonomousWorkflow => {
                self.delegate_workflow_task(prompt).await
            }
            DecisionIntent::GeneralInquiry => {
                self.delegate_analysis_task(prompt, "general").await
            }
            DecisionIntent::CodeGeneration => {
                self.delegate_code_task(prompt, "generation").await
            }
            DecisionIntent::CodeAnalysis => {
                self.delegate_code_task(prompt, "analysis").await
            }
            DecisionIntent::SecurityAnalysis => {
                self.delegate_code_task(prompt, "security").await
            }
            DecisionIntent::Testing => {
                self.delegate_code_task(prompt, "testing").await
            }
            DecisionIntent::Documentation => {
                self.delegate_code_task(prompt, "documentation").await
            }
            DecisionIntent::AutoRepair => {
                self.delegate_code_task(prompt, "repair").await
            }
        }
    }

    /// Delegar tarea específica de data visualization
    async fn delegate_dataviz_task(&self, prompt: &str) -> Result<SubagentDelegationResult, String> {
        let lower = prompt.to_lowercase();
        let start = std::time::Instant::now();

        // Lista de dashboards verticales
        let vertical_dashboards = vec![
            "family", "school", "enterprise", "healthcare", "government",
            "retail", "casino", "video-studio", "esg", "esg-certificates",
            "wallet", "carbon", "nft", "marketplace", "billing", "devices", "settings", "ide"
        ];

        // Determinar tipo de tarea basado en prompt
        let (description, parameters) = if lower.contains("landing") && (lower.contains("optimizar") || lower.contains("optimize")) {
            // Optimizar landing principal
            let focus = if lower.contains("accesibilidad") || lower.contains("accessibility") {
                "accessibility"
            } else if lower.contains("performance") {
                "performance"
            } else if lower.contains("diseño") || lower.contains("design") {
                "design"
            } else {
                "all"
            };
            (
                "optimize_landing",
                serde_json::json!({
                    "focus": focus
                }),
            )
        } else if lower.contains("optimizar") || lower.contains("optimize") {
            // Detectar si es específicamente para el IDE
            if lower.contains("ide") || lower.contains("dashboard ide") {
                // Determinar el modo: embedded o standalone
                let ide_mode = if lower.contains("embebido") || lower.contains("embedded") {
                    "embedded"
                } else if lower.contains("standalone") || lower.contains("principal") {
                    "standalone"
                } else {
                    "standalone" // Default
                };

                // Construir el path según el modo
                let dashboard_path = match ide_mode {
                    "standalone" => "landing-next/src/app/ide".to_string(),
                    "embedded" => "landing-next/src/app/dashboard/ide".to_string(),
                    _ => "landing-next/src/app/dashboard/ide".to_string(),
                };

                // Determinar el foco
                let focus = if lower.contains("accesibilidad") || lower.contains("accessibility") {
                    "accessibility"
                } else if lower.contains("performance") {
                    "performance"
                } else if lower.contains("diseño") || lower.contains("design") {
                    "design"
                } else {
                    "all"
                };

                (
                    "optimize_dashboard_generic",
                    serde_json::json!({
                        "dashboard_path": dashboard_path,
                        "focus": focus,
                        "ide_mode": ide_mode
                    }),
                )
            } else {
                // Detectar cuál dashboard optimizar (otros dashboards)
                let detected_dashboard = vertical_dashboards.iter()
                    .find(|&dash| lower.contains(dash))
                    .unwrap_or(&"dashboard");

                let dashboard_path = format!("landing-next/src/app/dashboard/{}", detected_dashboard);

                let focus = if lower.contains("accesibilidad") || lower.contains("accessibility") {
                    "accessibility"
                } else if lower.contains("performance") {
                    "performance"
                } else if lower.contains("diseño") || lower.contains("design") {
                    "design"
                } else {
                    "all"
                };

                (
                    "optimize_dashboard_generic",
                    serde_json::json!({
                        "dashboard_path": dashboard_path,
                        "focus": focus
                    }),
                )
            }
        } else if lower.contains("deuda") || lower.contains("analizar") {
            (
                "Analyze visual debt in dashboard",
                serde_json::json!({
                    "directory_path": "landing-next/src/app/dashboard"
                }),
            )
        } else if lower.contains("optimizar") && lower.contains("esg") {
            (
                "Optimize ESG dashboard",
                serde_json::json!({
                    "dashboard_path": "landing-next/src/app/dashboard/esg"
                }),
            )
        } else if lower.contains("optimizar") && lower.contains("prediction") {
            (
                "Optimize Prediction dashboard",
                serde_json::json!({
                    "dashboard_path": "landing-next/src/app/dashboard/predictions"
                }),
            )
        } else if lower.contains("generar") && (lower.contains("chart") || lower.contains("grafico")) {
            (
                "Generate chart component",
                serde_json::json!({
                    "component_name": "NewChart",
                    "chart_type": "Line"
                }),
            )
        } else if lower.contains("unificar") || lower.contains("unify") {
            (
                "Unify chart styles",
                serde_json::json!({
                    "directory_path": "landing-next/src/app/dashboard"
                }),
            )
        } else {
            // Default: analizar deuda visual
            (
                "Analyze visual debt in dashboard",
                serde_json::json!({
                    "directory_path": "landing-next/src/app/dashboard"
                }),
            )
        };

        // Crear tarea con prioridad alta
        let task = Task::new(description, parameters, 2); // High priority

        // Enviar tarea al SubagentOrchestrator
        self.subagent_orchestrator.submit_task(task).await;

        // Nota: En producción, esperaríamos el resultado con un callback o future
        // Por ahora, retornamos que la tarea fue enviada exitosamente
        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: "DataVizAgent".to_string(),
            success: true,
            message: "Task queued for execution by DataVizAgent".to_string(),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Delegar tarea de análisis (NLP, Knowledge, General)
    async fn delegate_analysis_task(
        &self,
        prompt: &str,
        analysis_type: &str,
    ) -> Result<SubagentDelegationResult, String> {
        let start = std::time::Instant::now();

        let (description, parameters) = match analysis_type {
            "nlp" => (
                "Analyze text for NLP patterns",
                serde_json::json!({
                    "prompt": prompt,
                    "analysis_type": "nlp"
                }),
            ),
            "knowledge" => (
                "Retrieve knowledge from hybrid RAG",
                serde_json::json!({
                    "query": prompt,
                    "source": "hybrid_rag"
                }),
            ),
            "general" => (
                "General inquiry and assistance",
                serde_json::json!({
                    "prompt": prompt,
                    "mode": "general"
                }),
            ),
            _ => (
                "Analysis task",
                serde_json::json!({"prompt": prompt}),
            ),
        };

        let task = Task::new(description, parameters, 1); // Normal priority
        self.subagent_orchestrator.submit_task(task).await;

        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: format!("AnalysisAgent_{}", analysis_type),
            success: true,
            message: format!("Task queued for execution by AnalysisAgent ({})", analysis_type),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Delegar tarea de generación (Video, Image)
    async fn delegate_generation_task(
        &self,
        prompt: &str,
        media_type: &str,
    ) -> Result<SubagentDelegationResult, String> {
        let start = std::time::Instant::now();

        let (description, parameters) = match media_type {
            "video" => (
                "Generate procedural video",
                serde_json::json!({
                    "prompt": prompt,
                    "media_type": "video"
                }),
            ),
            "image" => (
                "Generate procedural image",
                serde_json::json!({
                    "prompt": prompt,
                    "media_type": "image"
                }),
            ),
            _ => (
                "Media generation task",
                serde_json::json!({"prompt": prompt}),
            ),
        };

        let task = Task::new(description, parameters, 2); // High priority
        self.subagent_orchestrator.submit_task(task).await;

        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: format!("MediaGeneratorAgent_{}", media_type),
            success: true,
            message: format!("Task queued for execution by MediaGeneratorAgent ({})", media_type),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Delegar tarea de predicción
    async fn delegate_prediction_task(
        &self,
        prompt: &str,
    ) -> Result<SubagentDelegationResult, String> {
        let start = std::time::Instant::now();

        let task = Task::new(
            "Generate prediction analysis",
            serde_json::json!({
                "prompt": prompt,
                "source": "unified_prediction_engine"
            }),
            2, // High priority
        );

        self.subagent_orchestrator.submit_task(task).await;

        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: "PredictionsAgent".to_string(),
            success: true,
            message: "Task queued for execution by PredictionsAgent".to_string(),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Delegar tarea de workflow autónomo
    async fn delegate_workflow_task(
        &self,
        prompt: &str,
    ) -> Result<SubagentDelegationResult, String> {
        let start = std::time::Instant::now();

        let task = Task::new(
            "Execute autonomous workflow",
            serde_json::json!({
                "prompt": prompt,
                "requires_approval": true
            }),
            3, // Critical priority
        );

        self.subagent_orchestrator.submit_task(task).await;

        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: "WorkflowAgent".to_string(),
            success: true,
            message: "Task queued for execution by WorkflowAgent (requires human approval)".to_string(),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Delegar tarea de código (Generation, Analysis, Security, Testing, Documentation, Repair)
    async fn delegate_code_task(
        &self,
        prompt: &str,
        code_type: &str,
    ) -> Result<SubagentDelegationResult, String> {
        let start = std::time::Instant::now();

        let (description, subagent_name, priority) = match code_type {
            "generation" => (
                "Generate code implementation",
                "CodeGenerationAgent",
                2, // High priority
            ),
            "analysis" => (
                "Analyze code for patterns and issues",
                "CodeAnalysisAgent",
                1, // Normal priority
            ),
            "security" => (
                "Perform security analysis",
                "SecurityAgent",
                3, // Critical priority
            ),
            "testing" => (
                "Execute tests and validate",
                "TestExecutionAgent",
                2, // High priority
            ),
            "documentation" => (
                "Generate or update documentation",
                "DocumentationAgent",
                1, // Normal priority
            ),
            "repair" => (
                "Auto-repair code issues",
                "AutoRepairAgent",
                2, // High priority
            ),
            _ => (
                "Code task",
                "CodeAgent",
                1,
            ),
        };

        let task = Task::new(
            description,
            serde_json::json!({
                "prompt": prompt,
                "code_type": code_type
            }),
            priority,
        );

        self.subagent_orchestrator.submit_task(task).await;

        Ok(SubagentDelegationResult {
            task_id: "queued".to_string(),
            subagent_name: subagent_name.to_string(),
            success: true,
            message: format!("Task queued for execution by {}", subagent_name),
            execution_time_ms: start.elapsed().as_millis() as u64,
        })
    }
}
