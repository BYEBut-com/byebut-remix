//! Prediction Validation Layer - Capa de Validación de Predicciones
//!
//! Esta capa asegura que TODAS las predicciones cumplan con la política de validación:
//! - NO especulación
//! - Solo datos reales validados
//! - Física y matemática probadas
//! - Intervalos de confianza estadísticos (Wilson score interval real)
//! - Fuentes de datos con referencias
//! - Configuración por dominio (legislativo, mercado, operacional, biológico)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

/// Estado de validación de una predicción
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ValidationStatus {
    Validated,
    InsufficientData,
    HighUncertainty,
    ContradictoryEvidence,
    Failed,
}

/// Dominio de predicción para configuración diferenciada
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionDomain {
    Legislative,      // Requiere alta confianza, múltiples fuentes
    Market,          // Tolerancia media, fuentes externas
    Operational,     // Baja tolerancia, datos internos
    Biological,      // Alta confianza, datos médicos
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
        let z = match confidence {
            0.90 => 1.645,
            0.95 => 1.96,
            0.99 => 2.576,
            _ => 1.96,
        };
        let p = successes as f64 / n as f64;
        let denominator = 1.0 + z * z / n as f64;
        let center = (p + z * z / (2.0 * n as f64)) / denominator;
        let margin = z * ((p * (1.0 - p) + z * z / (4.0 * n as f64)) / n as f64).sqrt() / denominator;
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
            // Intervalo es > 50% del valor predicho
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
    pub fn validate_prediction(
        &self,
        data_sources: Vec<DataSource>,
        methodology: Methodology,
        confidence: ConfidenceInterval,
        error_margin: Option<ErrorMargin>,
        assumptions: Vec<String>,
    ) -> ValidationResult {
        // Validar fuentes de datos
        let data_validation = self.validate_data_sources(data_sources);
        if data_validation.status != ValidationStatus::Validated {
            return data_validation;
        }

        // Validar metodología
        let method_validation = self.validate_methodology(methodology.clone());
        if method_validation.status != ValidationStatus::Validated {
            return method_validation;
        }

        // Validar confianza
        let confidence_validation = self.validate_confidence(confidence.clone());
        if confidence_validation.status != ValidationStatus::Validated {
            return confidence_validation;
        }

        // Validar margen de error
        if let Some(ref em) = error_margin {
            if em.relative > 0.5 {
                return ValidationResult {
                    status: ValidationStatus::HighUncertainty,
                    reason: Some(format!(
                        "Error margin too high: {:.2}% (maximum 50%)",
                        em.relative * 100.0
                    )),
                    data_sources: data_validation.data_sources,
                    methodology: Some(methodology),
                    confidence: Some(confidence),
                    error_margin,
                    assumptions,
                };
            }
        }

        ValidationResult {
            status: ValidationStatus::Validated,
            reason: None,
            data_sources: data_validation.data_sources,
            methodology: Some(methodology),
            confidence: Some(confidence),
            error_margin,
            assumptions,
        }
    }

    /// Detecta evidencia contradictoria entre fuentes (implementación real)
    pub fn detect_contradictory_evidence(&self, sources: &[DataSource]) -> Option<String> {
        if sources.len() < 2 {
            return None;
        }

        // Parsear valores numéricos de data_points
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
            .sum::<f64>() / values.len() as f64;
        let std_dev = variance.sqrt();

        let coefficient_of_variation = if mean > 0.0 {
            std_dev / mean
        } else {
            0.0
        };

        // Si CV > 30%, hay alta variación entre fuentes
        if coefficient_of_variation > 0.3 {
            Some(format!(
                "High variation in data sources: CV={:.2} (threshold 0.30)",
                coefficient_of_variation
            ))
        } else {
            None
        }
    }
}

