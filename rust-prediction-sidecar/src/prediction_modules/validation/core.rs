//! Prediction Validation Layer - Capa de Validación de Predicciones
//!
//! Port del módulo legacy `rust-sidecar/src/modules/prediction_validation_layer.rs`
//! al crate vivo `rust-prediction-sidecar` (miembro del workspace Cargo).
//!
//! Política:
//! - NO especulación
//! - Solo datos reales validados
//! - Física y matemática probadas
//! - Intervalos de confianza estadísticos (Wilson score interval real)
//! - Fuentes de datos con referencias
//! - Configuración por dominio (legislativo, mercado, operacional, biológico)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Estado de validación de una predicción
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ValidationStatus {
    #[default]
    InsufficientData,
    Validated,
    HighUncertainty,
    ContradictoryEvidence,
    Failed,
}

/// Dominio de predicción para configuración diferenciada
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionDomain {
    Legislative,  // Requiere alta confianza, múltiples fuentes
    Market,       // Tolerancia media, fuentes externas
    Operational,  // Baja tolerancia, datos internos
    Biological,   // Alta confianza, datos médicos
}

/// Configuración de validación por dominio
#[derive(Debug, Clone)]
pub struct ValidationConfig {
    pub minimum_sources: u32,
    pub max_data_age_days: u64,
    pub min_confidence: f64,
    pub domain: PredictionDomain,
}

impl ValidationConfig {
    pub fn for_domain(domain: PredictionDomain) -> Self {
        match domain {
            PredictionDomain::Legislative => Self {
                minimum_sources: 3,
                max_data_age_days: 180,
                min_confidence: 0.85,
                domain,
            },
            PredictionDomain::Market => Self {
                minimum_sources: 2,
                max_data_age_days: 365,
                min_confidence: 0.70,
                domain,
            },
            PredictionDomain::Operational => Self {
                minimum_sources: 1,
                max_data_age_days: 7,
                min_confidence: 0.60,
                domain,
            },
            PredictionDomain::Biological => Self {
                minimum_sources: 2,
                max_data_age_days: 90,
                min_confidence: 0.90,
                domain,
            },
        }
    }
}

/// Fuente de datos validada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSource {
    pub name: String,
    pub url: String,
    pub retrieval_date: DateTime<Utc>,
    pub data_points: Vec<String>,
    pub is_validated: bool,
}

/// Metodología de cálculo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Methodology {
    pub formula: String,
    pub formula_reference: String,
    pub input_parameters: HashMap<String, serde_json::Value>,
    pub is_proven: bool,
}

/// Intervalo de confianza
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfidenceInterval {
    pub value: f64,
    pub interval: (f64, f64),
    pub sample_size: u64,
    pub method: String,
}

/// Margen de error
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ErrorMargin {
    pub absolute: f64,
    pub relative: f64,
    pub unit: String,
}

/// Resultado de validación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub status: ValidationStatus,
    pub reason: Option<String>,
    pub data_sources: Vec<DataSource>,
    pub methodology: Option<Methodology>,
    pub confidence: Option<ConfidenceInterval>,
    pub error_margin: Option<ErrorMargin>,
    pub assumptions: Vec<String>,
}

/// Validador de predicciones
pub struct PredictionValidator {
    config: ValidationConfig,
}

impl PredictionValidator {
    pub fn new() -> Self {
        Self {
            config: ValidationConfig::for_domain(PredictionDomain::Market),
        }
    }

    pub fn for_domain(domain: PredictionDomain) -> Self {
        Self {
            config: ValidationConfig::for_domain(domain),
        }
    }

    /// Calcular Wilson score interval real (sin umbrales arbitrarios)
    pub fn wilson_score_interval(successes: u64, n: u64, confidence: f64) -> (f64, f64) {
        if n == 0 {
            return (0.0, 1.0);
        }
        let z = match confidence {
            c if (c - 0.90).abs() < f64::EPSILON => 1.645,
            c if (c - 0.99).abs() < f64::EPSILON => 2.576,
            _ => 1.96,
        };
        let n_f = n as f64;
        let p = successes as f64 / n_f;
        let denominator = 1.0 + z * z / n_f;
        let center = (p + z * z / (2.0 * n_f)) / denominator;
        let margin =
            z * ((p * (1.0 - p) + z * z / (4.0 * n_f)) / n_f).sqrt() / denominator;
        (center - margin, center + margin)
    }

