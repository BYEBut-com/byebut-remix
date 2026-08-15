//! Circuit Breaker for Swarm Agents
//!
//! Implements the Circuit Breaker pattern to prevent cascading failures
//! when individual agents or the database become unavailable.
//!
//! ## Circuit States
//! - **Closed**: Normal operation, requests pass through
//! - **Open**: Circuit is tripped after N consecutive failures, requests fail fast
//! - **HalfOpen**: Trial state after cooldown, one request allowed to test recovery
//!
//! ## Configuration
//! - `failure_threshold`: Number of consecutive failures before opening (default: 5)
//! - `cooldown_duration`: Time to wait before attempting recovery (default: 60s)
//! - `success_threshold`: Number of successes needed to close circuit (default: 1)

use crate::swarm::types::AgentRole;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

/// Circuit breaker state
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CircuitState {
    /// Normal operation, requests pass through
    Closed,
    /// Circuit is open after failures, requests fail fast
    Open,
    /// Trial state after cooldown, testing recovery
    HalfOpen,
}

impl CircuitState {
    pub fn as_str(&self) -> &'static str {
        match self {
            CircuitState::Closed => "closed",
            CircuitState::Open => "open",
            CircuitState::HalfOpen => "half_open",
        }
    }
}

/// Circuit breaker configuration
#[derive(Debug, Clone)]
pub struct CircuitBreakerConfig {
    /// Number of consecutive failures before opening the circuit
    pub failure_threshold: u32,
    /// Time to wait before attempting recovery (in seconds)
    pub cooldown_seconds: u64,
    /// Number of consecutive successes needed to close the circuit
    pub success_threshold: u32,
}

impl Default for CircuitBreakerConfig {
    fn default() -> Self {
        Self {
            failure_threshold: 5,
            cooldown_seconds: 60,
            success_threshold: 1,
        }
    }
}

/// Circuit breaker status for monitoring
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitBreakerStatus {
    pub agent_role: String,
    pub state: String,
    pub consecutive_failures: u32,
    pub consecutive_successes: u32,
    pub last_failure_time_ago_ms: Option<u64>, // How long ago the last failure was (ms)
    pub last_success_time_ago_ms: Option<u64>, // How long ago the last success was (ms)
    pub total_failures: u64,
    pub total_successes: u64,
    pub cooldown_remaining_ms: Option<u64>, // How much cooldown time remains (ms)
}

/// Per-agent circuit breaker
#[derive(Debug)]
pub struct AgentCircuitBreaker {
    role: AgentRole,
    config: CircuitBreakerConfig,
    state: Arc<RwLock<CircuitState>>,
    consecutive_failures: Arc<RwLock<u32>>,
    consecutive_successes: Arc<RwLock<u32>>,
    last_failure_time: Arc<RwLock<Option<Instant>>>,
    last_success_time: Arc<RwLock<Option<Instant>>>,
    cooldown_until: Arc<RwLock<Option<Instant>>>,
    total_failures: Arc<RwLock<u64>>,
    total_successes: Arc<RwLock<u64>>,
}

impl AgentCircuitBreaker {
    pub fn new(role: AgentRole, config: CircuitBreakerConfig) -> Self {
        Self {
            role,
            config,
            state: Arc::new(RwLock::new(CircuitState::Closed)),
            consecutive_failures: Arc::new(RwLock::new(0)),
            consecutive_successes: Arc::new(RwLock::new(0)),
            last_failure_time: Arc::new(RwLock::new(None)),
            last_success_time: Arc::new(RwLock::new(None)),
            cooldown_until: Arc::new(RwLock::new(None)),
            total_failures: Arc::new(RwLock::new(0)),
            total_successes: Arc::new(RwLock::new(0)),
        }
    }

    pub fn with_defaults(role: AgentRole) -> Self {
        Self::new(role, CircuitBreakerConfig::default())
    }

    /// Get the current circuit state
    pub async fn get_state(&self) -> CircuitState {
        *self.state.read().await
    }

