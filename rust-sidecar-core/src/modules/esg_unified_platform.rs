//! ESG Unified Platform — Mapeo cross-framework automático
//!
//! Mapea GRI ↔ SASB ↔ ISSB ↔ CDP ↔ EU Taxonomy ↔ CSRD ↔ SFDR
//! y genera outputs simultáneos para todos los frameworks desde un input único.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Frameworks ESG soportados
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Framework {
    GRI,
    SASB,
    ISSB,
    CDP,
    EU_Taxonomy,
    CSRD,
    SFDR,
}

/// Mapping entre frameworks (qué disclosures de uno mapean a otro)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkMapping {
    pub source_framework: Framework,
    pub target_framework: Framework,
    pub source_disclosure: String,
    pub target_disclosure: String,
    pub mapping_notes: String,
}

/// Mapa completo de mapeos cross-framework
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkMap {
    pub mappings: Vec<FrameworkMapping>,
}

/// Input data unificado para ingest
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ESGInputData {
    pub organization_id: String,
    pub reporting_period_start: String,
    pub reporting_period_end: String,

    // Scope 1 emisiones (directas)
    pub scope1_emissions_tonnes: Option<f64>,

    // Scope 2 emisiones (energía comprada)
    pub scope2_location_based_tonnes: Option<f64>,
    pub scope2_market_based_tonnes: Option<f64>,

    // Scope 3 emisiones (upstream/downstream)
    pub scope3_emissions_tonnes: Option<f64>,

    // Energy consumption
    pub energy_consumption_kwh: Option<f64>,
    pub renewable_energy_kwh: Option<f64>,

    // Metrics específicas por framework
    pub additional_metrics: HashMap<String, serde_json::Value>,
}

/// Output por framework
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkOutput {
    pub framework: Framework,
    pub disclosures: HashMap<String, serde_json::Value>,
    pub compliance_score: Option<f64>,
    pub gaps: Vec<String>,
}

/// Resultado unificado de todos los frameworks
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedESGResult {
    pub input_data: ESGInputData,
    pub outputs: HashMap<Framework, FrameworkOutput>,
    pub generated_at: String,
}

/// Unified ESG Engine
pub struct UnifiedESGEngine {
    framework_map: FrameworkMap,
}

impl UnifiedESGEngine {
    pub fn new() -> Self {
        Self {
            framework_map: Self::build_default_mappings(),
        }
    }

    /// Construye el mapa de mapeos default
    fn build_default_mappings() -> FrameworkMap {
        FrameworkMap {
            mappings: vec![
                // GRI ↔ SASB
                FrameworkMapping {
                    source_framework: Framework::GRI,
                    target_framework: Framework::SASB,
                    source_disclosure: "GRI 305-2 (Scope 2)".to_string(),
                    target_disclosure: "TC-SI-230a.1 (Energy Management)".to_string(),
                    mapping_notes: "GRI energy consumption mapea a SASB energy management metric"
                        .to_string(),
                },
                // GRI ↔ ISSB
                FrameworkMapping {
                    source_framework: Framework::GRI,
                    target_framework: Framework::ISSB,
                    source_disclosure: "GRI 305-2".to_string(),
                    target_disclosure: "IFRS S2 (Climate-related disclosures)".to_string(),
                    mapping_notes: "GRI Scope 2 es baseline para IFRS S2 Scope 2 mandatory"
                        .to_string(),
                },
                // GRI ↔ CSRD
                FrameworkMapping {
                    source_framework: Framework::GRI,
                    target_framework: Framework::CSRD,
                    source_disclosure: "GRI 305-2".to_string(),
                    target_disclosure: "ESRS E1 (Climate change mitigation)".to_string(),
                    mapping_notes: "GRI emissions mapean a ESRS E1 gross emissions".to_string(),
                },
                // SASB ↔ ISSB
                FrameworkMapping {
                    source_framework: Framework::SASB,
                    target_framework: Framework::ISSB,
                    source_disclosure: "TC-SI (Industry-specific)".to_string(),
                    target_disclosure: "IFRS S2 (Industry-based guidance)".to_string(),
                    mapping_notes: "SASB industry metrics son base para IFRS S2 industry guidance"
                        .to_string(),
                },
                // EU Taxonomy ↔ CSRD
                FrameworkMapping {
                    source_framework: Framework::EU_Taxonomy,
                    target_framework: Framework::CSRD,
                    source_disclosure: "Taxonomy eligible/aligned turnover".to_string(),
                    target_disclosure: "ESRS E1 (Climate change mitigation)".to_string(),
                    mapping_notes: "Taxonomy alignment es subconjunto de ESRS E1 mitigation"
                        .to_string(),
                },
            ],
        }
    }