    /// Valida que haya suficientes fuentes de datos
    pub fn validate_data_sources(&self, sources: Vec<DataSource>) -> ValidationResult {
        if sources.is_empty() {
            return ValidationResult {
                status: ValidationStatus::InsufficientData,
                reason: Some("No data sources provided".to_string()),
                data_sources: vec![],
                methodology: None,
                confidence: None,
                error_margin: None,
                assumptions: vec![],
            };
        }

        let validated_sources: Vec<DataSource> = sources
            .into_iter()
            .filter(|s| s.is_validated)
            .collect();

        if validated_sources.len() < self.config.minimum_sources as usize {
            return ValidationResult {
                status: ValidationStatus::InsufficientData,
                reason: Some(format!(
                    "Insufficient validated data sources: {}/{} required for {:?}",
                    validated_sources.len(),
                    self.config.minimum_sources,
                    self.config.domain
                )),
                data_sources: validated_sources,
                methodology: None,
                confidence: None,
                error_margin: None,
                assumptions: vec![],
            };
        }

        // Verificar frescura de datos
        let now = Utc::now();
        let recent_sources: Vec<DataSource> = validated_sources
            .into_iter()
            .filter(|s| {
                let age_days = (now - s.retrieval_date).num_days();
                age_days <= self.config.max_data_age_days as i64
            })
            .collect();

        if recent_sources.is_empty() {
            return ValidationResult {
                status: ValidationStatus::InsufficientData,
                reason: Some(format!(
                    "All data sources are older than {} days for {:?}",
                    self.config.max_data_age_days,
                    self.config.domain
                )),
                data_sources: recent_sources,
                methodology: None,
                confidence: None,
                error_margin: None,
                assumptions: vec![],
            };
        }

        ValidationResult {
            status: ValidationStatus::Validated,
            reason: None,
            data_sources: recent_sources,
            methodology: None,
            confidence: None,
            error_margin: None,
            assumptions: vec![],
        }
    }

    /// Valida la metodología (fórmulas probadas)
    pub fn validate_methodology(&self, methodology: Methodology) -> ValidationResult {
        if !methodology.is_proven {
            return ValidationResult {
                status: ValidationStatus::Failed,
                reason: Some("Formula is not mathematically proven".to_string()),
                data_sources: vec![],
                methodology: Some(methodology),
                confidence: None,
                error_margin: None,
                assumptions: vec![],
            };
        }

        if methodology.formula_reference.is_empty() {
            return ValidationResult {
                status: ValidationStatus::Failed,
                reason: Some("No formula reference provided".to_string()),
                data_sources: vec![],
                methodology: Some(methodology),
                confidence: None,
                error_margin: None,
                assumptions: vec![],
            };
        }

        ValidationResult {
            status: ValidationStatus::Validated,
            reason: None,
            data_sources: vec![],
            methodology: Some(methodology),
            confidence: None,
            error_margin: None,
            assumptions: vec![],
        }
    }

    /// Valida el intervalo de confianza (debe ser calculado, no hardcoded)
    pub fn validate_confidence(&self, confidence: ConfidenceInterval) -> ValidationResult {
        if confidence.sample_size < 10 {
            return ValidationResult {
                status: ValidationStatus::HighUncertainty,
                reason: Some(format!(
                    "Sample size too small: {} (minimum 10)",
                    confidence.sample_size
                )),
                data_sources: vec![],
                methodology: None,
                confidence: Some(confidence),
                error_margin: None,
                assumptions: vec![],
            };
        }

        if confidence.value < self.config.min_confidence {
            return ValidationResult {
                status: ValidationStatus::HighUncertainty,
                reason: Some(format!(
                    "Confidence too low: {:.2}% (minimum {:.0}% for {:?})",
                    confidence.value * 100.0,
                    self.config.min_confidence * 100.0,
                    self.config.domain
                )),
                data_sources: vec![],
                methodology: None,
                confidence: Some(confidence),
                error_margin: None,
                assumptions: vec![],
            };
        }

        // Verificar que el intervalo sea razonable
        let interval_width = confidence.interval.1 - confidence.interval.0;
        let relative_width = interval_width / confidence.value;

        if relative_width > 0.5 {
            return ValidationResult {
                status: ValidationStatus::HighUncertainty,
                reason: Some(format!(
                    "Confidence interval too wide: {:.2}% of predicted value",
                    relative_width * 100.0
                )),
                data_sources: vec![],
                methodology: None,
                confidence: Some(confidence),
                error_margin: None,
                assumptions: vec![],
            };
        }

        ValidationResult {
            status: ValidationStatus::Validated,
            reason: None,
            data_sources: vec![],
            methodology: None,
            confidence: Some(confidence),
            error_margin: None,
            assumptions: vec![],
        }
    }

