//! Nuclear Common Data Structures
//!
//! Este módulo proporciona las estructuras de datos base para todos los módulos nucleares,
//! permitiendo una integración cohesiva entre las diferentes capacidades nucleares IAEA.
//!
//! Basado en estándares y protocolos de la IAEA para:
//! - Análisis isotópico (N-15, C-13, O-18)
//! - Mediciones radiológicas
//! - Verificación de compliance
//! - Seguridad nuclear

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;

/// Datos isotópicos para análisis nuclear
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IsotopicData {
    /// Ratio de Nitrogen-15 (δ15N en ‰)
    pub n15_ratio: f64,
    /// Firma de Carbon-13 (δ13C en ‰)
    pub c13_signature: f64,
    /// Enriquecimiento de Oxígeno-18 (δ18O en ‰)
    pub o18_enrichment: f64,
    /// Método de medición utilizado
    pub measurement_method: IsotopicMethod,
    /// Incertidumbre de medición (±)
    pub uncertainty: f64,
    /// Marca de tiempo de la medición
    pub measured_at: DateTime<Utc>,
}

/// Métodos de medición isotópica
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum IsotopicMethod {
    /// Espectrometría de masas
    MassSpectrometry,
    /// Espectroscopia infrarroja
    InfraredSpectroscopy,
    /// Resonancia magnética nuclear
    NuclearMagneticResonance,
    /// Activación neutrónica
    NeutronActivation,
    /// Espectrometría de masas de acelerador
    AcceleratorMassSpectrometry,
}

impl fmt::Display for IsotopicMethod {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            IsotopicMethod::MassSpectrometry => write!(f, "Mass Spectrometry"),
            IsotopicMethod::InfraredSpectroscopy => write!(f, "Infrared Spectroscopy"),
            IsotopicMethod::NuclearMagneticResonance => write!(f, "Nuclear Magnetic Resonance"),
            IsotopicMethod::NeutronActivation => write!(f, "Neutron Activation"),
            IsotopicMethod::AcceleratorMassSpectrometry => {
                write!(f, "Accelerator Mass Spectrometry")
            }
        }
    }
}

/// Mediciones de radiación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RadiationMeasurement {
    /// Actividad alfa (Becquerels)
    pub alpha_bq: f64,
    /// Actividad beta (Becquerels)
    pub beta_bq: f64,
    /// Actividad gamma (Becquerels)
    pub gamma_bq: f64,
    /// Flujo de neutrones (n/cm²/s)
    pub neutron_flux: f64,
    /// Tasa de dosis (Sievert/hora)
    pub dose_rate_svh: f64,
    /// Ubicación de medición
    pub location: String,
    /// Marca de tiempo
    pub measured_at: DateTime<Utc>,
}

/// Resultado de análisis nuclear
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearAnalysisResult {
    /// Firma isotópica
    pub isotopic_signature: IsotopicData,
    /// Nivel de radiación
    pub radiation_level: RadiationMeasurement,
    /// Intervalo de confianza (95%)
    pub confidence_interval: (f64, f64),
    /// Compliance con estándares IAEA
    pub iaea_compliance: bool,
    /// Método de verificación
    pub verification_method: VerificationMethod,
    /// Marca de tiempo del análisis
    pub timestamp: DateTime<Utc>,
    /// ID único del análisis
    pub analysis_id: String,
}

/// Métodos de verificación nuclear
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum VerificationMethod {
    /// Trazado isotópico
    IsotopicTracing,
    /// Espectroscopia gamma
    GammaSpectroscopy,
    /// Activación neutrónica
    NeutronActivation,
    /// Espectrometría de masas
    MassSpectrometry,
    /// Análisis de activación
    ActivationAnalysis,
}

impl fmt::Display for VerificationMethod {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            VerificationMethod::IsotopicTracing => write!(f, "Isotopic Tracing"),
            VerificationMethod::GammaSpectroscopy => write!(f, "Gamma Spectroscopy"),
            VerificationMethod::NeutronActivation => write!(f, "Neutron Activation"),
            VerificationMethod::MassSpectrometry => write!(f, "Mass Spectrometry"),
            VerificationMethod::ActivationAnalysis => write!(f, "Activation Analysis"),
        }
    }
}

/// Configuración de análisis nuclear
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearAnalysisConfig {
    /// Habilitar análisis isotópico
    pub enable_isotopic_analysis: bool,
    /// Habilitar medición de radiación
    pub enable_radiation_measurement: bool,
    /// Nivel de confianza deseado (0.0 - 1.0)
    pub confidence_level: f64,
    /// Verificar compliance IAEA
    pub verify_iaea_compliance: bool,
    /// Timeout para análisis (segundos)
    pub analysis_timeout_seconds: u64,
    /// Máximo de reintentos
    pub max_retries: u32,
}

impl Default for NuclearAnalysisConfig {
    fn default() -> Self {
        Self {
            enable_isotopic_analysis: true,
            enable_radiation_measurement: true,
            confidence_level: 0.95,
            verify_iaea_compliance: true,
            analysis_timeout_seconds: 300,
            max_retries: 3,
        }
    }
}

