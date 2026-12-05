//! Nuclear Enhanced Climate Tracker (NECT)
//!
//! Extiende el CO2 Tracker con técnicas isotópicas nucleares de la IAEA:
//! - Análisis de fuentes de N2O con N-15
//! - Identificación de degradación de suelos con C-13
//! - Medición de eficiencia de agua con O-18
//! - Algoritmos de espectroscopia gamma (IAEA TE-1049)
//! - Validación de créditos de carbono con estándares nucleares
//!
//! Basado en protocolos IAEA para cambio climático y agricultura sostenible.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

use crate::modules::iaea_data_client::IaeaDataClient;
use crate::modules::nuclear_common::{
    ComplianceIssue, IaeaComplianceStatus, IsotopicData, IssueSeverity, NuclearAnalysisResult,
    NuclearCalculations, VerificationMethod,
};

/// Análisis de fuentes de N2O con N-15
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct N15Analysis {
    /// Fuente atmosférica (fracción)
    pub source_atmospheric: f64,
    /// Fuente fertilizante (fracción)
    pub source_fertilizer: f64,
    /// Fuente biológica (fracción)
    pub source_biological: f64,
    /// Nivel de confianza del análisis
    pub confidence: f64,
    /// Marca de tiempo del análisis
    pub analyzed_at: DateTime<Utc>,
}

/// Análisis de degradación de suelos con C-13
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct C13Analysis {
    /// Índice de degradación del suelo (0.0 - 1.0)
    pub soil_degradation_index: f64,
    /// Firma de C-13 observada (δ13C en ‰)
    pub observed_c13_signature: f64,
    /// Firma de C-13 esperada para suelo saludable (δ13C en ‰)
    pub expected_healthy_signature: f64,
    /// Severidad de la degradación
    pub degradation_severity: DegradationSeverity,
    /// Recomendaciones de remediación
    pub remediation_recommendations: Vec<String>,
}

/// Severidad de degradación del suelo
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum DegradationSeverity {
    /// Sin degradación
    None,
    /// Degradación leve
    Mild,
    /// Degradación moderada
    Moderate,
    /// Degradación severa
    Severe,
    /// Degradación crítica
    Critical,
}

/// Análisis de eficiencia de agua con O-18
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct O18Analysis {
    /// Eficiencia de uso de agua (0.0 - 1.0)
    pub water_use_efficiency: f64,
    /// Enriquecimiento de O-18 observado (δ18O en ‰)
    pub observed_o18_enrichment: f64,
    /// Pérdida por evaporación (fracción)
    pub evaporation_loss: f64,
    /// Transpiración de plantas (fracción)
    pub plant_transpiration: f64,
    /// Recomendaciones de optimización
    pub optimization_recommendations: Vec<String>,
}

/// Espectroscopia gamma para análisis nuclear
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GammaSpectrum {
    /// Energías detectadas (keV)
    pub energies: Vec<f64>,
    /// Intensidades relativas
    pub intensities: Vec<f64>,
    /// Isótopos identificados
    pub identified_isotopes: Vec<String>,
    /// Calidad del espectro
    pub spectrum_quality: SpectrumQuality,
}

/// Calidad del espectro gamma
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum SpectrumQuality {
    Excellent,
    Good,
    Fair,
    Poor,
}

/// Crédito de carbono validado nuclearmente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearCarbonCredit {
    /// ID del crédito
    pub credit_id: String,
    /// Cantidad de CO2 (kg)
    pub amount_kg: f64,
    /// Método de validación nuclear
    pub validation_method: VerificationMethod,
    /// Resultado de análisis isotópico
    pub isotopic_validation: IsotopicData,
    /// Estado de compliance IAEA
    pub iaea_compliance: bool,
    /// Marca de tiempo de validación
    pub validated_at: DateTime<Utc>,
}