    /// Valida completo una predicción
    #[allow(clippy::too_many_arguments)]
    pub fn validate_prediction(
        &self,
        data_sources: Vec<DataSource>,
        methodology: Methodology,
        confidence: ConfidenceInterval,
        error_margin: ErrorMargin,
        assumptions: Vec<String>,
    ) -> ValidationResult {
        let data_validation = self.validate_data_sources(data_sources);
        if data_validation.status != ValidationStatus::Validated {
            return data_validation;
        }

        let method_validation = self.validate_methodology(methodology.clone());
        if method_validation.status != ValidationStatus::Validated {
            return method_validation;
        }

        let confidence_validation = self.validate_confidence(confidence.clone());
        if confidence_validation.status != ValidationStatus::Validated {
            return confidence_validation;
        }

        if error_margin.relative > 0.5 {
            return ValidationResult {
                status: ValidationStatus::HighUncertainty,
                reason: Some(format!(
                    "Error margin too high: {:.2}% (maximum 50%)",
                    error_margin.relative * 100.0
                )),
                data_sources: data_validation.data_sources,
                methodology: Some(methodology),
                confidence: Some(confidence),
                error_margin: Some(error_margin),
                assumptions,
            };
        }

        ValidationResult {
            status: ValidationStatus::Validated,
            reason: None,
            data_sources: data_validation.data_sources,
            methodology: Some(methodology),
            confidence: Some(confidence),
            error_margin: Some(error_margin),
            assumptions,
        }
    }

    /// Detecta evidencia contradictoria entre fuentes (coeficiente de variación real)
    pub fn detect_contradictory_evidence(&self, sources: &[DataSource]) -> Option<String> {
        if sources.len() < 2 {
            return None;
        }

        let values: Vec<f64> = sources
            .iter()
            .flat_map(|s| parse_numeric_values(&s.data_points))
            .collect();

        if values.len() < 2 {
            return None;
        }

        let mean = values.iter().sum::<f64>() / values.len() as f64;
        let variance = values
            .iter()
            .map(|v| (v - mean).powi(2))
            .sum::<f64>()
            / values.len() as f64;
        let std_dev = variance.sqrt();

        let coefficient_of_variation = if mean > 0.0 {
            std_dev / mean
        } else {
            0.0
        };

        if coefficient_of_variation > 0.3 {
            Some(format!(
                "High variation in data sources: CV={:.2} (threshold 0.30)",
                coefficient_of_variation
            ))
        } else {
            None
        }
    }

    /// Valida una predicción incluyendo detección de evidencia contradictoria
    pub fn validate_prediction_with_contradiction_check(
        &self,
        data_sources: Vec<DataSource>,
        methodology: Methodology,
        confidence: ConfidenceInterval,
        error_margin: ErrorMargin,
        assumptions: Vec<String>,
    ) -> ValidationResult {
        if let Some(contradiction) = self.detect_contradictory_evidence(&data_sources) {
            return ValidationResult {
                status: ValidationStatus::ContradictoryEvidence,
                reason: Some(contradiction),
                data_sources,
                methodology: Some(methodology.clone()),
                confidence: Some(confidence.clone()),
                error_margin: Some(error_margin.clone()),
                assumptions,
            };
        }

        self.validate_prediction(data_sources, methodology, confidence, error_margin, assumptions)
    }
}

impl Default for PredictionValidator {
    fn default() -> Self {
        Self::new()
    }
}