    /// Ingesta data unificada y genera outputs para todos los frameworks
    pub fn ingest(&self, input: ESGInputData) -> UnifiedESGResult {
        let mut outputs = HashMap::new();

        // Generar output para cada framework
        for framework in [
            Framework::GRI,
            Framework::SASB,
            Framework::ISSB,
            Framework::CDP,
            Framework::EU_Taxonomy,
            Framework::CSRD,
            Framework::SFDR,
        ] {
            let output = self.generate_framework_output(&input, framework);
            outputs.insert(framework, output);
        }

        UnifiedESGResult {
            input_data: input,
            outputs,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Genera output para un framework específico
    fn generate_framework_output(
        &self,
        input: &ESGInputData,
        framework: Framework,
    ) -> FrameworkOutput {
        let mut disclosures = HashMap::new();
        let mut gaps = Vec::new();

        match framework {
            Framework::GRI => {
                disclosures.insert(
                    "GRI_302_1_energy_consumption".to_string(),
                    serde_json::json!(input.energy_consumption_kwh),
                );
                disclosures.insert(
                    "GRI_305_1_scope1_emissions".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );
                disclosures.insert(
                    "GRI_305_2_scope2_emissions".to_string(),
                    serde_json::json!(input.scope2_location_based_tonnes),
                );
                disclosures.insert(
                    "GRI_305_3_scope3_emissions".to_string(),
                    serde_json::json!(input.scope3_emissions_tonnes),
                );

                if input.scope1_emissions_tonnes.is_none() {
                    gaps.push("GRI 305-1 (Scope 1) data missing".to_string());
                }
            }
            Framework::SASB => {
                disclosures.insert(
                    "TC_SI_energy_management".to_string(),
                    serde_json::json!(input.energy_consumption_kwh),
                );
                disclosures.insert(
                    "TC_SI_carbon_emissions".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );

                if input.energy_consumption_kwh.is_none() {
                    gaps.push("SASB energy management data missing".to_string());
                }
            }
            Framework::ISSB => {
                disclosures.insert(
                    "IFRS_S2_scope1".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );
                disclosures.insert(
                    "IFRS_S2_scope2".to_string(),
                    serde_json::json!(input.scope2_location_based_tonnes),
                );
                disclosures.insert(
                    "IFRS_S2_scope3".to_string(),
                    serde_json::json!(input.scope3_emissions_tonnes),
                );

                if input.scope1_emissions_tonnes.is_none() {
                    gaps.push("IFRS S2 Scope 1 mandatory data missing".to_string());
                }
            }
            Framework::CDP => {
                disclosures.insert(
                    "CDP_climate_change_emissions".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );
                disclosures.insert(
                    "CDP_energy_use".to_string(),
                    serde_json::json!(input.energy_consumption_kwh),
                );
            }
            Framework::EU_Taxonomy => {
                disclosures.insert(
                    "taxonomy_eligible_turnover".to_string(),
                    serde_json::json!(input.additional_metrics.get("taxonomy_eligible_turnover")),
                );
                disclosures.insert(
                    "taxonomy_aligned_turnover".to_string(),
                    serde_json::json!(input.additional_metrics.get("taxonomy_aligned_turnover")),
                );

                if input
                    .additional_metrics
                    .get("taxonomy_eligible_turnover")
                    .is_none()
                {
                    gaps.push("EU Taxonomy eligible turnover data missing".to_string());
                }
            }
            Framework::CSRD => {
                disclosures.insert(
                    "ESRS_E1_gross_scope1".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );
                disclosures.insert(
                    "ESRS_E1_gross_scope2".to_string(),
                    serde_json::json!(input.scope2_location_based_tonnes),
                );
                disclosures.insert(
                    "ESRS_E1_gross_scope3".to_string(),
                    serde_json::json!(input.scope3_emissions_tonnes),
                );

                if input.scope1_emissions_tonnes.is_none() {
                    gaps.push("CSRD ESRS E1 Scope 1 data missing".to_string());
                }
            }
            Framework::SFDR => {
                disclosures.insert(
                    "SFDR_PAI_carbon_emissions".to_string(),
                    serde_json::json!(input.scope1_emissions_tonnes),
                );
            }
        }

        // Calcular compliance score basado en gaps
        let compliance_score = if gaps.is_empty() {
            Some(100.0)
        } else {
            Some(100.0 - (gaps.len() as f64 * 10.0))
        };

        FrameworkOutput {
            framework,
            disclosures,
            compliance_score,
            gaps,
        }
    }

    /// Obtiene el reporte para un framework específico
    pub fn get_framework_report(
        &self,
        input: &ESGInputData,
        framework: Framework,
    ) -> FrameworkOutput {
        self.generate_framework_output(input, framework)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_framework_mapping_creation() {
        let engine = UnifiedESGEngine::new();
        assert!(!engine.framework_map.mappings.is_empty());
    }

    #[test]
    fn test_esg_ingest_generates_all_outputs() {
        let engine = UnifiedESGEngine::new();
        let input = ESGInputData {
            organization_id: "test-org".to_string(),
            reporting_period_start: "2024-01-01".to_string(),
            reporting_period_end: "2024-12-31".to_string(),
            scope1_emissions_tonnes: Some(100.0),
            scope2_location_based_tonnes: Some(50.0),
            scope2_market_based_tonnes: Some(45.0),
            scope3_emissions_tonnes: Some(200.0),
            energy_consumption_kwh: Some(1000.0),
            renewable_energy_kwh: Some(300.0),
            additional_metrics: HashMap::new(),
        };

        let result = engine.ingest(input);
        assert_eq!(result.outputs.len(), 7); // 7 frameworks
    }

    #[test]
    fn test_gri_output_structure() {
        let engine = UnifiedESGEngine::new();
        let input = ESGInputData {
            organization_id: "test-org".to_string(),
            reporting_period_start: "2024-01-01".to_string(),
            reporting_period_end: "2024-12-31".to_string(),
            scope1_emissions_tonnes: Some(100.0),
            scope2_location_based_tonnes: Some(50.0),
            scope2_market_based_tonnes: None,
            scope3_emissions_tonnes: None,
            energy_consumption_kwh: Some(1000.0),
            renewable_energy_kwh: None,
            additional_metrics: HashMap::new(),
        };

        let output = engine.get_framework_report(&input, Framework::GRI);
        assert_eq!(output.framework, Framework::GRI);
        assert!(output
            .disclosures
            .contains_key("GRI_302_1_energy_consumption"));
        assert!(!output.gaps.is_empty()); // Scope 3 missing = gap
    }

    #[test]
    fn test_cross_framework_mapping() {
        let engine = UnifiedESGEngine::new();
        let mapping = engine.framework_map.mappings.iter().find(|m| {
            m.source_framework == Framework::GRI && m.target_framework == Framework::SASB
        });

        assert!(mapping.is_some());
        let mapping = mapping.unwrap();
        assert_eq!(mapping.source_disclosure, "GRI 305-2 (Scope 2)");
    }
}
