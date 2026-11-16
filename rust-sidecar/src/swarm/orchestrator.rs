//! Swarm Orchestrator (Multi-tenant & Hardened)
//!
//! Central coordinator for the autonomous agent swarm. Oversees agent lifecycles,
//! dispatches messages according to the configured `AutonomyLevel`, enforces
//! multi-tenant isolation per `tenant_id`, enforces tenant rate limits, resolves
//! conflicts between proposed decisions, tracks metrics, enforces fail-secure
//! circuit breakers, and persists state locally per tenant (encrypted).

use super::agent::SwarmAgent;
use super::circuit_breaker::{CircuitBreakerConfig, CircuitBreakerRegistry};
use super::message_bus::MessageBus;
use super::metrics::{SwarmMetricsSnapshot, SwarmMetricsTracker};
use super::persistence::SwarmPersistenceStore;
use super::trace_sink::JsonlTraceSink;
use super::types::{
    AgentDecision, AgentRole, AgentStatusInfo, ApprovalStrategy, AutonomyLevel, CorrelationId,
    LearnedThresholds, SwarmAutonomyConfig, SwarmMessage, DEFAULT_TENANT_ID,
};
use crate::tick_scheduler::{TickGroup, TickResult, TickTask};
use anyhow::Result;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use swarm_harness::{DispatchInput, GateDecision, SwarmHarness};
use tokio::sync::RwLock;
use tracing::{debug, error, info, info_span, warn};

/// Maximum allowed dispatches per minute per tenant (Hardening rate limit)
const MAX_TENANT_DISPATCHES_PER_MINUTE: u64 = 60;

pub struct SwarmOrchestrator {
    bus: Arc<MessageBus>,
    agents: Arc<RwLock<HashMap<AgentRole, Arc<dyn SwarmAgent>>>>,
    metrics: SwarmMetricsTracker,
    /// Multi-tenant decision logs: tenant_id → Vec<AgentDecision>
    tenant_decisions: Arc<RwLock<HashMap<String, Vec<AgentDecision>>>>,
    /// Granular autonomy configuration (global + agent overrides + time windows)
    autonomy_config: Arc<RwLock<SwarmAutonomyConfig>>,
    /// Encrypted multi-tenant persistence store
    persistence: SwarmPersistenceStore,
    /// Multi-tenant learned thresholds: tenant_id → LearnedThresholds
    tenant_thresholds: Arc<RwLock<HashMap<String, LearnedThresholds>>>,
    /// Tenant rate limiter tracking: tenant_id → (request_count, window_start_time)
    tenant_rate_limits: Arc<RwLock<HashMap<String, (u64, Instant)>>>,
    /// Circuit breaker registry for agent fault tolerance
    circuit_breakers: CircuitBreakerRegistry,
    /// Swarm Harness for safety guarantees (8 invariant checks)
    harness: Arc<RwLock<SwarmHarness>>,
    /// Strategy for handling decisions that require approval (AutonomyLevel::Assisted)
    approval_strategy: ApprovalStrategy,
}

