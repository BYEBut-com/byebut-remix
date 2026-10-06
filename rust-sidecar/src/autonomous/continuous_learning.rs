//! Continuous Learning - Learn from executions and improve predictions
//!
//! This module implements continuous learning:
//! - Track prediction accuracy
//! - Track healing success rate
//! - Record lessons learned
//! - Optimize thresholds based on data

use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use std::sync::Arc;
use crate::modules::console_alert_system::{ConsoleAlertSystem, AlertType, AlertSeverity};

/// Accuracy record for prediction tracking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccuracyRecord {
    pub prediction_id: String,
    pub predicted_failure: bool,
    pub actual_failure: bool,
    pub prediction_confidence: f64,
    pub correct: bool,
    pub timestamp: DateTime<Utc>,
}

/// Healing record for success rate tracking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingRecord {
    pub healing_id: String,
    pub failure_type: String,
    pub success: bool,
    pub attempts: u32,
    pub rollback_performed: bool,
    pub duration_ms: u64,
    pub timestamp: DateTime<Utc>,
}

/// Lesson learned from execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LessonLearned {
    pub lesson_id: String,
    pub failure_type: String,
    pub root_cause: String,
    pub fix_applied: String,
    pub prevention_strategy: String,
    pub timestamp: DateTime<Utc>,
}

/// Continuous Learning System
pub struct ContinuousLearning {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    prediction_accuracy: Vec<AccuracyRecord>,
    healing_success_rate: Vec<HealingRecord>,
    lessons_learned: Vec<LessonLearned>,
}

impl ContinuousLearning {
    /// Create a new continuous learning system
    pub fn new() -> Self {
        Self {
            console_alert_system: None,
            prediction_accuracy: Vec::new(),
            healing_success_rate: Vec::new(),
            lessons_learned: Vec::new(),
        }
    }

    /// Set console alert system
    pub fn with_console_alert_system(mut self, console_alert_system: Arc<ConsoleAlertSystem>) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Record prediction accuracy
    pub fn record_prediction(&mut self, prediction_id: String, predicted_failure: bool, actual_failure: bool, confidence: f64) {
        let correct = predicted_failure == actual_failure;
        
        let record = AccuracyRecord {
            prediction_id,
            predicted_failure,
            actual_failure,
            prediction_confidence: confidence,
            correct,
            timestamp: Utc::now(),
        };

        self.prediction_accuracy.push(record.clone());

        // Alert if accuracy drops below threshold
        if !correct && confidence > 0.8 {
            self.alert(
                format!("High-confidence prediction was incorrect (confidence: {:.1}%)", confidence * 100.0),
                AlertSeverity::Medium,
                vec![
                    format!("Predicted failure: {}", predicted_failure),
                    format!("Actual failure: {}", actual_failure),
                ],
            );
        }
    }

    /// Record healing attempt
    pub fn record_healing(&mut self, healing_id: String, failure_type: String, success: bool, attempts: u32, rollback_performed: bool, duration_ms: u64) {
        let failure_type_clone = failure_type.clone();
        let record = HealingRecord {
            healing_id,
            failure_type,
            success,
            attempts,
            rollback_performed,
            duration_ms,
            timestamp: Utc::now(),
        };

        self.healing_success_rate.push(record.clone());

        if !success {
            self.alert(
                format!("Healing failed for failure type: {}", failure_type_clone),
                AlertSeverity::High,
                vec![
                    format!("Attempts: {}", attempts),
                    format!("Rollback performed: {}", rollback_performed),
                ],
            );
        }
    }

    /// Record lesson learned
    pub fn record_lesson(&mut self, lesson_id: String, failure_type: String, root_cause: String, fix_applied: String, prevention_strategy: String) {
        let lesson_id_clone = lesson_id.clone();
        let failure_type_clone = failure_type.clone();
        let root_cause_clone = root_cause.clone();
        let prevention_strategy_clone = prevention_strategy.clone();
        
        let lesson = LessonLearned {
            lesson_id,
            failure_type,
            root_cause,
            fix_applied,
            prevention_strategy,
            timestamp: Utc::now(),
        };

        self.lessons_learned.push(lesson.clone());

        self.alert(
            format!("New lesson learned: {}", lesson_id_clone),
            AlertSeverity::Low,
            vec![
                format!("Failure type: {}", failure_type_clone),
                format!("Root cause: {}", root_cause_clone),
                format!("Prevention: {}", prevention_strategy_clone),
            ],
        );
    }

