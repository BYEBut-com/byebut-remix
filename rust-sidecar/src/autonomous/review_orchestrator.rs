//! ReviewOrchestrator — coordina los dos reviewers y produce el verdict.json.
//!
//! Flujo:
//!   1. Obtener diff (argumento o `git -C workdir diff --unified=20`)
//!   2. Diff vacío → OrchestratorError::EmptyDiff (no se inventa review)
//!   3. Crear packets y escribirlos en <workdir>/.agents/reviews/<run_id>/{local-state,second-contract}/packet.json
//!   4. Correr los dos reviewers en paralelo con JoinSet
//!   5. Cualquier fallo → fail closed (OrchestratorError::ReviewerFailed)
//!   6. Agregar con ReviewAggregator
//!   7. Escribir verdict.json
//!   8. Emitir evento NervioBridge
//!
//! Aislamiento: los dos JoinSet tasks no comparten prompts ni findings.

use std::sync::Arc;

use tokio::task::JoinSet;
use tracing::{error, info, warn};

use crate::nervio_bridge::NervioBridge;

use super::review_aggregator::ReviewAggregator;
use super::review_subagent::ReviewSubagent;
use super::review_types::{AggregatedReport, ReviewPacket, ReviewerId};
use crate::llm_integration::model_provider::ModelProvider;

// ────────────────────────────────────────────────────────────────────────────
// Error
// ────────────────────────────────────────────────────────────────────────────

#[derive(Debug, thiserror::Error)]
pub enum OrchestratorError {
    #[error("Diff is empty — refusing to generate a review without changes")]
    EmptyDiff,

    #[error("Git diff failed: {0}")]
    GitFailed(String),

    #[error("I/O error writing review artifacts: {0}")]
    Io(#[from] std::io::Error),

    #[error("Reviewer failed: {0}")]
    ReviewerFailed(String),

    #[error("Serialization error: {0}")]
    Serde(#[from] serde_json::Error),
}

// ────────────────────────────────────────────────────────────────────────────
// Orchestrator
// ────────────────────────────────────────────────────────────────────────────

pub struct ReviewOrchestrator {
    local: Arc<dyn ModelProvider>,
    second: Option<Arc<dyn ModelProvider>>,
    nervio: Option<Arc<NervioBridge>>,
}

impl ReviewOrchestrator {
    pub fn new(local: Arc<dyn ModelProvider>, second: Option<Arc<dyn ModelProvider>>) -> Self {
        ReviewOrchestrator {
            local,
            second,
            nervio: None,
        }
    }

    pub fn with_nervio(mut self, nervio: Arc<NervioBridge>) -> Self {
        self.nervio = Some(nervio);
        self
    }

    /// Punto de entrada principal.
    pub async fn run(
        &self,
        workdir: &str,
        run_id: &str,
        diff: Option<String>,
    ) -> Result<AggregatedReport, OrchestratorError> {
        // 1. Obtener diff
        let diff_text = match diff {
            Some(d) => d,
            None => self.get_git_diff(workdir).await?,
        };

        if diff_text.trim().is_empty() {
            return Err(OrchestratorError::EmptyDiff);
        }

        // 2. Crear directorios de artifacts
        let base = format!("{}/.agents/reviews/{}", workdir, run_id);
        let local_dir = format!("{}/local-state", base);
        let second_dir = format!("{}/second-contract", base);
        tokio::fs::create_dir_all(&local_dir).await?;
        tokio::fs::create_dir_all(&second_dir).await?;

        // 3. Construir y escribir packets
        let local_packet = ReviewPacket {
            run_id: run_id.to_string(),
            reviewer: ReviewerId::LocalState,
            diff: diff_text.clone(),
            slices: vec![],
        };
        let second_packet = ReviewPacket {
            run_id: run_id.to_string(),
            reviewer: ReviewerId::SecondContract,
            diff: diff_text.clone(),
            slices: vec![],
        };

        let local_packet_path = format!("{}/packet.json", local_dir);
        let second_packet_path = format!("{}/packet.json", second_dir);

        tokio::fs::write(
            &local_packet_path,
            serde_json::to_vec_pretty(&local_packet)?,
        )
        .await?;
        tokio::fs::write(
            &second_packet_path,
            serde_json::to_vec_pretty(&second_packet)?,
        )
        .await?;

        info!("[ReviewOrchestrator] Packets written for run_id={}", run_id);

        // 4. Correr los dos reviewers en paralelo
        // second usa el mismo provider local si no se especificó uno distinto
        let second_provider: Arc<dyn ModelProvider> =
            self.second.clone().unwrap_or_else(|| self.local.clone());

        let local_agent = ReviewSubagent::new(ReviewerId::LocalState, self.local.clone());
        let second_agent = ReviewSubagent::new(ReviewerId::SecondContract, second_provider);

        // Clonar los packets para moverlos a los tasks
        let lp = local_packet.clone();
        let sp = second_packet.clone();

        let mut set: JoinSet<Result<super::review_types::Findings, String>> = JoinSet::new();

        set.spawn(async move { local_agent.review(&lp).await.map_err(|e| e.to_string()) });

        set.spawn(async move { second_agent.review(&sp).await.map_err(|e| e.to_string()) });

        let mut all_findings = Vec::new();
        while let Some(result) = set.join_next().await {
            match result {
                Ok(Ok(findings)) => all_findings.push(findings),
                Ok(Err(e)) => {
                    error!("[ReviewOrchestrator] Reviewer failed: {}", e);
                    return Err(OrchestratorError::ReviewerFailed(e));
                }
                Err(join_err) => {
                    error!("[ReviewOrchestrator] JoinSet panic: {}", join_err);
                    return Err(OrchestratorError::ReviewerFailed(join_err.to_string()));
                }
            }
        }

        // 5. Agregar
        let report = ReviewAggregator::merge(run_id, &all_findings);

        // 6. Escribir verdict.json
        let verdict_path = format!("{}/verdict.json", base);
        tokio::fs::write(&verdict_path, serde_json::to_vec_pretty(&report)?).await?;

        info!(
            "[ReviewOrchestrator] verdict.json written — run_id={} verdict={:?} issues={}",
            run_id,
            report.verdict,
            report.issues.len()
        );

        // 7. Emitir evento NervioBridge (signal-only, no bloquea si falla)
        if let Some(nervio) = &self.nervio {
            let paths = vec![local_packet_path, second_packet_path, verdict_path];
            if let Err(e) = nervio.emit_implement_event(paths).await {
                warn!(
                    "[ReviewOrchestrator] NervioBridge emit failed (non-fatal): {}",
                    e
                );
            }
        }

        Ok(report)
    }

    // ────────────────────────────────────────────────────────────────────────
    // Git diff
    // ────────────────────────────────────────────────────────────────────────

    async fn get_git_diff(&self, workdir: &str) -> Result<String, OrchestratorError> {
        let output = crate::hidden_command::hidden_tokio_command("git")
            .args(["-C", workdir, "diff", "--unified=20"])
            .output()
            .await
            .map_err(|e| OrchestratorError::GitFailed(e.to_string()))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            return Err(OrchestratorError::GitFailed(stderr));
        }

        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    }
}
