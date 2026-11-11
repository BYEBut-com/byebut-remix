//! Algoritmo inteligente de enrutamiento y delegación con scoring multicriterio

use super::agent_registry::{AgentId, AgentRegistry, AvailabilityStatus};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{debug, info};

/// Solicitud de enrutamiento de tarea
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DelegationRequest {
    pub task_id: String,
    pub description: String,
    pub required_capability: Option<String>,
    pub estimated_duration_ms: Option<u64>,
}

/// Resultado de delegación con agente principal y agentes de backup
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DelegationResult {
    pub assigned_agent: AgentId,
    pub backup_agents: Vec<AgentId>,
    pub confidence_score: f64,
    pub estimated_duration_ms: u64,
}

/// Motor de enrutamiento y delegación
pub struct TaskRouter {
    registry: Arc<AgentRegistry>,
}

impl TaskRouter {
    pub fn new(registry: Arc<AgentRegistry>) -> Self {
        Self { registry }
    }

    /// Calcula score de idoneidad:
    /// Score = (capability_match * 0.4) + (performance_score * 0.3) + (availability * 0.2) + (load_factor * 0.1)
    pub async fn route_task(&self, request: &DelegationRequest) -> Option<DelegationResult> {
        let all_agents = self.registry.list_agents().await;
        if all_agents.is_empty() {
            return None;
        }

        let mut scored_agents: Vec<(AgentId, f64, u64)> = Vec::new();

        for agent in all_agents {
            // 1. Capability match (0.0 o 1.0)
            let capability_match = if let Some(req_cap) = &request.required_capability {
                if agent.capabilities.contains(req_cap) {
                    1.0
                } else if agent.capabilities.iter().any(|c| c.contains(req_cap)) {
                    0.5
                } else {
                    0.1 // Capacidad general si no coincide exactamente
                }
            } else {
                0.8
            };

            // 2. Performance score (success_rate & quality)
            let perf = self.registry.get_performance(&agent.id).await;
            let performance_score = (perf.success_rate() * 0.6) + (perf.quality_score * 0.4);

            // 3. Availability
            let availability = match agent.availability {
                AvailabilityStatus::Available => 1.0,
                AvailabilityStatus::Busy => 0.4,
                AvailabilityStatus::Degraded => 0.2,
                AvailabilityStatus::Offline => 0.0,
            };

            // 4. Load factor (inversa de la carga actual)
            let load_factor = (1.0 - agent.current_load).clamp(0.0, 1.0);

            // Fórmula ponderada
            let total_score = (capability_match * 0.4)
                + (performance_score * 0.3)
                + (availability * 0.2)
                + (load_factor * 0.1);

            let est_duration = if perf.avg_duration_ms > 0.0 {
                perf.avg_duration_ms as u64
            } else {
                request.estimated_duration_ms.unwrap_or(120)
            };

            scored_agents.push((agent.id, total_score, est_duration));
        }

        // Ordenar descendentemente por score
        scored_agents.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        let (top_agent, top_score, est_duration) = scored_agents.first()?.clone();
        let backup_agents: Vec<AgentId> = scored_agents
            .iter()
            .skip(1)
            .take(2)
            .map(|(id, _, _)| id.clone())
            .collect();

        info!(
            task_id = %request.task_id,
            assigned_agent = %top_agent,
            score = %top_score,
            backup_count = backup_agents.len(),
            "Tarea enrutada exitosamente"
        );

        Some(DelegationResult {
            assigned_agent: top_agent,
            backup_agents,
            confidence_score: top_score,
            estimated_duration_ms: est_duration,
        })
    }
}
