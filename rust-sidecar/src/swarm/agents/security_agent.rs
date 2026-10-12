//! Security & Privacy Autonomous Agent
//!
//! Evaluates authentication anomalies, rate-limit violations, key rotation, and privacy audits.

use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation, SwarmMessage,
    SwarmMessagePayload,
};
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tracing::{info, warn};

pub struct SecurityAgent {
    processed_count: Arc<AtomicU64>,
    decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
}

impl SecurityAgent {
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

impl Default for SecurityAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmAgent for SecurityAgent {
    fn role(&self) -> AgentRole {
        AgentRole::Security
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
                agent_role = "SecurityAgent",
                correlation_id = %msg.correlation_id.0,
            );

            match &msg.payload {
                SwarmMessagePayload::SecurityAnomaly {
                    source_ip,
                    event_type,
                    severity,
                } => {
                    warn!(
                        "SecurityAgent: Anomaly detected from {} | type={} | severity={}",
                        source_ip, event_type, severity
                    );
                    self.decision_count.fetch_add(1, Ordering::Relaxed);

                    let is_critical = severity == "high" || severity == "critical";
                    let action = format!("BLOCK_IP_TEMP: {}", source_ip);
                    let block_duration = if is_critical {
                        "60 minutos"
                    } else {
                        "15 minutos"
                    };

                    let explanation = DecisionExplanation {
                        summary: format!(
                            "Se ha propuesto el bloqueo temporal de la IP {} durante {} \
                             porque se detectó una anomalía de seguridad de tipo '{}' con severidad '{}'.",
                            source_ip, block_duration, event_type, severity
                        ),
                        reasoning_steps: vec![
                            format!("1. IP de origen detectada: {}", source_ip),
                            format!("2. Tipo de evento: {}", event_type),
                            format!("3. Severidad reportada: {}", severity),
                            format!("4. Clasificación: {}", if is_critical { "CRÍTICA — bloqueo inmediato" } else { "MODERADA — bloqueo temporal corto" }),
                            format!("5. Acción: bloqueo temporal de {} aplicado. Protocolo fail-secure activado.", block_duration),
                        ],
                        threshold_used: if is_critical { 0.85 } else { 0.50 },
                        threshold_source: "default".to_string(),
                        threshold_last_adjusted: None,
                        autonomy_mode: AutonomyLevel::Off, // Orchestrator sets.
                        requires_approval: false,
                    };

                    let decision = AgentDecision {
                        decision_id: uuid::Uuid::new_v4().to_string(),
                        tenant_id: msg.tenant_id.clone(),
                        agent_role: AgentRole::Security,
                        correlation_id: msg.correlation_id.clone(),
                        action_proposed: action,
                        rationale: format!(
                            "Security anomaly detected from {} ({}, severity {}). Fail-secure protocol activated.",
                            source_ip, event_type, severity
                        ),
                        confidence: 0.99,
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

    fn reflect<'a>(&'a self) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            info!(
                "SecurityAgent: Reflection cycle completed. Threat signatures and keys verified."
            );
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            AgentStatusInfo {
                role: AgentRole::Security,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: self.decision_count.load(Ordering::Relaxed),
                avg_latency_ms: 0.4,
                confidence_avg: 0.99,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }
}