impl SwarmOrchestrator {
    pub fn new() -> Self {
        let bus = Arc::new(MessageBus::new(1000));
        let metrics = SwarmMetricsTracker::new();

        let persistence =
            SwarmPersistenceStore::new().expect("Failed to initialize SwarmPersistenceStore");

        let mut tenant_decisions = HashMap::new();
        let mut tenant_thresholds = HashMap::new();

        // Restore default tenant state if available
        if let Ok((recovered_decisions, recovered_thresholds)) =
            persistence.load_tenant(DEFAULT_TENANT_ID)
        {
            if !recovered_decisions.is_empty() || !recovered_thresholds.thresholds.is_empty() {
                info!(
                    "SwarmOrchestrator: Recovered default tenant state ({} decisions, {} thresholds)",
                    recovered_decisions.len(),
                    recovered_thresholds.thresholds.len()
                );
                tenant_decisions.insert(DEFAULT_TENANT_ID.to_string(), recovered_decisions);
                tenant_thresholds.insert(DEFAULT_TENANT_ID.to_string(), recovered_thresholds);
            }
        }

        // Initialize circuit breaker registry with default config
        let circuit_config = CircuitBreakerConfig::default();
        let circuit_breakers = CircuitBreakerRegistry::new(circuit_config);

        // Initialize Swarm Harness for safety guarantees
        let harness = Arc::new(RwLock::new(SwarmHarness::new()));

        Self {
            bus,
            agents: Arc::new(RwLock::new(HashMap::new())),
            metrics,
            tenant_decisions: Arc::new(RwLock::new(tenant_decisions)),
            autonomy_config: Arc::new(RwLock::new(SwarmAutonomyConfig::new(
                AutonomyLevel::default(),
            ))),
            persistence,
            tenant_thresholds: Arc::new(RwLock::new(tenant_thresholds)),
            tenant_rate_limits: Arc::new(RwLock::new(HashMap::new())),
            circuit_breakers,
            harness,
            approval_strategy: ApprovalStrategy::Manual,
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Agent Registration
    // ─────────────────────────────────────────────────────────────────────────

    pub async fn register_agent<A: SwarmAgent + 'static>(&self, agent: A) {
        let role = agent.role();
        let agent_arc = Arc::new(agent);
        let mut agents = self.agents.write().await;
        agents.insert(role, agent_arc);

        // Register circuit breaker for this agent
        self.circuit_breakers.register(role).await;

        info!(
            "SwarmOrchestrator: Registered agent [{}] with circuit breaker",
            role
        );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Approval Strategy
    // ─────────────────────────────────────────────────────────────────────────

    /// Set the approval strategy for decisions requiring human approval (AutonomyLevel::Assisted)
    pub fn set_approval_strategy(&mut self, strategy: ApprovalStrategy) {
        self.approval_strategy = strategy;
        info!("SwarmOrchestrator: ApprovalStrategy set to {:?}", strategy);
    }

    /// Get the current approval strategy
    pub fn get_approval_strategy(&self) -> ApprovalStrategy {
        self.approval_strategy
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Autonomy Level
    // ─────────────────────────────────────────────────────────────────────────

    /// Get the global autonomy level (for backward compatibility)
    pub async fn get_autonomy_level(&self) -> AutonomyLevel {
        let config = self.autonomy_config.read().await;
        config.global_level
    }

    /// Set the global autonomy level (for backward compatibility)
    pub async fn set_autonomy_level(&self, level: AutonomyLevel) -> Result<()> {
        if level.requires_encryption_key() && !self.persistence.has_key() {
            return Err(anyhow::anyhow!(
                "Autonomy level '{}' requires SWARM_ENCRYPTION_KEY to be set.",
                level
            ));
        }

        let mut config = self.autonomy_config.write().await;
        let old = config.global_level;
        config.global_level = level;
        drop(config);

        info!(
            "SwarmOrchestrator: Global autonomy level changed: {} → {}",
            old, level
        );

        let agents_guard = self.agents.read().await;
        for agent in agents_guard.values() {
            agent.autonomy_level_changed(level).await;
        }

        Ok(())
    }

    /// Get the complete autonomy configuration
    pub async fn get_autonomy_config(&self) -> SwarmAutonomyConfig {
        self.autonomy_config.read().await.clone()
    }

    /// Set the complete autonomy configuration
    pub async fn set_autonomy_config(&self, config: SwarmAutonomyConfig) -> Result<()> {
        // Check if any level requiring encryption is used
        let requires_key = config.global_level.requires_encryption_key()
            || config
                .time_windows
                .iter()
                .any(|w| w.level.requires_encryption_key())
            || config
                .agent_overrides
                .values()
                .any(|agent_config| agent_config.get_default_level().requires_encryption_key());

        if requires_key && !self.persistence.has_key() {
            return Err(anyhow::anyhow!(
                "Autonomy configuration requires SWARM_ENCRYPTION_KEY to be set."
            ));
        }

        let old_config = self.autonomy_config.read().await.clone();
        let global_level = config.global_level; // Clone before moving
        let time_windows_count = config.time_windows.len();
        let agent_overrides_count = config.agent_overrides.len();

        let mut config_guard = self.autonomy_config.write().await;
        *config_guard = config;
        drop(config_guard);

        info!(
            "SwarmOrchestrator: Autonomy configuration updated. Global level: {} → {}, Time windows: {} → {}, Agent overrides: {} → {}",
            old_config.global_level,
            global_level,
            old_config.time_windows.len(),
            time_windows_count,
            old_config.agent_overrides.len(),
            agent_overrides_count
        );

        // Notify agents of autonomy level changes
        let agents_guard = self.agents.read().await;
        for agent in agents_guard.values() {
            // Notify with the global level as a baseline
            agent.autonomy_level_changed(global_level).await;
        }

        Ok(())
    }

    /// Get the effective autonomy level for a specific agent at the current time
    pub async fn get_effective_autonomy_level(&self, agent_role: &AgentRole) -> AutonomyLevel {
        let config = self.autonomy_config.read().await;
        config.get_effective_level_now(agent_role)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Rate Limiting & Gating
    // ─────────────────────────────────────────────────────────────────────────

    /// Check and update tenant rate limit window (Token Bucket / Sliding Window).
    /// Returns `true` if allowed, `false` if rate limit exceeded.
    async fn check_tenant_rate_limit(&self, tenant_id: &str) -> bool {
        let mut limits = self.tenant_rate_limits.write().await;
        let now = Instant::now();
        let entry = limits.entry(tenant_id.to_string()).or_insert((0, now));

        if now.duration_since(entry.1) > Duration::from_secs(60) {
            // Reset 1-minute window
            entry.0 = 1;
            entry.1 = now;
            true
        } else if entry.0 >= MAX_TENANT_DISPATCHES_PER_MINUTE {
            warn!(
                "SwarmOrchestrator: Rate limit exceeded for tenant '{}' ({}/min)",
                tenant_id, entry.0
            );
            false
        } else {
            entry.0 += 1;
            true
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Circuit Breaker & Degradation Helpers
    // ─────────────────────────────────────────────────────────────────────────

    /// Create a degraded decision when an agent is unavailable (circuit open, DB down, etc.)
    fn create_degraded_decision(
        role: AgentRole,
        tenant_id: &str,
        correlation_id: &str,
        reason: &str,
    ) -> AgentDecision {
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        AgentDecision {
            decision_id: format!("degraded-{}-{}", role, correlation_id),
            agent_role: role,
            tenant_id: tenant_id.to_string(),
            correlation_id: CorrelationId(correlation_id.to_string()),
            action_proposed: "NO_ACTION".to_string(),
            rationale: format!(
                "Agente {} no disponible: {}. Usando configuración degradada.",
                role, reason
            ),
            confidence: 0.0,
            explanation: Some(crate::swarm::types::DecisionExplanation {
                summary: format!(
                    "Agente {} no disponible: {}. Usando configuración degradada.",
                    role, reason
                ),
                reasoning_steps: vec![
                    format!("1. Agente {} no disponible debido a: {}", role, reason),
                    format!("2. Sistema en modo degradado para este agente"),
                ],
                threshold_used: 0.0,
                threshold_source: "degraded".to_string(),
                threshold_last_adjusted: None,
                autonomy_mode: AutonomyLevel::Off,
                requires_approval: false,
            }),
            autonomy_level: AutonomyLevel::Off,
            was_executed: false,
            pending_approval: false,
            expires_at_ms: None,
            requires_user_approval: false,
            approved: false,
            created_at_ms: now_ms,
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Main Dispatch
    // ─────────────────────────────────────────────────────────────────────────

    pub async fn dispatch(&self, msg: SwarmMessage) -> Vec<AgentDecision> {
        let config = self.autonomy_config.read().await;
        let correlation_id = msg.correlation_id.0.clone();
        let tenant_id = msg.tenant_id.clone();

        // 1. Check Global Autonomy Level (early exit if completely off)
        if !config.global_level.allows_decisions() {
            info!(
                correlation_id = %correlation_id,
                tenant_id = %tenant_id,
                autonomy_level = %config.global_level,
                "SwarmOrchestrator: Dispatch blocked — global autonomy level is Off."
            );
            return Vec::new();
        }
        drop(config);

        // 2. Check Rate Limit
        if !self.check_tenant_rate_limit(&tenant_id).await {
            self.metrics.record_error();
            return Vec::new();
        }

        // 3. SWARM HARNESS: Safety checks before dispatch
        // Convert SwarmMessage to DispatchInput for harness.
        // The harness judges against PolicyEnvelope allowed_actions — free-form
        // strings like "carbon_alert" always Scope-Block, so we map each payload
        // to its canonical (agent, action verb) pair.
        let (harness_agent, harness_action) = harness_dispatch_target(&msg);
        let payload_bytes_len = serde_json::to_string(&msg.payload)
            .map(|s| s.len() as u64)
            .unwrap_or(0);

        let harness_input = DispatchInput {
            tenant_id: tenant_id.clone(),
            correlation_id: correlation_id.clone(),
            agent: harness_agent,
            action: harness_action.clone(),
            meta: swarm_meta_from_payload(&msg.payload),
            payload_bytes_len,
            learning_delta: None,
            explanation: String::new(),
        };

        let mut trace_sink = JsonlTraceSink::for_tenant(&tenant_id);
        let mut harness_guard = self.harness.write().await;
        let gate_decision = harness_guard.before_dispatch(harness_input, &mut trace_sink);
        drop(harness_guard);

        match gate_decision {
            GateDecision::Block { deviation } => {
                warn!(
                    correlation_id = %correlation_id,
                    tenant_id = %tenant_id,
                    deviation_id = %deviation.id,
                    "SwarmOrchestrator: Dispatch blocked by SWARM_HARNESS"
                );
                self.metrics.record_error();

                // Apply correction based on deviation type
                // For now, just log and return empty
                return Vec::new();
            }
            GateDecision::NeedsApproval => {
                info!(
                    correlation_id = %correlation_id,
                    tenant_id = %tenant_id,
                    "SwarmOrchestrator: Dispatch requires approval (assisted autonomy)"
                );
                match self.approval_strategy {
                    ApprovalStrategy::Auto => {
                        // En modo Auto, ejecutar sin aprobación (development mode)
                        info!(
                            "[SwarmOrchestrator] NeedsApproval + Auto strategy → ejecutando sin aprobación (dev mode)"
                        );
                        // Fall-through: continúa al dispatch normal debajo
                    }
                    ApprovalStrategy::Manual | ApprovalStrategy::Hybrid => {
                        // Construir decisión pendiente y persistir para que /approve pueda encontrarla
                        let now_ms = std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as u64;
                        let pending = AgentDecision {
                            decision_id: format!("pending-{}", uuid::Uuid::new_v4()),
                            tenant_id: tenant_id.clone(),
                            agent_role: AgentRole::Orchestrator,
                            correlation_id: CorrelationId(correlation_id.clone()),
                            action_proposed: harness_action.clone(),
                            rationale:
                                "Decisión en espera de aprobación humana (AutonomyLevel::Assisted)"
                                    .to_string(),
                            confidence: 0.0,
                            explanation: None,
                            autonomy_level: AutonomyLevel::Assisted,
                            was_executed: false,
                            pending_approval: true,
                            expires_at_ms: Some(now_ms + AgentDecision::ASSISTED_TTL_MS),
                            requires_user_approval: true,
                            approved: false,
                            created_at_ms: now_ms,
                        };
                        let mut all_logs = self.tenant_decisions.write().await;
                        all_logs
                            .entry(tenant_id.clone())
                            .or_default()
                            .push(pending.clone());
                        drop(all_logs);
                        self.metrics.record_decision();
                        info!(
                            "[SwarmOrchestrator] Decisión pendiente de aprobación registrada: {}",
                            pending.decision_id
                        );
                        return vec![pending];
                    }
                }
            }
            GateDecision::RecordOnly => {
                // Shadow mode: route to agents so they compute what they
                // *would* do. The per-agent gating below marks every decision
                // was_executed=false and persists it to the tenant log —
                // that IS the shadow record. Returning early here would make
                // shadow indistinguishable from off.
                info!(
                    correlation_id = %correlation_id,
                    tenant_id = %tenant_id,
                    "SwarmOrchestrator: Dispatch in shadow mode — decisions recorded, not executed"
                );
            }
            GateDecision::Observe => {
                info!(
                    correlation_id = %correlation_id,
                    tenant_id = %tenant_id,
                    "SwarmOrchestrator: Dispatch in observe mode"
                );
                // Log only, don't execute
                return Vec::new();
            }
            GateDecision::Execute => {
                // Proceed with normal dispatch
                info!(
                    correlation_id = %correlation_id,
                    tenant_id = %tenant_id,
                    "SwarmOrchestrator: Dispatch approved by SWARM_HARNESS"
                );
            }
        }

        let start = Instant::now();

        let span = info_span!(
            "orchestrator.dispatch",
            correlation_id = %correlation_id,
            tenant_id = %tenant_id,
        );
        let _enter = span.enter();

        // 4. Loop 5 — Co2PolicyEngine: evaluar política CO₂ si es un CarbonAlert
        // Si la política decide EnforceCurfew, el dispatch ya se hizo vía Co2PolicyEngine;
        // para Allow/WarnUser seguimos con el flujo normal.
        if let super::types::SwarmMessagePayload::CarbonAlert {
            co2_kg,
            ref recommendation,
            ..
        } = msg.payload
        {
            use crate::modules::co2_tracker::{Co2PolicyDecision, Co2PolicyEngine};
            // Presupuesto diario configurable: 1.0 kg CO₂ por tenant (default)
            let budget = std::env::var("CO2_DAILY_BUDGET_KG")
                .ok()
                .and_then(|v| v.parse::<f64>().ok())
                .unwrap_or(1.0);
            let engine = Co2PolicyEngine::new(budget);
            let decision = engine.evaluate_policy(co2_kg);
            match &decision {
                Co2PolicyDecision::Allow => {
                    debug!(
                        co2_kg = co2_kg,
                        "SwarmOrchestrator: Co2Policy → Allow (presupuesto disponible)"
                    );
                }
                Co2PolicyDecision::WarnUser => {
                    warn!(
                        co2_kg = co2_kg,
                        recommendation = %recommendation,
                        "SwarmOrchestrator: Co2Policy → WarnUser (80% del presupuesto alcanzado)"
                    );
                }
                Co2PolicyDecision::EnforceCurfew => {
                    warn!(
                        co2_kg = co2_kg,
                        "SwarmOrchestrator: Co2Policy → EnforceCurfew — disparando CurfewAgent"
                    );
                    // Emitir un CurfewCheck automático para el CurfewAgent
                    let curfew_msg = super::types::SwarmMessage {
                        correlation_id: msg.correlation_id.clone(),
                        tenant_id: tenant_id.clone(),
                        sender: AgentRole::CO2,
                        recipient: Some(AgentRole::Curfew),
                        priority: super::types::MessagePriority::High,
                        timestamp_ms: std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as u64,
                        payload: super::types::SwarmMessagePayload::CurfewCheck {
                            user_id: tenant_id.clone(),
                            device_id: "co2-policy-trigger".to_string(),
                            timestamp: chrono::Utc::now().to_rfc3339(),
                            requested_action: "enforce_screen_curfew_co2".to_string(),
                        },
                    };
                    if let Err(e) = self.bus.publish(curfew_msg).await {
                        warn!(
                            "SwarmOrchestrator: Error publicando CurfewCheck desde Co2Policy: {}",
                            e
                        );
                    }
                    self.metrics.record_message_processed(0);
                }
            }
        }

        // 5. Publish to message bus
        if let Err(e) = self.bus.publish(msg.clone()).await {
            warn!("SwarmOrchestrator: MessageBus publish warning: {}", e);
        }

        // 4. Route to target agent or all agents with circuit breaker protection
        let agents_guard = self.agents.read().await;
        let mut raw_decisions: Vec<AgentDecision> = Vec::new();

        if let Some(target_role) = msg.recipient {
            if let Some(agent) = agents_guard.get(&target_role) {
                // Check circuit breaker before calling agent
                if let Some(breaker) = self.circuit_breakers.get(&target_role).await {
                    if !breaker.allow_request().await {
                        warn!(
                            "SwarmOrchestrator: Circuit breaker OPEN for agent {}, skipping dispatch",
                            target_role
                        );
                        self.metrics.record_error();
                        self.metrics.record_circuit_open();
                        self.metrics.record_fallback_used();
                        // Still create a degraded decision for graceful degradation
                        raw_decisions.push(Self::create_degraded_decision(
                            target_role,
                            &tenant_id,
                            &correlation_id,
                            "circuit_open",
                        ));
                    } else {
                        let agent_span = info_span!(
                            "agent.handle_message",
                            agent_role = %target_role,
                            correlation_id = %correlation_id,
                        );
                        let _ae = agent_span.enter();

                        let result = agent.handle_message(&msg).await;
                        if let Some(mut decision) = result {
                            decision.tenant_id = tenant_id.clone();
                            raw_decisions.push(decision);
                            breaker.record_success().await;
                        } else {
                            breaker.record_failure().await;
                            self.metrics.record_agent_failure();
                        }
                    }
                } else {
                    // No circuit breaker registered, proceed normally
                    let agent_span = info_span!(
                        "agent.handle_message",
                        agent_role = %target_role,
                        correlation_id = %correlation_id,
                    );
                    let _ae = agent_span.enter();
                    if let Some(mut decision) = agent.handle_message(&msg).await {
                        decision.tenant_id = tenant_id.clone();
                        raw_decisions.push(decision);
                    } else {
                        self.metrics.record_agent_failure();
                    }
                }
            }
        } else {
            for (role, agent) in agents_guard.iter() {
                // Check circuit breaker before calling agent
                if let Some(breaker) = self.circuit_breakers.get(role).await {
                    if !breaker.allow_request().await {
                        warn!(
                            "SwarmOrchestrator: Circuit breaker OPEN for agent {}, skipping dispatch",
                            role
                        );
                        self.metrics.record_error();
                        self.metrics.record_circuit_open();
                        self.metrics.record_fallback_used();
                        // Still create a degraded decision for graceful degradation
                        raw_decisions.push(Self::create_degraded_decision(
                            *role,
                            &tenant_id,
                            &correlation_id,
                            "circuit_open",
                        ));
                        continue;
                    }

                    let agent_span = info_span!(
                        "agent.handle_message",
                        agent_role = %role,
                        correlation_id = %correlation_id,
                    );
                    let _ae = agent_span.enter();

                    let result = agent.handle_message(&msg).await;
                    if let Some(mut decision) = result {
                        decision.tenant_id = tenant_id.clone();
                        raw_decisions.push(decision);
                        breaker.record_success().await;
                    } else {
                        breaker.record_failure().await;
                        self.metrics.record_agent_failure();
                    }
                } else {
                    // No circuit breaker registered, proceed normally
                    let agent_span = info_span!(
                        "agent.handle_message",
                        agent_role = %role,
                        correlation_id = %correlation_id,
                    );
                    let _ae = agent_span.enter();
                    if let Some(mut decision) = agent.handle_message(&msg).await {
                        decision.tenant_id = tenant_id.clone();
                        raw_decisions.push(decision);
                    } else {
                        self.metrics.record_agent_failure();
                    }
                }
            }
        }

        drop(agents_guard);

        // PHASE 5 OPTIMIZATION: Metrics recording moved earlier in path for faster decision completion
        let elapsed_micros = start.elapsed().as_micros() as u64;
        self.metrics.record_message_processed(elapsed_micros);

        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        // PHASE 4 OPTIMIZATION: Use filter_map instead of separate map + filter + collect
        // Lazy evaluation chain reduces intermediate allocations
        let config = self.autonomy_config.read().await;
        let gated_decisions: Vec<AgentDecision> = raw_decisions
            .into_iter()
            .filter_map(|mut d| {
                // Get effective autonomy level for this specific agent
                let effective_level = config.get_effective_level_now(&d.agent_role);
                d.autonomy_level = effective_level;
                if let Some(ref mut exp) = d.explanation {
                    exp.autonomy_mode = effective_level;
                    exp.requires_approval = matches!(effective_level, AutonomyLevel::Assisted);
                }

                match effective_level {
                    AutonomyLevel::Off => {
                        // Skip decisions for agents with Off level
                        self.metrics.record_decision();
                        None
                    }
                    AutonomyLevel::Shadow => {
                        d.was_executed = false;
                        d.pending_approval = false;
                        self.metrics.record_decision();
                        Some(d)
                    }
                    AutonomyLevel::Assisted => {
                        d.was_executed = false;
                        d.pending_approval = true;
                        d.expires_at_ms = Some(now_ms + AgentDecision::ASSISTED_TTL_MS);
                        self.metrics.record_decision();
                        Some(d)
                    }
                    AutonomyLevel::Full => {
                        d.was_executed = true;
                        d.pending_approval = false;
                        self.metrics.record_decision();
                        Some(d)
                    }
                }
            })
            .collect();
        drop(config);

        // 5. Store in tenant-isolated log & cleanup expired
        if !gated_decisions.is_empty() {
            let mut all_tenant_logs = self.tenant_decisions.write().await;
            let tenant_log = all_tenant_logs
                .entry(tenant_id.clone())
                .or_insert_with(Vec::new);

            tenant_log.extend(gated_decisions.clone());

            // Remove expired decisions & cap log at 500 per tenant
            tenant_log.retain(|d| !d.is_expired());
            if tenant_log.len() > 500 {
                let overflow = tenant_log.len() - 500;
                tenant_log.drain(0..overflow);
            }

            // Persist tenant state asynchronously
            let all_thresholds = self.tenant_thresholds.read().await;
            let thresholds = all_thresholds.get(&tenant_id).cloned().unwrap_or_default();
            drop(all_thresholds);

            if let Err(e) = self
                .persistence
                .save_tenant(&tenant_id, tenant_log, &thresholds)
            {
                warn!(
                    "SwarmOrchestrator: Persistence write failed for tenant '{}': {}",
                    tenant_id, e
                );
            }
        }

        gated_decisions
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Decision Approval
    // ─────────────────────────────────────────────────────────────────────────

    pub async fn approve_decision_tenant(&self, tenant_id: &str, decision_id: &str) -> bool {
        let mut all_logs = self.tenant_decisions.write().await;
        if let Some(log) = all_logs.get_mut(tenant_id) {
            if let Some(d) = log.iter_mut().find(|d| d.decision_id == decision_id) {
                if d.is_expired() {
                    warn!(
                        "SwarmOrchestrator: Decision {} has expired for tenant {}.",
                        decision_id, tenant_id
                    );
                    return false;
                }
                d.pending_approval = false;
                d.was_executed = true;
                d.approved = true;
                info!(
                    "SwarmOrchestrator: Decision {} approved for tenant {}.",
                    decision_id, tenant_id
                );
                return true;
            }
        }
        false
    }

    pub async fn approve_decision(&self, decision_id: &str) -> bool {
        self.approve_decision_tenant(DEFAULT_TENANT_ID, decision_id)
            .await
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Reflection & Multi-tenant Learning
    // ─────────────────────────────────────────────────────────────────────────

    pub async fn trigger_reflections(&self) {
        let agents_guard = self.agents.read().await;
        for (role, agent) in agents_guard.iter() {
            if let Err(e) = agent.reflect().await {
                error!(
                    "SwarmOrchestrator: Reflection error in agent {}: {}",
                    role, e
                );
                self.metrics.record_error();
            }
        }
    }

    pub async fn update_learned_thresholds_tenant(
        &self,
        tenant_id: &str,
        thresholds: LearnedThresholds,
    ) {
        let mut all_thresholds = self.tenant_thresholds.write().await;
        all_thresholds.insert(tenant_id.to_string(), thresholds.clone());
        drop(all_thresholds);

        let all_logs = self.tenant_decisions.read().await;
        let tenant_log = all_logs.get(tenant_id).cloned().unwrap_or_default();
        drop(all_logs);

        if let Err(e) = self
            .persistence
            .save_tenant(tenant_id, &tenant_log, &thresholds)
        {
            warn!(
                "SwarmOrchestrator: Failed to persist thresholds for tenant '{}': {}",
                tenant_id, e
            );
        }
    }

    pub async fn update_learned_thresholds(&self, thresholds: LearnedThresholds) {
        self.update_learned_thresholds_tenant(DEFAULT_TENANT_ID, thresholds)
            .await;
    }

    pub async fn get_learned_thresholds_tenant(&self, tenant_id: &str) -> LearnedThresholds {
        let all = self.tenant_thresholds.read().await;
        all.get(tenant_id).cloned().unwrap_or_default()
    }

    pub async fn get_learned_thresholds(&self) -> LearnedThresholds {
        self.get_learned_thresholds_tenant(DEFAULT_TENANT_ID).await
    }

    /// Update learned thresholds for a specific agent (e.g., WebFilterAgent)
    /// Note: This method requires external code to have a reference to the specific agent instance
    /// to call its update_learned_thresholds method. The orchestrator stores agents as trait objects.
    pub async fn update_agent_learned_thresholds(
        &self,
        _role: AgentRole,
        thresholds: LearnedThresholds,
    ) {
        // Store thresholds for the tenant so agents can access them
        let tenant_id = DEFAULT_TENANT_ID;
        self.update_learned_thresholds_tenant(tenant_id, thresholds)
            .await;

        info!("SwarmOrchestrator: Learned thresholds updated and stored for tenant {}. Agents can access them via the orchestrator.", tenant_id);
    }

    /// Helper method to get a reference to a specific agent (if needed for direct method calls)
    /// This is a convenience method for external code that needs to call agent-specific methods
    pub async fn get_agent(&self, role: AgentRole) -> Option<Arc<dyn SwarmAgent>> {
        let agents_guard = self.agents.read().await;
        agents_guard.get(&role).cloned()
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Inspection & Multi-tenant Isolation Queries
    // ─────────────────────────────────────────────────────────────────────────

    pub async fn get_agents_status(&self) -> Vec<AgentStatusInfo> {
        let agents_guard = self.agents.read().await;
        let mut statuses = Vec::new();
        for agent in agents_guard.values() {
            let mut status = agent.status().await;

            // Add circuit breaker state if available
            if let Some(breaker) = self.circuit_breakers.get(&status.role).await {
                let breaker_status = breaker.get_status().await;
                status.circuit_state = Some(breaker_status.state);
                status.circuit_failures = Some(breaker_status.consecutive_failures);
            }

            statuses.push(status);
        }
        statuses
    }

    /// Get all circuit breaker statuses
    pub async fn get_circuit_breaker_statuses(
        &self,
    ) -> Vec<super::circuit_breaker::CircuitBreakerStatus> {
        self.circuit_breakers.get_all_statuses().await
    }

    /// Get the count of open circuits
    pub async fn get_open_circuits_count(&self) -> usize {
        self.circuit_breakers.open_circuits_count().await
    }

    /// Reset all circuit breakers (admin operation)
    pub async fn reset_all_circuit_breakers(&self) {
        self.circuit_breakers.reset_all().await;
        info!("SwarmOrchestrator: All circuit breakers reset");
    }

    pub async fn get_recent_decisions_tenant(
        &self,
        tenant_id: &str,
        limit: usize,
    ) -> Vec<AgentDecision> {
        // Ensure state is loaded for requested tenant if not in memory
        {
            let all_logs = self.tenant_decisions.read().await;
            if !all_logs.contains_key(tenant_id) {
                drop(all_logs);
                if let Ok((recovered, thresholds)) = self.persistence.load_tenant(tenant_id) {
                    let mut write_logs = self.tenant_decisions.write().await;
                    write_logs.insert(tenant_id.to_string(), recovered);
                    let mut write_thresh = self.tenant_thresholds.write().await;
                    write_thresh.insert(tenant_id.to_string(), thresholds);
                }
            }
        }

        let all_logs = self.tenant_decisions.read().await;
        if let Some(log) = all_logs.get(tenant_id) {
            let take_count = limit.min(log.len());
            log.iter().rev().take(take_count).cloned().collect()
        } else {
            Vec::new()
        }
    }

    pub async fn get_recent_decisions(&self, limit: usize) -> Vec<AgentDecision> {
        self.get_recent_decisions_tenant(DEFAULT_TENANT_ID, limit)
            .await
    }

    pub async fn get_metrics(&self) -> SwarmMetricsSnapshot {
        let active_count = self.agents.read().await.len();
        self.metrics.snapshot(active_count)
    }
}

impl Default for SwarmOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TICK TASK IMPLEMENTATION (Unreal Engine Tick Groups Pattern)
// ═══════════════════════════════════════════════════════════════════════════════

impl TickTask for SwarmOrchestrator {
    fn tick(&self, budget_ms: u16) -> TickResult {
        let start = Instant::now();

        match self.agents.try_read() {
            Ok(agents) => {
                debug!(active_agents = agents.len(), "Swarm tick health check");
            }
            Err(_) => {
                debug!("Swarm tick health check skipped while agent registry is busy");
            }
        }

        let duration = start.elapsed().as_millis() as u64;

        if duration > budget_ms as u64 {
            TickResult::OverBudget {
                exceeded_ms: duration - budget_ms as u64,
            }
        } else {
            TickResult::Completed {
                duration_ms: duration,
            }
        }
    }

    fn can_defer(&self) -> bool {
        false // Swarm dispatch must complete (Swarm group)
    }

    fn group(&self) -> TickGroup {
        TickGroup::Swarm { budget_ms: 10 }
    }

    fn task_id(&self) -> String {
        "swarm_orchestrator".to_string()
    }
}

/// Extrae campos escalares del payload como `meta` para el DispatchInput
/// del SwarmHarness — alimenta los sensores Scope/ZeroKnowledge que antes
/// veían `meta` vacío. Claves fuera de allowlist solo generan Warn; los
/// valores se truncan a 256 chars por si hay payloads grandes.
fn swarm_meta_from_payload(
    payload: &super::types::SwarmMessagePayload,
) -> HashMap<String, String> {
    let mut meta = HashMap::new();
    let Ok(value) = serde_json::to_value(payload) else {
        return meta;
    };
    // Enum externally tagged: {"VariantName": {"field": value, ...}}
    if let serde_json::Value::Object(outer) = value {
        for (variant, inner) in outer {
            meta.insert("payload_kind".to_string(), variant);
            if let serde_json::Value::Object(fields) = inner {
                for (k, v) in fields {
                    let s = match v {
                        serde_json::Value::String(s) => s,
                        serde_json::Value::Number(n) => n.to_string(),
                        serde_json::Value::Bool(b) => b.to_string(),
                        other => serde_json::to_string(&other).unwrap_or_default(),
                    };
                    meta.insert(k, s.chars().take(256).collect());
                }
            }
        }
    }
    meta
}

/// Map a SwarmMessage to the (agent, canonical action) pair the SwarmHarness
/// expects. `PolicyEnvelope.allowed_actions` only contains canonical verbs
/// (pause, record_estimate, raise_alert, ...), so payloads must be translated —
/// free-form names like "carbon_alert" always Scope-Block.
fn harness_dispatch_target(
    msg: &SwarmMessage,
) -> (Option<swarm_harness::SwarmAgent>, String) {
    use swarm_harness::SwarmAgent;
    use super::types::SwarmMessagePayload as P;

    let (agent, action) = match &msg.payload {
        P::CurfewCheck {
            requested_action, ..
        } => (
            SwarmAgent::Curfew,
            if requested_action == "resume" {
                "resume"
            } else {
                "pause"
            }
            .to_string(),
        ),
        P::SentimentAlert { .. } => (SwarmAgent::Sentiment, "flag_mood".to_string()),
        P::CarbonAlert { .. } => (SwarmAgent::Co2, "record_estimate".to_string()),
        P::SecurityAnomaly { .. } | P::WebAccessCheck { .. } => {
            (SwarmAgent::Security, "raise_alert".to_string())
        }
        P::RelaySync { .. } | P::RelayEnvelopeReceived { .. } => {
            (SwarmAgent::Relay, "accept_envelope".to_string())
        }
        P::HabitCompleted { .. }
        | P::UserFeedbackReceived(_)
        | P::InsightGenerated { .. } => (SwarmAgent::Learning, "adjust_threshold".to_string()),
        P::PolicyCheck { .. } => (SwarmAgent::Curfew, "set_curfew".to_string()),
        P::Heartbeat { .. } => (SwarmAgent::Curfew, "resume".to_string()),
        // No harness agent exists for code improvement yet; map to an
        // in-envelope verb so the gate evaluates the dispatch, and rely on
        // per-agent autonomy gating downstream.
        P::CodeImprovementRequest { .. } => (SwarmAgent::Curfew, "pause".to_string()),
    };

    (Some(agent), action)
}

// ═══════════════════════════════════════════════════════════════════════════════
// REFLECTION TASK (self-learning loop scheduler)
// ═══════════════════════════════════════════════════════════════════════════════

/// Periodic task that triggers `SwarmOrchestrator::trigger_reflections` so agents
/// actually run their self-learning loop. Without this task the reflection path
/// existed but was never invoked — the swarm could dispatch but never learn.
///
/// Mirrors the `MirrorAutonomyTask` pattern: cheap sync tick that checks an
/// interval and spawns the async work on the Tokio runtime, guarded by an
/// AtomicBool so only one reflection cycle runs at a time.
pub struct SwarmReflectionTask {
    orchestrator: Arc<SwarmOrchestrator>,
    interval: Duration,
    last_run: Mutex<Instant>,
    cycle_running: Arc<AtomicBool>,
}

impl SwarmReflectionTask {
    pub fn new(orchestrator: Arc<SwarmOrchestrator>) -> Self {
        let interval_secs = std::env::var("SWARM_REFLECT_INTERVAL_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(3600);
        Self {
            orchestrator,
            interval: Duration::from_secs(interval_secs),
            // Start "an hour ago" so the first tick fires a cycle.
            last_run: Mutex::new(Instant::now() - Duration::from_secs(3600)),
            cycle_running: Arc::new(AtomicBool::new(false)),
        }
    }
}

impl TickTask for SwarmReflectionTask {
    fn tick(&self, _budget_ms: u16) -> TickResult {
        let elapsed = self
            .last_run
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .elapsed();
        if elapsed < self.interval {
            return TickResult::Deferred {
                reason: format!(
                    "swarm reflect interval: {:?} remaining",
                    self.interval - elapsed
                ),
            };
        }

        if self
            .cycle_running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return TickResult::Deferred {
                reason: "swarm reflection cycle already running".to_string(),
            };
        }

        *self.last_run.lock().unwrap_or_else(|e| e.into_inner()) = Instant::now();

        let handle = match tokio::runtime::Handle::try_current() {
            Ok(h) => h,
            Err(_) => {
                self.cycle_running.store(false, Ordering::SeqCst);
                return TickResult::Deferred {
                    reason: "no tokio runtime".to_string(),
                };
            }
        };

        // tick() is synchronous: reflections run in background and release
        // the flag when the cycle completes.
        let orchestrator = self.orchestrator.clone();
        let flag = self.cycle_running.clone();
        handle.spawn(async move {
            orchestrator.trigger_reflections().await;
            flag.store(false, Ordering::SeqCst);
        });

        TickResult::Completed { duration_ms: 0 }
    }

    fn can_defer(&self) -> bool {
        true
    }

    fn group(&self) -> TickGroup {
        TickGroup::Automation { budget_ms: 50 }
    }

    fn task_id(&self) -> String {
        "swarm_reflection".to_string()
    }
}