/// Categoría nuclear IAEA
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum NuclearCategory {
    /// Cambio climático
    ClimateChange,
    /// Gestión de agua
    WaterManagement,
    /// Alimentación y agricultura
    FoodAgriculture,
    /// Seguridad nuclear
    NuclearSafety,
    /// Seguridad física
    NuclearSecurity,
    /// Protección ambiental
    EnvironmentalProtection,
    /// Salud
    Health,
    /// Industria
    Industry,
    /// Energía
    Energy,
}

impl fmt::Display for NuclearCategory {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            NuclearCategory::ClimateChange => write!(f, "Climate Change"),
            NuclearCategory::WaterManagement => write!(f, "Water Management"),
            NuclearCategory::FoodAgriculture => write!(f, "Food and Agriculture"),
            NuclearCategory::NuclearSafety => write!(f, "Nuclear Safety"),
            NuclearCategory::NuclearSecurity => write!(f, "Nuclear Security"),
            NuclearCategory::EnvironmentalProtection => write!(f, "Environmental Protection"),
            NuclearCategory::Health => write!(f, "Health"),
            NuclearCategory::Industry => write!(f, "Industry"),
            NuclearCategory::Energy => write!(f, "Energy"),
        }
    }
}

/// Estado de compliance IAEA
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IaeaComplianceStatus {
    /// ID de verificación
    pub verification_id: String,
    /// Estado de compliance
    pub is_compliant: bool,
    /// Nivel de compliance (0.0 - 1.0)
    pub compliance_level: f64,
    /// Estándares verificados
    pub verified_standards: Vec<String>,
    /// Problemas detectados
    pub issues: Vec<ComplianceIssue>,
    /// Recomendaciones
    pub recommendations: Vec<String>,
    /// Marca de tiempo de verificación
    pub verified_at: DateTime<Utc>,
}

/// Problema de compliance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceIssue {
    /// ID del problema
    pub issue_id: String,
    /// Severidad
    pub severity: IssueSeverity,
    /// Descripción
    pub description: String,
    /// Estándar violado
    pub standard_violated: String,
    /// Acción requerida
    pub required_action: String,
}

/// Severidad del problema
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum IssueSeverity {
    /// Informativo
    Info,
    /// Advertencia
    Warning,
    /// Crítico
    Critical,
}

/// Utilidades para cálculos nucleares
pub struct NuclearCalculations;

impl NuclearCalculations {
    /// Calcular fracción de enriquecimiento isotópico
    pub fn calculate_enrichment_fraction(ratio_permil: f64) -> f64 {
        // Convertir δ‰ a fracción atómica
        (ratio_permil / 1000.0) / (1.0 + ratio_permil / 1000.0)
    }

    /// Calcular tasa de dosis efectiva
    pub fn calculate_effective_dose_rate(alpha_bq: f64, beta_bq: f64, gamma_bq: f64) -> f64 {
        // Factores de ponderación de radiación (ICRP)
        let alpha_weight = 20.0; // Alfa tiene 20x más impacto
        let beta_weight = 1.0; // Beta es estándar
        let gamma_weight = 1.0; // Gamma es estándar

        (alpha_bq * alpha_weight + beta_bq * beta_weight + gamma_bq * gamma_weight) / 3600.0
    }

    /// Calcular intervalo de confianza
    pub fn calculate_confidence_interval(
        mean: f64,
        std_dev: f64,
        sample_size: usize,
        confidence_level: f64,
    ) -> (f64, f64) {
        // Factor t aproximado (para 95% confidence)
        let t_factor = if confidence_level >= 0.95 {
            1.96
        } else if confidence_level >= 0.90 {
            1.645
        } else {
            1.28
        };

        let margin_of_error = t_factor * std_dev / (sample_size as f64).sqrt();
        (mean - margin_of_error, mean + margin_of_error)
    }

    /// Verificar límites de dosis IAEA
    pub fn verify_dose_limits(dose_rate_svh: f64, category: NuclearCategory) -> bool {
        match category {
            NuclearCategory::NuclearSafety => dose_rate_svh <= 20.0, // 20 mSv/año para trabajadores
            NuclearCategory::EnvironmentalProtection => dose_rate_svh <= 1.0, // 1 mSv/año para público
            NuclearCategory::Health => dose_rate_svh <= 1.0,
            _ => dose_rate_svh <= 20.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_enrichment_calculation() {
        let ratio = 10.0; // 10‰
        let fraction = NuclearCalculations::calculate_enrichment_fraction(ratio);
        assert!(fraction > 0.0 && fraction < 1.0);
    }

    #[test]
    fn test_dose_calculation() {
        let dose = NuclearCalculations::calculate_effective_dose_rate(100.0, 50.0, 200.0);
        assert!(dose > 0.0);
    }

    #[test]
    fn test_confidence_interval() {
        let (lower, upper) =
            NuclearCalculations::calculate_confidence_interval(10.0, 2.0, 100, 0.95);
        assert!(lower < 10.0 && upper > 10.0);
    }

    #[test]
    fn test_dose_limits() {
        assert!(NuclearCalculations::verify_dose_limits(
            15.0,
            NuclearCategory::NuclearSafety
        ));
        assert!(!NuclearCalculations::verify_dose_limits(
            25.0,
            NuclearCategory::NuclearSafety
        ));
        assert!(NuclearCalculations::verify_dose_limits(
            0.5,
            NuclearCategory::EnvironmentalProtection
        ));
    }
}