/// Helper para parsear valores numéricos de strings.
///
/// Soporta dos formatos:
/// 1. String puramente numérico (tras limpiar símbolos como `$`, `%`, `,`, `B`, `M`, `K`)
/// 2. String con texto + número embebido (ej. `"market_size: $166.6B"`, `"confidence: 87%"`)
///    → extrae la primera secuencia numérica encontrada.
fn parse_numeric_values(data_points: &[String]) -> Vec<f64> {
    data_points
        .iter()
        .filter_map(|s| {
            let cleaned = s.replace(['$', '%', ',', 'B', 'M', 'K'], "");
            let trimmed = cleaned.trim();
            if let Ok(v) = trimmed.parse::<f64>() {
                return Some(v);
            }
            // Extraer primer número embebido en texto. El número debe
            // comenzar con dígito o signo seguido de dígito (evita que
            // letras como 'e' en "market" disparen el parseo).
            let chars: Vec<char> = trimmed.chars().collect();
            let mut start_idx = None;
            for (i, &c) in chars.iter().enumerate() {
                if c.is_ascii_digit()
                    || ((c == '-' || c == '+')
                        && chars.get(i + 1).is_some_and(|n| n.is_ascii_digit()))
                {
                    start_idx = Some(i);
                    break;
                }
            }
            let Some(start) = start_idx else {
                return None;
            };
            let mut num = String::new();
            for &c in &chars[start..] {
                if c.is_ascii_digit() || matches!(c, '.' | '-' | '+' | 'e' | 'E') {
                    num.push(c);
                } else {
                    break;
                }
            }
            num.parse::<f64>().ok().filter(|v| v.is_finite())
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn source(name: &str, points: Vec<&str>, validated: bool) -> DataSource {
        DataSource {
            name: name.to_string(),
            url: "https://example.com".to_string(),
            retrieval_date: Utc::now(),
            data_points: points.into_iter().map(String::from).collect(),
            is_validated: validated,
        }
    }

    #[test]
    fn test_insufficient_data_no_sources() {
        let validator = PredictionValidator::new();
        let result = validator.validate_data_sources(vec![]);
        assert_eq!(result.status, ValidationStatus::InsufficientData);
    }

    #[test]
    fn test_insufficient_data_no_validated_sources() {
        let validator = PredictionValidator::new();
        let sources = vec![source("Unvalidated", vec!["value: 100"], false)];
        let result = validator.validate_data_sources(sources);
        assert_eq!(result.status, ValidationStatus::InsufficientData);
    }

    #[test]
    fn test_domain_config_legislative_stricter_than_operational() {
        let leg = ValidationConfig::for_domain(PredictionDomain::Legislative);
        let ops = ValidationConfig::for_domain(PredictionDomain::Operational);
        assert!(leg.minimum_sources > ops.minimum_sources);
        assert!(leg.min_confidence > ops.min_confidence);
    }

    #[test]
    fn test_wilson_interval_bounds() {
        let (lo, hi) = PredictionValidator::wilson_score_interval(80, 100, 0.95);
        assert!(lo > 0.0 && hi < 1.0);
        assert!(lo < 0.8 && hi > 0.8);
        // n=0 no debe panickear
        let (lo, hi) = PredictionValidator::wilson_score_interval(0, 0, 0.95);
        assert_eq!((lo, hi), (0.0, 1.0));
    }

    #[test]
    fn test_contradictory_evidence_detected() {
        let validator = PredictionValidator::new();
        let sources = vec![
            source("A", vec!["market_size: $100"], true),
            source("B", vec!["market_size: $900"], true),
        ];
        assert!(validator.detect_contradictory_evidence(&sources).is_some());
    }

    #[test]
    fn test_contradictory_evidence_not_detected_when_close() {
        let validator = PredictionValidator::new();
        let sources = vec![
            source("A", vec!["market_size: $100"], true),
            source("B", vec!["market_size: $105"], true),
        ];
        assert!(validator.detect_contradictory_evidence(&sources).is_none());
    }

    #[test]
    fn test_validate_prediction_with_contradiction() {
        let validator = PredictionValidator::for_domain(PredictionDomain::Market);
        let sources = vec![
            source("A", vec!["v: 100"], true),
            source("B", vec!["v: 1000"], true),
        ];
        let result = validator.validate_prediction_with_contradiction_check(
            sources,
            Methodology {
                formula: "f".to_string(),
                formula_reference: "ref".to_string(),
                input_parameters: HashMap::new(),
                is_proven: true,
            },
            ConfidenceInterval {
                value: 0.9,
                interval: (0.85, 0.95),
                sample_size: 50,
                method: "wilson".to_string(),
            },
            ErrorMargin {
                absolute: 5.0,
                relative: 0.05,
                unit: "usd".to_string(),
            },
            vec![],
        );
        assert_eq!(result.status, ValidationStatus::ContradictoryEvidence);
    }
}
