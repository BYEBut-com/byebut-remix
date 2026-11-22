//! Ensemble Validation - Validación cruzada entre predictores
//!
//! Cuando múltiples predictores estiman el mismo fenómeno, sus predicciones
//! deben ser consistentes. Si divergen más allá del umbral configurado, la
//! predicción se marca como evidencia contradictoria.

use serde::{Deserialize, Serialize};

use super::core::{PredictionValidator, ValidationStatus};

/// Una predicción individual dentro del ensemble
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnsemblePrediction {
    pub predictor_name: String,
    /// Valor estimado (misma unidad/unidades comparables entre predictores)
    pub predicted_value: f64,
    pub confidence: f64,
}

/// Resultado de la validación del ensemble
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnsembleValidationResult {
    pub status: ValidationStatus,
    pub reason: Option<String>,
    /// Coeficiente de variación entre las predicciones del ensemble
    pub coefficient_of_variation: f64,
    /// Divergencia máxima relativa respecto a la media
    pub max_divergence: f64,
    /// Media ponderada por confianza de las predicciones
    pub weighted_mean: f64,
    pub prediction_count: usize,
}

/// Validador de ensembles de predictores
pub struct EnsembleValidator {
    /// Umbral de divergencia relativa máxima permitida (default 20%)
    pub max_divergence_threshold: f64,
    /// Umbral de coeficiente de variación (default 0.30, consistente con
    /// la detección de evidencia contradictoria del validator)
    pub max_cv_threshold: f64,
}

impl EnsembleValidator {
    pub fn new() -> Self {
        Self {
            max_divergence_threshold: 0.20,
            max_cv_threshold: 0.30,
        }
    }

    /// Valida la consistencia de un conjunto de predicciones del mismo fenómeno.
    /// Requiere al menos 2 predictores; con menos de 2 no hay nada que contrastar.
    pub fn validate_ensemble(
        &self,
        predictions: &[EnsemblePrediction],
    ) -> EnsembleValidationResult {
        if predictions.len() < 2 {
            return EnsembleValidationResult {
                status: ValidationStatus::InsufficientData,
                reason: Some(format!(
                    "Ensemble requires at least 2 predictors, got {}",
                    predictions.len()
                )),
                coefficient_of_variation: 0.0,
                max_divergence: 0.0,
                weighted_mean: predictions
                    .first()
                    .map(|p| p.predicted_value)
                    .unwrap_or(0.0),
                prediction_count: predictions.len(),
            };
        }

        // Media ponderada por confianza
        let total_weight: f64 = predictions.iter().map(|p| p.confidence.max(0.0)).sum();
        let weighted_mean = if total_weight > 0.0 {
            predictions
                .iter()
                .map(|p| p.predicted_value * p.confidence.max(0.0))
                .sum::<f64>()
                / total_weight
        } else {
            predictions.iter().map(|p| p.predicted_value).sum::<f64>() / predictions.len() as f64
        };

        // Media simple para coeficiente de variación (desponderada: mide dispersión real)
        let simple_mean =
            predictions.iter().map(|p| p.predicted_value).sum::<f64>() / predictions.len() as f64;

        let variance = predictions
            .iter()
            .map(|p| (p.predicted_value - simple_mean).powi(2))
            .sum::<f64>()
            / predictions.len() as f64;
        let std_dev = variance.sqrt();

        let coefficient_of_variation = if simple_mean.abs() > f64::EPSILON {
            std_dev / simple_mean.abs()
        } else {
            0.0
        };

        let max_divergence = predictions
            .iter()
            .map(|p| {
                if simple_mean.abs() > f64::EPSILON {
                    (p.predicted_value - simple_mean).abs() / simple_mean.abs()
                } else {
                    (p.predicted_value - simple_mean).abs()
                }
            })
            .fold(0.0, f64::max);

        let status = if coefficient_of_variation > self.max_cv_threshold
            || max_divergence > self.max_divergence_threshold
        {
            ValidationStatus::ContradictoryEvidence
        } else {
            ValidationStatus::Validated
        };

        let reason = if status == ValidationStatus::ContradictoryEvidence {
            Some(format!(
                "Predictor divergence exceeds threshold: CV={:.2} (max {:.2}), max_divergence={:.2} (max {:.2})",
                coefficient_of_variation, self.max_cv_threshold, max_divergence, self.max_divergence_threshold
            ))
        } else {
            None
        };

        EnsembleValidationResult {
            status,
            reason,
            coefficient_of_variation,
            max_divergence,
            weighted_mean,
            prediction_count: predictions.len(),
        }
    }

    /// Valida un ensemble y, si es consistente, produce un intervalo de
    /// confianza Wilson sobre la tasa de "acuerdo" entre predictores.
    ///
    /// El "éxito" de cada predictor se define como estar dentro del umbral de
    /// divergencia respecto a la media. Útil para reportar cuán confiable es
    /// el consenso del ensemble.
    pub fn consensus_confidence_interval(
        &self,
        predictions: &[EnsemblePrediction],
    ) -> Option<(f64, f64, u64)> {
        if predictions.len() < 2 {
            return None;
        }

        let simple_mean =
            predictions.iter().map(|p| p.predicted_value).sum::<f64>() / predictions.len() as f64;

        let mut agreements = 0u64;
        for p in predictions {
            let divergence = if simple_mean.abs() > f64::EPSILON {
                (p.predicted_value - simple_mean).abs() / simple_mean.abs()
            } else {
                (p.predicted_value - simple_mean).abs()
            };
            if divergence <= self.max_divergence_threshold {
                agreements += 1;
            }
        }

        let n = predictions.len() as u64;
        let (lo, hi) = PredictionValidator::wilson_score_interval(agreements, n, 0.95);
        Some((lo, hi, n))
    }
}

impl Default for EnsembleValidator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pred(name: &str, value: f64, confidence: f64) -> EnsemblePrediction {
        EnsemblePrediction {
            predictor_name: name.to_string(),
            predicted_value: value,
            confidence,
        }
    }

    #[test]
    fn test_consistent_ensemble_validated() {
        let v = EnsembleValidator::new();
        let preds = vec![
            pred("a", 100.0, 0.9),
            pred("b", 105.0, 0.85),
            pred("c", 98.0, 0.8),
        ];
        let r = v.validate_ensemble(&preds);
        assert_eq!(r.status, ValidationStatus::Validated);
        assert!(r.weighted_mean > 0.0);
    }

    #[test]
    fn test_divergent_ensemble_contradictory() {
        let v = EnsembleValidator::new();
        let preds = vec![pred("a", 100.0, 0.9), pred("b", 500.0, 0.8)];
        let r = v.validate_ensemble(&preds);
        assert_eq!(r.status, ValidationStatus::ContradictoryEvidence);
        assert!(r.reason.is_some());
    }

    #[test]
    fn test_single_predictor_insufficient() {
        let v = EnsembleValidator::new();
        let preds = vec![pred("a", 100.0, 0.9)];
        let r = v.validate_ensemble(&preds);
        assert_eq!(r.status, ValidationStatus::InsufficientData);
    }

    #[test]
    fn test_consensus_interval() {
        let v = EnsembleValidator::new();
        let preds = vec![
            pred("a", 100.0, 0.9),
            pred("b", 101.0, 0.9),
            pred("c", 500.0, 0.5),
        ];
        let ci = v.consensus_confidence_interval(&preds);
        assert!(ci.is_some());
        let (lo, hi, n) = ci
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(n, 3);
        assert!(lo >= 0.0 && hi <= 1.0 && lo <= hi);
    }
}
