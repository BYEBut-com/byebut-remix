//! Event Sourcing Module
//!
//! Every user action is recorded as an immutable event
//! Events can be replayed to reconstruct state, audit history, and debug issues
//! This is the single source of truth for all user activity

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum EventSourcingError {
    #[error("Event replay failed: {0}")]
    ReplayFailed(String),

    #[error("Invalid event version: {0}")]
    InvalidVersion(String),

    #[error("Event store error: {0}")]
    StoreError(String),

    #[error("Serialization error: {0}")]
    SerializationError(String),
}

pub type EventResult<T> = Result<T, EventSourcingError>;

/// Domain events - all user actions as immutable events
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event_type", rename_all = "snake_case")]
pub enum DomainEvent {
    // User lifecycle events
    UserCreated {
        user_id: Uuid,
        email: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    UserRegistered {
        user_id: Uuid,
        registration_method: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    UserDeleted {
        user_id: Uuid,
        reason: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // State transition events
    StateTransition {
        user_id: Uuid,
        from_state: String,
        to_state: String,
        trigger: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Onboarding events
    OnboardingStarted {
        user_id: Uuid,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    OnboardingStepCompleted {
        user_id: Uuid,
        step: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    OnboardingCompleted {
        user_id: Uuid,
        total_duration_seconds: u64,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Device events
    DeviceRegistered {
        user_id: Uuid,
        device_id: Uuid,
        device_type: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    DeviceConnected {
        user_id: Uuid,
        device_id: Uuid,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    DeviceDisconnected {
        user_id: Uuid,
        device_id: Uuid,
        reason: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Rule events
    RuleCreated {
        user_id: Uuid,
        rule_id: Uuid,
        rule_type: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    RuleUpdated {
        user_id: Uuid,
        rule_id: Uuid,
        changes: serde_json::Value,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    RuleDeleted {
        user_id: Uuid,
        rule_id: Uuid,
        reason: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Activity events
    ActivityLogged {
        user_id: Uuid,
        activity_type: String,
        device_id: Uuid,
        duration_seconds: u64,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Security events
    SecurityAlert {
        user_id: Uuid,
        alert_type: String,
        severity: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    AuthenticationFailed {
        user_id: Option<Uuid>,
        attempt_details: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    // Payment events
    PaymentAttempted {
        user_id: Uuid,
        amount: f64,
        currency: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    PaymentCompleted {
        user_id: Uuid,
        payment_id: Uuid,
        amount: f64,
        currency: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },

    PaymentFailed {
        user_id: Uuid,
        payment_id: Uuid,
        reason: String,
        timestamp: DateTime<Utc>,
        metadata: serde_json::Value,
    },
}

impl DomainEvent {
    /// Get user_id from event (if applicable)
    pub fn user_id(&self) -> Option<Uuid> {
        match self {
            DomainEvent::UserCreated { user_id, .. } => Some(*user_id),
            DomainEvent::UserRegistered { user_id, .. } => Some(*user_id),
            DomainEvent::UserDeleted { user_id, .. } => Some(*user_id),
            DomainEvent::StateTransition { user_id, .. } => Some(*user_id),
            DomainEvent::OnboardingStarted { user_id, .. } => Some(*user_id),
            DomainEvent::OnboardingStepCompleted { user_id, .. } => Some(*user_id),
            DomainEvent::OnboardingCompleted { user_id, .. } => Some(*user_id),
            DomainEvent::DeviceRegistered { user_id, .. } => Some(*user_id),
            DomainEvent::DeviceConnected { user_id, .. } => Some(*user_id),
            DomainEvent::DeviceDisconnected { user_id, .. } => Some(*user_id),
            DomainEvent::RuleCreated { user_id, .. } => Some(*user_id),
            DomainEvent::RuleUpdated { user_id, .. } => Some(*user_id),
            DomainEvent::RuleDeleted { user_id, .. } => Some(*user_id),
            DomainEvent::ActivityLogged { user_id, .. } => Some(*user_id),
            DomainEvent::SecurityAlert { user_id, .. } => Some(*user_id),
            DomainEvent::AuthenticationFailed { user_id, .. } => *user_id,
            DomainEvent::PaymentAttempted { user_id, .. } => Some(*user_id),
            DomainEvent::PaymentCompleted { user_id, .. } => Some(*user_id),
            DomainEvent::PaymentFailed { user_id, .. } => Some(*user_id),
        }
    }

    /// Get timestamp from event
    pub fn timestamp(&self) -> DateTime<Utc> {
        match self {
            DomainEvent::UserCreated { timestamp, .. } => *timestamp,
            DomainEvent::UserRegistered { timestamp, .. } => *timestamp,
            DomainEvent::UserDeleted { timestamp, .. } => *timestamp,
            DomainEvent::StateTransition { timestamp, .. } => *timestamp,
            DomainEvent::OnboardingStarted { timestamp, .. } => *timestamp,
            DomainEvent::OnboardingStepCompleted { timestamp, .. } => *timestamp,
            DomainEvent::OnboardingCompleted { timestamp, .. } => *timestamp,
            DomainEvent::DeviceRegistered { timestamp, .. } => *timestamp,
            DomainEvent::DeviceConnected { timestamp, .. } => *timestamp,
            DomainEvent::DeviceDisconnected { timestamp, .. } => *timestamp,
            DomainEvent::RuleCreated { timestamp, .. } => *timestamp,
            DomainEvent::RuleUpdated { timestamp, .. } => *timestamp,
            DomainEvent::RuleDeleted { timestamp, .. } => *timestamp,
            DomainEvent::ActivityLogged { timestamp, .. } => *timestamp,
            DomainEvent::SecurityAlert { timestamp, .. } => *timestamp,
            DomainEvent::AuthenticationFailed { timestamp, .. } => *timestamp,
            DomainEvent::PaymentAttempted { timestamp, .. } => *timestamp,
            DomainEvent::PaymentCompleted { timestamp, .. } => *timestamp,
            DomainEvent::PaymentFailed { timestamp, .. } => *timestamp,
        }
    }
}

/// Event store - stores all domain events
pub struct EventStore {
    events: Arc<RwLock<Vec<StoredEvent>>>,
    user_events: Arc<RwLock<HashMap<Uuid, Vec<Uuid>>>>, // user_id -> event_ids
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredEvent {
    pub event_id: Uuid,
    pub event: DomainEvent,
    pub sequence_number: u64,
    pub stored_at: DateTime<Utc>,
}

impl EventStore {
    pub fn new() -> Self {
        Self {
            events: Arc::new(RwLock::new(Vec::new())),
            user_events: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Append a new event to the store
    pub fn append(&self, event: DomainEvent) -> EventResult<Uuid> {
        let event_id = Uuid::new_v4();
        let sequence_number = {
            let events = self
                .events
                .read()
                .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;
            events.len() as u64
        };

        let stored_event = StoredEvent {
            event_id,
            event: event.clone(),
            sequence_number,
            stored_at: Utc::now(),
        };

        // Store event
        {
            let mut events = self
                .events
                .write()
                .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;
            events.push(stored_event);
        }

        // Index by user
        if let Some(user_id) = event.user_id() {
            let mut user_events = self
                .user_events
                .write()
                .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;
            user_events
                .entry(user_id)
                .or_insert_with(Vec::new)
                .push(event_id);
        }

        Ok(event_id)
    }

    /// Get all events for a user
    pub fn get_user_events(&self, user_id: Uuid) -> EventResult<Vec<StoredEvent>> {
        let user_events = self
            .user_events
            .read()
            .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;

        let event_ids = user_events
            .get(&user_id)
            .ok_or_else(|| EventSourcingError::StoreError("User not found".to_string()))?;

        let events = self
            .events
            .read()
            .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;

        let user_events: Vec<StoredEvent> = events
            .iter()
            .filter(|e| event_ids.contains(&e.event_id))
            .cloned()
            .collect();

        Ok(user_events)
    }

    /// Get all events (for admin/debugging)
    pub fn get_all_events(&self) -> EventResult<Vec<StoredEvent>> {
        let events = self
            .events
            .read()
            .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;
        Ok(events.clone())
    }

    /// Replay events to reconstruct state
    pub fn replay<F, T>(&self, replay_fn: F) -> EventResult<T>
    where
        F: Fn(&[DomainEvent]) -> T,
    {
        let events = self
            .events
            .read()
            .map_err(|e| EventSourcingError::StoreError(format!("Lock error: {}", e)))?;

        let domain_events: Vec<DomainEvent> = events.iter().map(|e| e.event.clone()).collect();

        Ok(replay_fn(&domain_events))
    }

    /// Replay events for a specific user
    pub fn replay_user<F, T>(&self, user_id: Uuid, replay_fn: F) -> EventResult<T>
    where
        F: Fn(&[DomainEvent]) -> T,
    {
        let user_events = self.get_user_events(user_id)?;
        let domain_events: Vec<DomainEvent> = user_events.iter().map(|e| e.event.clone()).collect();

        Ok(replay_fn(&domain_events))
    }
}

/// Event projector - projects events to read models
pub struct EventProjector {
    event_store: Arc<EventStore>,
}

impl EventProjector {
    pub fn new(event_store: Arc<EventStore>) -> Self {
        Self { event_store }
    }

    /// Project user timeline from events
    pub fn project_user_timeline(&self, user_id: Uuid) -> EventResult<Vec<TimelineEvent>> {
        let events = self.event_store.get_user_events(user_id)?;

        let timeline: Vec<TimelineEvent> = events
            .iter()
            .map(|e| TimelineEvent {
                event_id: e.event_id,
                event_type: format!("{:?}", e.event),
                timestamp: e.event.timestamp(),
                description: self.event_description(&e.event),
            })
            .collect();

        Ok(timeline)
    }

    fn event_description(&self, event: &DomainEvent) -> String {
        match event {
            DomainEvent::UserCreated { email, .. } => format!("User created with email: {}", email),
            DomainEvent::UserRegistered {
                registration_method,
                ..
            } => {
                format!("User registered via {}", registration_method)
            }
            DomainEvent::StateTransition {
                from_state,
                to_state,
                ..
            } => {
                format!("State transition: {} → {}", from_state, to_state)
            }
            DomainEvent::OnboardingStepCompleted { step, .. } => {
                format!("Onboarding step completed: {}", step)
            }
            DomainEvent::DeviceConnected { device_id, .. } => {
                format!("Device connected: {}", device_id)
            }
            DomainEvent::SecurityAlert { alert_type, .. } => {
                format!("Security alert: {}", alert_type)
            }
            _ => "Event logged".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimelineEvent {
    pub event_id: Uuid,
    pub event_type: String,
    pub timestamp: DateTime<Utc>,
    pub description: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_event_store() {
        let store = EventStore::new();
        let user_id = Uuid::new_v4();

        let event = DomainEvent::UserCreated {
            user_id,
            email: "test@example.com".to_string(),
            timestamp: Utc::now(),
            metadata: serde_json::json!({}),
        };

        let event_id = store.append(event).unwrap();
        assert_ne!(event_id, Uuid::nil());

        let user_events = store.get_user_events(user_id).unwrap();
        assert_eq!(user_events.len(), 1);
    }

    #[test]
    fn test_event_replay() {
        let store = EventStore::new();
        let user_id = Uuid::new_v4();

        let event1 = DomainEvent::UserCreated {
            user_id,
            email: "test@example.com".to_string(),
            timestamp: Utc::now(),
            metadata: serde_json::json!({}),
        };

        let event2 = DomainEvent::UserRegistered {
            user_id,
            registration_method: "email".to_string(),
            timestamp: Utc::now(),
            metadata: serde_json::json!({}),
        };

        store.append(event1).unwrap();
        store.append(event2).unwrap();

        let count = store.replay(|events| events.len()).unwrap();
        assert_eq!(count, 2);
    }
}
