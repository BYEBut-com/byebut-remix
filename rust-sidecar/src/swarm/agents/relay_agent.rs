//! Relay & E2E Sync Autonomous Agent
//!
//! # ADR: RelayAgent Zero-Knowledge Design
//!
//! The RelayAgent monitors E2E encrypted sync envelopes (`RelayEnvelopeReceived`)
//! passing through the Blind Relay server. It operates strictly on public envelope
//! metadata (`from_device_id`, `to_device_id`, `message_type`, `payload_bytes_len`)
//! without ever having access to decrypted payload bytes (Zero-Knowledge principle).
//!
//! ## Autonomous Actions
//! - `THROTTLE_RELAY_SESSION`: Triggered when an unusual flood of sync messages (>20/min) is detected.
//! - `ALERT_LARGE_ENVELOPE`: Triggered when an envelope exceeds the recommended size threshold (>1 MB).
//! - `LOG_RELAY_SYNC`: Normal operational log for auditing connection health.

use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation,
    SwarmMessage, SwarmMessagePayload,
};
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

const MAX_RECOMMENDED_PAYLOAD_BYTES: usize = 1_048_576; // 1 MB

pub struct RelayAgent {
    processed_count: Arc<AtomicU64>,
    decision_count: Arc<AtomicU64>,
    last_active: Arc<AtomicU64>,
    /// Session message counters for rate monitoring: session_id → count
    session_counters: Arc<RwLock<HashMap<String, u32>>>,
}

impl RelayAgent {
    pub fn new() -> Self {
        Self {
            processed_count: Arc::new(AtomicU64::new(0)),
            decision_count: Arc::new(AtomicU64::new(0)),
            last_active: Arc::new(AtomicU64::new(0)),
            session_counters: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    fn now_ms() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64
    }
}

impl Default for RelayAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmAgent for RelayAgent {
    fn role(&self) -> AgentRole {
        AgentRole::Relay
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
                agent_role = "RelayAgent",
                tenant_id = %msg.tenant_id,
                correlation_id = %msg.correlation_id.0,
            );

            match &msg.payload {
                SwarmMessagePayload::RelayEnvelopeReceived {
                    tenant_id,
                    session_id,
                    from_device_id,
                    to_device_id,
                    message_type,
                    payload_bytes_len,
                } => {
                    info!(
                        "RelayAgent: Processing envelope metadata in tenant {} (session={}, from={}, to={}, type={}, bytes={})",
                        tenant_id, session_id, from_device_id, to_device_id, message_type, payload_bytes_len
                    );

                    // Track session message count.
                    let count = {
                        let mut counters = self.session_counters.write().await;
                        let c = counters.entry(session_id.clone()).or_insert(0);
                        *c += 1;
                        *c
                    };

                    let is_oversized = *payload_bytes_len > MAX_RECOMMENDED_PAYLOAD_BYTES;
                    let is_flooding = count > 20;

                    if !is_oversized && !is_flooding {
                        return None;
                    }

                    self.decision_count.fetch_add(1, Ordering::Relaxed);

                    let (action, rationale) = if is_flooding {
                        (
                            format!("THROTTLE_RELAY_SESSION: {}", session_id),
                            format!(
                                "Relay session {} in tenant {} exceeded message frequency threshold ({} messages). Throttling applied.",
                                session_id, tenant_id, count
                            ),
                        )
                    } else {
                        (
                            format!("ALERT_LARGE_ENVELOPE: {}", session_id),
                            format!(
                                "Relay envelope size ({} bytes) exceeded 1MB threshold for session {}.",
                                payload_bytes_len, session_id
                            ),
                        )
                    };

                    let explanation = DecisionExplanation {
                        summary: format!(
                            "Se ha detectado una anomalía en la sesión cifrada {} (inquilino {}): {}.",
                            session_id,
                            tenant_id,
                            if is_flooding { "frecuencia excesiva de mensajes de sincronización" } else { "tamaño de sobre superior a 1 MB" }
                        ),
                        reasoning_steps: vec![
                            format!("1. Tenant analizado: {}", tenant_id),
                            format!("2. Dispositivo origen: {} → Dispositivo destino: {}", from_device_id, to_device_id),
                            format!("3. Tipo de mensaje: '{}' (sobre E2E cifrado)", message_type),
                            format!("4. Métricas observadas: {} bytes, {} mensajes en la sesión", payload_bytes_len, count),
                            format!("5. Acción propuesta: {}. Protocolo Zero-Knowledge respetado.", action),
                        ],
                        threshold_used: if is_flooding { 20.0 } else { MAX_RECOMMENDED_PAYLOAD_BYTES as f64 },
                        threshold_source: "default".to_string(),
                        threshold_last_adjusted: None,
                        autonomy_mode: AutonomyLevel::Off, // Orchestrator sets.
                        requires_approval: false,
                    };

                    let decision = AgentDecision {
                        decision_id: uuid::Uuid::new_v4().to_string(),
                        tenant_id: tenant_id.clone(),
                        agent_role: AgentRole::Relay,
                        correlation_id: msg.correlation_id.clone(),
                        action_proposed: action,
                        rationale,
                        confidence: 0.96,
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
                SwarmMessagePayload::RelaySync {
                    session_id,
                    payload_bytes_len,
                } => {
                    info!(
                        "RelayAgent: Processing legacy RelaySync for session {} ({} bytes)",
                        session_id, payload_bytes_len
                    );
                    None
                }
                _ => None,
            }
        })
    }

    fn reflect<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            let mut counters = self.session_counters.write().await;
            counters.clear(); // Reset session rate counters every reflection cycle
            info!("RelayAgent: Reflection cycle completed. Session counters cleared.");
            Ok(())
        })
    }

    fn status<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            AgentStatusInfo {
                role: AgentRole::Relay,
                is_active: true,
                processed_count: self.processed_count.load(Ordering::Relaxed),
                decision_count: self.decision_count.load(Ordering::Relaxed),
                avg_latency_ms: 0.5,
                confidence_avg: 0.96,
                last_active_timestamp_ms: self.last_active.load(Ordering::Relaxed),
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }
}
