//! Real-Time Intelligence Module
//!
//! Real-time processing capabilities for the swarm:
//! - Event streaming
//! - Complex event processing
//! - Stream processing
//! - Real-time analytics
//! - Low-latency predictions
//! - Reactive programming

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Event type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Hash, Eq)]
pub enum EventType {
    // System events
    SystemStartup,
    SystemShutdown,
    SystemFailure,
    SystemRecovery,
    SystemAlert,
    SystemWarning,
    SystemInfo,
    SystemDebug,
    SystemTrace,
    SystemMetric,

    // Network events
    NetworkConnection,
    NetworkDisconnection,
    NetworkError,
    NetworkWarning,
    NetworkInfo,
    NetworkTraffic,
    NetworkLatency,
    NetworkPacket,
    NetworkFlow,
    NetworkRoute,

    // Application events
    ApplicationStart,
    ApplicationStop,
    ApplicationPause,
    ApplicationResume,
    ApplicationError,
    ApplicationWarning,
    ApplicationInfo,
    ApplicationDebug,
    ApplicationTrace,
    ApplicationMetric,

}

/// Event severity
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum EventSeverity {
    Trace,
    Debug,
    Info,
    Warning,
    Error,
    Critical,
    Fatal,
}

/// Event payload
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventPayload {
    pub data: serde_json::Value,
    pub metadata: HashMap<String, String>,
}

/// Event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub id: String,
    pub event_type: EventType,
    pub severity: EventSeverity,
    pub timestamp: String,
    pub source: String,
    pub payload: EventPayload,
    pub correlation_id: Option<String>,
    pub causation_id: Option<String>,
}

/// Event processor trait
pub trait EventProcessor: Send + Sync {
    fn process(&self, event: &Event) -> Result<(), String>;
    fn can_handle(&self, event_type: &EventType) -> bool;
}

/// Event stream
pub struct EventStream {
    pub name: String,
    pub processors: Vec<Box<dyn EventProcessor>>,
}

impl EventStream {
    pub fn new(name: String) -> Self {
        Self {
            name,
            processors: Vec::new(),
        }
    }

    pub fn add_processor(&mut self, processor: Box<dyn EventProcessor>) {
        self.processors.push(processor);
    }

    pub fn publish(&self, event: Event) -> Result<(), String> {
        for processor in &self.processors {
            if processor.can_handle(&event.event_type) {
                processor.process(&event)?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_event_severity_ordering() {
        assert!(EventSeverity::Fatal > EventSeverity::Critical);
        assert!(EventSeverity::Critical > EventSeverity::Error);
        assert!(EventSeverity::Error > EventSeverity::Warning);
        assert!(EventSeverity::Warning > EventSeverity::Info);
        assert!(EventSeverity::Info > EventSeverity::Debug);
        assert!(EventSeverity::Debug > EventSeverity::Trace);
    }

    #[test]
    fn test_event_stream() {
        let mut stream = EventStream::new("test".to_string());
        let event = Event {
            id: "1".to_string(),
            event_type: EventType::SystemStartup,
            severity: EventSeverity::Info,
            timestamp: "2024-01-01T00:00:00Z".to_string(),
            source: "test".to_string(),
            payload: EventPayload {
                data: serde_json::json!({}),
                metadata: HashMap::new(),
            },
            correlation_id: None,
            causation_id: None,
        };
        assert!(stream.publish(event).is_ok());
    }
}