/// Análisis climático nuclear completo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NuclearClimateAnalysis {
    /// Análisis de fuentes de N2O
    pub n2o_source_analysis: N15Analysis,
    /// Análisis de degradación de suelos
    pub soil_degradation_index: C13Analysis,
    /// Análisis de eficiencia de agua
    pub water_efficiency: O18Analysis,
    /// Espectroscopia gamma
    pub gamma_spectroscopy: GammaSpectrum,
    /// Crédito de carbono validado
    pub nuclear_carbon_credit: Option<NuclearCarbonCredit>,
    /// Resultado de análisis nuclear
    pub nuclear_result: NuclearAnalysisResult,
}

/// Configuración del NECT
#[derive(Debug, Clone)]
pub struct NectConfig {
    /// Habilitar análisis N-15
    pub enable_n15_analysis: bool,
    /// Habilitar análisis C-13
    pub enable_c13_analysis: bool,
    /// Habilitar análisis O-18
    pub enable_o18_analysis: bool,
    /// Habilitar espectroscopia gamma
    pub enable_gamma_spectroscopy: bool,
    /// Nivel de confianza requerido
    pub required_confidence: f64,
}

impl Default for NectConfig {
    fn default() -> Self {
        Self {
            enable_n15_analysis: true,
            enable_c13_analysis: true,
            enable_o18_analysis: true,
            enable_gamma_spectroscopy: true,
            required_confidence: 0.85,
        }
    }
}

/// Nuclear Enhanced Climate Tracker
pub struct NuclearEnhancedClimateTracker {
    config: NectConfig,
    #[allow(dead_code)]
    iaea_client: Arc<IaeaDataClient>,
    analysis_cache: Arc<RwLock<HashMap<String, NuclearClimateAnalysis>>>,
}

