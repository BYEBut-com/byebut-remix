//! Subagents de review semántico para el SubagentOrchestrator.
//!
//! review-local-state     → ReviewerId::LocalState
//! review-second-contract → ReviewerId::SecondContract
//!
//! Expone los dos como tipos que implementan el trait Subagent del orquestador,
//! de modo que se pueden registrar por nombre y recibir tareas via submit_task.

use std::sync::Arc;

use super::{Subagent, SubagentResult, Task};
use crate::autonomous::review_orchestrator::ReviewOrchestrator;
use crate::llm_integration::local_llama::LocalLlamaProvider;
use async_trait::async_trait;

// ────────────────────────────────────────────────────────────────────────────
// ReviewLocalStateAgent
// ────────────────────────────────────────────────────────────────────────────

/// Subagente que corre la rúbrica LocalState (pre/post-estado).
pub struct ReviewLocalStateAgent;

#[async_trait]
impl Subagent for ReviewLocalStateAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let workdir = task
            .parameters
            .get("workdir")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let run_id = task
            .parameters
            .get("run_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

        let diff = task
            .parameters
            .get("diff")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let provider = Arc::new(LocalLlamaProvider::from_env());
        let orchestrator = ReviewOrchestrator::new(provider, None);

        match orchestrator.run(workdir, &run_id, diff).await {
            Ok(report) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::to_value(&report).unwrap_or_default(),
                start.elapsed().as_millis() as u64,
            ),
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e.to_string(),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "review-local-state".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "semantic_review".to_string(),
            "review_local_state".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ReviewLocalStateAgent)
    }
}

// ────────────────────────────────────────────────────────────────────────────
// ReviewSecondContractAgent
// ────────────────────────────────────────────────────────────────────────────

/// Subagente que corre la rúbrica SecondContract (contrato observable).
pub struct ReviewSecondContractAgent;

#[async_trait]
impl Subagent for ReviewSecondContractAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let workdir = task
            .parameters
            .get("workdir")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let run_id = task
            .parameters
            .get("run_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

        let diff = task
            .parameters
            .get("diff")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        // Crea el orchestrator con el provider local para ambos reviewers;
        // el run completo corre, pero este subagent solo actúa como punto de entrada
        // para tareas dirigidas a "review-second-contract".
        let provider = Arc::new(LocalLlamaProvider::from_env());
        let orchestrator = ReviewOrchestrator::new(provider, None);

        match orchestrator.run(workdir, &run_id, diff).await {
            Ok(report) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::to_value(&report).unwrap_or_default(),
                start.elapsed().as_millis() as u64,
            ),
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e.to_string(),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "review-second-contract".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "semantic_review".to_string(),
            "review_second_contract".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ReviewSecondContractAgent)
    }
}
