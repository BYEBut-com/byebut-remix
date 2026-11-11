//! Code Quality Loop Pipeline
//!
//! Pipeline que combina:
//! 1. DIANA para escaneo y priorización de deuda técnica
//! 2. GUARDIAN para escaneo de seguridad y cumplimiento
//! 3. SPARK para optimización de patrones de performance

use super::Pipeline;
use crate::subagents::Task;
use std::collections::HashMap;

pub struct CodeQualityLoopPipeline;

impl Pipeline for CodeQualityLoopPipeline {
    fn name(&self) -> String {
        "code_quality_loop".to_string()
    }

    fn create_tasks(&self, target_path: &str) -> Vec<Task> {
        let mut debt_params = HashMap::new();
        debt_params.insert("target_path".to_string(), serde_json::json!(target_path));

        let mut security_params = HashMap::new();
        security_params.insert("file_path".to_string(), serde_json::json!(format!("{}/lib.rs", target_path)));
        security_params.insert("content".to_string(), serde_json::json!("// Quality audit code check"));

        let mut spark_params = HashMap::new();
        spark_params.insert("target_path".to_string(), serde_json::json!(target_path));
        spark_params.insert("file_path".to_string(), serde_json::json!(format!("{}/main.rs", target_path)));
        spark_params.insert("content".to_string(), serde_json::json!("// Performance inspection"));

        vec![
            Task {
                task_id: format!("debt_scan_{}", uuid::Uuid::new_v4()),
                task_type: "debt_tracking".to_string(),
                parameters: debt_params,
                context: None,
                required_capability: None,
                agent_name: None,
            },
            Task {
                task_id: format!("security_scan_{}", uuid::Uuid::new_v4()),
                task_type: "security_scan".to_string(),
                parameters: security_params,
                context: None,
                required_capability: None,
                agent_name: None,
            },
            Task {
                task_id: format!("perf_opt_{}", uuid::Uuid::new_v4()),
                task_type: "repair".to_string(),
                parameters: spark_params,
                context: None,
                required_capability: None,
                agent_name: None,
            },
        ]
    }
}