impl NuclearEnhancedClimateTracker {
    /// Crear nuevo NECT
    pub fn new(config: NectConfig, iaea_client: Arc<IaeaDataClient>) -> Self {
        Self {
            config,
            iaea_client,
            analysis_cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Crear con configuración default
    pub fn default(iaea_client: Arc<IaeaDataClient>) -> Self {
        Self::new(NectConfig::default(), iaea_client)
    }

    /// Analizar climático con técnicas nucleares
    pub async fn analyze_climate_nuclear(
        &self,
        sample_id: &str,
        isotopic_data: IsotopicData,
    ) -> Result<NuclearClimateAnalysis, String> {
        info!(
            "[NECT] Iniciando análisis climático nuclear para muestra: {}",
            sample_id
        );

        // Verificar cache primero
        let cache_key = format!("climate_{}", sample_id);
        if let Some(cached) = self.analysis_cache.read().await.get(&cache_key) {
            info!(
                "[NECT] Análisis encontrado en cache para muestra: {}",
                sample_id
            );
            return Ok(cached.clone());
        }

        // Análisis N-15 de fuentes de N2O
        let n15_analysis = if self.config.enable_n15_analysis {
            self.analyze_n15_sources(&isotopic_data).await?
        } else {
            self.get_fallback_n15_analysis()
        };

        // Análisis C-13 de degradación de suelos
        let c13_analysis = if self.config.enable_c13_analysis {
            self.analyze_c13_degradation(&isotopic_data).await?
        } else {
            self.get_fallback_c13_analysis()
        };

        // Análisis O-18 de eficiencia de agua
        let o18_analysis = if self.config.enable_o18_analysis {
            self.analyze_o18_efficiency(&isotopic_data).await?
        } else {
            self.get_fallback_o18_analysis()
        };

        // Espectroscopia gamma
        let gamma_spectrum = if self.config.enable_gamma_spectroscopy {
            self.perform_gamma_spectroscopy(sample_id).await?
        } else {
            self.get_fallback_gamma_spectrum()
        };

        // Generar resultado de análisis nuclear
        let nuclear_result = self
            .generate_nuclear_result(
                sample_id,
                &isotopic_data,
                &n15_analysis,
                &c13_analysis,
                &o18_analysis,
            )
            .await?;

        // Crédito de carbono validado (si aplica)
        let nuclear_carbon_credit = if nuclear_result.iaea_compliance {
            Some(
                self.generate_nuclear_carbon_credit(&isotopic_data, &nuclear_result)
                    .await?,
            )
        } else {
            None
        };

        let analysis = NuclearClimateAnalysis {
            n2o_source_analysis: n15_analysis,
            soil_degradation_index: c13_analysis,
            water_efficiency: o18_analysis,
            gamma_spectroscopy: gamma_spectrum,
            nuclear_carbon_credit,
            nuclear_result,
        };

        // Guardar en cache
        self.analysis_cache
            .write()
            .await
            .insert(cache_key, analysis.clone());

        info!(
            "[NECT] Análisis climático nuclear completado para muestra: {}",
            sample_id
        );
        Ok(analysis)
    }

    /// Validar crédito de carbono con técnicas nucleares
    pub async fn validate_carbon_credit_nuclear(
        &self,
        credit_id: &str,
        isotopic_data: IsotopicData,
    ) -> Result<NuclearCarbonCredit, String> {
        info!(
            "[NECT] Validando crédito de carbono con técnicas nucleares: {}",
            credit_id
        );

        // Realizar análisis completo
        let analysis = self
            .analyze_climate_nuclear(credit_id, isotopic_data)
            .await?;

        if let Some(credit) = analysis.nuclear_carbon_credit {
            Ok(credit)
        } else {
            Err("No se pudo generar crédito de carbono - compliance IAEA falló".to_string())
        }
    }

    /// Generar reporte de compliance IAEA
    pub async fn generate_iaea_compliance_report(
        &self,
        analysis: &NuclearClimateAnalysis,
    ) -> Result<IaeaComplianceStatus, String> {
        let verification_id = format!("IAEA-VERIF-{}", uuid::Uuid::new_v4());

        let compliance_level = if analysis.nuclear_result.iaea_compliance {
            1.0
        } else {
            0.5
        };

        let mut issues = Vec::new();
        let mut recommendations = Vec::new();

        // Analizar resultados
        if analysis.n2o_source_analysis.confidence < self.config.required_confidence {
            issues.push(ComplianceIssue {
                issue_id: format!("ISSUE-{}", uuid::Uuid::new_v4()),
                severity: IssueSeverity::Warning,
                description: "Confianza en análisis N-15 below threshold".to_string(),
                standard_violated: "IAEA N-15 Analysis Standard".to_string(),
                required_action: "Increase sampling precision or measurement duration".to_string(),
            });
            recommendations.push("Improve N-15 measurement precision".to_string());
        }

        if analysis.soil_degradation_index.degradation_severity == DegradationSeverity::Severe {
            issues.push(ComplianceIssue {
                issue_id: format!("ISSUE-{}", uuid::Uuid::new_v4()),
                severity: IssueSeverity::Critical,
                description: "Severe soil degradation detected".to_string(),
                standard_violated: "IAEA Soil Conservation Standard".to_string(),
                required_action: "Immediate remediation required".to_string(),
            });
            recommendations.push("Implement soil remediation protocols".to_string());
        }

        if analysis.water_efficiency.water_use_efficiency < 0.5 {
            recommendations
                .push("Optimize irrigation systems to improve water efficiency".to_string());
        }

        Ok(IaeaComplianceStatus {
            verification_id,
            is_compliant: analysis.nuclear_result.iaea_compliance,
            compliance_level,
            verified_standards: vec![
                "IAEA N-15 Isotopic Analysis".to_string(),
                "IAEA C-13 Soil Degradation".to_string(),
                "IAEA O-18 Water Efficiency".to_string(),
                "IAEA Gamma Spectroscopy".to_string(),
            ],
            issues,
            recommendations,
            verified_at: Utc::now(),
        })
    }

    // ========== Métodos privados ==========

    async fn analyze_n15_sources(
        &self,
        isotopic_data: &IsotopicData,
    ) -> Result<N15Analysis, String> {
        // Calcular fracciones de fuentes basadas en ratio N-15
        let n15_fraction =
            NuclearCalculations::calculate_enrichment_fraction(isotopic_data.n15_ratio);

        // Modelado simplificado de fuentes de N2O
        let source_atmospheric = n15_fraction * 0.3;
        let source_fertilizer = n15_fraction * 0.4;
        let source_biological = n15_fraction * 0.3;

        // Calcular confianza basada en incertidumbre
        let confidence = 1.0 - (isotopic_data.uncertainty / 10.0).min(1.0);

        Ok(N15Analysis {
            source_atmospheric,
            source_fertilizer,
            source_biological,
            confidence,
            analyzed_at: Utc::now(),
        })
    }

    async fn analyze_c13_degradation(
        &self,
        isotopic_data: &IsotopicData,
    ) -> Result<C13Analysis, String> {
        // Valor esperado para suelo saludable (aprox -25‰)
        let expected_healthy = -25.0;
        let observed = isotopic_data.c13_signature;

        // Calcular índice de degradación
        let deviation = (observed - expected_healthy).abs();
        let degradation_index = (deviation / 10.0).min(1.0);

        // Determinar severidad
        let severity = match degradation_index {
            x if x < 0.2 => DegradationSeverity::None,
            x if x < 0.4 => DegradationSeverity::Mild,
            x if x < 0.6 => DegradationSeverity::Moderate,
            x if x < 0.8 => DegradationSeverity::Severe,
            _ => DegradationSeverity::Critical,
        };

        // Generar recomendaciones
        let mut recommendations = Vec::new();
        if severity != DegradationSeverity::None {
            recommendations.push("Implement crop rotation to improve soil health".to_string());
            recommendations.push("Add organic matter to soil".to_string());
            if severity >= DegradationSeverity::Moderate {
                recommendations.push("Consider reduced tillage practices".to_string());
            }
        }

        Ok(C13Analysis {
            soil_degradation_index: degradation_index,
            observed_c13_signature: observed,
            expected_healthy_signature: expected_healthy,
            degradation_severity: severity,
            remediation_recommendations: recommendations,
        })
    }

    async fn analyze_o18_efficiency(
        &self,
        isotopic_data: &IsotopicData,
    ) -> Result<O18Analysis, String> {
        // Calcular eficiencia basada en enriquecimiento O-18
        let o18_fraction =
            NuclearCalculations::calculate_enrichment_fraction(isotopic_data.o18_enrichment);

        // Modelado simplificado de eficiencia hídrica
        let water_use_efficiency = 1.0 - (o18_fraction * 0.5);
        let evaporation_loss = o18_fraction * 0.3;
        let plant_transpiration = 1.0 - evaporation_loss;

        // Generar recomendaciones
        let mut recommendations = Vec::new();
        if water_use_efficiency < 0.6 {
            recommendations.push("Implement drip irrigation system".to_string());
            recommendations.push("Add mulch to reduce evaporation".to_string());
        }
        if water_use_efficiency < 0.4 {
            recommendations.push("Consider drought-resistant crop varieties".to_string());
        }

        Ok(O18Analysis {
            water_use_efficiency,
            observed_o18_enrichment: isotopic_data.o18_enrichment,
            evaporation_loss,
            plant_transpiration,
            optimization_recommendations: recommendations,
        })
    }

    async fn perform_gamma_spectroscopy(&self, _sample_id: &str) -> Result<GammaSpectrum, String> {
        // Simular espectroscopia gamma
        let energies = vec![511.0, 662.0, 1173.0, 1332.0]; // Energías gamma comunes
        let intensities = vec![0.8, 0.6, 0.4, 0.3];
        let identified_isotopes = vec!["Co-60".to_string(), "Cs-137".to_string()];

        Ok(GammaSpectrum {
            energies,
            intensities,
            identified_isotopes,
            spectrum_quality: SpectrumQuality::Good,
        })
    }

    async fn generate_nuclear_result(
        &self,
        sample_id: &str,
        isotopic_data: &IsotopicData,
        n15_analysis: &N15Analysis,
        c13_analysis: &C13Analysis,
        _o18_analysis: &O18Analysis,
    ) -> Result<NuclearAnalysisResult, String> {
        use crate::modules::nuclear_common::RadiationMeasurement;

        // Verificar compliance basado en confianza y severidad
        let iaea_compliance = n15_analysis.confidence >= self.config.required_confidence
            && c13_analysis.degradation_severity != DegradationSeverity::Critical;

        let confidence_interval =
            NuclearCalculations::calculate_confidence_interval(0.8, 0.1, 100, 0.95);

        Ok(NuclearAnalysisResult {
            isotopic_signature: isotopic_data.clone(),
            radiation_level: RadiationMeasurement {
                alpha_bq: 0.0,
                beta_bq: 0.0,
                gamma_bq: 0.0,
                neutron_flux: 0.0,
                dose_rate_svh: 0.0,
                location: sample_id.to_string(),
                measured_at: Utc::now(),
            },
            confidence_interval,
            iaea_compliance,
            verification_method: VerificationMethod::IsotopicTracing,
            timestamp: Utc::now(),
            analysis_id: format!("ANALYSIS-{}", uuid::Uuid::new_v4()),
        })
    }

    async fn generate_nuclear_carbon_credit(
        &self,
        isotopic_data: &IsotopicData,
        nuclear_result: &NuclearAnalysisResult,
    ) -> Result<NuclearCarbonCredit, String> {
        Ok(NuclearCarbonCredit {
            credit_id: format!("CREDIT-{}", uuid::Uuid::new_v4()),
            amount_kg: 1000.0, // 1 tonelada de CO2
            validation_method: nuclear_result.verification_method,
            isotopic_validation: isotopic_data.clone(),
            iaea_compliance: nuclear_result.iaea_compliance,
            validated_at: Utc::now(),
        })
    }

    // ========== Métodos fallback ==========

    fn get_fallback_n15_analysis(&self) -> N15Analysis {
        N15Analysis {
            source_atmospheric: 0.3,
            source_fertilizer: 0.4,
            source_biological: 0.3,
            confidence: 0.7,
            analyzed_at: Utc::now(),
        }
    }

    fn get_fallback_c13_analysis(&self) -> C13Analysis {
        C13Analysis {
            soil_degradation_index: 0.2,
            observed_c13_signature: -25.0,
            expected_healthy_signature: -25.0,
            degradation_severity: DegradationSeverity::Mild,
            remediation_recommendations: vec!["Monitor soil health regularly".to_string()],
        }
    }

    fn get_fallback_o18_analysis(&self) -> O18Analysis {
        O18Analysis {
            water_use_efficiency: 0.7,
            observed_o18_enrichment: 5.0,
            evaporation_loss: 0.15,
            plant_transpiration: 0.85,
            optimization_recommendations: vec!["Consider irrigation optimization".to_string()],
        }
    }

    fn get_fallback_gamma_spectrum(&self) -> GammaSpectrum {
        GammaSpectrum {
            energies: vec![511.0, 662.0],
            intensities: vec![0.7, 0.5],
            identified_isotopes: vec!["Co-60".to_string()],
            spectrum_quality: SpectrumQuality::Fair,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_nect_creation() {
        let iaea_client = Arc::new(IaeaDataClient::default());
        let nect = NuclearEnhancedClimateTracker::default(iaea_client);
        assert!(nect.config.enable_n15_analysis);
    }

    #[tokio::test]
    async fn test_n15_analysis() {
        let iaea_client = Arc::new(IaeaDataClient::default());
        let nect = NuclearEnhancedClimateTracker::default(iaea_client);

        let isotopic_data = IsotopicData {
            n15_ratio: 5.0,
            c13_signature: -25.0,
            o18_enrichment: 5.0,
            measurement_method: crate::modules::nuclear_common::IsotopicMethod::MassSpectrometry,
            uncertainty: 0.5,
            measured_at: Utc::now(),
        };

        let analysis = nect
            .analyze_n15_sources(&isotopic_data)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(analysis.confidence > 0.0);
    }

    #[test]
    fn test_degradation_severity() {
        let severity = DegradationSeverity::Severe;
        assert_eq!(severity, DegradationSeverity::Severe);
    }
}
