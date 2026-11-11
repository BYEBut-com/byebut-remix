//! Sustainable Architecture Predictor (Geology & Graphene)
//!
//! Predicts structural viability using Graphene-enhanced concrete
//! and Geological terrain analysis for ultra-sustainable foundations.

use serde::{Deserialize, Serialize};

// 1. FUNDACIONES GEOLÓGICAS Y ELEMENTALES
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ElementalData {
    // Tierra
    pub soil_type: String,
    pub seismic_activity_index: f64,
    pub subterranean_density: f64,
    // Agua
    pub water_purity_index: f64,
    pub moisture_level: f64,
    pub flood_risk_index: f64,
    // Aire
    pub air_quality_index: f64,
    pub wind_load_kpa: f64,
    // Fuego / Termodinámica
    pub ambient_temperature_variance: f64,
    pub wildfire_risk_index: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClimaticEventsData {
    pub extreme_weather_frequency: f64, // Events per year
    pub storm_intensity_max: f64,
    pub drought_probability: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EcosystemData {
    pub local_biodiversity_index: f64,
    pub flora_integration_potential: f64, // E.g., vertical gardens
    pub fauna_disruption_penalty: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PollutionSolutions {
    pub co2_scrubbing_capacity: f64,       // Kg of CO2 absorbed per day
    pub water_filtration_efficiency: f64,  // % of toxins filtered
    pub smog_reduction_radius_m: f64,      // Radius of air purification
    pub acoustic_pollution_dampening: f64, // dB reduction
}

// 2. MATERIALES AVANZADOS
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GrapheneSpec {
    pub percentage_in_concrete: f64,
    pub layer_thickness_nm: f64,
    pub tensile_strength_mpa: f64,
    pub electromagnetic_shielding_db: f64,
    pub self_healing_capacity: bool,
}

// 3. DATOS SOCIO-ECONÓMICOS
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SocioEconomicData {
    pub budget_usd: f64,
    pub carbon_credit_price_usd: f64,
    pub material_cost_per_ton: f64,
    pub community_wellbeing_priority: f64,
}

// =======================================================
// MÉTRICAS DE SALIDA
// =======================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SustainabilityMetrics {
    // Elementos y Estructura
    pub structural_lifespan_years: f64,
    pub elemental_resilience_score: f64, // Tierra, Agua, Aire, Fuego

    // Contaminación y Ecosistemas
    pub pollution_mitigation_score: f64,
    pub ecosystem_harmony_index: f64,

    // Física y Química
    pub thermal_efficiency_score: f64,
    pub electromagnetic_protection: f64,

    // Economía
    pub projected_roi_years: f64,
    pub carbon_credit_yield_usd: f64,

    // Índice Global Ominidisciplinario (Level God)
    pub omnidisciplinary_sustainability_index: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitecturePrediction {
    pub elemental: ElementalData,
    pub climatic: ClimaticEventsData,
    pub ecosystem: EcosystemData,
    pub pollution: PollutionSolutions,
    pub graphene_spec: GrapheneSpec,
    pub socio_economic: SocioEconomicData,
    pub metrics: SustainabilityMetrics,
    pub recommendation: String,
}

pub struct SustainableArchitectureEngine;

impl SustainableArchitectureEngine {
    /// Predicción "Level God": Tierra, Aire, Agua, Fuego, Ecosistemas, Clima y Anticontaminación
    pub fn predict_sustainability(
        elemental: &ElementalData,
        climatic: &ClimaticEventsData,
        ecosystem: &EcosystemData,
        pollution: &PollutionSolutions,
        graphene: &GrapheneSpec,
        economics: &SocioEconomicData,
    ) -> ArchitecturePrediction {
        // 1. Resiliencia Elemental (Earth, Water, Air, Fire)
        let earth_score = match elemental.soil_type.as_str() {
            "bedrock" => 90.0,
            "limestone" => 75.0,
            "clay" => 50.0,
            _ => 35.0,
        } - (elemental.seismic_activity_index * 2.0);

        let water_score =
            100.0 - (elemental.flood_risk_index * 5.0) - (elemental.moisture_level * 10.0);
        let air_score = 100.0 - (elemental.wind_load_kpa * 2.0);
        let fire_score = 100.0
            - (elemental.wildfire_risk_index * 3.0)
            - (elemental.ambient_temperature_variance * 0.5);

        let base_elemental_resilience = (earth_score + water_score + air_score + fire_score) / 4.0;

        // 2. Refuerzo de Nanotecnología (Grafeno)
        let graphene_boost = (graphene.percentage_in_concrete * 12.0).min(40.0);
        let tensile_factor = (graphene.tensile_strength_mpa / 5.0).min(10.0);
        let self_healing_bonus = if graphene.self_healing_capacity {
            20.0
        } else {
            0.0
        };

        // 3. Clima Extremo
        let climate_stress =
            (climatic.extreme_weather_frequency * 3.0) + climatic.storm_intensity_max;

        // Resiliencia final contra los 4 elementos
        let elemental_resilience_raw =
            base_elemental_resilience + (graphene_boost * tensile_factor) + self_healing_bonus
                - climate_stress;
        let elemental_resilience_score = if elemental_resilience_raw.is_nan() {
            100.0
        } else {
            elemental_resilience_raw.clamp(0.0, 100.0)
        };

        // 4. Armonía del Ecosistema
        let ecosystem_harmony_raw = ecosystem.local_biodiversity_index
            + (ecosystem.flora_integration_potential * 1.5)
            - ecosystem.fauna_disruption_penalty;
        let ecosystem_harmony_index = if ecosystem_harmony_raw.is_nan() {
            100.0
        } else {
            ecosystem_harmony_raw.clamp(0.0, 100.0)
        };

        // 5. Mitigación de Contaminación Activa
        let pollution_mitigation_score = ((pollution.co2_scrubbing_capacity * 2.0)
            + (pollution.water_filtration_efficiency * 0.5)
            + (pollution.smog_reduction_radius_m * 0.1)
            + (pollution.acoustic_pollution_dampening * 1.5))
            .min(100.0);

        // 6. Física y Energía
        let electromagnetic_protection = (graphene.electromagnetic_shielding_db * 2.0).min(100.0);
        let thermal_efficiency_score =
            (50.0 + (graphene.percentage_in_concrete * 10.0) + (100.0 - fire_score) * 0.2)
                .min(100.0);

        let structural_lifespan_years = 50.0
            + (graphene_boost * 3.0)
            + (elemental_resilience_score * 0.5)
            + (pollution_mitigation_score * 0.2);

        // 7. Economía y Carbon Credits (CO2 scrubbed = extra money)
        let annual_carbon_scrubbed_tons = (pollution.co2_scrubbing_capacity * 365.0) / 1000.0;
        let carbon_credit_yield_usd =
            annual_carbon_scrubbed_tons * economics.carbon_credit_price_usd;

        let total_cost = economics.material_cost_per_ton * 1000.0;
        let annual_savings =
            5000.0 + (thermal_efficiency_score * 100.0) + (pollution_mitigation_score * 50.0);
        let projected_roi_years = (total_cost - carbon_credit_yield_usd).max(1.0) / annual_savings;

        // 8. Índice Global Omnidisciplinario (OSI)
        let omnidisciplinary_sustainability_index = ((elemental_resilience_score * 0.25)
            + (ecosystem_harmony_index * 0.15)
            + (pollution_mitigation_score * 0.25)
            + (thermal_efficiency_score * 0.1)
            + (electromagnetic_protection * 0.1)
            + ((10.0 / projected_roi_years.max(0.1)).min(1.0) * 0.15))
            .min(100.0)
            * economics.community_wellbeing_priority.max(0.5);

        let recommendation = if omnidisciplinary_sustainability_index > 85.0 {
            "Convergencia Cósmica Alcanzada. La estructura domina los 4 elementos, neutraliza la contaminación activa y se integra biomiméticamente en la biósfera. Rentabilidad y resiliencia máxima.".to_string()
        } else if omnidisciplinary_sustainability_index > 65.0 {
            "Equilibrio Sostenible. Buena resistencia elemental y mitigación de clima extremo, pero se sugiere aumentar la capacidad de filtración de agua o reducir la huella ecosistémica.".to_string()
        } else {
            "Disonancia Estructural. Los factores climáticos y elementales amenazan la integridad. Incrementar dopaje de grafeno y añadir capacidades de purificación activa (Aire/Agua).".to_string()
        };

        ArchitecturePrediction {
            elemental: elemental.clone(),
            climatic: climatic.clone(),
            ecosystem: ecosystem.clone(),
            pollution: pollution.clone(),
            graphene_spec: graphene.clone(),
            socio_economic: economics.clone(),
            metrics: SustainabilityMetrics {
                structural_lifespan_years,
                elemental_resilience_score,
                pollution_mitigation_score,
                ecosystem_harmony_index,
                thermal_efficiency_score,
                electromagnetic_protection,
                projected_roi_years,
                carbon_credit_yield_usd,
                omnidisciplinary_sustainability_index,
            },
            recommendation,
        }
    }
}