    /// Get prediction accuracy statistics
    pub fn get_prediction_accuracy(&self) -> AccuracyStatistics {
        let total = self.prediction_accuracy.len();
        let correct = self.prediction_accuracy.iter()
            .filter(|r| r.correct)
            .count();
        
        let accuracy = if total > 0 {
            correct as f64 / total as f64
        } else {
            0.0
        };

        let high_confidence_correct = self.prediction_accuracy.iter()
            .filter(|r| r.prediction_confidence > 0.8 && r.correct)
            .count();
        
        let high_confidence_total = self.prediction_accuracy.iter()
            .filter(|r| r.prediction_confidence > 0.8)
            .count();

        let high_confidence_accuracy = if high_confidence_total > 0 {
            high_confidence_correct as f64 / high_confidence_total as f64
        } else {
            0.0
        };

        AccuracyStatistics {
            total_predictions: total,
            correct_predictions: correct,
            accuracy,
            high_confidence_accuracy,
        }
    }

    /// Get healing success rate statistics
    pub fn get_healing_success_rate(&self) -> HealingStatistics {
        let total = self.healing_success_rate.len();
        let successful = self.healing_success_rate.iter()
            .filter(|r| r.success)
            .count();
        
        let success_rate = if total > 0 {
            successful as f64 / total as f64
        } else {
            0.0
        };

        let average_attempts = if total > 0 {
            self.healing_success_rate.iter()
                .map(|r| r.attempts)
                .sum::<u32>() as f64 / total as f64
        } else {
            0.0
        };

        let rollback_rate = if total > 0 {
            self.healing_success_rate.iter()
                .filter(|r| r.rollback_performed)
                .count() as f64 / total as f64
        } else {
            0.0
        };

        HealingStatistics {
            total_healings: total,
            successful_healings: successful,
            success_rate,
            average_attempts,
            rollback_rate,
        }
    }

    /// Get lessons learned by failure type
    pub fn get_lessons_by_type(&self, failure_type: &str) -> Vec<LessonLearned> {
        self.lessons_learned
            .iter()
            .filter(|l| l.failure_type == failure_type)
            .cloned()
            .collect()
    }

    /// Get all lessons learned
    pub fn get_all_lessons(&self) -> Vec<LessonLearned> {
        self.lessons_learned.clone()
    }

    /// Alert about learning events
    fn alert(&self, message: String, severity: AlertSeverity, details: Vec<String>) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::Learning,
                severity,
                "ContinuousLearning".to_string(),
                message,
            )
            .with_details(details);

            alert_system.add_alert(alert);
        }
    }
}

/// Accuracy statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccuracyStatistics {
    pub total_predictions: usize,
    pub correct_predictions: usize,
    pub accuracy: f64,
    pub high_confidence_accuracy: f64,
}

/// Healing statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealingStatistics {
    pub total_healings: usize,
    pub successful_healings: usize,
    pub success_rate: f64,
    pub average_attempts: f64,
    pub rollback_rate: f64,
}

impl Default for ContinuousLearning {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_continuous_learning_creation() {
        let learning = ContinuousLearning::new();
        assert_eq!(learning.prediction_accuracy.len(), 0);
        assert_eq!(learning.healing_success_rate.len(), 0);
        assert_eq!(learning.lessons_learned.len(), 0);
    }

    #[test]
    fn test_record_prediction() {
        let mut learning = ContinuousLearning::new();
        learning.record_prediction("test-1".to_string(), true, true, 0.9);
        assert_eq!(learning.prediction_accuracy.len(), 1);
        assert!(learning.prediction_accuracy[0].correct);
    }

    #[test]
    fn test_record_lesson() {
        let mut learning = ContinuousLearning::new();
        learning.record_lesson(
            "lesson-1".to_string(),
            "Runtime".to_string(),
            "Null pointer".to_string(),
            "Add null check".to_string(),
            "Use Option type".to_string(),
        );
        assert_eq!(learning.lessons_learned.len(), 1);
    }
}
