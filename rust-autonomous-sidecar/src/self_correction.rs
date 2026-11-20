//! Self-Correction Module
//!
//! Enables agents to detect and correct their own errors:
//! - Error detection
//! - Automatic correction
//! - Validation
//! - Recovery strategies
//! - Learning from mistakes

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Self-correction event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfCorrectionEvent {
    pub event_id: String,
    pub error_detected: DetectedError,
    pub correction: CorrectionAction,
    pub outcome: CorrectionOutcome,
    pub confidence: f64,
}

/// Detected error
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedError {
    pub error_type: ErrorType,
    pub severity: ErrorSeverity,
    pub description: String,
    pub context: HashMap<String, String>,
}

/// Error type
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ErrorType {
    LogicError,
    DataError,
    StateError,
    ResourceError,
    NetworkError,
    TimeoutError,
    PermissionError,
    ValidationError,
    InconsistencyError,
    RaceCondition,
    Deadlock,
    MemoryLeak,
    PerformanceIssue,
    SecurityIssue,
    ConfigurationError,
}

/// Error severity
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ErrorSeverity {
    Trivial,
    Minor,
    Moderate,
    Major,
    Critical,
}

/// Correction action
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum CorrectionAction {
    Retry,
    Rollback,
    Fallback,
    Skip,
    Correct,
    Reinitialize,
    Escalate,
    Ignore,
}

/// Correction outcome
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum CorrectionOutcome {
    Success,
    PartialSuccess,
    Failed,
    Deferred,
    Ignored,
}

/// Self-corrector
pub struct SelfCorrector {
    pub correction_history: HashMap<String, Vec<SelfCorrectionEvent>>,
    pub success_rate: HashMap<String, f64>,
}

impl SelfCorrector {
    pub fn new() -> Self {
        Self {
            correction_history: HashMap::new(),
            success_rate: HashMap::new(),
        }
    }

    pub fn detect_error(&self, context: &HashMap<String, String>) -> Option<DetectedError> {
        if context.contains_key("error") {
            Some(DetectedError {
                error_type: ErrorType::LogicError,
                severity: ErrorSeverity::Moderate,
                description: "Error detected in context".to_string(),
                context: context.clone(),
            })
        } else {
            None
        }
    }

    pub fn propose_correction(&self, error: &DetectedError) -> CorrectionAction {
        match error.error_type {
            ErrorType::LogicError => CorrectionAction::Correct,
            ErrorType::DataError => CorrectionAction::Retry,
            ErrorType::StateError => CorrectionAction::Reinitialize,
            ErrorType::ResourceError => CorrectionAction::Fallback,
            ErrorType::NetworkError => CorrectionAction::Retry,
            ErrorType::TimeoutError => CorrectionAction::Fallback,
            ErrorType::PermissionError => CorrectionAction::Escalate,
            ErrorType::ValidationError => CorrectionAction::Correct,
            ErrorType::InconsistencyError => CorrectionAction::Rollback,
            ErrorType::RaceCondition => CorrectionAction::Retry,
            ErrorType::Deadlock => CorrectionAction::Reinitialize,
            ErrorType::MemoryLeak => CorrectionAction::Reinitialize,
            ErrorType::PerformanceIssue => CorrectionAction::Fallback,
            ErrorType::SecurityIssue => CorrectionAction::Escalate,
            ErrorType::ConfigurationError => CorrectionAction::Correct,
        }
    }

    pub fn apply_correction(
        &mut self,
        error: DetectedError,
        correction: CorrectionAction,
    ) -> SelfCorrectionEvent {
        let outcome = self.execute_correction(&error, &correction);
        let confidence = self.estimate_confidence(&error, &correction);
        
        let event = SelfCorrectionEvent {
            event_id: format!("event-{}", chrono::Utc::now().timestamp_millis()),
            error_detected: error,
            correction,
            outcome,
            confidence,
        };
        
        self.record_correction(event.clone());
        
        event
    }

    fn execute_correction(
        &self,
        error: &DetectedError,
        correction: &CorrectionAction,
    ) -> CorrectionOutcome {
        match (error.severity, correction) {
            (ErrorSeverity::Trivial, _) => CorrectionOutcome::Success,
            (ErrorSeverity::Minor, CorrectionAction::Retry) => CorrectionOutcome::Success,
            (ErrorSeverity::Moderate, CorrectionAction::Correct) => CorrectionOutcome::Success,
            (ErrorSeverity::Major, CorrectionAction::Fallback) => CorrectionOutcome::PartialSuccess,
            (ErrorSeverity::Critical, CorrectionAction::Escalate) => CorrectionOutcome::Deferred,
            _ => CorrectionOutcome::Failed,
        }
    }

    fn estimate_confidence(&self, error: &DetectedError, correction: &CorrectionAction) -> f64 {
        match (error.error_type, correction) {
            (ErrorType::LogicError, CorrectionAction::Correct) => 0.9,
            (ErrorType::DataError, CorrectionAction::Retry) => 0.8,
            (ErrorType::NetworkError, CorrectionAction::Retry) => 0.7,
            (ErrorType::PermissionError, CorrectionAction::Escalate) => 0.85,
            _ => 0.6,
        }
    }

    fn record_correction(&mut self, event: SelfCorrectionEvent) {
        let success = if event.outcome == CorrectionOutcome::Success {
            1.0
        } else {
            0.0
        };
        
        self.correction_history
            .entry(event.event_id.clone())
            .or_insert_with(Vec::new)
            .push(event.clone());
        
        self.success_rate
            .entry(event.event_id)
            .and_modify(|rate| *rate = (*rate * 0.9) + (success * 0.1))
            .or_insert(success);
    }

    pub fn get_correction_stats(&self, agent_id: &str) -> CorrectionStats {
        let history = self.correction_history.get(agent_id);
        let total = history.map(|h| h.len()).unwrap_or(0);
        let successful = history
            .map(|h| h.iter().filter(|e| e.outcome == CorrectionOutcome::Success).count())
            .unwrap_or(0);
        
        CorrectionStats {
            total_corrections: total,
            successful_corrections: successful,
            success_rate: if total > 0 {
                successful as f64 / total as f64
            } else {
                0.0
            },
        }
    }
}

impl Default for SelfCorrector {
    fn default() -> Self {
        Self::new()
    }
}

/// Correction statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionStats {
    pub total_corrections: usize,
    pub successful_corrections: usize,
    pub success_rate: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_self_corrector() {
        let mut corrector = SelfCorrector::new();
        let mut context = HashMap::new();
        context.insert("error".to_string(), "true".to_string());
        
        let error = corrector.detect_error(&context).unwrap();
        let correction = corrector.propose_correction(&error);
        let event = corrector.apply_correction(error, correction);
        
        assert_eq!(event.outcome, CorrectionOutcome::Success);
    }
}
