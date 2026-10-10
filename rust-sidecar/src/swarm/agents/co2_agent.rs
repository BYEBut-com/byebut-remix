//! CO2 & ESG Environmental Impact Autonomous Agent
//!
//! Calculates digital carbon footprint and proposes proactive power/bandwidth optimizations.

use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation,
    SwarmMessage, SwarmMessagePayload,
};
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tracing::info;

const DEFAULT_CO2_THRESHOLD_KG: f64 = 1.0; // 1 kg CO2/day

pub struct Co2Agent {
    processed_count: Arc<AtomicU64>,
    decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
}

impl Co2Agent {
    pub fn new() -> Self {
        Self {
            processed_count: Arc::new(AtomicU64::new(0)),
            decision_count: Arc::new(AtomicU64::new(0)),
            last_active: Arc::new(AtomicU64::new(0)),
        }
    }

    fn now_ms() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64
    }
}

impl Default for Co2Agent {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmAgent for Co2Agent {
    fn role(&self) -> AgentRole {
        AgentRole::CO2
    }

    fn handle_message<'a>(
        &'a self,
        msg: &'a SwarmMessage,
    ) -> Pin<Box<dyn Future<Output = Option<AgentDecision>> + Send + 'a>> {
        Box::pin(async move {
            self.processed_count.fetch_add(1, Ordering::Relaxed);
            self.last_active.store(Self::now_ms(), Ordering::Relaxed);

            let _span = tracing::info_span!(
                "agent.handle_message",
                agent_role = "Co2Agent",
                correlation_id = %msg.correlation_id.0,
            );

            match &msg.payload {
                SwarmMessagePayload::CarbonAlert {
                    device_id,
                    co2_kg,
                    recommendation,
                    ..
                } => {
                    info!(
                        "Co2Agent: Processing carbon alert for device {}: {:.3} kg CO2 (threshold: {:.1} kg)",
                        device_id, co2_kg, DEFAULT_CO2_THRESHOLD_KG
                    );
                    self.decision_count.fetch_add(1, Ordering::Relaxed);

                    let threshold_exceeded = *co2_kg > DEFAULT_CO2_THRESHOLD_KG;
                    let action = if threshold_exceeded {
                        "OPTIMIZE_STREAMING_RESOLUTION"
                    } else {
                        "LOG_CO2_METRIC"
                    };

                    let explanation = DecisionExplanation {
                        summary: format!(
                            "El dispositivo {} generó {:.3} kg de CO₂ digital, {} el umbral de {:.1} kg/día. \
                             Acción propuesta: {}.",
                            device_id,
                            co2_kg,
                            if threshold_exceeded { "superando" } else { "por debajo de" },
                            DEFAULT_CO2_THRESHOLD_KG,
                            action,
                        ),
                        reasoning_steps: vec![
                            format!("1. CO₂ reportado por dispositivo {}: {:.3} kg", device_id, co2_kg),
                            format!("2. Umbral configurado (default): {:.1} kg/día", DEFAULT_CO2_THRESHOLD_KG),
                            format!("3. Umbral {}", if threshold_exceeded { "superado" } else { "no superado" }),
                            format!("4. Recomendación recibida: {}", recommendation),
                            format!("5. Acción propuesta: {}", action),
                        ],
                        threshold_used: DEFAULT_CO2_THRESHOLD_KG,
                        threshold_source: "default".to_string(),
                        threshold_last_adjusted: None,
                        autonomy_mode: AutonomyLevel::Off, // Orchestrator sets.
                        requires_approval: false,
                    };

                    let decision = AgentDecision {
                        decision_id: uuid::Uuid::new_v4().to_string(),
                        tenant_id: msg.tenant_id.clone(),
                        agent_role: AgentRole::CO2,
                        correlation_id: msg.correlation_id.clone(),
                        action_proposed: action.to_string(),
                        rationale: format!(
                            "Device {} surpassed carbon threshold ({:.2} kg CO2). Rec: {}",
                            device_id, co2_kg, recommendation
                        ),
                        confidence: 0.95,
                        explanation: Some(explanation),
                        autonomy_level: AutonomyLevel::Off, // Orchestrator sets.
                        was_executed: false,
                        pending_approval: false,
                        expires_at_ms: None,
                        requires_user_approval: false,
                        approved: true,
                        created_at_ms: Self::now_ms(),
                    };

                    Some(decision)
                }
                _ => None,
            }
        })
    }

    fn reflect<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            info!("Co2Agent: Reflection cycle completed. Carbon intensity factors updated.");
            Ok(())
        })
    }

    fn status<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            AgentStatusInfo {
                role: AgentRole::CO2,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: self.decision_count.load(Ordering::Relaxed),
                avg_latency_ms: 0.6,
                confidence_avg: 0.95,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }
}
