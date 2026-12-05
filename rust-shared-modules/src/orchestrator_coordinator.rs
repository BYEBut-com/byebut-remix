// Orchestrator Coordinator - Punto central de control y coordinación
// Delega la ejecución real en PredictionOrchestratorMaestro y reporta métricas verificables.

use serde_json::json;
use std::sync::Arc;
use tokio::sync::RwLock;

use crate::prediction_orchestrator_maestro::{
    OrchestrationResult, OrchestratorConfig, PredictionOrchestratorMaestro,
};

pub struct OrchestratorCoordinator {
    /// Configuración compartida de todas las fases
    pub config: Arc<RwLock<OrchestratorPhaseConfig>>,

    /// Estado actual de ejecución
    pub execution_state: Arc<RwLock<ExecutionState>>,

    /// Historial de eventos
    pub event_log: Arc<RwLock<Vec<OrchestratorEvent>>>,
}

#[derive(Debug, Clone)]
pub struct OrchestratorPhaseConfig {
    pub supabase_url: String,
    pub supabase_key: String,
    pub prediction_sidecar_url: String,
    pub training_enabled: bool,
    pub stress_test_enabled: bool,
    pub audit_enabled: bool,
}

#[derive(Debug, Clone)]
pub struct ExecutionState {
    pub phase_1_complete: bool,
    pub phase_2_complete: bool,
    pub phase_3_complete: bool,
    pub phase_4_complete: bool,
    pub overall_status: String, // "idle" | "running" | "paused" | "completed" | "failed"
    pub current_phase: u32,
}

#[derive(Debug, Clone)]
pub struct OrchestratorEvent {
    pub timestamp: String,
    pub phase: String,
    pub event_type: String,
    pub message: String,
    pub metadata: serde_json::Value,
}

impl OrchestratorCoordinator {
    pub fn new(config: OrchestratorPhaseConfig) -> Self {
        Self {
            config: Arc::new(RwLock::new(config)),
            execution_state: Arc::new(RwLock::new(ExecutionState {
                phase_1_complete: false,
                phase_2_complete: false,
                phase_3_complete: false,
                phase_4_complete: false,
                overall_status: "idle".to_string(),
                current_phase: 0,
            })),
            event_log: Arc::new(RwLock::new(vec![])),
        }
    }

    /// Iniciar la orquestación completa delegando en PredictionOrchestratorMaestro.
    pub async fn execute_full_orchestration(&self) -> Result<OrchestrationSummary, String> {
        {
            let mut state = self.execution_state.write().await;
            state.overall_status = "running".to_string();
            state.phase_1_complete = false;
            state.phase_2_complete = false;
            state.phase_3_complete = false;
            state.phase_4_complete = false;
            state.current_phase = 0;
        }

        let mut summary = OrchestrationSummary {
            start_time: chrono::Utc::now().to_rfc3339(),
            end_time: String::new(),
            phases_executed: vec![],
            total_duration_ms: 0.0,
            success: true,
            errors: vec![],
        };

        let start = std::time::Instant::now();
        let phase_cfg = self.config.read().await.clone();
        let orchestrator = PredictionOrchestratorMaestro::new(OrchestratorConfig {
            phase_1_enabled: true,
            phase_2_enabled: phase_cfg.training_enabled,
            phase_3_enabled: phase_cfg.stress_test_enabled,
            phase_4_enabled: phase_cfg.audit_enabled,
            supabase_url: phase_cfg.supabase_url,
            supabase_anon_key: phase_cfg.supabase_key,
            prediction_sidecar_url: phase_cfg.prediction_sidecar_url,
            min_predictions_per_dimension: 5,
            target_mae_threshold: 0.1,
        });

        self.log_event(
            "Orchestrator",
            "start",
            "Ejecutando PredictionOrchestratorMaestro",
            json!({}),
        )
        .await;

        for result in orchestrator.run_all_phases().await {
            self.apply_phase_result(&mut summary, result).await;
        }

        summary.end_time = chrono::Utc::now().to_rfc3339();
        summary.total_duration_ms = start.elapsed().as_secs_f64() * 1000.0;

        let mut state = self.execution_state.write().await;
        state.overall_status = if summary.success {
            "completed"
        } else {
            "failed"
        }
        .to_string();

        Ok(summary)
    }

    async fn apply_phase_result(
        &self,
        summary: &mut OrchestrationSummary,
        result: OrchestrationResult,
    ) {
        let phase_label = result.phase_name.clone();
        let status = result.status.clone();
        let metrics_count = result.metrics.len();
        let errors_count = result.errors.len();

        for error in &result.errors {
            summary.errors.push(format!("{}: {}", phase_label, error));
        }
        if status == "failed" {
            summary.success = false;
        }

        let phase_result = Self::to_phase_result(result);
        summary.phases_executed.push(phase_result);

        {
            let mut state = self.execution_state.write().await;
            state.current_phase += 1;
            if phase_label.contains("Phase 1") {
                state.phase_1_complete = status != "failed";
            } else if phase_label.contains("Phase 2") {
                state.phase_2_complete = status != "failed";
            } else if phase_label.contains("Phase 3") {
                state.phase_3_complete = status != "failed";
            } else if phase_label.contains("Phase 4") {
                state.phase_4_complete = status != "failed";
            }
        }

        self.log_event(
            &phase_label,
            if status == "failed" {
                "error"
            } else {
                "completed"
            },
            &format!(
                "{} ({} metrics, {} errors)",
                status, metrics_count, errors_count
            ),
            json!({ "status": status, "metrics": metrics_count, "errors": errors_count }),
        )
        .await;
    }

    fn to_phase_result(result: OrchestrationResult) -> PhaseResult {
        let mut metrics: Vec<(String, String)> = result
            .metrics
            .iter()
            .map(|(k, v)| (k.clone(), v.to_string()))
            .collect();
        metrics.sort_by(|a, b| a.0.cmp(&b.0));
        PhaseResult {
            phase_name: result.phase_name,
            status: result.status,
            metrics,
        }
    }

    async fn log_event(
        &self,
        phase: &str,
        event_type: &str,
        message: &str,
        metadata: serde_json::Value,
    ) {
        let event = OrchestratorEvent {
            timestamp: chrono::Utc::now().to_rfc3339(),
            phase: phase.to_string(),
            event_type: event_type.to_string(),
            message: message.to_string(),
            metadata,
        };

        let mut log = self.event_log.write().await;
        log.push(event);
    }
}

#[derive(Debug, Clone)]
pub struct PhaseResult {
    pub phase_name: String,
    pub status: String,
    pub metrics: Vec<(String, String)>,
}

#[derive(Debug, Clone)]
pub struct OrchestrationSummary {
    pub start_time: String,
    pub end_time: String,
    pub phases_executed: Vec<PhaseResult>,
    pub total_duration_ms: f64,
    pub success: bool,
    pub errors: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_coordinator_initialization() {
        let config = OrchestratorPhaseConfig {
            supabase_url: "http://localhost:54321".to_string(),
            supabase_key: "test-key".to_string(),
            prediction_sidecar_url: "http://localhost:8087".to_string(),
            training_enabled: true,
            stress_test_enabled: true,
            audit_enabled: true,
        };

        let coordinator = OrchestratorCoordinator::new(config);

        let state = coordinator.execution_state.read().await;
        assert_eq!(state.overall_status, "idle");
        assert_eq!(state.current_phase, 0);
    }
}
