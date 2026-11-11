//! User Flow Orchestrator
//!
//! Central brain that coordinates the complete user journey:
//! Landing → Signup → Onboarding → Dashboard
//!
//! This module owns the state machine and ensures no duplicate logic
//! across frontends.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum OrchestratorError {
    #[error("Invalid state transition: {from} → {to}")]
    InvalidTransition { from: String, to: String },

    #[error("User not found: {0}")]
    UserNotFound(Uuid),

    #[error("State conflict: {0}")]
    StateConflict(String),

    #[error("Database error: {0}")]
    Database(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

pub type OrchestratorResult<T> = Result<T, OrchestratorError>;

/// User flow states - canonical truth for all frontends
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum FlowState {
    /// User visited landing page
    LandingVisitor,

    /// User initiated signup
    SignupInitiated,

    /// User completed registration
    Registered,

    /// User started onboarding
    OnboardingStarted,

    /// Onboarding specific steps
    OnboardingWelcome,
    OnboardingDeviceSetup,
    OnboardingRulesSetup,
    OnboardingChildProfile,
    OnboardingTutorial,

    /// User completed onboarding
    OnboardingCompleted,

    /// User is active in dashboard
    DashboardActive,

    /// Account suspended
    Suspended,

    /// Account deleted
    Deleted,
}

/// Complete user onboarding state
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

/// Valid state transitions - enforced by orchestrator
fn is_valid_transition(from: &FlowState, to: &FlowState) -> bool {
    match (from, to) {
        // Landing flow
        (FlowState::LandingVisitor, FlowState::SignupInitiated) => true,

        // Signup flow
        (FlowState::SignupInitiated, FlowState::Registered) => true,
        (FlowState::SignupInitiated, FlowState::LandingVisitor) => true, // Back to landing

        // Onboarding flow - sequential
        (FlowState::Registered, FlowState::OnboardingStarted) => true,
        (FlowState::OnboardingStarted, FlowState::OnboardingWelcome) => true,
        (FlowState::OnboardingWelcome, FlowState::OnboardingDeviceSetup) => true,
        (FlowState::OnboardingDeviceSetup, FlowState::OnboardingRulesSetup) => true,
        (FlowState::OnboardingRulesSetup, FlowState::OnboardingChildProfile) => true,
        (FlowState::OnboardingChildProfile, FlowState::OnboardingTutorial) => true,
        (FlowState::OnboardingTutorial, FlowState::OnboardingCompleted) => true,

        // Allow back navigation in onboarding
        (FlowState::OnboardingDeviceSetup, FlowState::OnboardingWelcome) => true,
        (FlowState::OnboardingRulesSetup, FlowState::OnboardingDeviceSetup) => true,
        (FlowState::OnboardingChildProfile, FlowState::OnboardingRulesSetup) => true,
        (FlowState::OnboardingTutorial, FlowState::OnboardingChildProfile) => true,

        // Post-onboarding
        (FlowState::OnboardingCompleted, FlowState::DashboardActive) => true,

        // Dashboard states
        (FlowState::DashboardActive, FlowState::DashboardActive) => true, // No-op

        // Suspension
        (FlowState::DashboardActive, FlowState::Suspended) => true,
        (FlowState::Suspended, FlowState::DashboardActive) => true,

        // Deletion
        (_, FlowState::Deleted) => true,

        // All other transitions are invalid
        _ => false,
    }
}

/// Main orchestrator - owns the user flow state machine
pub struct UserFlowOrchestrator {
    state_store: Arc<RwLock<HashMap<Uuid, UserOnboardingState>>>,
    transition_rules: Vec<TransitionRule>,
}

#[derive(Clone)]
struct TransitionRule {
    from: FlowState,
    to: FlowState,
    validator: Option<String>, // Function name to call
}

impl Default for UserFlowOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

impl UserFlowOrchestrator {
    pub fn new() -> Self {
        Self {
            state_store: Arc::new(RwLock::new(HashMap::new())),
            transition_rules: Self::build_transition_rules(),
        }
    }

    fn build_transition_rules() -> Vec<TransitionRule> {
        vec![
            // Landing → Signup
            TransitionRule {
                from: FlowState::LandingVisitor,
                to: FlowState::SignupInitiated,
                validator: Some("validate_signup_initiation".to_string()),
            },
            // Signup → Registered
            TransitionRule {
                from: FlowState::SignupInitiated,
                to: FlowState::Registered,
                validator: Some("validate_registration".to_string()),
            },
            // Additional rules can be added here
        ]
    }

    /// Get current state for a user
    pub fn get_state(&self, user_id: Uuid) -> OrchestratorResult<UserOnboardingState> {
        let store = self
            .state_store
            .read()
            .map_err(|e| OrchestratorError::Internal(format!("Lock error: {}", e)))?;

        store
            .get(&user_id)
            .cloned()
            .ok_or(OrchestratorError::UserNotFound(user_id))
    }

    /// Initialize user state (first visit to landing)
    pub fn initialize_user(
        &self,
        user_id: Uuid,
        preferences: UserPreferences,
    ) -> OrchestratorResult<()> {
        let mut store = self
            .state_store
            .write()
            .map_err(|e| OrchestratorError::Internal(format!("Lock error: {}", e)))?;

        if store.contains_key(&user_id) {
            return Err(OrchestratorError::StateConflict(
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

    /// Transition user to new state
    pub fn transition(
        &self,
        user_id: Uuid,
        to_state: FlowState,
        trigger: TransitionTrigger,
    ) -> OrchestratorResult<UserOnboardingState> {
        let mut store = self
            .state_store
            .write()
            .map_err(|e| OrchestratorError::Internal(format!("Lock error: {}", e)))?;

        let state = store
            .get(&user_id)
            .cloned()
            .ok_or(OrchestratorError::UserNotFound(user_id))?;

        let from_state = state.current_state.clone();

        // Validate transition
        if !is_valid_transition(&from_state, &to_state) {
            return Err(OrchestratorError::InvalidTransition {
                from: format!("{:?}", from_state),
                to: format!("{:?}", to_state),
            });
        }

        // Check custom validation rules
        for rule in &self.transition_rules {
            if rule.from == from_state && rule.to == to_state {
                if let Some(_validator) = &rule.validator {
                    // In real implementation, call validator function
                    // For now, assume validation passes
                }
            }
        }

        // Record transition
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

        // Mark completion if reaching final state
        if to_state == FlowState::OnboardingCompleted {
            updated_state.completed_at = Some(Utc::now());
        }

        store.insert(user_id, updated_state.clone());

        Ok(updated_state)
    }

    /// Update onboarding data for current state
    pub fn update_onboarding_data(
        &self,
        user_id: Uuid,
        data: OnboardingData,
    ) -> OrchestratorResult<UserOnboardingState> {
        let mut store = self
            .state_store
            .write()
            .map_err(|e| OrchestratorError::Internal(format!("Lock error: {}", e)))?;

        let mut state = store
            .get(&user_id)
            .cloned()
            .ok_or(OrchestratorError::UserNotFound(user_id))?;

        state.onboarding_data = data;
        state.updated_at = Utc::now();

        store.insert(user_id, state.clone());
        Ok(state)
    }

    /// Get next allowed states for current state
    pub fn get_next_states(&self, user_id: Uuid) -> OrchestratorResult<Vec<FlowState>> {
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
            .filter(|s| is_valid_transition(&state.current_state, s))
            .collect();

        Ok(next_states)
    }

    /// Check if user can access a specific page/state
    pub fn can_access(&self, user_id: Uuid, required_state: FlowState) -> OrchestratorResult<bool> {
        let state = self.get_state(user_id)?;

        // User can access if they are in the required state or a later state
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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_transitions() {
        assert!(is_valid_transition(
            &FlowState::LandingVisitor,
            &FlowState::SignupInitiated
        ));
        assert!(is_valid_transition(
            &FlowState::Registered,
            &FlowState::OnboardingStarted
        ));
        assert!(!is_valid_transition(
            &FlowState::LandingVisitor,
            &FlowState::DashboardActive
        ));
    }

    #[test]
    fn test_orchestrator_flow() {
        let orchestrator = UserFlowOrchestrator::new();
        let user_id = Uuid::new_v4();

        let preferences = UserPreferences {
            language: "es".to_string(),
            timezone: "America/Argentina/Buenos_Aires".to_string(),
            notifications_enabled: true,
            theme: "dark".to_string(),
        };

        // Initialize user
        orchestrator
            .initialize_user(user_id, preferences.clone())
            .unwrap();

        // Transition to signup
        let state = orchestrator
            .transition(
                user_id,
                FlowState::SignupInitiated,
                TransitionTrigger::UserAction("clicked_signup".to_string()),
            )
            .unwrap();

        assert_eq!(state.current_state, FlowState::SignupInitiated);
        assert_eq!(state.state_history.len(), 1);

        // Get next states
        let next_states = orchestrator.get_next_states(user_id).unwrap();
        assert!(next_states.contains(&FlowState::Registered));
    }
}
