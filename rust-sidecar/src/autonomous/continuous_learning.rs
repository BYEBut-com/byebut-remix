//! Continuous Learning - Learn from executions and improve predictions
//!
//! COHESIÓN/DISREGACIÓN/INTUICIÓN - Learning Completo para Intuición de Alto Grado
//!
//! This module implements continuous learning:
//! - Track prediction accuracy
//! - Track healing success rate
//! - Record lessons learned
//! - Optimize thresholds based on data
//! - Auto-tune parameters for better predictions
//! - ✨ NEW: Learn from ambiguities, inconsistencies, trade-offs, edge cases

use crate::modules::console_alert_system::{AlertSeverity, AlertType, ConsoleAlertSystem};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::sync::RwLock;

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

/// Ambiguity record - Casos donde la decisión correcta no es clara
/// INTUICIÓN: Aprender de ambigüedades mejora la toma de decisiones en situaciones complejas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AmbiguityRecord {
    pub ambiguity_id: String,
    pub context: String,               // Contexto donde ocurrió la ambigüedad
    pub ambiguity_type: AmbiguityType, // Tipo de ambigüedad
    pub resolution: String,            // Cómo se resolvió (si se resolvió)
    pub resolution_confidence: f64,    // Confianza en la resolución (0-1)
    pub human_intervention: bool,      // Si requirió intervención humana
    pub timestamp: DateTime<Utc>,
}

/// Tipos de ambigüedades
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AmbiguityType {
    MultipleValidOptions, // Múltiples opciones válidas disponibles
    ConflictingSignals,   // Señales contradictorias entre módulos
    InsufficientContext,  // Contexto insuficiente para decidir
    UnclearRequirements,  // Requisitos ambiguos o contradictorios
    TradeoffConflict,     // Trade-off entre factores en conflicto
    EdgeCaseBehavior,     // Comportamiento en edge case inesperado
}

/// Inconsistency record - Situaciones donde datos/código contradicen lo esperado
/// INTUICIÓN: Detectar inconsistencias revela bugs o deuda técnica oculta
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InconsistencyRecord {
    pub inconsistency_id: String,
    pub inconsistency_type: InconsistencyType,
    pub expected: String, // Lo que se esperaba
    pub actual: String,   // Lo que se encontró
    pub severity: InconsistencySeverity,
    pub detected_by: String,        // Qué módulo detectó la inconsistencia
    pub resolved: bool,             // Si se resolvió
    pub resolution: Option<String>, // Cómo se resolvió
    pub timestamp: DateTime<Utc>,
}

/// Tipos de inconsistencias
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InconsistencyType {
    SchemaMismatch,         // Schema de base de datos vs código
    DocumentationDrift,     // Documentación vs implementación
    DataInvariantViolation, // Violación de invariante de datos
    StateMismatch,          // Estado inconsistente entre componentes
    ContractViolation,      // Violación de contrato entre módulos
    TypeMismatch,           // Tipo de dato incorrecto
}

/// Severidad de inconsistencia
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InconsistencySeverity {
    Info,     // Informativo, probablemente no problemático
    Warning,  // Puede causar problemas
    Error,    // Debe corregirse
    Critical, // Rompe el sistema
}

/// Trade-off record - Decisiones con múltiples factores en conflicto
/// INTUICIÓN: Aprender de trade-offs ayuda a tomar mejores decisiones en el futuro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TradeoffRecord {
    pub tradeoff_id: String,
    pub decision_context: String,     // Contexto de la decisión
    pub factors: Vec<TradeoffFactor>, // Factores en conflicto
    pub decision: String,             // Decisión tomada
    pub decision_rationale: String,   // Razonamiento de la decisión
    pub outcome: TradeoffOutcome,     // Resultado de la decisión
    pub outcome_confidence: f64,      // Confianza en que fue la decisión correcta
    pub timestamp: DateTime<Utc>,
}

/// Factor en un trade-off
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TradeoffFactor {
    pub factor_name: String,
    pub factor_value: f64,   // Valor numérico del factor
    pub factor_weight: f64,  // Peso relativo del factor (0-1)
    pub factor_type: String, // Tipo de factor (cost, quality, speed, etc.)
}

/// Resultado de un trade-off
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TradeoffOutcome {
    Positive, // La decisión fue correcta
    Negative, // La decisión fue incorrecta
    Mixed,    // Resultado mixto
    Unknown,  // Aún no se puede evaluar
}

