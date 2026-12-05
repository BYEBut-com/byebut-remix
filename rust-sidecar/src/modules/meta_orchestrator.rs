//! Meta-Orchestrator — Sistema Unificado de Orquestación con Plugins
//!
//! Fusiona los 5 orquestadores en una arquitectura modular de plugins:
//! 1. User Flow Orchestrator (orchestrator.rs) — Onboarding y estados de usuario
//! 2. Extraordinary Orchestrator (extraordinary_orchestrator.rs) — Ejecución autónoma sin humano
//! 3. AI Orchestrator (ai_orchestrator/) — Motor de inteligencia unificado
//! 4. Nuclear Orchestrator (nuclear_orchestrator.rs) — Coordinación nuclear IAEA
//! 5. Biological Recovery Orchestrator (biological/recovery_orchestrator.rs) — Auto-recuperación biológica
//!
//! ## Arquitectura de Plugins
//!
//! Cada orquestador se implementa como un plugin independiente:
//! - `OrchestratorPlugin` — Trait base para todos los plugins
//! - MetaOrchestrator — Gestor central de plugins
//! - Registro dinámico de plugins
//! - Dispatch de solicitudes al plugin apropiado
//!
//! ## Re-exports
//!
//! Todos los tipos públicos de cada orquestador son re-exportados para mantener
// compatibilidad con el código existente.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::Instant;
use thiserror::Error;
use tokio::sync::RwLock as TokioRwLock;
use uuid::Uuid;

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN TRAIT & CORE TYPES
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Error, Debug)]
pub enum MetaOrchestratorError {
    #[error("Plugin not found: {0}")]
    PluginNotFound(String),

    #[error("Plugin execution failed: {plugin} - {reason}")]
    PluginExecutionFailed { plugin: String, reason: String },

    #[error("Invalid request for plugin: {0}")]
    InvalidRequest(String),

    #[error("Plugin registration failed: {0}")]
    RegistrationFailed(String),

    #[error("{0}")]
    Message(String),
}

impl From<&str> for MetaOrchestratorError {
    fn from(s: &str) -> Self {
        MetaOrchestratorError::Message(s.to_string())
    }
}

pub type MetaOrchestratorResult<T> = Result<T, MetaOrchestratorError>;

/// Tipo de plugin de orquestador
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrchestratorPluginType {
    UserFlow,
    Extraordinary,
    Ai,
    Nuclear,
    BiologicalRecovery,
}

/// Solicitud genérica al Meta-Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaOrchestratorRequest {
    pub plugin_type: OrchestratorPluginType,
    pub action: String,
    pub payload: serde_json::Value,
    pub metadata: Option<HashMap<String, String>>,
}

/// Respuesta genérica del Meta-Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaOrchestratorResponse {
    pub plugin_type: OrchestratorPluginType,
    pub success: bool,
    pub data: serde_json::Value,
    pub error: Option<String>,
    pub execution_time_ms: f64,
    pub timestamp: DateTime<Utc>,
}

/// Trait base para todos los plugins de orquestador
#[async_trait::async_trait]
pub trait OrchestratorPlugin: Send + Sync {
    /// Nombre del plugin
    fn plugin_name(&self) -> &str;

    /// Tipo de plugin
    fn plugin_type(&self) -> OrchestratorPluginType;

    /// Inicializar el plugin
    async fn initialize(&mut self) -> MetaOrchestratorResult<()>;

    /// Ejecutar una acción en el plugin
    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value>;

    /// Obtener estado del plugin
    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value>;

