//! Monitor de métricas y rendimiento global de subagentes

use super::agent_registry::{AgentId, AgentRegistry, PerformanceMetrics};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Resumen global del estado de rendimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentEcosystemMetrics {
    pub total_agents: usize,
    pub active_agents: usize,
    pub total_executions: u64,
    pub global_success_rate: f64,
    pub avg_system_latency_ms: f64,
    pub agent_performances: HashMap<AgentId, PerformanceMetrics>,
    pub snapshot_at: DateTime<Utc>,
}

/// Monitor de rendimiento y observabilidad para subagentes
pub struct PerformanceMonitor {
    registry: Arc<AgentRegistry>,
    metrics_cache: Arc<RwLock<Option<SubagentEcosystemMetrics>>>,
}

impl PerformanceMonitor {
    pub fn new(registry: Arc<AgentRegistry>) -> Self {
        Self {
            registry,
            metrics_cache: Arc::new(RwLock::new(None)),
        }
    }

    /// Registra el resultado de ejecución de una tarea y actualiza estadísticas
    pub async fn record_execution(
        &self,
        agent_id: &str,
        success: bool,
        duration_ms: u64,
        quality: f64,
    ) {
        self.registry
            .update_performance(agent_id, success, duration_ms, quality)
            .await;
    }

    /// Genera y recopila las métricas agregadas del ecosistema de subagentes
    pub async fn snapshot_metrics(&self) -> SubagentEcosystemMetrics {
        let agents = self.registry.list_agents().await;
        let mut total_executions = 0;
        let mut total_successful = 0;
        let mut total_duration = 0.0;
        let mut performances = HashMap::new();

        for agent in &agents {
            let perf = self.registry.get_performance(&agent.id).await;
            total_executions += perf.total_executions;
            total_successful += perf.successful_executions;
            total_duration += perf.avg_duration_ms * perf.total_executions as f64;
            performances.insert(agent.id.clone(), perf);
        }

        let global_success_rate = if total_executions > 0 {
            total_successful as f64 / total_executions as f64
        } else {
            1.0
        };

        let avg_system_latency_ms = if total_executions > 0 {
            total_duration / total_executions as f64
        } else {
            0.0
        };

        let metrics = SubagentEcosystemMetrics {
            total_agents: agents.len(),
            active_agents: agents
                .iter()
                .filter(|a| {
                    matches!(
                        a.availability,
                        super::agent_registry::AvailabilityStatus::Available
                    )
                })
                .count(),
            total_executions,
            global_success_rate,
            avg_system_latency_ms,
            agent_performances: performances,
            snapshot_at: Utc::now(),
        };

        let mut cache = self.metrics_cache.write().await;
        *cache = Some(metrics.clone());
        metrics
    }
}