/// Uncertainty record - Casos con baja confianza pero se debe actuar
/// INTUICIÓN: Aprender a manejar incertidumbre mejora la robustez
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UncertaintyRecord {
    pub uncertainty_id: String,
    pub uncertainty_source: String, // Fuente de incertidumbre
    pub uncertainty_level: f64,     // Nivel de incertidumbre (0-1)
    pub action_taken: String,       // Acción tomada a pesar de la incertidumbre
    pub action_rationale: String,   // Razonamiento de la acción
    pub result_correct: bool,       // Si la acción fue correcta
    pub timestamp: DateTime<Utc>,
}

/// Estadísticas de aprendizaje complejo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplexLearningStatistics {
    pub total_ambiguities: usize,
    pub ambiguities_resolved: usize,
    pub total_inconsistencies: usize,
    pub inconsistencies_resolved: usize,
    pub total_tradeoffs: usize,
    pub tradeoffs_positive: usize,
    pub total_uncertainties: usize,
    pub uncertainties_correct: usize,
}

/// Continuous Learning System
pub struct ContinuousLearning {
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
    prediction_accuracy: Vec<AccuracyRecord>,
    healing_success_rate: Vec<HealingRecord>,
    lessons_learned: Vec<LessonLearned>,
    // Thresholds for auto-tuning
    current_failure_threshold: f64,
    current_quality_threshold: f64,
    // Learning parameters
    _learning_rate: f64, // Reserved for future use
    min_samples_for_learning: usize,

    // INTUICIÓN: Learning complejo para alto grado de intuición
    ambiguities: Vec<AmbiguityRecord>,
    inconsistencies: Vec<InconsistencyRecord>,
    tradeoffs: Vec<TradeoffRecord>,
    uncertainties: Vec<UncertaintyRecord>,

    // Pattern repository for Loop 2
    pub pattern_repository: Arc<crate::autonomous::pattern_repository::PatternRepository>,
}

impl ContinuousLearning {
    /// Create a new continuous learning system
    pub fn new() -> Self {
        Self {
            console_alert_system: None,
            prediction_accuracy: Vec::new(),
            healing_success_rate: Vec::new(),
            lessons_learned: Vec::new(),
            current_failure_threshold: 0.7,  // Default threshold
            current_quality_threshold: 80.0, // Default threshold
            _learning_rate: 0.1,             // Conservative learning rate (reserved for future use)
            min_samples_for_learning: 10,    // Minimum samples before auto-tuning
            // INTUICIÓN: Inicializar vectores de aprendizaje complejo
            ambiguities: Vec::new(),
            inconsistencies: Vec::new(),
            tradeoffs: Vec::new(),
            uncertainties: Vec::new(),
            pattern_repository: Arc::new(
                crate::autonomous::pattern_repository::PatternRepository::new(),
            ),
        }
    }

