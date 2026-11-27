//! DomainType — enum de dominios migrado desde
//! `rust-sidecar/src/modules/interactive_training_bot/self_questioning_engine.rs`.
//! Necesario para `PredictionLearningEngine` (métricas por dominio).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DomainType {
    // Dominios de la vida humana
    Health,
    Finance,
    Education,
    Relationships,
    WorkCareer,
    Housing,
    Transportation,
    Nutrition,
    Entertainment,
    Spirituality,
    PoliticsCivics,
    Environment,
    Sustainability,
    Technology,
    Safety,
    Legal,
    ArtsCulture,
    Sports,
    Travel,
    Shopping,
    ESGCompliance,

    // Dominios sociales y humanos
    Sociology,
    Psychology,
    Psychoanalysis,
    Neuroscience,
    Philosophy,
    Ethics,
    Epistemology,
    Logic,
    Moral,
    Anthropology,
    Economics,
    PoliticalScience,
    History,
    Architecture,
    Design,
    Linguistics,
    Semantics,
    Geometry,
    CognitiveScience,

    // Dominios técnicos/científicos
    CivilEngineering,
    MechanicalEngineering,
    ElectricalEngineering,
    ElectronicEngineering,
    ChemicalEngineering,
    MaterialsEngineering,
    AerospaceEngineering,
    NavalEngineering,
    BiomedicalEngineering,
    NuclearEngineering,
    SoftwareEngineering,
    SystemsEngineering,
    IndustrialEngineering,
    EnvironmentalEngineering,
    PetroleumGasEngineering,
    Mathematics,
    Physics,
    Chemistry,
    Biology,
    Geography,
    Astronomy,
    AncientTechnology,
    CurrentTechnology,
    EnergySystems,
    ReverseEngineering,
    VirtualAugmentedReality,
    Robotics,
    CrossDisciplinaryInnovation,
    CryptoHealth, // Pilar 3: Salud y Resiliencia Criptográfica (Anti-Burns)

    // Dominios de negocio / monetización (ground-truth de ingresos)
    /// Métricas de monetización: MRR, ARR, usuarios pagos, conversión.
    /// Se alimenta vía api::business_oracle (outcomes auto-reportados).
    Monetization,
}
