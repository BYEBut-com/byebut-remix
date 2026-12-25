//! Subagente de Technical Debt Tracker - Integración con DIANA
//!
//! Este módulo implementa el subagente que utiliza DIANA Engine para:
//! - Escaneo estático profundo AST & semántico (Rust, TS/JS, Python, SQL)
//! - Clasificación contextual de severidad de deuda
//! - Priorización por valor de negocio y deuda técnica
//! - Generación automática de parches de remediación

use super::predictions::{byebut_llm_client, canonical_dataset};
use super::{Subagent, SubagentResult, Task};
use crate::modules::diana_integration::DianaIntegration;
use crate::modules::ollama_client::OllamaClient;
use async_trait::async_trait;
use std::sync::Arc;

/// Subagente para tracking de deuda técnica impulsado por DIANA
pub struct DebtTrackerAgent {
    diana: Arc<DianaIntegration>,
    ollama: OllamaClient,
}

impl DebtTrackerAgent {
    pub fn new() -> Self {
        Self {
            diana: Arc::new(DianaIntegration::new()),
            ollama: byebut_llm_client(),
        }
    }

    /// Genera un brief de remediación con byebut-mistral + RAG canónico
    /// a partir de las prioridades top de DIANA (acotado a ~12 items).
    async fn llm_remediation_brief(
        &self,
        report: &rust_shared_modules::diana::DianaReport,
        target_path: &str,
    ) -> Result<String, String> {
        let dataset = canonical_dataset()?;
        let top: Vec<_> = report.top_priorities.iter().take(12).collect();
        let priorities_json = serde_json::to_string(&top).unwrap_or_default();
        let query = format!(
            "technical_debt — Generá un plan de remediación priorizado para {}. \
             Top hallazgos DIANA (JSON): {}",
            target_path,
            priorities_json.chars().take(3000).collect::<String>()
        );
        // Variante semántica: consulta Adaptive Memory ("Peso Cero") antes
        // de llegar al LLM — sirve respuestas verificadas en ~ms sin
        // generación, y hace retrieval híbrido keyword+embeddings.
        self.ollama
            .generate_with_rag_semantic_for(&dataset, &query, 3, 512, Some("DebtTrackerAgent"))
            .await
    }
}

impl Default for DebtTrackerAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for DebtTrackerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        // Usar DIANA para análisis sofisticado
        let diana_report = self.diana.analyze_directory(target_path);

        let diana_value =
            serde_json::to_value(&diana_report).unwrap_or(serde_json::Value::Null);
        // Honesto: un scan vacío no es "deuda cero" — es path inválido
        // o sin archivos escaneables. Se declara explícito en el result.
        let empty_scan = diana_report.total_scanned_items == 0;
        let mut result = serde_json::json!({
            "tracking_type": "technical_debt_with_diana",
            "diana_report": diana_value,
            "target_path": target_path,
            "tracked_at": chrono::Utc::now().to_rfc3339(),
            "scan_empty": empty_scan,
            "scan_warning": if empty_scan {
                Some(format!(
                    "0 items scanned under '{}' — path may not exist or contain no supported files",
                    target_path
                ))
            } else {
                None
            }
        });

        // Enrichment LLM opt-in: `llm_summary: true` agrega un brief de
        // remediación generado por byebut-mistral + RAG canónico.
        // OFF por default — la generación en CPU tarda ~2-3 min.
        if task
            .parameters
            .get("llm_summary")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            match self.llm_remediation_brief(&diana_report, target_path).await {
                Ok(brief) => {
                    result["llm_remediation_brief"] = serde_json::json!({
                        "simulated": false,
                        "model": "gemini-flash-lite-latest",
                        "markdown": brief,
                    });
                }
                Err(e) => {
                    result["llm_remediation_brief"] = serde_json::json!({
                        "simulated": false,
                        "error": e,
                    });
                }
            }
        }

        // Evento al bus: cierra el loop scan→reacción sin depender del
        // cron debt-triage.mjs. Event reactor lo guarda en snapshot()
        // (GET /api/v1/subagents/event-reactor → debt_scan_latest) y
        // cualquier consumidor del bus (ObservabilityAgent, stats,
        // chat-hub) ve el resultado sin pollear al agente.
        let elapsed_ms = start.elapsed().as_millis() as u64;
        crate::event_hub::publish_custom(rust_shared_modules::events::AgentEvent {
            event: "debt.scan_completed".to_string(),
            source: "DebtTrackerAgent".to_string(),
            task_id: Some(task.task_id.clone()),
            agent_name: Some(self.name()),
            task_type: Some(task.task_type.clone()),
            success: Some(true),
            execution_time_ms: Some(elapsed_ms),
            wall_time_ms: None,
            repo: None,
            timestamp: chrono::Utc::now().to_rfc3339(),
            payload: serde_json::json!({
                "target_path": target_path,
                "total_scanned_items": diana_report.total_scanned_items,
                "summary": result.get("diana_report").and_then(|r| r.get("summary")).cloned().unwrap_or(serde_json::Value::Null),
                "top_priorities": result.get("diana_report").and_then(|r| r.get("top_priorities")).and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0),
                "available_auto_patches": diana_report.available_auto_patches,
                "scan_empty": empty_scan,
                "llm_summary": task.parameters.get("llm_summary").and_then(|v| v.as_bool()).unwrap_or(false),
            }),
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            elapsed_ms,
        )
    }

    fn name(&self) -> String {
        "DebtTrackerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "debt_scanning".to_string(),
            "debt_calculation".to_string(),
            "debt_prioritization".to_string(),
            "debt_reporting".to_string(),
            "debt_tracking".to_string(),
            "diana_integration".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4 // Alta prioridad
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DebtTrackerAgent::new())
    }
}
