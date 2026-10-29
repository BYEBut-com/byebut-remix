//! Subagente de Technical Debt Tracker - Integración con DIANA
//!
//! Este módulo implementa el subagente que utiliza DIANA Engine para:
//! - Escaneo estático profundo AST & semántico (Rust, TS/JS, Python, SQL)
//! - Clasificación contextual de severidad de deuda
//! - Priorización por valor de negocio y deuda técnica
//! - Generación automática de parches de remediación

use super::{Subagent, SubagentResult, Task};
use crate::modules::diana_integration::DianaIntegration;
use async_trait::async_trait;
use std::sync::Arc;

/// Subagente para tracking de deuda técnica impulsado por DIANA
pub struct DebtTrackerAgent {
    diana: Arc<DianaIntegration>,
}

impl DebtTrackerAgent {
    pub fn new() -> Self {
        Self {
            diana: Arc::new(DianaIntegration::new()),
        }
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

        let result = serde_json::json!({
            "tracking_type": "technical_debt_with_diana",
            "diana_report": diana_report,
            "target_path": target_path,
            "tracked_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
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