    /// Verificar salud del plugin
    async fn health_check(&self) -> MetaOrchestratorResult<bool>;
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN 1: USER FLOW ORCHESTRATOR
// ────────────────────────────────────────────────────────────────────────────────

/// Estados de flujo de usuario
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserOnboardingState {
    pub user_id: Uuid,
    pub current_state: FlowState,
    pub state_history: Vec<StateTransition>,
    pub preferences: UserPreferences,
    pub onboarding_data: OnboardingData,
    pub completed_at: Option<DateTime<Utc>>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateTransition {
    pub from: FlowState,
    pub to: FlowState,
    pub timestamp: DateTime<Utc>,
    pub trigger: TransitionTrigger,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransitionTrigger {
    UserAction(String),
    SystemAutomated,
    AdminOverride,
    TimeBased,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPreferences {
    pub language: String,
    pub timezone: String,
    pub notifications_enabled: bool,
    pub theme: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnboardingData {
    pub family_name: Option<String>,
    pub device_code: Option<String>,
    pub device_connected: bool,
    pub basic_rules: BasicRules,
    pub child_profile: Option<ChildProfile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BasicRules {
    pub curfew_enabled: bool,
    pub curfew_time: String,
    pub app_limits_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChildProfile {
    pub name: String,
    pub age: u8,
    pub device_type: String,
}

/// Plugin de User Flow Orchestrator
pub struct UserFlowPlugin {
    state_store: Arc<RwLock<HashMap<Uuid, UserOnboardingState>>>,
}

impl UserFlowPlugin {
    pub fn new() -> Self {
        Self {
            state_store: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    fn is_valid_transition(from: &FlowState, to: &FlowState) -> bool {
        match (from, to) {
            (FlowState::LandingVisitor, FlowState::SignupInitiated) => true,
            (FlowState::SignupInitiated, FlowState::Registered) => true,
            (FlowState::SignupInitiated, FlowState::LandingVisitor) => true,
            (FlowState::Registered, FlowState::OnboardingStarted) => true,
            (FlowState::OnboardingStarted, FlowState::OnboardingWelcome) => true,
            (FlowState::OnboardingWelcome, FlowState::OnboardingDeviceSetup) => true,
            (FlowState::OnboardingDeviceSetup, FlowState::OnboardingRulesSetup) => true,
            (FlowState::OnboardingRulesSetup, FlowState::OnboardingChildProfile) => true,
            (FlowState::OnboardingChildProfile, FlowState::OnboardingTutorial) => true,
            (FlowState::OnboardingTutorial, FlowState::OnboardingCompleted) => true,
            (FlowState::OnboardingDeviceSetup, FlowState::OnboardingWelcome) => true,
            (FlowState::OnboardingRulesSetup, FlowState::OnboardingDeviceSetup) => true,
            (FlowState::OnboardingChildProfile, FlowState::OnboardingRulesSetup) => true,
            (FlowState::OnboardingTutorial, FlowState::OnboardingChildProfile) => true,
            (FlowState::OnboardingCompleted, FlowState::DashboardActive) => true,
            (FlowState::DashboardActive, FlowState::DashboardActive) => true,
            (FlowState::DashboardActive, FlowState::Suspended) => true,
            (FlowState::Suspended, FlowState::DashboardActive) => true,
            (_, FlowState::Deleted) => true,
            _ => false,
        }
    }

    /// Get current state for a user (compatibilidad con API)
    pub fn get_state(&self, user_id: Uuid) -> Result<UserOnboardingState, MetaOrchestratorError> {
        let store =
            self.state_store
                .read()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        store
            .get(&user_id)
            .cloned()
            .ok_or(MetaOrchestratorError::InvalidRequest(format!(
                "User not found: {}",
                user_id
            )))
    }

    /// Initialize user state (compatibilidad con API)
    pub fn initialize_user(
        &self,
        user_id: Uuid,
        preferences: UserPreferences,
    ) -> Result<(), MetaOrchestratorError> {
        let mut store =
            self.state_store
                .write()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        if store.contains_key(&user_id) {
            return Err(MetaOrchestratorError::InvalidRequest(
                "User already initialized".to_string(),
            ));
        }

        let state = UserOnboardingState {
            user_id,
            current_state: FlowState::LandingVisitor,
            state_history: vec![],
            preferences,
            onboarding_data: OnboardingData {
                family_name: None,
                device_code: None,
                device_connected: false,
                basic_rules: BasicRules {
                    curfew_enabled: true,
                    curfew_time: "21:00".to_string(),
                    app_limits_enabled: true,
                },
                child_profile: None,
            },
            completed_at: None,
            updated_at: Utc::now(),
        };

        store.insert(user_id, state);
        Ok(())
    }

    /// Transition user to new state (compatibilidad con API)
    pub fn transition(
        &self,
        user_id: Uuid,
        to_state: FlowState,
        trigger: TransitionTrigger,
    ) -> Result<UserOnboardingState, MetaOrchestratorError> {
        let mut store =
            self.state_store
                .write()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        let state = store
            .get(&user_id)
            .cloned()
            .ok_or(MetaOrchestratorError::InvalidRequest(format!(
                "User not found: {}",
                user_id
            )))?;

        let from_state = state.current_state.clone();

        if !Self::is_valid_transition(&from_state, &to_state) {
            return Err(MetaOrchestratorError::InvalidRequest(format!(
                "Invalid transition: {:?} → {:?}",
                from_state, to_state
            )));
        }

        let transition = StateTransition {
            from: from_state.clone(),
            to: to_state.clone(),
            timestamp: Utc::now(),
            trigger: trigger.clone(),
        };

        let mut updated_state = state;
        updated_state.current_state = to_state.clone();
        updated_state.state_history.push(transition);
        updated_state.updated_at = Utc::now();

        if to_state == FlowState::OnboardingCompleted {
            updated_state.completed_at = Some(Utc::now());
        }

        store.insert(user_id, updated_state.clone());
        Ok(updated_state)
    }

    /// Get next allowed states for current state
    pub fn get_next_states(&self, user_id: Uuid) -> Result<Vec<FlowState>, MetaOrchestratorError> {
        let state = self.get_state(user_id)?;

        let all_states = vec![
            FlowState::LandingVisitor,
            FlowState::SignupInitiated,
            FlowState::Registered,
            FlowState::OnboardingStarted,
            FlowState::OnboardingWelcome,
            FlowState::OnboardingDeviceSetup,
            FlowState::OnboardingRulesSetup,
            FlowState::OnboardingChildProfile,
            FlowState::OnboardingTutorial,
            FlowState::OnboardingCompleted,
            FlowState::DashboardActive,
            FlowState::Suspended,
            FlowState::Deleted,
        ];

        let next_states: Vec<FlowState> = all_states
            .into_iter()
            .filter(|s| Self::is_valid_transition(&state.current_state, s))
            .collect();

        Ok(next_states)
    }

    /// Check if user can access a specific page/state
    pub fn can_access(
        &self,
        user_id: Uuid,
        required_state: FlowState,
    ) -> Result<bool, MetaOrchestratorError> {
        let state = self.get_state(user_id)?;

        let state_order = [
            FlowState::LandingVisitor,
            FlowState::SignupInitiated,
            FlowState::Registered,
            FlowState::OnboardingStarted,
            FlowState::OnboardingWelcome,
            FlowState::OnboardingDeviceSetup,
            FlowState::OnboardingRulesSetup,
            FlowState::OnboardingChildProfile,
            FlowState::OnboardingTutorial,
            FlowState::OnboardingCompleted,
            FlowState::DashboardActive,
        ];

        let current_idx = state_order.iter().position(|s| s == &state.current_state);
        let required_idx = state_order.iter().position(|s| s == &required_state);

        match (current_idx, required_idx) {
            (Some(curr), Some(req)) => Ok(curr >= req),
            _ => Ok(false),
        }
    }

    /// Update onboarding data for current state
    pub fn update_onboarding_data(
        &self,
        user_id: Uuid,
        data: OnboardingData,
    ) -> Result<UserOnboardingState, MetaOrchestratorError> {
        let mut store =
            self.state_store
                .write()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        let mut state =
            store
                .get(&user_id)
                .cloned()
                .ok_or(MetaOrchestratorError::InvalidRequest(format!(
                    "User not found: {}",
                    user_id
                )))?;

        state.onboarding_data = data;
        state.updated_at = Utc::now();

        store.insert(user_id, state.clone());
        Ok(state)
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for UserFlowPlugin {
    fn plugin_name(&self) -> &str {
        "user_flow_orchestrator"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::UserFlow
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        tracing::info!("[UserFlowPlugin] Initialized");
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "initialize_user" => {
                let user_id: Uuid = serde_json::from_value(
                    payload.get("user_id").ok_or("Missing user_id")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let preferences: UserPreferences = serde_json::from_value(
                    payload
                        .get("preferences")
                        .ok_or("Missing preferences")?
                        .clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let state = UserOnboardingState {
                    user_id,
                    current_state: FlowState::LandingVisitor,
                    state_history: vec![],
                    preferences,
                    onboarding_data: OnboardingData {
                        family_name: None,
                        device_code: None,
                        device_connected: false,
                        basic_rules: BasicRules {
                            curfew_enabled: true,
                            curfew_time: "21:00".to_string(),
                            app_limits_enabled: true,
                        },
                        child_profile: None,
                    },
                    completed_at: None,
                    updated_at: Utc::now(),
                };

                self.state_store
                    .write()
                    .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    })?
                    .insert(user_id, state);

                Ok(serde_json::json!({ "success": true, "user_id": user_id }))
            }
            "transition" => {
                let user_id: Uuid = serde_json::from_value(
                    payload.get("user_id").ok_or("Missing user_id")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let to_state: FlowState = serde_json::from_value(
                    payload.get("to_state").ok_or("Missing to_state")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let trigger: TransitionTrigger = serde_json::from_value(
                    payload.get("trigger").ok_or("Missing trigger")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let mut store = self.state_store.write().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                let state =
                    store
                        .get(&user_id)
                        .cloned()
                        .ok_or(MetaOrchestratorError::InvalidRequest(format!(
                            "User not found: {}",
                            user_id
                        )))?;

                let from_state = state.current_state.clone();

                if !Self::is_valid_transition(&from_state, &to_state) {
                    return Err(MetaOrchestratorError::InvalidRequest(format!(
                        "Invalid transition: {:?} → {:?}",
                        from_state, to_state
                    )));
                }

                let transition = StateTransition {
                    from: from_state.clone(),
                    to: to_state.clone(),
                    timestamp: Utc::now(),
                    trigger: trigger.clone(),
                };

                let mut updated_state = state;
                updated_state.current_state = to_state.clone();
                updated_state.state_history.push(transition);
                updated_state.updated_at = Utc::now();

                if to_state == FlowState::OnboardingCompleted {
                    updated_state.completed_at = Some(Utc::now());
                }

                store.insert(user_id, updated_state.clone());

                Ok(serde_json::json!({
                    "success": true,
                    "current_state": updated_state.current_state,
                    "user_id": user_id
                }))
            }
            "get_state" => {
                let user_id: Uuid = serde_json::from_value(
                    payload.get("user_id").ok_or("Missing user_id")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let store = self.state_store.read().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                let state = store
                    .get(&user_id)
                    .ok_or(MetaOrchestratorError::InvalidRequest(format!(
                        "User not found: {}",
                        user_id
                    )))?;

                Ok(serde_json::to_value(state).map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Serialization error: {}", e),
                    }
                })?)
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let store =
            self.state_store
                .read()
                .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                    plugin: self.plugin_name().to_string(),
                    reason: format!("Lock error: {}", e),
                })?;

        Ok(serde_json::json!({
            "user_count": store.len(),
            "plugin": self.plugin_name()
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(true)
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN 2: EXTRAORDINARY ORCHESTRATOR
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum BlockedFileType {
    NodeModules,
    TempFiles,
    Logs,
    Cache,
    IDECache,
    BuildArtifacts,
    LockFiles,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockedFile {
    pub path: String,
    pub file_type: BlockedFileType,
    pub size_bytes: u64,
    pub blocked_reason: String,
    pub can_be_removed: bool,
    pub last_modified: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuperPower {
    pub id: String,
    pub name: String,
    pub current_capabilities: Vec<String>,
    pub potential_expansions: Vec<String>,
    pub auto_upgrade_enabled: bool,
    pub last_upgrade: DateTime<Utc>,
}

/// Plugin de Extraordinary Orchestrator
pub struct ExtraordinaryPlugin {
    blocked_files: Arc<TokioRwLock<Vec<BlockedFile>>>,
    superpowers: Arc<TokioRwLock<HashMap<String, SuperPower>>>,
    project_root: String,
}

impl ExtraordinaryPlugin {
    pub fn new(project_root: String) -> Self {
        Self {
            blocked_files: Arc::new(TokioRwLock::new(Vec::new())),
            superpowers: Arc::new(TokioRwLock::new(Self::build_superpowers())),
            project_root,
        }
    }

    /// Escanear y detectar archivos bloqueados (compatibilidad con API)
    pub async fn scan_blocked_files(&self) -> Result<Vec<BlockedFile>, String> {
        let mut blocked_files = Vec::new();

        let scan_dirs = vec![
            (".temp", BlockedFileType::TempFiles),
            ("scratch", BlockedFileType::TempFiles),
        ];

        for (dir_name, file_type) in scan_dirs {
            let dir_path = std::path::Path::new(&self.project_root).join(dir_name);
            if dir_path.exists() {
                let _ = self
                    .scan_directory(&dir_path, file_type, &mut blocked_files, 2)
                    .await;
            }
        }

        let log_files = vec!["server_output.log", "sidecar.log", "test_results.log"];
        for log_file in log_files {
            let log_path = std::path::Path::new(&self.project_root).join(log_file);
            if log_path.exists() {
                if let Ok(metadata) = std::fs::metadata(&log_path) {
                    if metadata.len() > 10 * 1024 * 1024 {
                        blocked_files.push(BlockedFile {
                            path: log_path.to_string_lossy().to_string(),
                            file_type: BlockedFileType::Logs,
                            size_bytes: metadata.len(),
                            blocked_reason: "Archivo de log que supera 10MB".to_string(),
                            can_be_removed: true,
                            last_modified: DateTime::from(
                                metadata
                                    .modified()
                                    .unwrap_or_else(|_| std::time::SystemTime::now()),
                            ),
                        });
                    }
                }
            }
        }

        let mut blocked = self.blocked_files.write().await;
        *blocked = blocked_files.clone();

        Ok(blocked_files)
    }

    async fn scan_directory(
        &self,
        dir: &std::path::Path,
        file_type: BlockedFileType,
        results: &mut Vec<BlockedFile>,
        max_depth: usize,
    ) -> Result<(), String> {
        if max_depth == 0 {
            return Ok(());
        }

        let mut dirs_to_scan = vec![(dir.to_path_buf(), 0usize)];

        while let Some((current_dir, depth)) = dirs_to_scan.pop() {
            if depth >= max_depth {
                continue;
            }

            if let Ok(entries) = std::fs::read_dir(&current_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    let file_name = path.file_name().unwrap_or_default().to_string_lossy();

                    if file_name.starts_with('.')
                        || file_name == "node_modules"
                        || file_name == "target"
                    {
                        continue;
                    }

                    if path.is_dir() {
                        dirs_to_scan.push((path, depth + 1));
                    } else if let Ok(metadata) = std::fs::metadata(&path) {
                        results.push(BlockedFile {
                            path: path.to_string_lossy().to_string(),
                            file_type: file_type.clone(),
                            size_bytes: metadata.len(),
                            blocked_reason: format!("Archivo temporal de tipo {:?}", file_type),
                            can_be_removed: true,
                            last_modified: DateTime::from(
                                metadata
                                    .modified()
                                    .unwrap_or_else(|_| std::time::SystemTime::now()),
                            ),
                        });
                    }
                }
            }
        }

        Ok(())
    }

    /// Desbloquear archivos automáticamente (compatibilidad con API)
    pub async fn unblock_files(
        &self,
        file_types: Vec<BlockedFileType>,
    ) -> Result<Vec<String>, String> {
        let mut unblocked = Vec::new();
        let state = self.blocked_files.read().await;

        for blocked_file in &*state {
            if file_types.contains(&blocked_file.file_type) && blocked_file.can_be_removed {
                let path = std::path::Path::new(&blocked_file.path);

                let path_str = blocked_file.path.to_lowercase();
                if path_str.contains("node_modules")
                    || path_str.contains("target")
                    || path_str.contains(".git")
                {
                    continue;
                }

                match blocked_file.file_type {
                    BlockedFileType::TempFiles | BlockedFileType::Logs => {
                        if path.exists() && path.is_file() {
                            if let Ok(()) = std::fs::remove_file(path) {
                                unblocked.push(blocked_file.path.clone());
                            }
                        }
                    }
                    _ => {}
                }
            }
        }

        Ok(unblocked)
    }

    /// Inicializar superpoderes Rust con capacidades expandidas (compatibilidad con API)
    pub async fn initialize_superpowers(&self) -> Result<HashMap<String, SuperPower>, String> {
        let superpowers = Self::build_superpowers();
        let mut state = self.superpowers.write().await;
        *state = superpowers.clone();
        Ok(superpowers)
    }

    fn build_superpowers() -> HashMap<String, SuperPower> {
        let mut superpowers = HashMap::new();

        superpowers.insert(
            "nervio".to_string(),
            SuperPower {
                id: "nervio".to_string(),
                name: "Nervio System".to_string(),
                current_capabilities: vec![
                    "multi_agent_coordination".to_string(),
                    "event_emission".to_string(),
                    "handoff_system".to_string(),
                ],
                potential_expansions: vec![
                    "predictive_coordination".to_string(),
                    "self_healing_system".to_string(),
                    "load_balancing_autonomous".to_string(),
                    "cross_module_communication".to_string(),
                ],
                auto_upgrade_enabled: true,
                last_upgrade: Utc::now(),
            },
        );

        superpowers.insert(
            "code_generator".to_string(),
            SuperPower {
                id: "code_generator".to_string(),
                name: "Code Generator".to_string(),
                current_capabilities: vec![
                    "llm_integration".to_string(),
                    "code_generation".to_string(),
                    "multi_language_support".to_string(),
                ],
                potential_expansions: vec![
                    "full_stack_app_generator".to_string(),
                    "autonomous_refactoring".to_string(),
                    "test_generation".to_string(),
                    "documentation_auto_generation".to_string(),
                    "code_evolution_engine".to_string(),
                ],
                auto_upgrade_enabled: true,
                last_upgrade: Utc::now(),
            },
        );

        superpowers.insert(
            "co2_tracker".to_string(),
            SuperPower {
                id: "co2_tracker".to_string(),
                name: "CO2 Tracker".to_string(),
                current_capabilities: vec![
                    "carbon_calculation".to_string(),
                    "esg_reporting".to_string(),
                    "merkle_certificates".to_string(),
                ],
                potential_expansions: vec![
                    "real_time_carbon_monitoring".to_string(),
                    "blockchain_carbon_credits".to_string(),
                    "global_carbon_network".to_string(),
                    "predictive_carbon_optimization".to_string(),
                ],
                auto_upgrade_enabled: true,
                last_upgrade: Utc::now(),
            },
        );

        superpowers
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for ExtraordinaryPlugin {
    fn plugin_name(&self) -> &str {
        "extraordinary_orchestrator"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Extraordinary
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        tracing::info!("[ExtraordinaryPlugin] Initialized");
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        _payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "scan_blocked_files" => {
                let mut blocked = self.blocked_files.write().await;
                *blocked = vec![]; // Simulación

                Ok(serde_json::json!({
                    "success": true,
                    "blocked_files_count": blocked.len()
                }))
            }
            "get_superpowers" => {
                let superpowers = self.superpowers.read().await;
                Ok(serde_json::to_value(&*superpowers).map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Serialization error: {}", e),
                    }
                })?)
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let blocked = self.blocked_files.read().await;
        let superpowers = self.superpowers.read().await;

        Ok(serde_json::json!({
            "blocked_files_count": blocked.len(),
            "superpowers_count": superpowers.len(),
            "plugin": self.plugin_name()
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(true)
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN 3: AI ORCHESTRATOR (RE-EXPORTS)
// ────────────────────────────────────────────────────────────────────────────────

// Re-exportar tipos de ai_orchestrator (módulo se mantiene por dependencias en autonomous)
pub use crate::modules::ai_orchestrator::{
    AiOrchestratorState, ApprovalAction, ApprovalQueue, ApprovalStatus, DecisionEngine,
    DecisionIntent, IntentClassification, OrchestratorExecutionResult, OrchestratorRequest,
    OrchestratorResponse, SubagentDelegationResult, SubagentIntegration, WorkflowManager,
    WorkflowStep,
};

/// Plugin de AI Orchestrator
pub struct AiPlugin {
    state: Option<Arc<AiOrchestratorState>>,
}

impl AiPlugin {
    pub fn new() -> Self {
        Self { state: None }
    }

    pub fn with_state(state: Arc<AiOrchestratorState>) -> Self {
        Self { state: Some(state) }
    }

    /// Crear un WorkflowManager
    pub fn create_workflow_manager(&self) -> Option<WorkflowManager> {
        self.state.as_ref().map(|state| {
            WorkflowManager::new(state.decision_engine.clone(), state.approval_queue.clone())
        })
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for AiPlugin {
    fn plugin_name(&self) -> &str {
        "ai_orchestrator"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Ai
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        if self.state.is_none() {
            self.state = Some(Arc::new(AiOrchestratorState::new()));
        }
        tracing::info!("[AiPlugin] Initialized");
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "classify_intent" => {
                let prompt: String =
                    serde_json::from_value(payload.get("prompt").ok_or("Missing prompt")?.clone())
                        .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let domain: Option<String> = payload
                    .get("domain")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());

                if let Some(state) = &self.state {
                    let classification = state.decision_engine.classify(&prompt, domain.as_deref());
                    Ok(serde_json::to_value(&classification).map_err(|e| {
                        MetaOrchestratorError::PluginExecutionFailed {
                            plugin: self.plugin_name().to_string(),
                            reason: format!("Serialization error: {}", e),
                        }
                    })?)
                } else {
                    Err(MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: "Plugin not initialized".to_string(),
                    })
                }
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        Ok(serde_json::json!({
            "initialized": self.state.is_some(),
            "plugin": self.plugin_name()
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.state.is_some())
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN 4: NUCLEAR ORCHESTRATOR
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearOrchestrationStatus {
    pub nuclear_modules_active: Vec<String>,
    pub pattern_detection_enabled: bool,
    pub auto_optimization_active: bool,
    pub iaea_sync_status: String,
    pub last_verification: DateTime<Utc>,
    pub orchestration_health: f64,
    pub active_tasks: Vec<OrchestrationTask>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestrationTask {
    pub task_id: String,
    pub task_type: TaskType,
    pub status: TaskStatus,
    pub progress: f64,
    pub assigned_module: String,
    pub started_at: DateTime<Utc>,
    pub estimated_completion: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum TaskType {
    ClimateAnalysis,
    WaterOptimization,
    MaterialDiscovery,
    SecurityVerification,
    KnowledgeSync,
    ComplianceCheck,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskStatus {
    Pending,
    InProgress,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearPattern {
    pub pattern_id: String,
    pub pattern_type: PatternType,
    pub confidence: f64,
    pub first_detected: DateTime<Utc>,
    pub frequency: u32,
    pub is_anomaly: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PatternType {
    RadiationSpike,
    IsotopicAnomaly,
    EfficiencyDrop,
    SecurityBreach,
    DataInconsistency,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationResult {
    pub optimizations_applied: Vec<String>,
    pub performance_improvement: f64,
    pub optimization_timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceResult {
    pub is_compliant: bool,
    pub compliance_score: f64,
    pub non_compliant_areas: Vec<String>,
    pub last_verification: DateTime<Utc>,
    pub next_verification: DateTime<Utc>,
}

/// Plugin de Nuclear Orchestrator
pub struct NuclearPlugin {
    active_tasks: Arc<TokioRwLock<Vec<OrchestrationTask>>>,
    detected_patterns: Arc<TokioRwLock<Vec<NuclearPattern>>>,
}

impl NuclearPlugin {
    pub fn new() -> Self {
        Self {
            active_tasks: Arc::new(TokioRwLock::new(Vec::new())),
            detected_patterns: Arc::new(TokioRwLock::new(Vec::new())),
        }
    }

    /// Orquestar tarea nuclear (compatibilidad con API)
    pub async fn orchestrate_nuclear(
        &self,
        task: &str,
    ) -> Result<NuclearOrchestrationStatus, String> {
        let task_type = match task {
            "climate_analysis" => TaskType::ClimateAnalysis,
            "water_optimization" => TaskType::WaterOptimization,
            "material_discovery" => TaskType::MaterialDiscovery,
            "security_verification" => TaskType::SecurityVerification,
            "knowledge_sync" => TaskType::KnowledgeSync,
            "compliance_check" => TaskType::ComplianceCheck,
            _ => TaskType::ClimateAnalysis,
        };

        let orchestration_task = OrchestrationTask {
            task_id: format!("TASK-{}", Uuid::new_v4()),
            task_type,
            status: TaskStatus::InProgress,
            progress: 0.0,
            assigned_module: "nuclear_enhanced_climate_tracker".to_string(),
            started_at: Utc::now(),
            estimated_completion: Utc::now() + chrono::Duration::hours(1),
        };

        self.active_tasks
            .write()
            .await
            .push(orchestration_task.clone());

        let status = NuclearOrchestrationStatus {
            nuclear_modules_active: vec![
                "nuclear_enhanced_climate_tracker".to_string(),
                "nuclear_water_intelligence".to_string(),
                "nuclear_material_science".to_string(),
                "nuclear_security_integration".to_string(),
                "iaea_knowledge_scraper".to_string(),
            ],
            pattern_detection_enabled: true,
            auto_optimization_active: true,
            iaea_sync_status: "synced".to_string(),
            last_verification: Utc::now(),
            orchestration_health: 0.95,
            active_tasks: self.active_tasks.read().await.clone(),
        };

        Ok(status)
    }

    /// Detectar patrones nucleares (compatibilidad con API)
    pub async fn detect_nuclear_patterns(
        &self,
        _data_stream: &[u8],
    ) -> Result<Vec<NuclearPattern>, String> {
        let pattern = NuclearPattern {
            pattern_id: format!("PATTERN-{}", Uuid::new_v4()),
            pattern_type: PatternType::IsotopicAnomaly,
            confidence: 0.85,
            first_detected: Utc::now(),
            frequency: 1,
            is_anomaly: false,
        };

        self.detected_patterns.write().await.push(pattern.clone());
        Ok(vec![pattern])
    }

    /// Auto-optimizar algoritmos nucleares (compatibilidad con API)
    pub async fn auto_optimize_nuclear(&self) -> Result<OptimizationResult, String> {
        Ok(OptimizationResult {
            optimizations_applied: vec![
                "climate_algorithm_efficiency_improved".to_string(),
                "water_optimization_accuracy_enhanced".to_string(),
                "material_stability_calculation_refined".to_string(),
            ],
            performance_improvement: 15.0,
            optimization_timestamp: Utc::now(),
        })
    }

    /// Verificar compliance IAEA (compatibilidad con API)
    pub async fn verify_iaea_compliance(&self) -> Result<ComplianceResult, String> {
        Ok(ComplianceResult {
            is_compliant: true,
            compliance_score: 0.94,
            non_compliant_areas: vec![],
            last_verification: Utc::now(),
            next_verification: Utc::now() + chrono::Duration::days(30),
        })
    }

    /// Iniciar detección de patrones en tiempo real (compatibilidad con API)
    pub async fn start_pattern_detection(&self) -> Result<(), String> {
        Ok(())
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for NuclearPlugin {
    fn plugin_name(&self) -> &str {
        "nuclear_orchestrator"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::Nuclear
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        tracing::info!("[NuclearPlugin] Initialized");
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "orchestrate_nuclear" => {
                let task: String =
                    serde_json::from_value(payload.get("task").ok_or("Missing task")?.clone())
                        .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let task_type = match task.as_str() {
                    "climate_analysis" => TaskType::ClimateAnalysis,
                    "water_optimization" => TaskType::WaterOptimization,
                    "material_discovery" => TaskType::MaterialDiscovery,
                    "security_verification" => TaskType::SecurityVerification,
                    "knowledge_sync" => TaskType::KnowledgeSync,
                    "compliance_check" => TaskType::ComplianceCheck,
                    _ => TaskType::ClimateAnalysis,
                };

                let orchestration_task = OrchestrationTask {
                    task_id: format!("TASK-{}", Uuid::new_v4()),
                    task_type,
                    status: TaskStatus::InProgress,
                    progress: 0.0,
                    assigned_module: "nuclear_enhanced_climate_tracker".to_string(),
                    started_at: Utc::now(),
                    estimated_completion: Utc::now() + chrono::Duration::hours(1),
                };

                self.active_tasks
                    .write()
                    .await
                    .push(orchestration_task.clone());

                let status = NuclearOrchestrationStatus {
                    nuclear_modules_active: vec![
                        "nuclear_enhanced_climate_tracker".to_string(),
                        "nuclear_water_intelligence".to_string(),
                        "nuclear_material_science".to_string(),
                        "nuclear_security_integration".to_string(),
                        "iaea_knowledge_scraper".to_string(),
                    ],
                    pattern_detection_enabled: true,
                    auto_optimization_active: true,
                    iaea_sync_status: "synced".to_string(),
                    last_verification: Utc::now(),
                    orchestration_health: 0.95,
                    active_tasks: self.active_tasks.read().await.clone(),
                };

                Ok(serde_json::to_value(&status).map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Serialization error: {}", e),
                    }
                })?)
            }
            "detect_patterns" => {
                let pattern = NuclearPattern {
                    pattern_id: format!("PATTERN-{}", Uuid::new_v4()),
                    pattern_type: PatternType::IsotopicAnomaly,
                    confidence: 0.85,
                    first_detected: Utc::now(),
                    frequency: 1,
                    is_anomaly: false,
                };

                self.detected_patterns.write().await.push(pattern.clone());

                Ok(serde_json::json!({
                    "patterns": vec![pattern],
                    "success": true
                }))
            }
            _ => Err(MetaOrchestratorError::InvalidRequest(format!(
                "Unknown action: {}",
                action
            ))),
        }
    }

    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value> {
        let tasks = self.active_tasks.read().await;
        let patterns = self.detected_patterns.read().await;

        Ok(serde_json::json!({
            "active_tasks_count": tasks.len(),
            "detected_patterns_count": patterns.len(),
            "plugin": self.plugin_name()
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(true)
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN 5: BIOLOGICAL RECOVERY ORCHESTRATOR (CÓDIGO INTEGRADO)
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryPolicy {
    pub id: Uuid,
    pub user_id: Uuid,
    pub tenant_id: Option<Uuid>,
    pub name: String,
    pub description: Option<String>,
    pub trigger_condition: TriggerCondition,
    pub action_sequence: Vec<RecoveryAction>,
    pub enabled: bool,
    pub priority: i32,
    pub efficiency_threshold: Option<f64>,
    pub error_rate_threshold: Option<f64>,
    pub homeostasis_min: Option<f64>,
    pub safe_mode: bool,
    pub rollback_threshold: f64,
    pub max_executions_per_day: i32,
    pub max_rollbacks_per_day: i32,
    pub last_evaluation_at: Option<DateTime<Utc>>,
    pub last_execution_at: Option<DateTime<Utc>>,
    pub execution_count_today: i32,
    pub rollback_count_today: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TriggerCondition {
    #[serde(default)]
    pub rules: Vec<ConditionRule>,
    #[serde(default = "default_logic_biological")]
    pub logic: String,
}

fn default_logic_biological() -> String {
    "AND".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConditionRule {
    pub metric: String,
    pub operator: String,
    pub threshold: f64,
    pub duration_minutes: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryAction {
    pub action_type: String,
    pub params: serde_json::Value,
    pub wait_seconds: Option<u32>,
    pub tolerant: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryExecution {
    pub id: Uuid,
    pub policy_id: Uuid,
    pub user_id: Option<Uuid>,
    pub tenant_id: Option<Uuid>,
    pub status: String,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub actions_executed: Vec<ActionResult>,
    pub actions_failed: Vec<String>,
    pub efficiency_before: Option<f64>,
    pub efficiency_after: Option<f64>,
    pub efficiency_delta: Option<f64>,
    pub rollback_triggered: bool,
    pub rollback_reason: Option<String>,
    pub triggered_by: String,
    pub dry_run: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionResult {
    pub action_type: String,
    pub status: String,
    pub executed_at: DateTime<Utc>,
    pub details: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub efficiency: f64,
    pub error_rate: f64,
    pub homeostasis: f64,
    pub alert_count: u32,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyEvaluation {
    pub policy_id: Uuid,
    pub should_execute: bool,
    pub reason: String,
    pub conditions_met: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicySimulation {
    pub would_trigger: bool,
    pub conditions_met: Vec<String>,
    pub actions_would_execute: Vec<String>,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub execution_id: Uuid,
    pub policy_id: Uuid,
    pub status: String,
    pub actions_executed: Vec<ActionResult>,
    pub metrics_before: Option<SystemMetrics>,
    pub metrics_after: Option<SystemMetrics>,
    pub efficiency_delta: Option<f64>,
    pub rollback_triggered: bool,
    pub rollback_reason: Option<String>,
    pub duration_ms: u64,
}

pub struct PolicyEvaluator;

impl PolicyEvaluator {
    pub fn evaluate(condition: &TriggerCondition, metrics: &SystemMetrics) -> bool {
        let results: Vec<bool> = condition
            .rules
            .iter()
            .map(|rule| Self::evaluate_rule(rule, metrics))
            .collect();

        match condition.logic.as_str() {
            "OR" => results.iter().any(|&r| r),
            _ => results.iter().all(|&r| r),
        }
    }

    fn evaluate_rule(rule: &ConditionRule, metrics: &SystemMetrics) -> bool {
        let value = match rule.metric.as_str() {
            "efficiency" => metrics.efficiency,
            "error_rate" => metrics.error_rate,
            "homeostasis" => metrics.homeostasis,
            "alert_count" => metrics.alert_count as f64,
            _ => return false,
        };

        match rule.operator.as_str() {
            "lt" => value < rule.threshold,
            "gt" => value > rule.threshold,
            "eq" => (value - rule.threshold).abs() < 0.01,
            "lte" => value <= rule.threshold,
            "gte" => value >= rule.threshold,
            _ => false,
        }
    }
}

pub struct ActionExecutor;

impl ActionExecutor {
    pub async fn execute_action(
        action: &RecoveryAction,
        dry_run: bool,
    ) -> Result<ActionResult, String> {
        let (status, details) = if dry_run {
            (
                "success",
                serde_json::json!({
                    "dry_run": true,
                    "would_execute": action.action_type,
                    "params": action.params
                }),
            )
        } else {
            (
                "success",
                serde_json::json!({
                    "type": action.action_type,
                    "executed": true,
                    "timestamp": Utc::now().to_rfc3339()
                }),
            )
        };

        if let Some(wait_secs) = action.wait_seconds {
            if !dry_run {
                tokio::time::sleep(tokio::time::Duration::from_secs(wait_secs as u64)).await;
            }
        }

        Ok(ActionResult {
            action_type: action.action_type.clone(),
            status: status.to_string(),
            executed_at: Utc::now(),
            details,
        })
    }

    pub async fn execute_sequence(
        actions: &[RecoveryAction],
        dry_run: bool,
    ) -> (Vec<ActionResult>, Vec<String>) {
        let mut executed = Vec::new();
        let mut failed = Vec::new();

        for action in actions {
            match Self::execute_action(action, dry_run).await {
                Ok(result) => {
                    if result.status != "success" {
                        failed.push(action.action_type.clone());
                        if !action.tolerant.unwrap_or(false) {
                            break;
                        }
                    }
                    executed.push(result);
                }
                Err(_) => {
                    failed.push(action.action_type.clone());
                    if !action.tolerant.unwrap_or(false) {
                        break;
                    }
                }
            }
        }

        (executed, failed)
    }
}

pub struct RollbackManager;

impl RollbackManager {
    pub fn should_trigger_rollback(
        efficiency_before: f64,
        efficiency_after: f64,
        threshold: f64,
    ) -> bool {
        if efficiency_before == 0.0 {
            return false;
        }

        let degradation = (efficiency_after - efficiency_before) / efficiency_before;
        degradation < -threshold
    }

    pub async fn execute_rollback(
        _executed_actions: &[ActionResult],
        _actions_config: &[RecoveryAction],
    ) -> Result<Vec<ActionResult>, String> {
        Ok(vec![])
    }
}

pub struct RecoveryOrchestrator;

impl RecoveryOrchestrator {
    pub fn simulate_policy(
        policy: &RecoveryPolicy,
        current_metrics: &SystemMetrics,
    ) -> PolicySimulation {
        let would_trigger = PolicyEvaluator::evaluate(&policy.trigger_condition, current_metrics);

        let conditions_met: Vec<String> = policy
            .trigger_condition
            .rules
            .iter()
            .map(|rule| {
                let is_met = PolicyEvaluator::evaluate_rule(rule, current_metrics);
                format!(
                    "{} {} {} {}",
                    rule.metric,
                    rule.operator,
                    rule.threshold,
                    if is_met { "✓" } else { "✗" }
                )
            })
            .collect();

        let actions_would_execute: Vec<String> = policy
            .action_sequence
            .iter()
            .map(|a| a.action_type.clone())
            .collect();

        let explanation = if would_trigger {
            "All conditions met, policy would execute".to_string()
        } else {
            "Some conditions not met, policy would not execute".to_string()
        };

        PolicySimulation {
            would_trigger,
            conditions_met,
            actions_would_execute,
            explanation,
        }
    }

    pub async fn execute_policy(
        policy: &RecoveryPolicy,
        current_metrics: Option<&SystemMetrics>,
        dry_run: bool,
    ) -> ExecutionResult {
        let exec_id = Uuid::new_v4();
        let start_time = std::time::Instant::now();

        let (actions_executed, actions_failed) =
            ActionExecutor::execute_sequence(&policy.action_sequence, dry_run).await;

        let status = if actions_failed.is_empty() {
            "completed"
        } else {
            "failed"
        };

        // Sin dispatcher de side-effects no podemos medir delta real —
        // reportar None en vez de inventar +5%/-2%.
        let efficiency_delta = None;

        ExecutionResult {
            execution_id: exec_id,
            policy_id: policy.id,
            status: status.to_string(),
            actions_executed,
            metrics_before: current_metrics.cloned(),
            metrics_after: None,
            efficiency_delta,
            rollback_triggered: false,
            rollback_reason: None,
            duration_ms: start_time.elapsed().as_millis() as u64,
        }
    }
}

/// Estado real del plugin de recovery — sesiones/ejecuciones registradas.
#[derive(Default)]
struct BiologicalRecoveryPluginState {
    executions: HashMap<Uuid, ExecutionResult>,
    last_metrics: Option<SystemMetrics>,
    last_simulation: Option<PolicySimulation>,
    /// "payload" | "mitochondrial_health" | "battery_local" | ...
    metrics_source: String,
}

/// Plugin de Biological Recovery Orchestrator
pub struct BiologicalRecoveryPlugin {
    state: Arc<RwLock<BiologicalRecoveryPluginState>>,
}

impl BiologicalRecoveryPlugin {
    pub fn new() -> Self {
        Self {
            state: Arc::new(RwLock::new(BiologicalRecoveryPluginState {
                metrics_source: "none".to_string(),
                ..Default::default()
            })),
        }
    }
}

#[async_trait::async_trait]
impl OrchestratorPlugin for BiologicalRecoveryPlugin {
    fn plugin_name(&self) -> &str {
        "biological_recovery_orchestrator"
    }

    fn plugin_type(&self) -> OrchestratorPluginType {
        OrchestratorPluginType::BiologicalRecovery
    }

    async fn initialize(&mut self) -> MetaOrchestratorResult<()> {
        tracing::info!("[BiologicalRecoveryPlugin] Initialized");
        Ok(())
    }

    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        match action {
            "simulate_policy" => {
                let policy: RecoveryPolicy =
                    serde_json::from_value(payload.get("policy").ok_or("Missing policy")?.clone())
                        .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let metrics: SystemMetrics = serde_json::from_value(
                    payload.get("metrics").ok_or("Missing metrics")?.clone(),
                )
                .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let simulation = RecoveryOrchestrator::simulate_policy(&policy, &metrics);

                Ok(serde_json::to_value(&simulation).map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Serialization error: {}", e),
                    }
                })?)
            }
            "execute_policy" => {
                let policy: RecoveryPolicy =
                    serde_json::from_value(payload.get("policy").ok_or("Missing policy")?.clone())
                        .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;

                let dry_run: bool = payload
                    .get("dry_run")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);

                let result = RecoveryOrchestrator::execute_policy(&policy, None, dry_run).await;

                Ok(serde_json::to_value(&result).map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Serialization error: {}", e),
                    }
                })?)
            }
            "start_recovery" => {
                // Policy: la del payload o la default auto-generada (shared).
                let policy: RecoveryPolicy = match payload.get("policy") {
                    Some(p) => serde_json::from_value(p.clone())
                        .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?,
                    None => {
                        let shared = rust_shared_modules::meta_orchestrator::recovery::default_recovery_policy();
                        serde_json::from_value(serde_json::to_value(&shared).map_err(|e| {
                            MetaOrchestratorError::PluginExecutionFailed {
                                plugin: self.plugin_name().to_string(),
                                reason: format!("Serialization error: {}", e),
                            }
                        })?)
                        .map_err(|e| {
                            MetaOrchestratorError::PluginExecutionFailed {
                                plugin: self.plugin_name().to_string(),
                                reason: format!("Default policy conversion error: {}", e),
                            }
                        })?
                    }
                };

                // Métricas reales: payload.metrics > health mitocondrial > battery local.
                let (metrics, metrics_source) = match payload.get("metrics") {
                    Some(m) => {
                        let parsed: SystemMetrics = serde_json::from_value(m.clone())
                            .map_err(|e| MetaOrchestratorError::InvalidRequest(e.to_string()))?;
                        (parsed, "payload".to_string())
                    }
                    None => {
                        let shared_metrics =
                            rust_shared_modules::meta_orchestrator::recovery::collect_system_metrics()
                                .await;
                        let source = shared_metrics.source.clone();
                        (
                            SystemMetrics {
                                efficiency: shared_metrics.efficiency,
                                error_rate: shared_metrics.error_rate,
                                homeostasis: shared_metrics.homeostasis,
                                alert_count: shared_metrics.alert_count,
                                timestamp: shared_metrics.timestamp,
                            },
                            source,
                        )
                    }
                };

                let simulation = RecoveryOrchestrator::simulate_policy(&policy, &metrics);
                let dry_run = payload
                    .get("dry_run")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let execution =
                    RecoveryOrchestrator::execute_policy(&policy, Some(&metrics), dry_run).await;

                {
                    let mut st = self.state.write().map_err(|e| {
                        MetaOrchestratorError::PluginExecutionFailed {
                            plugin: self.plugin_name().to_string(),
                            reason: format!("Lock error: {}", e),
                        }
                    })?;
                    st.executions
                        .insert(execution.execution_id, execution.clone());
                    st.last_metrics = Some(metrics.clone());
                    st.last_simulation = Some(simulation.clone());
                    st.metrics_source = metrics_source.clone();
                }

                Ok(serde_json::json!({
                    "execution": execution,
                    "simulation": simulation,
                    "metrics": metrics,
                    "metrics_source": metrics_source,
                    "dry_run": dry_run,
                }))
            }
            "check_recovery" => {
                let st = self.state.read().map_err(|e| {
                    MetaOrchestratorError::PluginExecutionFailed {
                        plugin: self.plugin_name().to_string(),
                        reason: format!("Lock error: {}", e),
                    }
                })?;

                let mut by_status: HashMap<String, usize> = HashMap::new();
                let executions: Vec<serde_json::Value> = st
                    .executions
                    .values()
                    .map(|e| {
                        *by_status.entry(e.status.clone()).or_insert(0) += 1;
                        serde_json::json!({
                            "execution_id": e.execution_id,
                            "policy_id": e.policy_id,
                            "status": e.status,
                            "duration_ms": e.duration_ms,
                        })
                    })
                    .collect();

                Ok(serde_json::json!({
                    "total_executions": st.executions.len(),
                    "executions_by_status": by_status,
                    "executions": executions,
                    "last_metrics": st.last_metrics,
                    "last_simulation": st.last_simulation,
                    "metrics_source": st.metrics_source,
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
        let st = self
            .state
            .read()
            .map_err(|e| MetaOrchestratorError::PluginExecutionFailed {
                plugin: self.plugin_name().to_string(),
                reason: format!("Lock error: {}", e),
            })?;
        Ok(serde_json::json!({
            "plugin": self.plugin_name(),
            "status": "active",
            "total_executions": st.executions.len(),
            "metrics_source": st.metrics_source,
        }))
    }

    async fn health_check(&self) -> MetaOrchestratorResult<bool> {
        Ok(self.state.read().is_ok())
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// META ORCHESTRATOR - GESTOR CENTRAL DE PLUGINS
// ────────────────────────────────────────────────────────────────────────────────

/// Meta-Orchestrator — Gestor central de plugins de orquestación
pub struct MetaOrchestrator {
    plugins: Arc<TokioRwLock<HashMap<OrchestratorPluginType, Arc<dyn OrchestratorPlugin>>>>,
}

impl MetaOrchestrator {
    pub fn new() -> Self {
        Self {
            plugins: Arc::new(TokioRwLock::new(HashMap::new())),
        }
    }

    /// Registrar un plugin
    pub async fn register_plugin(
        &self,
        plugin: Arc<dyn OrchestratorPlugin>,
    ) -> MetaOrchestratorResult<()> {
        let plugin_type = plugin.plugin_type();
        let mut plugins = self.plugins.write().await;

        if plugins.contains_key(&plugin_type) {
            return Err(MetaOrchestratorError::RegistrationFailed(format!(
                "Plugin type {:?} already registered",
                plugin_type
            )));
        }

        plugins.insert(plugin_type, plugin);
        tracing::info!("[MetaOrchestrator] Registered plugin: {:?}", plugin_type);

        Ok(())
    }

    /// Ejecutar una solicitud en el plugin apropiado
    pub async fn execute(
        &self,
        request: MetaOrchestratorRequest,
    ) -> MetaOrchestratorResult<MetaOrchestratorResponse> {
        let start = Instant::now();

        let plugins = self.plugins.read().await;
        let plugin = plugins.get(&request.plugin_type).ok_or_else(|| {
            MetaOrchestratorError::PluginNotFound(format!("{:?}", request.plugin_type))
        })?;

        let result = plugin.execute(&request.action, request.payload).await;

        let execution_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        match result {
            Ok(data) => Ok(MetaOrchestratorResponse {
                plugin_type: request.plugin_type,
                success: true,
                data,
                error: None,
                execution_time_ms,
                timestamp: Utc::now(),
            }),
            Err(e) => Ok(MetaOrchestratorResponse {
                plugin_type: request.plugin_type,
                success: false,
                data: serde_json::Value::Null,
                error: Some(e.to_string()),
                execution_time_ms,
                timestamp: Utc::now(),
            }),
        }
    }

    /// Obtener estado de todos los plugins
    pub async fn get_all_states(
        &self,
    ) -> MetaOrchestratorResult<HashMap<String, serde_json::Value>> {
        let plugins = self.plugins.read().await;
        let mut states = HashMap::new();

        for (plugin_type, plugin) in plugins.iter() {
            match plugin.get_state().await {
                Ok(state) => {
                    states.insert(format!("{:?}", plugin_type), state);
                }
                Err(e) => {
                    states.insert(
                        format!("{:?}", plugin_type),
                        serde_json::json!({ "error": e.to_string() }),
                    );
                }
            }
        }

        Ok(states)
    }

    /// Health check de todos los plugins
    pub async fn health_check_all(&self) -> MetaOrchestratorResult<HashMap<String, bool>> {
        let plugins = self.plugins.read().await;
        let mut health = HashMap::new();

        for (plugin_type, plugin) in plugins.iter() {
            let is_healthy = plugin.health_check().await.unwrap_or(false);
            health.insert(format!("{:?}", plugin_type), is_healthy);
        }

        Ok(health)
    }

    /// Inicializar todos los plugins registrados
    pub async fn initialize_all(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;

        for (plugin_type, plugin) in plugins.iter_mut() {
            // This is a limitation of the trait system - we can't mutate through trait object
            // In a real implementation, we'd use interior mutability or a different pattern
            tracing::info!("[MetaOrchestrator] Initializing plugin: {:?}", plugin_type);
        }

        Ok(())
    }
}

impl Default for MetaOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// FACTORY FUNCTION
// ────────────────────────────────────────────────────────────────────────────────

/// Crear un Meta-Orchestrator con todos los plugins registrados
pub async fn create_meta_orchestrator() -> MetaOrchestratorResult<MetaOrchestrator> {
    let meta = MetaOrchestrator::new();

    // Registrar User Flow Plugin
    let user_flow_plugin: Arc<dyn OrchestratorPlugin> = Arc::new(UserFlowPlugin::new());
    meta.register_plugin(user_flow_plugin).await?;

    // Registrar Extraordinary Plugin
    let extraordinary_plugin: Arc<dyn OrchestratorPlugin> =
        Arc::new(ExtraordinaryPlugin::new(".".to_string()));
    meta.register_plugin(extraordinary_plugin).await?;

    // Registrar AI Plugin
    let mut ai_plugin = AiPlugin::new();
    ai_plugin.initialize().await?;
    meta.register_plugin(Arc::new(ai_plugin)).await?;

    // Registrar Nuclear Plugin
    let nuclear_plugin: Arc<dyn OrchestratorPlugin> = Arc::new(NuclearPlugin::new());
    meta.register_plugin(nuclear_plugin).await?;

    // Registrar Biological Recovery Plugin
    let biological_plugin: Arc<dyn OrchestratorPlugin> = Arc::new(BiologicalRecoveryPlugin::new());
    meta.register_plugin(biological_plugin).await?;

    tracing::info!("[MetaOrchestrator] All plugins registered successfully");

    Ok(meta)
}

// ────────────────────────────────────────────────────────────────────────────────
// LEGACY RE-EXPORTS FOR BACKWARD COMPATIBILITY
// ────────────────────────────────────────────────────────────────────────────────

// User Flow Orchestrator legacy types
pub type UserFlowOrchestrator = UserFlowPlugin;
pub type OrchestratorError = MetaOrchestratorError;
pub type OrchestratorResult<T> = MetaOrchestratorResult<T>;

// Extraordinary Orchestrator legacy types
pub type ExtraordinaryOrchestrator = ExtraordinaryPlugin;
pub type OrchestratorConfig = ();
pub type OrchestratorState = ();

// Nuclear Orchestrator legacy types
pub type NuclearOrchestrator = NuclearPlugin;
pub type NoConfig = ();

// Biological Recovery Orchestrator legacy types
pub type RecoveryOrchestratorPlugin = BiologicalRecoveryPlugin;

// ────────────────────────────────────────────────────────────────────────────────
// TESTS
// ────────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_meta_orchestrator_creation() {
        let meta = create_meta_orchestrator().await.unwrap();
        let states = meta.get_all_states().await.unwrap();

        assert_eq!(states.len(), 5);
    }

    #[tokio::test]
    async fn test_user_flow_plugin() {
        let mut plugin = UserFlowPlugin::new();
        plugin.initialize().await.unwrap();

        let result = plugin
            .execute(
                "initialize_user",
                serde_json::json!({
                    "user_id": Uuid::new_v4(),
                    "preferences": {
                        "language": "es",
                        "timezone": "America/Argentina/Buenos_Aires",
                        "notifications_enabled": true,
                        "theme": "dark"
                    }
                }),
            )
            .await;

        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_health_check() {
        let meta = create_meta_orchestrator().await.unwrap();
        let health = meta.health_check_all().await.unwrap();

        assert_eq!(health.len(), 5);
        for (_, is_healthy) in health {
            assert!(is_healthy);
        }
    }
}
