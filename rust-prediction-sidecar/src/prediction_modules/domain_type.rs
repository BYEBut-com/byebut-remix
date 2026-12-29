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

    // Dominios de proceso / QA
    /// QA visual — testing automatizado de UI/UX, screenshots, accessibility
    QaVisual,
    /// Valuation —, análisis de valor (business, technical debt, oportunidades)
    Valuation,
    /// Strategy — estrategia, roadmap, trade-offs, decision frameworks
    Strategy,
    /// Improvement — optimización continua, refactoring, debt reduction
    Improvement,
    /// Docs — documentación técnica, specs, guides, manuales de usuario
    Docs,

    // Dominios de negocio / monetización (ground-truth de ingresos)
    /// Métricas de monetización: MRR, ARR, usuarios pagos, conversión.
    /// Se alimenta vía api::business_oracle (outcomes auto-reportados).
    Monetization,

    // Dominio de generación de media (3D, imagen, video)
    /// Métricas de generación de assets 3D/2D: tiempo de generación, calidad
    /// de mesh (vertex/face count), tamaño de archivo, costo computacional.
    /// Se alimenta vía rust-media-sidecar outcomes (byebut-sculpt, neural gen).
    MediaGeneration,
}

impl DomainType {
    /// Mapeo de dominio a agentes del swarm que consumen sus métricas.
    /// Reemplaza el proxy genérico HashMap<String, DomainMetrics> con
    /// conexiones explícitas type-safe.
    pub fn primary_agents(&self) -> &'static [&'static str] {
        match self {
            DomainType::QaVisual => &["BrowserAgent"],
            DomainType::Docs => &["DocsVerifierAgent"],
            DomainType::Improvement => &["ImprovementDiscoveryAgent"],
            DomainType::Strategy => &["PlanningAgent"],
            DomainType::Valuation => &["GroundTruthAgent"],
            DomainType::MediaGeneration => &["MediaForgeAgent", "ByeButAgent"],
            _ => &[],
        }
    }

    /// Task types que activan los agentes para este dominio.
    pub fn routing_task_types(&self) -> &'static [&'static str] {
        match self {
            DomainType::QaVisual => &["qa_visual", "screenshot", "page_check"],
            DomainType::Docs => &["docs_verify", "factcheck_docs", "claim_check"],
            DomainType::Improvement => &["improvement", "improvements", "innovation_scan"],
            DomainType::Strategy => &["strategy", "planning", "roadmap"],
            DomainType::Valuation => &["ground_truth", "valuation"],
            DomainType::MediaGeneration => &["3d_generation", "image_generation", "video_generation", "byebut_sculpt"],
            _ => &[],
        }
    }
}