    /// Check if a request should be allowed through
    pub async fn allow_request(&self) -> bool {
        let mut state = self.state.write().await;
        
        match *state {
            CircuitState::Closed => true,
            CircuitState::Open => {
                // Check if cooldown has elapsed
                let cooldown_until = self.cooldown_until.read().await;
                if let Some(until) = *cooldown_until {
                    if Instant::now() >= until {
                        // Transition to HalfOpen
                        debug!(
                            "CircuitBreaker[{}]: Cooldown elapsed, transitioning to HalfOpen",
                            self.role
                        );
                        *state = CircuitState::HalfOpen;
                        drop(cooldown_until);
                        let mut cooldown = self.cooldown_until.write().await;
                        *cooldown = None;
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            }
            CircuitState::HalfOpen => true,
        }
    }

    /// Record a successful operation
    pub async fn record_success(&self) {
        let mut state = self.state.write().await;
        
        // Update timestamps and counters
        *self.last_success_time.write().await = Some(Instant::now());
        *self.total_successes.write().await += 1;
        
        match *state {
            CircuitState::Closed => {
                // Reset failure counter on success in closed state
                *self.consecutive_failures.write().await = 0;
            }
            CircuitState::HalfOpen => {
                // Increment success counter
                let mut successes = self.consecutive_successes.write().await;
                *successes += 1;
                
                // Check if we should close the circuit
                if *successes >= self.config.success_threshold {
                    info!(
                        "CircuitBreaker[{}]: Success threshold reached, closing circuit",
                        self.role
                    );
                    *state = CircuitState::Closed;
                    *self.consecutive_failures.write().await = 0;
                    *self.consecutive_successes.write().await = 0;
                }
            }
            CircuitState::Open => {
                // Should not happen, but handle gracefully
                warn!(
                    "CircuitBreaker[{}]: Success recorded while in Open state, unexpected",
                    self.role
                );
            }
        }
    }

    /// Record a failed operation
    pub async fn record_failure(&self) {
        let mut state = self.state.write().await;
        
        // Update timestamps and counters
        *self.last_failure_time.write().await = Some(Instant::now());
        *self.total_failures.write().await += 1;
        
        match *state {
            CircuitState::Closed => {
                let mut failures = self.consecutive_failures.write().await;
                *failures += 1;
                
                // Check if we should open the circuit
                if *failures >= self.config.failure_threshold {
                    warn!(
                        "CircuitBreaker[{}]: Failure threshold reached ({}), opening circuit",
                        self.role, *failures
                    );
                    *state = CircuitState::Open;
                    *self.consecutive_failures.write().await = 0;
                    
                    // Set cooldown
                    let cooldown = Duration::from_secs(self.config.cooldown_seconds);
                    *self.cooldown_until.write().await = Some(Instant::now() + cooldown);
                }
            }
            CircuitState::HalfOpen => {
                // Failure in HalfOpen means reopen the circuit
                warn!(
                    "CircuitBreaker[{}]: Failure in HalfOpen state, reopening circuit",
                    self.role
                );
                *state = CircuitState::Open;
                *self.consecutive_successes.write().await = 0;
                
                // Reset cooldown
                let cooldown = Duration::from_secs(self.config.cooldown_seconds);
                *self.cooldown_until.write().await = Some(Instant::now() + cooldown);
            }
            CircuitState::Open => {
                // Already open, just update counter
                // No need to reset cooldown
            }
        }
    }

    /// Get the current status for monitoring
    pub async fn get_status(&self) -> CircuitBreakerStatus {
        let state = self.state.read().await;
        let consecutive_failures = self.consecutive_failures.read().await;
        let consecutive_successes = self.consecutive_successes.read().await;
        let last_failure_time = self.last_failure_time.read().await;
        let last_success_time = self.last_success_time.read().await;
        let total_failures = self.total_failures.read().await;
        let total_successes = self.total_successes.read().await;
        let cooldown_until = self.cooldown_until.read().await;

        CircuitBreakerStatus {
            agent_role: self.role.to_string(),
            state: state.as_str().to_string(),
            consecutive_failures: *consecutive_failures,
            consecutive_successes: *consecutive_successes,
            last_failure_time_ago_ms: last_failure_time.map(|t| t.elapsed().as_millis() as u64),
            last_success_time_ago_ms: last_success_time.map(|t| t.elapsed().as_millis() as u64),
            total_failures: *total_failures,
            total_successes: *total_successes,
            cooldown_remaining_ms: cooldown_until.map(|t| t.elapsed().as_millis() as u64),
        }
    }

    /// Manually reset the circuit breaker to Closed state
    pub async fn reset(&self) {
        let mut state = self.state.write().await;
        info!("CircuitBreaker[{}]: Manually resetting to Closed state", self.role);
        *state = CircuitState::Closed;
        *self.consecutive_failures.write().await = 0;
        *self.consecutive_successes.write().await = 0;
        *self.cooldown_until.write().await = None;
    }

    /// Get the agent role
    pub fn role(&self) -> AgentRole {
        self.role
    }
}

/// Manager for all circuit breakers in the swarm
pub struct CircuitBreakerRegistry {
    breakers: Arc<RwLock<HashMap<AgentRole, Arc<AgentCircuitBreaker>>>>,
    config: CircuitBreakerConfig,
}

impl CircuitBreakerRegistry {
    pub fn new(config: CircuitBreakerConfig) -> Self {
        Self {
            breakers: Arc::new(RwLock::new(HashMap::new())),
            config,
        }
    }

    pub fn with_defaults() -> Self {
        Self::new(CircuitBreakerConfig::default())
    }

    /// Register a circuit breaker for an agent
    pub async fn register(&self, role: AgentRole) {
        let mut breakers = self.breakers.write().await;
        if !breakers.contains_key(&role) {
            let breaker = Arc::new(AgentCircuitBreaker::new(role, self.config.clone()));
            breakers.insert(role, breaker);
            info!("CircuitBreakerRegistry: Registered breaker for agent {}", role);
        }
    }

    /// Get the circuit breaker for a specific agent
    pub async fn get(&self, role: &AgentRole) -> Option<Arc<AgentCircuitBreaker>> {
        let breakers = self.breakers.read().await;
        breakers.get(role).cloned()
    }

    /// Get all circuit breaker statuses
    pub async fn get_all_statuses(&self) -> Vec<CircuitBreakerStatus> {
        let breakers = self.breakers.read().await;
        let mut statuses = Vec::new();
        
        for breaker in breakers.values() {
            statuses.push(breaker.get_status().await);
        }
        
        statuses
    }

    /// Get the total count of open circuits
    pub async fn open_circuits_count(&self) -> usize {
        let breakers = self.breakers.read().await;
        let mut count = 0;
        
        for breaker in breakers.values() {
            if breaker.get_state().await == CircuitState::Open {
                count += 1;
            }
        }
        
        count
    }

    /// Reset all circuit breakers
    pub async fn reset_all(&self) {
        let breakers = self.breakers.read().await;
        for breaker in breakers.values() {
            breaker.reset().await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_circuit_breaker_closed_to_open() {
        let breaker = AgentCircuitBreaker::with_defaults(AgentRole::Curfew);
        
        // Initially closed
        assert_eq!(breaker.get_state().await, CircuitState::Closed);
        assert!(breaker.allow_request().await);
        
        // Record failures up to threshold
        for _ in 0..5 {
            breaker.record_failure().await;
        }
        
        // Should be open now
        assert_eq!(breaker.get_state().await, CircuitState::Open);
        assert!(!breaker.allow_request().await);
    }

    #[tokio::test]
    async fn test_circuit_breaker_half_open_recovery() {
        let breaker = AgentCircuitBreaker::with_defaults(AgentRole::Sentiment);
        
        // Open the circuit
        for _ in 0..5 {
            breaker.record_failure().await;
        }
        assert_eq!(breaker.get_state().await, CircuitState::Open);
        
        // Wait for cooldown (set to 0 for test)
        let mut _config = breaker.config.clone();
        _config.cooldown_seconds = 0;
        
        // Force transition to HalfOpen by manipulating state
        {
            let mut state = breaker.state.write().await;
            *state = CircuitState::HalfOpen;
        }
        
        // Record success
        breaker.record_success().await;
        
        // Should be closed now
        assert_eq!(breaker.get_state().await, CircuitState::Closed);
    }

    #[tokio::test]
    async fn test_circuit_breaker_half_open_failure() {
        let breaker = AgentCircuitBreaker::with_defaults(AgentRole::Learning);
        
        // Open the circuit
        for _ in 0..5 {
            breaker.record_failure().await;
        }
        
        // Force transition to HalfOpen
        {
            let mut state = breaker.state.write().await;
            *state = CircuitState::HalfOpen;
        }
        
        // Record failure
        breaker.record_failure().await;
        
        // Should be open again
        assert_eq!(breaker.get_state().await, CircuitState::Open);
    }

    #[tokio::test]
    async fn test_circuit_breaker_reset() {
        let breaker = AgentCircuitBreaker::with_defaults(AgentRole::Curfew);
        
        // Open the circuit
        for _ in 0..5 {
            breaker.record_failure().await;
        }
        assert_eq!(breaker.get_state().await, CircuitState::Open);
        
        // Reset
        breaker.reset().await;
        
        // Should be closed again
        assert_eq!(breaker.get_state().await, CircuitState::Closed);
        assert!(breaker.allow_request().await);
    }

    #[tokio::test]
    async fn test_registry() {
        let registry = CircuitBreakerRegistry::with_defaults();
        
        registry.register(AgentRole::Curfew).await;
        registry.register(AgentRole::Sentiment).await;
        
        let curfew_breaker = registry.get(&AgentRole::Curfew).await;
        assert!(curfew_breaker.is_some());
        
        let statuses = registry.get_all_statuses().await;
        assert_eq!(statuses.len(), 2);
    }
}
