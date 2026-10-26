//! SPARK Auto-Recovery & Circuit Breaker Engine
//!
//! Provides automated degradation protection, circuit breaking,
//! and self-healing for microservices and background sidecars.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CircuitState {
    Closed,   // Normal healthy operation
    HalfOpen, // Testing recovery with limited traffic
    Open,     // Tripped - failing fast or routing to fallback
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitBreakerStatus {
    pub service_name: String,
    pub state: CircuitState,
    pub failure_count: usize,
    pub success_count: usize,
    pub threshold: usize,
    pub last_state_change: DateTime<Utc>,
    pub can_execute: bool,
}

pub struct CircuitBreaker {
    service_name: String,
    state: CircuitState,
    failure_count: usize,
    success_count: usize,
    failure_threshold: usize,
    success_threshold: usize,
    cooldown_seconds: i64,
    last_state_change: DateTime<Utc>,
}

impl CircuitBreaker {
    pub fn new(service_name: &str, failure_threshold: usize, cooldown_seconds: i64) -> Self {
        Self {
            service_name: service_name.to_string(),
            state: CircuitState::Closed,
            failure_count: 0,
            success_count: 0,
            failure_threshold: failure_threshold.max(1),
            success_threshold: 3,
            cooldown_seconds: cooldown_seconds.max(5),
            last_state_change: Utc::now(),
        }
    }

    /// Check if a request is allowed to proceed
    pub fn allow_request(&mut self) -> bool {
        let now = Utc::now();
        match self.state {
            CircuitState::Closed => true,
            CircuitState::Open => {
                let elapsed = (now - self.last_state_change).num_seconds();
                if elapsed >= self.cooldown_seconds {
                    // Transition to HalfOpen to test recovery
                    self.state = CircuitState::HalfOpen;
                    self.last_state_change = now;
                    self.success_count = 0;
                    true
                } else {
                    false
                }
            }
            CircuitState::HalfOpen => true,
        }
    }

    /// Record a successful execution
    pub fn record_success(&mut self) {
        match self.state {
            CircuitState::HalfOpen => {
                self.success_count += 1;
                if self.success_count >= self.success_threshold {
                    self.state = CircuitState::Closed;
                    self.failure_count = 0;
                    self.success_count = 0;
                    self.last_state_change = Utc::now();
                }
            }
            CircuitState::Closed => {
                self.failure_count = 0;
            }
            CircuitState::Open => {}
        }
    }

    /// Record a failed execution
    pub fn record_failure(&mut self) {
        let now = Utc::now();
        self.failure_count += 1;
        match self.state {
            CircuitState::Closed => {
                if self.failure_count >= self.failure_threshold {
                    self.state = CircuitState::Open;
                    self.last_state_change = now;
                }
            }
            CircuitState::HalfOpen => {
                // Instantly re-trip to Open
                self.state = CircuitState::Open;
                self.last_state_change = now;
                self.success_count = 0;
            }
            CircuitState::Open => {}
        }
    }

    pub fn status(&self) -> CircuitBreakerStatus {
        CircuitBreakerStatus {
            service_name: self.service_name.clone(),
            state: self.state,
            failure_count: self.failure_count,
            success_count: self.success_count,
            threshold: self.failure_threshold,
            last_state_change: self.last_state_change,
            can_execute: self.state != CircuitState::Open,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trips_to_open_after_threshold_failures() {
        let mut cb = CircuitBreaker::new("rust-sidecar", 3, 10);
        assert!(cb.allow_request());

        cb.record_failure();
        cb.record_failure();
        assert_eq!(cb.status().state, CircuitState::Closed);

        cb.record_failure(); // 3rd failure
        assert_eq!(cb.status().state, CircuitState::Open);
        assert!(!cb.allow_request());
    }
}