/// Helper para parsear valores numéricos de strings.
/// Soporta strings puramente numéricos y texto con número embebido
/// (ej. `"market_size: $166.6B"` → 166.6).
fn parse_numeric_values(data_points: &[String]) -> Vec<f64> {
    data_points
        .iter()
        .filter_map(|s| {
            let cleaned = s.replace(['$', '%', ',', 'B', 'M', 'K'], "");
            let trimmed = cleaned.trim();
            if let Ok(v) = trimmed.parse::<f64>() {
                return Some(v);
            }
            // Extraer primer número embebido: debe iniciar con dígito o
            // signo seguido de dígito (evita falsos positivos con 'e' en texto).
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

impl Default for PredictionValidator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_insufficient_data_no_sources() {
        let validator = PredictionValidator::new();
        let result = validator.validate_data_sources(vec![]);
        assert_eq!(result.status, ValidationStatus::InsufficientData);
    }

    #[test]
    fn test_insufficient_data_no_validated_sources() {
        let validator = PredictionValidator::new();
        let sources = vec![DataSource {
            name: "Unvalidated Source".to_string(),
            url: "https://example.com".to_string(),
            retrieval_date: Utc::now(),
            data_points: vec!["value: 100".to_string()],
            is_validated: false,
        }];
        let result = validator.validate_data_sources(sources);
        assert_eq!(result.status, ValidationStatus::InsufficientData);
    }

    #[test]
    fn test_validated_data_sufficient() {
        // Operational requiere mínimo 1 fuente validada (Market requiere 2).
        let validator = PredictionValidator::for_domain(PredictionDomain::Operational);
        let sources = vec![DataSource {
            name: "Grand View Research".to_string(),
            url: "https://www.grandviewresearch.com/".to_string(),
            retrieval_date: Utc::now(),
            data_points: vec!["market_size: $166.6B".to_string()],
            is_validated: true,
        }];
        let result = validator.validate_data_sources(sources);
        assert_eq!(result.status, ValidationStatus::Validated);
    }

    #[test]
    fn test_unproven_formula() {
        let validator = PredictionValidator::new();
        let methodology = Methodology {
            formula: "arbitrary × 5,000".to_string(),
            formula_reference: String::new(),
            input_parameters: HashMap::new(),
            is_proven: false,
        };
        let result = validator.validate_methodology(methodology);
        assert_eq!(result.status, ValidationStatus::Failed);
    }

    #[test]
    fn test_proven_formula() {
        let validator = PredictionValidator::new();
        let methodology = Methodology {
            formula: "DCF = Σ(CF_t / (1+r)^t)".to_string(),
            formula_reference: "https://en.wikipedia.org/wiki/Discounted_cash_flow".to_string(),
            input_parameters: HashMap::new(),
            is_proven: true,
        };
        let result = validator.validate_methodology(methodology);
        assert_eq!(result.status, ValidationStatus::Validated);
    }

    #[test]
    fn test_low_confidence() {
        let validator = PredictionValidator::new();
        let confidence = ConfidenceInterval {
            value: 0.5,
            interval: (0.4, 0.6),
            sample_size: 100,
            method: "statistical_confidence_interval".to_string(),
        };
        let result = validator.validate_confidence(confidence);
        assert_eq!(result.status, ValidationStatus::HighUncertainty);
    }

    #[test]
    fn test_high_confidence() {
        let validator = PredictionValidator::new();
        let confidence = ConfidenceInterval {
            value: 0.95,
            interval: (0.90, 0.98),
            sample_size: 100,
            method: "statistical_confidence_interval".to_string(),
        };
        let result = validator.validate_confidence(confidence);
        assert_eq!(result.status, ValidationStatus::Validated);
    }

    #[test]
    fn test_wide_confidence_interval() {
        let validator = PredictionValidator::new();
        let confidence = ConfidenceInterval {
            value: 0.5,
            interval: (0.1, 0.9),
            sample_size: 100,
            method: "statistical_confidence_interval".to_string(),
        };
        let result = validator.validate_confidence(confidence);
        assert_eq!(result.status, ValidationStatus::HighUncertainty);
    }
}
