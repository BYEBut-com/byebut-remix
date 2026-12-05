//! Plugins del Meta-Orchestrator (Tasks 5.2-5.5)
//!
//! Implementación de los 5 superpoderes de orquestación:
//! - Task 5.2: UserFlowPlugin
//! - Task 5.3: AiPlugin
//! - Task 5.4: BiologicalRecoveryPlugin
//! - Task 5.5: BlockchainPlugin (integra DRP)

use super::core::{
    MetaOrchestratorError, MetaOrchestratorResult, OrchestratorPlugin, OrchestratorPluginType,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

// ────────────────────────────────────────────────────────────────────────────────
// TASK 5.2: USER FLOW PLUGIN
// ────────────────────────────────────────────────────────────────────────────────

/// Estados de flujo de usuario (Onboarding)
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum FlowState {
    LandingVisitor,
    SignupInitiated,
    Registered,
    OnboardingStarted,
    OnboardingWelcome,
    OnboardingDeviceSetup,
    OnboardingRulesSetup,
    OnboardingChildProfile,
    OnboardingTutorial,
    OnboardingCompleted,
    DashboardActive,
    Suspended,
    Deleted,
}

impl FlowState {
    pub fn as_str(&self) -> &str {
        match self {
            FlowState::LandingVisitor => "landing_visitor",
            FlowState::SignupInitiated => "signup_initiated",
            FlowState::Registered => "registered",
            FlowState::OnboardingStarted => "onboarding_started",
            FlowState::OnboardingWelcome => "onboarding_welcome",
            FlowState::OnboardingDeviceSetup => "onboarding_device_setup",
            FlowState::OnboardingRulesSetup => "onboarding_rules_setup",
            FlowState::OnboardingChildProfile => "onboarding_child_profile",
            FlowState::OnboardingTutorial => "onboarding_tutorial",
            FlowState::OnboardingCompleted => "onboarding_completed",
            FlowState::DashboardActive => "dashboard_active",
            FlowState::Suspended => "suspended",
            FlowState::Deleted => "deleted",
        }
    }

    /// Transiciones válidas en el flujo de onboarding
    fn is_valid_transition_to(&self, next: &FlowState) -> bool {
        use FlowState::*;
        match (self, next) {
            (LandingVisitor, SignupInitiated) => true,
            (SignupInitiated, Registered) => true,
            (SignupInitiated, LandingVisitor) => true,
            (Registered, OnboardingStarted) => true,
            (OnboardingStarted, OnboardingWelcome) => true,
            (OnboardingWelcome, OnboardingDeviceSetup) => true,
            (OnboardingDeviceSetup, OnboardingRulesSetup) => true,
            (OnboardingRulesSetup, OnboardingChildProfile) => true,
            (OnboardingChildProfile, OnboardingTutorial) => true,
            (OnboardingTutorial, OnboardingCompleted) => true,
            // Allow backwards navigation
            (OnboardingDeviceSetup, OnboardingWelcome) => true,
            (OnboardingRulesSetup, OnboardingDeviceSetup) => true,
            (OnboardingChildProfile, OnboardingRulesSetup) => true,
            (OnboardingTutorial, OnboardingChildProfile) => true,
            // Dashboard transitions
            (OnboardingCompleted, DashboardActive) => true,
            (DashboardActive, DashboardActive) => true,
            (DashboardActive, Suspended) => true,
            (Suspended, DashboardActive) => true,
            // Terminal state
            (_, Deleted) => true,
            _ => false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserFlowState {
    pub user_id: Uuid,
    pub current_state: FlowState,
    pub state_transitions: Vec<StateTransition>,
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateTransition {
    pub from: FlowState,
    pub to: FlowState,
    pub timestamp: DateTime<Utc>,
    pub reason: String,
}

/// Plugin 5.2: User Flow Orchestrator
pub struct UserFlowPlugin {
    user_states: Arc<RwLock<HashMap<Uuid, UserFlowState>>>,
    initialized: bool,
}

impl Default for UserFlowPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl UserFlowPlugin {
    pub fn new() -> Self {
        Self {
            user_states: Arc::new(RwLock::new(HashMap::new())),
            initialized: false,
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for UserFlowPlugin {
    fn plugin_name(&self) -> &str {
        "UserFlowPlugin"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::UserFlow
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        self.initialized = true;
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "transition_state" => {
                let user_id: Uuid = serde_json::from_value(
                    payload
                        .get("user_id")
                        .ok_or_else(|| {
                            MetaOrchestratorError::InvalidRequest("user_id required".to_string())
                        })?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let new_state_str: String = serde_json::from_value(
                    payload
                        .get("new_state")
                        .ok_or_else(|| {
                            MetaOrchestratorError::InvalidRequest("new_state required".to_string())
                        })?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let mut states = self.user_states.write().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                let state = states.entry(user_id).or_insert_with(|| UserFlowState {
                    user_id,
                    current_state: FlowState::LandingVisitor,
                    state_transitions: vec![],
                    last_updated: Utc::now(),
                });

                // Parse new state (simplified)
                let new_state = match new_state_str.as_str() {
                    "landing_visitor" => FlowState::LandingVisitor,
                    "signup_initiated" => FlowState::SignupInitiated,
                    "registered" => FlowState::Registered,
                    "onboarding_started" => FlowState::OnboardingStarted,
                    "dashboard_active" => FlowState::DashboardActive,
                    _ => {
                        return Err(MetaOrchestratorError::InvalidRequest(format!(
                            "Unknown state: {}",
                            new_state_str
                        )))
                    }
                };

                if !state.current_state.is_valid_transition_to(&new_state) {
                    return Err(MetaOrchestratorError::InvalidTransition(
                        state.current_state.as_str().to_string(),
                        new_state.as_str().to_string(),
                    ));
                }

                let transition = StateTransition {
                    from: state.current_state,
                    to: new_state,
                    timestamp: Utc::now(),
                    reason: payload
                        .get("reason")
                        .and_then(|v| v.as_str())
                        .unwrap_or("manual")
                        .to_string(),
                };

                state.state_transitions.push(transition);
                state.current_state = new_state;
                state.last_updated = Utc::now();

                Ok(serde_json::json!({
                    "user_id": user_id,
                    "previous_state": state.state_transitions.iter().rev().nth(1)
                        .map(|t| t.from.as_str()),
                    "current_state": new_state.as_str(),
                    "transition_count": state.state_transitions.len(),
                }))
            }
            "get_user_state" => {
                let user_id: Uuid = serde_json::from_value(
                    payload
                        .get("user_id")
                        .ok_or_else(|| {
                            MetaOrchestratorError::InvalidRequest("user_id required".to_string())
                        })?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let states = self.user_states.read().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                if let Some(state) = states.get(&user_id) {
                    Ok(serde_json::to_value(state).map_err(|e| {
                        MetaOrchestratorError::PluginExecutionFailed {
                            plugin: self.plugin_name().to_string(),
                            reason: format!("Serialization error: {}", e),
                        }
                    })?)
                } else {
                    Err(MetaOrchestratorError::InvalidRequest(format!(
                        "User {} not found",
                        user_id
                    )))
                }
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let states =
            self.user_states
                .read()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "plugin_type": "user_flow",
            "user_count": states.len(),
            "initialized": self.initialized,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.initialized && self.user_states.read().is_ok())
    }

    fn description(&self) -> &str {
        "Manages user onboarding states and transitions (landing → signup → onboarding → dashboard)"
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// TASK 5.3: AI PLUGIN
// ────────────────────────────────────────────────────────────────────────────────

/// Plugin 5.3: AI Orchestrator
pub struct AiPlugin {
    analysis_cache: Arc<RwLock<HashMap<String, serde_json::Value>>>,
    initialized: bool,
}

impl Default for AiPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl AiPlugin {
    pub fn new() -> Self {
        Self {
            analysis_cache: Arc::new(RwLock::new(HashMap::new())),
            initialized: false,
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for AiPlugin {
    fn plugin_name(&self) -> &str {
        "AiPlugin"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Ai
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        self.initialized = true;
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "analyze" => {
                let analysis_type: String = serde_json::from_value(
                    payload
                        .get("type")
                        .ok_or_else(|| {
                            MetaOrchestratorError::InvalidRequest("type required".to_string())
                        })?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                // Simplified analysis result
                Ok(serde_json::json!({
                    "analysis_type": analysis_type,
                    "status": "completed",
                    "confidence": 0.95,
                    "timestamp": Utc::now(),
                }))
            }
            "learn" => {
                let feedback: serde_json::Value = payload
                    .get("feedback")
                    .ok_or_else(|| {
                        MetaOrchestratorError::InvalidRequest("feedback required".to_string())
                    })?
                    .clone();

                // Cache learning
                let mut cache = self.analysis_cache.write().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                cache.insert("last_feedback".to_string(), feedback);

                Ok(serde_json::json!({
                    "status": "learning_recorded",
                    "cache_size": cache.len(),
                }))
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let cache = self.analysis_cache.read().map_err(|e| {
            MetaOrchestratorError::PluginExecutionFailed {
                plugin: self.plugin_name().to_string(),
                reason: format!("Lock error: {}", e),
            }
        })?;

        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "plugin_type": "ai",
            "cache_entries": cache.len(),
            "initialized": self.initialized,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.initialized && self.analysis_cache.read().is_ok())
    }

    fn description(&self) -> &str {
        "Unified AI orchestrator for content analysis, learning, and predictions"
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// TASK 5.4: BIOLOGICAL RECOVERY PLUGIN
// ────────────────────────────────────────────────────────────────────────────────

/// Plugin 5.4: Biological Recovery Orchestrator
pub struct BiologicalRecoveryPlugin {
    recovery_sessions: Arc<RwLock<HashMap<Uuid, RecoverySession>>>,
    /// Últimas métricas reales usadas por start_recovery (None hasta el primer run).
    last_metrics: Arc<RwLock<Option<crate::meta_orchestrator::recovery::SystemMetrics>>>,
    /// Última simulación de policy (would_trigger + conditions_met).
    last_simulation: Arc<RwLock<Option<serde_json::Value>>>,
    /// Última ejecución de policy (ExecutionResult serializado).
    last_execution: Arc<RwLock<Option<serde_json::Value>>>,
    /// De dónde salieron las últimas métricas ("payload" | "mitochondrial_health" | "battery_local" | ...).
    metrics_source: Arc<RwLock<String>>,
    initialized: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoverySession {
    pub session_id: Uuid,
    pub start_time: DateTime<Utc>,
    pub recovery_type: String,
    pub status: RecoveryStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum RecoveryStatus {
    Active,
    Paused,
    Completed,
    Failed,
}

impl Default for BiologicalRecoveryPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl BiologicalRecoveryPlugin {
    pub fn new() -> Self {
        Self {
            recovery_sessions: Arc::new(RwLock::new(HashMap::new())),
            last_metrics: Arc::new(RwLock::new(None)),
            last_simulation: Arc::new(RwLock::new(None)),
            last_execution: Arc::new(RwLock::new(None)),
            metrics_source: Arc::new(RwLock::new("none".to_string())),
            initialized: false,
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for BiologicalRecoveryPlugin {
    fn plugin_name(&self) -> &str {
        "BiologicalRecoveryPlugin"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::BiologicalRecovery
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        self.initialized = true;
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        fn lock_err<T>(e: std::sync::PoisonError<T>) -> MetaOrchestratorError {
            MetaOrchestratorError::PluginExecutionFailed {
                plugin: "BiologicalRecoveryPlugin".to_string(),
                reason: format!("Lock error: {}", e),
            }
        }
        match action {
            "start_recovery" => {
                use crate::meta_orchestrator::recovery as rec;

                // Policy: la del payload o la default auto-generada.
                let policy: rec::RecoveryPolicy = payload
                    .get("policy")
                    .and_then(|p| serde_json::from_value(p.clone()).ok())
                    .unwrap_or_else(rec::default_recovery_policy);

                // Métricas reales: payload.metrics > health mitocondrial > battery local.
                let mut metrics = match rec::metrics_from_payload(&payload) {
                    Some(mut m) => {
                        m.source = "payload".to_string();
                        m
                    }
                    None => rec::collect_system_metrics().await,
                };
                if payload.get("metrics").is_none() {
                    metrics.timestamp = Utc::now();
                }

                // Simulación + ejecución (dry_run default true: no hay
                // dispatcher de side-effects, solo queda registrado).
                let simulation = rec::RecoveryOrchestrator::simulate_policy(&policy, &metrics);
                let dry_run = payload
                    .get("dry_run")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let execution =
                    rec::RecoveryOrchestrator::execute_policy(&policy, Some(&metrics), dry_run)
                        .await;

                // Estado real: sesión + última simulación/ejecución/métricas.
                let session_id = Uuid::new_v4();
                let session = RecoverySession {
                    session_id,
                    start_time: Utc::now(),
                    recovery_type: "policy_execution".to_string(),
                    status: if execution.status == "completed" {
                        RecoveryStatus::Completed
                    } else {
                        RecoveryStatus::Failed
                    },
                };

                self.recovery_sessions
                    .write()
                    .map_err(lock_err)?
                    .insert(session_id, session);
                *self.last_metrics.write().map_err(lock_err)? = Some(metrics.clone());
                *self.last_simulation.write().map_err(lock_err)? =
                    Some(serde_json::to_value(&simulation).unwrap_or(serde_json::Value::Null));
                *self.last_execution.write().map_err(lock_err)? =
                    Some(serde_json::to_value(&execution).unwrap_or(serde_json::Value::Null));
                *self.metrics_source.write().map_err(lock_err)? = metrics.source.clone();

                Ok(serde_json::json!({
                    "session_id": session_id,
                    "status": "recovery_executed",
                    "policy_id": policy.id,
                    "policy_name": policy.name,
                    "would_trigger": simulation.would_trigger,
                    "conditions_met": simulation.conditions_met,
                    "actions_would_execute": simulation.actions_would_execute,
                    "execution": execution,
                    "metrics": metrics,
                    "metrics_source": metrics.source,
                    "dry_run": dry_run,
                }))
            }
            "simulate_policy" => {
                use crate::meta_orchestrator::recovery as rec;

                let policy: rec::RecoveryPolicy = payload
                    .get("policy")
                    .and_then(|p| serde_json::from_value(p.clone()).ok())
                    .ok_or_else(|| {
                        MetaOrchestratorError::InvalidRequest("Missing policy".to_string())
                    })?;
                let metrics = match rec::metrics_from_payload(&payload) {
                    Some(mut m) => {
                        m.source = "payload".to_string();
                        m
                    }
                    None => rec::collect_system_metrics().await,
                };

                let simulation = rec::RecoveryOrchestrator::simulate_policy(&policy, &metrics);
                Ok(serde_json::json!({
                    "simulation": simulation,
                    "metrics": metrics,
                    "metrics_source": metrics.source,
                }))
            }
            "check_recovery" => {
                let sessions = self.recovery_sessions.read().map_err(lock_err)?;
                let last_metrics = self.last_metrics.read().map_err(lock_err)?.clone();
                let last_simulation = self.last_simulation.read().map_err(lock_err)?.clone();
                let last_execution = self.last_execution.read().map_err(lock_err)?.clone();
                let metrics_source = self.metrics_source.read().map_err(lock_err)?.clone();

                let mut by_status: HashMap<String, usize> = HashMap::new();
                let session_list: Vec<serde_json::Value> = sessions
                    .values()
                    .map(|s| {
                        let status = format!("{:?}", s.status).to_lowercase();
                        *by_status.entry(status.clone()).or_insert(0) += 1;
                        serde_json::json!({
                            "session_id": s.session_id,
                            "start_time": s.start_time,
                            "recovery_type": s.recovery_type,
                            "status": status,
                        })
                    })
                    .collect();

                Ok(serde_json::json!({
                    "active_sessions": sessions.values()
                        .filter(|s| s.status == RecoveryStatus::Active)
                        .count(),
                    "total_sessions": sessions.len(),
                    "sessions_by_status": by_status,
                    "sessions": session_list,
                    "last_metrics": last_metrics,
                    "last_simulation": last_simulation,
                    "last_execution": last_execution,
                    "metrics_source": metrics_source,
                    "status": "monitoring",
                }))
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let sessions = self.recovery_sessions.read().map_err(|e| {
            MetaOrchestratorError::PluginExecutionFailed {
                plugin: self.plugin_name().to_string(),
                reason: format!("Lock error: {}", e),
            }
        })?;

        let metrics_source = self
            .metrics_source
            .read()
            .map(|s| s.clone())
            .unwrap_or_else(|_| "lock_error".to_string());

        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "plugin_type": "biological_recovery",
            "active_sessions": sessions
                .values()
                .filter(|s| s.status == RecoveryStatus::Active)
                .count(),
            "total_sessions": sessions.len(),
            "metrics_source": metrics_source,
            "has_last_execution": self.last_execution.read().map(|e| e.is_some()).unwrap_or(false),
            "initialized": self.initialized,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.initialized
            && self.recovery_sessions.read().is_ok()
            && self.last_metrics.read().is_ok())
    }

    fn description(&self) -> &str {
        "Auto-recovery system with biological-inspired healing patterns"
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// TASK 5.5: BLOCKCHAIN PLUGIN (includes DRP coordination)
// ────────────────────────────────────────────────────────────────────────────────

/// Plugin 5.5: Blockchain L1 Orchestrator (coordinates DRP)
pub struct BlockchainPlugin {
    transactions: Arc<RwLock<Vec<BlockchainTransaction>>>,
    initialized: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockchainTransaction {
    pub tx_hash: String,
    pub timestamp: DateTime<Utc>,
    pub tx_type: String,
    pub status: TransactionStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransactionStatus {
    Pending,
    Confirmed,
    Failed,
}

impl Default for BlockchainPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl BlockchainPlugin {
    pub fn new() -> Self {
        Self {
            transactions: Arc::new(RwLock::new(Vec::new())),
            initialized: false,
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for BlockchainPlugin {
    fn plugin_name(&self) -> &str {
        "BlockchainPlugin"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Blockchain
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        self.initialized = true;
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        _payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "submit_transaction" => {
                let tx = BlockchainTransaction {
                    tx_hash: format!("0x{:x}", uuid::Uuid::new_v4()),
                    timestamp: Utc::now(),
                    tx_type: "impact_proof".to_string(),
                    status: TransactionStatus::Pending,
                };

                let mut txs = self.transactions.write().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                txs.push(tx.clone());

                Ok(serde_json::json!({
                    "tx_hash": tx.tx_hash,
                    "status": "pending",
                }))
            }
            "get_chain_status" => {
                let txs = self.transactions.read().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                // Contadores reales por estado — antes devolvía solo el total.
                let pending = txs
                    .iter()
                    .filter(|t| matches!(t.status, TransactionStatus::Pending))
                    .count();
                let confirmed = txs
                    .iter()
                    .filter(|t| matches!(t.status, TransactionStatus::Confirmed))
                    .count();
                let failed = txs
                    .iter()
                    .filter(|t| matches!(t.status, TransactionStatus::Failed))
                    .count();

                Ok(serde_json::json!({
                    "total_transactions": txs.len(),
                    "pending": pending,
                    "confirmed": confirmed,
                    "failed": failed,
                    // Honestidad: esto es un ledger in-memory del orquestador,
                    // NO una cadena desplegada. byebut-chain-node existe como
                    // librería MVP sin red ni persistencia.
                    "backend": "in_memory_ledger",
                    "chain_deployed": false,
                    "status": "operational",
                }))
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let txs =
            self.transactions
                .read()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "plugin_type": "blockchain",
            "transaction_count": txs.len(),
            "backend": "in_memory_ledger",
            "chain_deployed": false,
            "initialized": self.initialized,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.initialized && self.transactions.read().is_ok())
    }

    fn description(&self) -> &str {
        "ByeBut Chain L1 blockchain orchestrator with integrated DRP coordination"
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// TASK 5.6: DRP PLUGIN (Disaster Recovery & Predictability)
// ────────────────────────────────────────────────────────────────────────────────

/// Plugin 5.6: DRP Orchestrator (Disaster Recovery & Predictability)
pub struct DRPPlugin {
    recovery_plans: Arc<RwLock<HashMap<String, RecoveryPlan>>>,
    initialized: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryPlan {
    pub plan_id: String,
    pub name: String,
    pub steps: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub status: DRPStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DRPStatus {
    Drafted,
    Active,
    Executed,
    Verified,
}

impl Default for DRPPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl DRPPlugin {
    pub fn new() -> Self {
        Self {
            recovery_plans: Arc::new(RwLock::new(HashMap::new())),
            initialized: false,
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for DRPPlugin {
    fn plugin_name(&self) -> &str {
        "DRPPlugin"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Drp
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        self.initialized = true;
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "create_recovery_plan" => {
                let plan_name: String = serde_json::from_value(
                    payload
                        .get("name")
                        .ok_or_else(|| {
                            MetaOrchestratorError::InvalidRequest("name required".to_string())
                        })?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let plan_id = uuid::Uuid::new_v4().to_string();
                let plan = RecoveryPlan {
                    plan_id: plan_id.clone(),
                    name: plan_name,
                    steps: vec!["backup".to_string(), "verify".to_string()],
                    created_at: Utc::now(),
                    status: DRPStatus::Drafted,
                };

                let mut plans = self.recovery_plans.write().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                plans.insert(plan_id.clone(), plan);

                Ok(serde_json::json!({
                    "plan_id": plan_id,
                    "status": "created",
                }))
            }
            "execute_recovery" => {
                let plans = self.recovery_plans.read().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                Ok(serde_json::json!({
                    "plans_available": plans.len(),
                    "status": "ready",
                }))
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let plans = self.recovery_plans.read().map_err(|e| {
            MetaOrchestratorError::PluginExecutionFailed {
                plugin: self.plugin_name().to_string(),
                reason: format!("Lock error: {}", e),
            }
        })?;

        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "plugin_type": "drp",
            "recovery_plans": plans.len(),
            "initialized": self.initialized,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.initialized && self.recovery_plans.read().is_ok())
    }

    fn description(&self) -> &str {
        "Disaster Recovery & Predictability orchestrator for system resilience"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_flow_state_valid_transitions() {
        assert!(FlowState::LandingVisitor.is_valid_transition_to(&FlowState::SignupInitiated));
        assert!(!FlowState::LandingVisitor.is_valid_transition_to(&FlowState::DashboardActive));
    }

    #[test]
    fn test_recovery_status_variants() {
        let active = RecoveryStatus::Active;
        assert_eq!(active, RecoveryStatus::Active);
    }
}