    /// Set console alert system
    pub fn with_console_alert_system(
        mut self,
        console_alert_system: Arc<ConsoleAlertSystem>,
    ) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Record prediction accuracy
    pub fn record_prediction(
        &mut self,
        prediction_id: String,
        predicted_failure: bool,
        actual_failure: bool,
        confidence: f64,
    ) {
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
                format!(
                    "High-confidence prediction was incorrect (confidence: {:.1}%)",
                    confidence * 100.0
                ),
                AlertSeverity::Medium,
                vec![
                    format!("Predicted failure: {}", predicted_failure),
                    format!("Actual failure: {}", actual_failure),
                ],
            );
        }
    }

    /// Record healing attempt
    pub fn record_healing(
        &mut self,
        healing_id: String,
        failure_type: String,
        success: bool,
        attempts: u32,
        rollback_performed: bool,
        duration_ms: u64,
    ) {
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

            // Si hay un patrón asociado (simplificado: usamos el tipo de falla como ID), registrar falla
            self.pattern_repository.record_failure(&failure_type_clone);
        } else {
            // Si el healing fue exitoso, podríamos querer registrarlo,
            // pero para eso necesitamos la solución. Esto se maneja mejor en record_lesson.
        }
    }

    /// Record lesson learned
    pub fn record_lesson(
        &mut self,
        lesson_id: String,
        failure_type: String,
        root_cause: String,
        fix_applied: String,
        prevention_strategy: String,
    ) {
        let lesson_id_clone = lesson_id.clone();
        let failure_type_clone = failure_type.clone();
        let root_cause_clone = root_cause.clone();
        let prevention_strategy_clone = prevention_strategy.clone();
        let fix_applied_clone = fix_applied.clone();
        let fix_applied_for_pattern = fix_applied.clone();

        let lesson = LessonLearned {
            lesson_id,
            failure_type,
            root_cause,
            fix_applied: fix_applied_clone,
            prevention_strategy,
            timestamp: Utc::now(),
        };

        self.lessons_learned.push(lesson.clone());

        // Registrar como patrón de éxito (Loop 2)
        self.pattern_repository.record_success(
            &failure_type_clone,
            &root_cause_clone,
            fix_applied_for_pattern.as_str(),
        );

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
        let correct = self
            .prediction_accuracy
            .iter()
            .filter(|r| r.correct)
            .count();

        let accuracy = if total > 0 {
            correct as f64 / total as f64
        } else {
            0.0
        };

        let high_confidence_correct = self
            .prediction_accuracy
            .iter()
            .filter(|r| r.prediction_confidence > 0.8 && r.correct)
            .count();

        let high_confidence_total = self
            .prediction_accuracy
            .iter()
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
        let successful = self
            .healing_success_rate
            .iter()
            .filter(|r| r.success)
            .count();

        let success_rate = if total > 0 {
            successful as f64 / total as f64
        } else {
            0.0
        };

        let average_attempts = if total > 0 {
            self.healing_success_rate
                .iter()
                .map(|r| r.attempts)
                .sum::<u32>() as f64
                / total as f64
        } else {
            0.0
        };

        let rollback_rate = if total > 0 {
            self.healing_success_rate
                .iter()
                .filter(|r| r.rollback_performed)
                .count() as f64
                / total as f64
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

    /// Optimize thresholds based on historical data
    pub fn optimize_thresholds(&mut self) -> ThresholdOptimizationResult {
        if self.prediction_accuracy.len() < self.min_samples_for_learning {
            return ThresholdOptimizationResult {
                failure_threshold_changed: false,
                quality_threshold_changed: false,
                new_failure_threshold: self.current_failure_threshold,
                new_quality_threshold: self.current_quality_threshold,
                reason: format!(
                    "Insufficient data for optimization (need {}, have {})",
                    self.min_samples_for_learning,
                    self.prediction_accuracy.len()
                ),
            };
        }

        let mut failure_threshold_changed = false;
        let mut quality_threshold_changed = false;
        let mut reasons = Vec::new();

        // Optimize failure threshold based on prediction accuracy
        let accuracy_stats = self.get_prediction_accuracy();
        if accuracy_stats.accuracy < 0.8 {
            // If accuracy is low, lower threshold to be more conservative
            let new_threshold = (self.current_failure_threshold - 0.05).max(0.5);
            if new_threshold != self.current_failure_threshold {
                self.current_failure_threshold = new_threshold;
                failure_threshold_changed = true;
                reasons.push(format!(
                    "Lowered failure threshold to {:.2} due to low accuracy ({:.2})",
                    new_threshold, accuracy_stats.accuracy
                ));
            }
        } else if accuracy_stats.accuracy > 0.95 {
            // If accuracy is very high, can be more aggressive
            let new_threshold = (self.current_failure_threshold + 0.05).min(0.9);
            if new_threshold != self.current_failure_threshold {
                self.current_failure_threshold = new_threshold;
                failure_threshold_changed = true;
                reasons.push(format!(
                    "Raised failure threshold to {:.2} due to high accuracy ({:.2})",
                    new_threshold, accuracy_stats.accuracy
                ));
            }
        }

        // Optimize quality threshold based on healing success rate
        let healing_stats = self.get_healing_success_rate();
        if healing_stats.success_rate < 0.7 {
            // If healing success is low, lower quality threshold to catch more issues
            let new_threshold = (self.current_quality_threshold - 5.0).max(60.0);
            if new_threshold != self.current_quality_threshold {
                self.current_quality_threshold = new_threshold;
                quality_threshold_changed = true;
                reasons.push(format!(
                    "Lowered quality threshold to {:.1} due to low healing success ({:.2})",
                    new_threshold, healing_stats.success_rate
                ));
            }
        } else if healing_stats.success_rate > 0.9 {
            // If healing success is high, can raise quality threshold
            let new_threshold = (self.current_quality_threshold + 5.0).min(95.0);
            if new_threshold != self.current_quality_threshold {
                self.current_quality_threshold = new_threshold;
                quality_threshold_changed = true;
                reasons.push(format!(
                    "Raised quality threshold to {:.1} due to high healing success ({:.2})",
                    new_threshold, healing_stats.success_rate
                ));
            }
        }

        let reason = if reasons.is_empty() {
            "Thresholds are optimal based on current data".to_string()
        } else {
            reasons.join("; ")
        };

        let result = ThresholdOptimizationResult {
            failure_threshold_changed,
            quality_threshold_changed,
            new_failure_threshold: self.current_failure_threshold,
            new_quality_threshold: self.current_quality_threshold,
            reason,
        };

        if failure_threshold_changed || quality_threshold_changed {
            self.alert(
                format!("Thresholds optimized: {}", result.reason),
                AlertSeverity::Info,
                vec![
                    format!("Failure threshold: {:.2}", result.new_failure_threshold),
                    format!("Quality threshold: {:.1}", result.new_quality_threshold),
                ],
            );
        }

        result
    }

    /// Get current thresholds
    pub fn get_current_thresholds(&self) -> CurrentThresholds {
        CurrentThresholds {
            failure_threshold: self.current_failure_threshold,
            quality_threshold: self.current_quality_threshold,
        }
    }

    /// Manually set thresholds (for override)
    pub fn set_thresholds(&mut self, failure_threshold: f64, quality_threshold: f64) {
        self.current_failure_threshold = failure_threshold.clamp(0.5, 0.9);
        self.current_quality_threshold = quality_threshold.clamp(60.0, 95.0);

        self.alert(
            format!(
                "Thresholds manually set: failure={:.2}, quality={:.1}",
                self.current_failure_threshold, self.current_quality_threshold
            ),
            AlertSeverity::Medium,
            vec![],
        );
    }

    // ═════════════════════════════════════════════════════════════════════════════
    // INTUICIÓN: Métodos para aprendizaje complejo (ambigüedades, inconsistencias, etc.)
    // ═════════════════════════════════════════════════════════════════════════════

    /// Registrar ambigüedad - Casos donde la decisión correcta no es clara
    /// INTUICIÓN: Aprender de ambigüedades mejora la toma de decisiones en situaciones complejas
    pub fn record_ambiguity(
        &mut self,
        context: String,
        ambiguity_type: AmbiguityType,
        resolution: String,
        resolution_confidence: f64,
        human_intervention: bool,
    ) {
        let record = AmbiguityRecord {
            ambiguity_id: uuid::Uuid::new_v4().to_string(),
            context,
            ambiguity_type,
            resolution,
            resolution_confidence,
            human_intervention,
            timestamp: Utc::now(),
        };

        self.ambiguities.push(record.clone());

        // Alertar si requiere intervención humana frecuentemente
        if human_intervention {
            self.alert(
                format!(
                    "Ambiguity required human intervention: {}",
                    record.ambiguity_id
                ),
                AlertSeverity::Medium,
                vec![
                    format!("Type: {:?}", record.ambiguity_type),
                    format!("Context: {}", record.context),
                ],
            );
        }
    }

    /// Registrar inconsistencia - Situaciones donde datos/código contradicen lo esperado
    /// INTUICIÓN: Detectar inconsistencias revela bugs o deuda técnica oculta
    pub fn record_inconsistency(
        &mut self,
        inconsistency_type: InconsistencyType,
        expected: String,
        actual: String,
        severity: InconsistencySeverity,
        detected_by: String,
    ) {
        let inconsistency_type_clone = inconsistency_type.clone();
        let severity_clone = severity.clone();

        let record = InconsistencyRecord {
            inconsistency_id: uuid::Uuid::new_v4().to_string(),
            inconsistency_type,
            expected,
            actual,
            severity: severity_clone,
            detected_by,
            resolved: false,
            resolution: None,
            timestamp: Utc::now(),
        };

        self.inconsistencies.push(record.clone());

        // Alertar según severidad
        let alert_severity = match severity {
            InconsistencySeverity::Critical => AlertSeverity::Critical,
            InconsistencySeverity::Error => AlertSeverity::High,
            InconsistencySeverity::Warning => AlertSeverity::Medium,
            InconsistencySeverity::Info => AlertSeverity::Low,
        };

        self.alert(
            format!("Inconsistency detected: {:?}", inconsistency_type_clone),
            alert_severity,
            vec![
                format!("Expected: {}", record.expected),
                format!("Actual: {}", record.actual),
                format!("Detected by: {}", record.detected_by),
            ],
        );
    }

    /// Resolver una inconsistencia registrada
    pub fn resolve_inconsistency(&mut self, inconsistency_id: String, resolution: String) {
        if let Some(record) = self
            .inconsistencies
            .iter_mut()
            .find(|r| r.inconsistency_id == inconsistency_id)
        {
            record.resolved = true;
            record.resolution = Some(resolution.clone());

            self.alert(
                format!("Inconsistency resolved: {}", inconsistency_id),
                AlertSeverity::Info,
                vec![format!("Resolution: {}", resolution)],
            );
        }
    }

    /// Registrar trade-off - Decisiones con múltiples factores en conflicto
    /// INTUICIÓN: Aprender de trade-offs ayuda a tomar mejores decisiones en el futuro
    pub fn record_tradeoff(
        &mut self,
        decision_context: String,
        factors: Vec<TradeoffFactor>,
        decision: String,
        decision_rationale: String,
        outcome: TradeoffOutcome,
        outcome_confidence: f64,
    ) {
        let outcome_clone = outcome.clone();

        let record = TradeoffRecord {
            tradeoff_id: uuid::Uuid::new_v4().to_string(),
            decision_context,
            factors,
            decision,
            decision_rationale,
            outcome,
            outcome_confidence,
            timestamp: Utc::now(),
        };

        self.tradeoffs.push(record.clone());

        // Si el outcome fue negativo, registrar como lesson learned
        if matches!(outcome_clone, TradeoffOutcome::Negative) {
            self.alert(
                format!("Trade-off with negative outcome: {}", record.tradeoff_id),
                AlertSeverity::Medium,
                vec![
                    format!("Decision: {}", record.decision),
                    format!("Rationale: {}", record.decision_rationale),
                ],
            );
        }
    }

    /// Registrar incertidumbre - Casos con baja confianza pero se debe actuar
    /// INTUICIÓN: Aprender a manejar incertidumbre mejora la robustez
    pub fn record_uncertainty(
        &mut self,
        uncertainty_source: String,
        uncertainty_level: f64,
        action_taken: String,
        action_rationale: String,
        result_correct: bool,
    ) {
        let record = UncertaintyRecord {
            uncertainty_id: uuid::Uuid::new_v4().to_string(),
            uncertainty_source,
            uncertainty_level,
            action_taken,
            action_rationale,
            result_correct,
            timestamp: Utc::now(),
        };

        self.uncertainties.push(record.clone());

        // Si la acción fue incorrecta con alta incertidumbre, alertar
        if !result_correct && uncertainty_level > 0.7 {
            self.alert(
                format!(
                    "Action incorrect under high uncertainty: {}",
                    record.uncertainty_id
                ),
                AlertSeverity::High,
                vec![
                    format!("Uncertainty level: {:.2}", record.uncertainty_level),
                    format!("Action: {}", record.action_taken),
                ],
            );
        }
    }

    /// Obtener estadísticas de aprendizaje complejo
    pub fn get_complex_learning_stats(&self) -> ComplexLearningStatistics {
        let ambiguities_resolved = self
            .ambiguities
            .iter()
            .filter(|a| !a.resolution.is_empty())
            .count();

        let inconsistencies_resolved = self.inconsistencies.iter().filter(|i| i.resolved).count();

        let tradeoffs_positive = self
            .tradeoffs
            .iter()
            .filter(|t| matches!(t.outcome, TradeoffOutcome::Positive))
            .count();

        let uncertainties_correct = self
            .uncertainties
            .iter()
            .filter(|u| u.result_correct)
            .count();

        ComplexLearningStatistics {
            total_ambiguities: self.ambiguities.len(),
            ambiguities_resolved,
            total_inconsistencies: self.inconsistencies.len(),
            inconsistencies_resolved,
            total_tradeoffs: self.tradeoffs.len(),
            tradeoffs_positive,
            total_uncertainties: self.uncertainties.len(),
            uncertainties_correct,
        }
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

/// Result of threshold optimization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThresholdOptimizationResult {
    pub failure_threshold_changed: bool,
    pub quality_threshold_changed: bool,
    pub new_failure_threshold: f64,
    pub new_quality_threshold: f64,
    pub reason: String,
}

/// Current threshold values
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurrentThresholds {
    pub failure_threshold: f64,
    pub quality_threshold: f64,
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

/// Success Pattern Mining (Loop 2)
///
/// Analiza el historial de aprendizaje continuo y extrae patrones que
/// tienen alta tasa de éxito para aplicarlos proactivamente.
pub struct SuccessPatternMining {
    learning_system: Arc<RwLock<ContinuousLearning>>,
}

impl SuccessPatternMining {
    pub fn new(learning_system: Arc<RwLock<ContinuousLearning>>) -> Self {
        Self { learning_system }
    }

    /// Obtiene patrones exitosos para un dominio/tipo de falla específico
    pub fn get_patterns_for_domain(
        &self,
        domain: &str,
    ) -> Vec<crate::autonomous::pattern_repository::SuccessPattern> {
        if let Ok(system) = self.learning_system.read() {
            system.pattern_repository.get_active_patterns(domain)
        } else {
            Vec::new()
        }
    }
}
