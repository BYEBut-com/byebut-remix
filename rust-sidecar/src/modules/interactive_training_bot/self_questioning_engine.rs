//! Self-Questioning Engine - Multi-Domain Self-Questioning with Mathematical Validation
//!
//! El bot se pregunta a sí mismo en 35+ dominios con validación matemática.
//! Integra con WebSearchBridge, MathematicalValidationEngine, ExternalValidationEngine, y EthicalPreventionEngine.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ============================================================================
// DOMAINS (35+ dominios de la vida humana y técnicos/científicos)
// ============================================================================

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
}

impl DomainType {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "health" | "salud" => Some(DomainType::Health),
            "finance" | "finanzas" => Some(DomainType::Finance),
            "education" | "educación" => Some(DomainType::Education),
            "relationships" | "relaciones" => Some(DomainType::Relationships),
            "work" | "career" | "trabajo" => Some(DomainType::WorkCareer),
            "housing" | "vivienda" => Some(DomainType::Housing),
            "transportation" | "transporte" => Some(DomainType::Transportation),
            "nutrition" | "nutrición" => Some(DomainType::Nutrition),
            "entertainment" | "entretenimiento" => Some(DomainType::Entertainment),
            "spirituality" | "espiritualidad" => Some(DomainType::Spirituality),
            "politics" | "política" => Some(DomainType::PoliticsCivics),
            "environment" | "medio ambiente" => Some(DomainType::Environment),
            "technology" | "tecnología" => Some(DomainType::Technology),
            "safety" | "seguridad" => Some(DomainType::Safety),
            "legal" => Some(DomainType::Legal),
            "arts" | "culture" | "arte" | "cultura" => Some(DomainType::ArtsCulture),
            "sports" | "deportes" => Some(DomainType::Sports),
            "travel" | "viajes" => Some(DomainType::Travel),
            "shopping" | "compras" => Some(DomainType::Shopping),
            "esg" | "compliance" => Some(DomainType::ESGCompliance),
            "sociology" | "sociología" => Some(DomainType::Sociology),
            "psychology" | "psicología" => Some(DomainType::Psychology),
            "psychoanalysis" | "psicoanálisis" => Some(DomainType::Psychoanalysis),
            "neuroscience" | "neurociencia" | "cerebro" => Some(DomainType::Neuroscience),
            "philosophy" | "filosofía" => Some(DomainType::Philosophy),
            "ethics" | "ética" => Some(DomainType::Ethics),
            "epistemology" | "epistemología" => Some(DomainType::Epistemology),
            "logic" | "lógica" => Some(DomainType::Logic),
            "moral" => Some(DomainType::Moral),
            "anthropology" | "antropología" => Some(DomainType::Anthropology),
            "economics" | "economía" => Some(DomainType::Economics),
            "political science" | "ciencia política" => Some(DomainType::PoliticalScience),
            "history" | "historia" => Some(DomainType::History),
            "architecture" | "arquitectura" => Some(DomainType::Architecture),
            "design" | "diseño" => Some(DomainType::Design),
            "linguistics" | "lingüística" => Some(DomainType::Linguistics),
            "semantics" | "semántica" => Some(DomainType::Semantics),
            "geometry" | "geometría" => Some(DomainType::Geometry),
            "cognitive science" | "ciencia cognitiva" => Some(DomainType::CognitiveScience),
            "civil engineering" | "ingeniería civil" => Some(DomainType::CivilEngineering),
            "mechanical engineering" | "ingeniería mecánica" => {
                Some(DomainType::MechanicalEngineering)
            }
            "electrical engineering" | "ingeniería eléctrica" => {
                Some(DomainType::ElectricalEngineering)
            }
            "electronic engineering" | "ingeniería electrónica" => {
                Some(DomainType::ElectronicEngineering)
            }
            "chemical engineering" | "ingeniería química" => {
                Some(DomainType::ChemicalEngineering)
            }
            "materials engineering" | "ingeniería de materiales" => {
                Some(DomainType::MaterialsEngineering)
            }
            "aerospace engineering" | "ingeniería aeroespacial" => {
                Some(DomainType::AerospaceEngineering)
            }
            "naval engineering" | "ingeniería naval" => Some(DomainType::NavalEngineering),
            "biomedical engineering" | "ingeniería biomédica" => {
                Some(DomainType::BiomedicalEngineering)
            }
            "nuclear engineering" | "ingeniería nuclear" => Some(DomainType::NuclearEngineering),
            "software engineering" | "ingeniería de software" => {
                Some(DomainType::SoftwareEngineering)
            }
            "systems engineering" | "ingeniería de sistemas" => {
                Some(DomainType::SystemsEngineering)
            }
            "industrial engineering" | "ingeniería industrial" => {
                Some(DomainType::IndustrialEngineering)
            }
            "environmental engineering" | "ingeniería ambiental" => {
                Some(DomainType::EnvironmentalEngineering)
            }
            "petroleum gas engineering" | "ingeniería de petróleo y gas" => {
                Some(DomainType::PetroleumGasEngineering)
            }
            "mathematics" | "matemáticas" => Some(DomainType::Mathematics),
            "physics" | "física" => Some(DomainType::Physics),
            "chemistry" | "química" => Some(DomainType::Chemistry),
            "biology" | "biología" => Some(DomainType::Biology),
            "geography" | "geografía" => Some(DomainType::Geography),
            "astronomy" | "astronomía" => Some(DomainType::Astronomy),
            "ancient technology" | "tecnología ancestral" => Some(DomainType::AncientTechnology),
            "current technology" | "tecnología actual" => Some(DomainType::CurrentTechnology),
            "energy systems" | "sistemas de energía" => Some(DomainType::EnergySystems),
            "reverse engineering" | "ingeniería inversa" => Some(DomainType::ReverseEngineering),
            "virtual augmented reality" | "realidad virtual aumentada" => {
                Some(DomainType::VirtualAugmentedReality)
            }
            "robotics" | "robótica" => Some(DomainType::Robotics),
            "cross disciplinary innovation" | "innovación cross-disciplinary" => {
                Some(DomainType::CrossDisciplinaryInnovation)
            }
            _ => None,
        }
    }

    pub fn disclaimer(&self) -> &'static str {
        match self {
            DomainType::Health => "DISCLAIMER: Información general, no sustituye consejo médico profesional. Consulta médico si tienes síntomas.",
            DomainType::Finance => "DISCLAIMER: No constituye asesoría financiera. Los mercados conllevan riesgos. Consulta asesor financiero.",
            DomainType::Legal => "DISCLAIMER: No constituye asesoría legal. Consulta abogado licenciado.",
            DomainType::Nutrition => "DISCLAIMER: No sustituye consejo de nutricionista. Consulta profesional antes de cambios drásticos.",
            DomainType::Spirituality => "DISCLAIMER: Respetamos todas las creencias. Cada persona tiene su propio camino espiritual.",
            DomainType::PoliticsCivics => "DISCLAIMER: No promovemos agenda política. Información educativa, no partidista.",
            DomainType::Psychology => "DISCLAIMER: Información general sobre psicología. No sustituye terapia profesional. Consulta psicólogo clínico si necesitas ayuda mental.",
            DomainType::Psychoanalysis => "DISCLAIMER: Conceptos teóricos del psicoanálisis. No constituye diagnóstico ni tratamiento. Consulta profesional para análisis personal.",
            DomainType::Neuroscience => "DISCLAIMER: Información científica sobre el cerebro. No constituye diagnóstico neurológico. Consulta neurólogo para problemas de salud.",
            DomainType::Philosophy => "DISCLAIMER: Perspectivas filosóficas para reflexión. No constituye verdad absoluta. La filosofía invita al pensamiento crítico.",
            DomainType::Ethics => "DISCLAIMER: Reflexiones éticas para el análisis moral. No sustituye juicio profesional. Cada situación requiere contexto específico.",
            DomainType::Moral => "DISCLAIMER: Discusiones sobre moralidad. No prescribimos conductas. La moral es un constructo social complejo.",
            DomainType::Economics => "DISCLAIMER: Análisis económico general. No constituye asesoría de inversión. Consulta economista para decisiones financieras.",
            _ => "DISCLAIMER: Información para fines educativos. Verifica con fuentes oficiales.",
        }
    }

    pub fn requires_human_validation(&self) -> bool {
        matches!(
            self,
            DomainType::Health
                | DomainType::Finance
                | DomainType::Legal
                | DomainType::Safety
                | DomainType::Psychology
                | DomainType::Psychoanalysis
                | DomainType::Neuroscience
                | DomainType::Philosophy
                | DomainType::Ethics
                | DomainType::Moral
                | DomainType::Economics
        )
    }
}

// ============================================================================
// AGGREGATION METHODS (8 métodos de agregación matemática)
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AggregationMethod {
    Average,
    Median,
    WeightedAverage,
    Consensus,
    Majority,
    Mode,
    GeometricMean,
    HarmonicMean,
}

// ============================================================================
// MATHEMATICAL VALIDATION
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MathematicalValidation {
    pub source_values: Vec<f64>,
    pub result: f64,
    pub method: AggregationMethod,
    pub standard_deviation: f64,
    pub confidence_interval: (f64, f64), // (lower, upper) at 95% CI
    pub confidence_score: f64,           // 0-1
    pub outliers: Vec<usize>,            // indices of outliers
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomainImpactAnalysis {
    pub domain: DomainType,
    pub impact_score: f64,          // -10 to +10
    pub carbon_impact: Option<f64>, // kg CO2
    pub esg_impact: Option<f64>,    // ESG score 0-100
    pub risk_level: f64,            // 0-1
    pub recommended_actions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfQuestion {
    pub id: String,
    pub domain: DomainType,
    pub question_subtype: String,
    pub sources_to_consult: usize,
    pub aggregation_method: AggregationMethod,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfQuestionAnswer {
    pub question_id: String,
    pub answer: String,
    pub mathematical_validation: MathematicalValidation,
    pub impact_analysis: DomainImpactAnalysis,
    pub disclaimer: String,
    pub requires_human_validation: bool,
    pub confidence_score: f64,
    pub created_at: DateTime<Utc>,
}

// ============================================================================
// SELF-QUESTIONING ENGINE
// ============================================================================

pub struct SelfQuestioningEngine {
    // Integración con WebSearchBridge (ya existe en executor.rs)
    // web_search_bridge: Arc<WebSearchBridge>,

    // Integración con MathematicalValidationEngine (módulo nuevo)
    // mathematical_validation_engine: Arc<MathematicalValidationEngine>,

    // Integración con ExternalValidationEngine (módulo nuevo)
    // external_validation_engine: Arc<ExternalValidationEngine>,

    // Integración con EthicalPreventionEngine (módulo nuevo)
    // ethical_prevention_engine: Arc<EthicalPreventionEngine>,

    // Source reliability tracking
    #[allow(dead_code)]
    source_reliability: HashMap<String, f64>, // source → reliability score (0-1)

    // Domain preferences
    domain_preferences: HashMap<DomainType, AggregationMethod>,
}

impl SelfQuestioningEngine {
    pub fn new() -> Self {
        Self {
            source_reliability: HashMap::new(),
            domain_preferences: HashMap::new(),
        }
    }

    /// El bot se pregunta a sí mismo
    pub async fn ask_self(&self, question: &str) -> Result<SelfQuestionAnswer, String> {
        tracing::info!("[SelfQuestioningEngine] Asking self: {}", question);

        // 1. Detectar dominio de la pregunta
        let domain = self.detect_domain(question)?;
        tracing::info!("[SelfQuestioningEngine] Detected domain: {:?}", domain);

        // 2. Determinar método de agregación para el dominio
        let method = self.aggregation_method_for_domain(domain);
        tracing::info!("[SelfQuestioningEngine] Aggregation method: {:?}", method);

        // 3. Consultar múltiples fuentes (WebSearchBridge)
        // NOTA: Por ahora, usamos valores mock. En producción, integrar con WebSearchBridge real.
        let source_values = self.fetch_source_values(question, domain).await?;
        tracing::info!("[SelfQuestioningEngine] Source values: {:?}", source_values);

        // 4. Validar matemáticamente (8 métodos)
        let mathematical_validation = self.validate_mathematically(&source_values, method)?;

        // 5. Analizar impacto del dominio
        let impact_analysis = self.analyze_domain(domain, &mathematical_validation.result);

        // 6. Determinar si requiere validación humana
        let requires_human_validation = domain.requires_human_validation();

        // 7. Generar respuesta con disclaimer
        let answer = self.generate_answer(
            question,
            &mathematical_validation,
            &impact_analysis,
            domain.disclaimer(),
        );

        // 8. Actualizar source reliability (mock por ahora)
        self.update_source_reliability_mock(&source_values);

        let confidence_score = mathematical_validation.confidence_score;

        Ok(SelfQuestionAnswer {
            question_id: uuid::Uuid::new_v4().to_string(),
            answer,
            mathematical_validation,
            impact_analysis,
            disclaimer: domain.disclaimer().to_string(),
            requires_human_validation,
            confidence_score,
            created_at: Utc::now(),
        })
    }

    /// Detectar dominio de la pregunta
    pub fn detect_domain(&self, question: &str) -> Result<DomainType, String> {
        let question_lower = question.to_lowercase();

        // Palabras clave por dominio - Salud y Bienestar
        if question_lower.contains("salud")
            || question_lower.contains("health")
            || question_lower.contains("médico")
            || question_lower.contains("contaminación")
            || question_lower.contains("contaminacion")
        {
            return Ok(DomainType::Health);
        }

        // Psicología y Mente
        if question_lower.contains("psicología")
            || question_lower.contains("psicología")
            || question_lower.contains("psicoanálisis")
            || question_lower.contains("subconsciente")
            || question_lower.contains("inconsciente")
            || question_lower.contains("mental")
            || question_lower.contains("emoción")
            || question_lower.contains("comportamiento")
        {
            return Ok(DomainType::Psychology);
        }
        if question_lower.contains("psicoanálisis")
            || question_lower.contains("freud")
            || question_lower.contains("inconsciente")
        {
            return Ok(DomainType::Psychoanalysis);
        }
        if question_lower.contains("cerebro")
            || question_lower.contains("neuro")
            || question_lower.contains("neurona")
            || question_lower.contains("cognitivo")
        {
            return Ok(DomainType::Neuroscience);
        }

        // Filosofía y Ética
        if question_lower.contains("filosofía")
            || question_lower.contains("pensamiento")
            || question_lower.contains("existencia")
            || question_lower.contains("realidad")
        {
            return Ok(DomainType::Philosophy);
        }
        if question_lower.contains("ética")
            || question_lower.contains("moral")
            || question_lower.contains("bien")
            || question_lower.contains("mal")
        {
            return Ok(DomainType::Ethics);
        }
        if question_lower.contains("moral") {
            return Ok(DomainType::Moral);
        }

        // Finanzas y Economía
        if question_lower.contains("finanza")
            || question_lower.contains("dinero")
            || question_lower.contains("inversión")
            || question_lower.contains("bitcoin")
            || question_lower.contains("cripto")
            || question_lower.contains("crypto")
        {
            return Ok(DomainType::Finance);
        }
        if question_lower.contains("economía")
            || question_lower.contains("mercado")
            || question_lower.contains("oferta")
            || question_lower.contains("demanda")
        {
            return Ok(DomainType::Economics);
        }

        // Sociología y Sociedad
        if question_lower.contains("sociedad")
            || question_lower.contains("social")
            || question_lower.contains("grupo")
            || question_lower.contains("comunidad")
        {
            return Ok(DomainType::Sociology);
        }

        // Educación
        if question_lower.contains("educación")
            || question_lower.contains("aprender")
            || question_lower.contains("escuela")
        {
            return Ok(DomainType::Education);
        }

        // Ambiente
        if question_lower.contains("clima")
            || question_lower.contains("temperatura")
            || question_lower.contains("tiempo")
        {
            return Ok(DomainType::Environment);
        }

        // Tecnología
        if question_lower.contains("tecnología")
            || question_lower.contains("software")
            || question_lower.contains("código")
        {
            return Ok(DomainType::Technology);
        }

        // Ciencias Naturales
        if question_lower.contains("física")
            || question_lower.contains("fuerza")
            || question_lower.contains("energía")
        {
            return Ok(DomainType::Physics);
        }
        if question_lower.contains("química")
            || question_lower.contains("reacción")
            || question_lower.contains("molécula")
        {
            return Ok(DomainType::Chemistry);
        }
        if question_lower.contains("biología")
            || question_lower.contains("célula")
            || question_lower.contains("adn")
        {
            return Ok(DomainType::Biology);
        }

        // Matemáticas y Lógica
        if question_lower.contains("matemática")
            || question_lower.contains("cálculo")
            || question_lower.contains("número")
        {
            return Ok(DomainType::Mathematics);
        }
        if question_lower.contains("lógica")
            || question_lower.contains("razonamiento")
            || question_lower.contains("razón")
        {
            return Ok(DomainType::Logic);
        }
        if question_lower.contains("geometría")
            || question_lower.contains("forma")
            || question_lower.contains("ángulo")
        {
            return Ok(DomainType::Geometry);
        }

        // Semántica y Lenguaje
        if question_lower.contains("semántica")
            || question_lower.contains("significado")
            || question_lower.contains("palabra")
        {
            return Ok(DomainType::Semantics);
        }
        if question_lower.contains("lingüística")
            || question_lower.contains("idioma")
            || question_lower.contains("lenguaje")
        {
            return Ok(DomainType::Linguistics);
        }

        // Default
        Ok(DomainType::Technology)
    }

    /// Determinar método de agregación para el dominio
    pub fn aggregation_method_for_domain(&self, domain: DomainType) -> AggregationMethod {
        // Por defecto, usar preferencias del dominio si existen
        if let Some(&method) = self.domain_preferences.get(&domain) {
            return method;
        }

        // Default por dominio
        match domain {
            // Salud y Ciencias de la Vida - usar Median para outliers
            DomainType::Health => AggregationMethod::Median,
            DomainType::Psychology => AggregationMethod::Median, // Datos psicológicos tienen alta variabilidad
            DomainType::Psychoanalysis => AggregationMethod::Consensus, // Interpretaciones requieren consenso
            DomainType::Neuroscience => AggregationMethod::Average, // Datos neuronales tienden a normalidad
            DomainType::Biology => AggregationMethod::Median,

            // Finanzas y Economía - WeightedAverage para datos de mercado
            DomainType::Finance => AggregationMethod::WeightedAverage,
            DomainType::Economics => AggregationMethod::WeightedAverage,

            // Ciencias Exactas - Average para mediciones físicas
            DomainType::Physics => AggregationMethod::Average,
            DomainType::Chemistry => AggregationMethod::Median,
            DomainType::Mathematics => AggregationMethod::Consensus, // Las matemáticas requieren consenso exacto
            DomainType::Logic => AggregationMethod::Consensus,
            DomainType::Geometry => AggregationMethod::Average,

            // Ciencias Sociales y Humanidades - Median para datos subjetivos
            DomainType::Sociology => AggregationMethod::Median,
            DomainType::Philosophy => AggregationMethod::Consensus, // Requiere consenso de interpretaciones
            DomainType::Ethics => AggregationMethod::Consensus,     // Ética requiere consenso moral
            DomainType::Moral => AggregationMethod::Consensus,
            DomainType::Anthropology => AggregationMethod::Median,
            DomainType::PoliticalScience => AggregationMethod::Median,
            DomainType::History => AggregationMethod::Median,
            DomainType::Epistemology => AggregationMethod::Consensus,

            // Lenguaje y Semántica - Consensus para significados
            DomainType::Linguistics => AggregationMethod::Consensus,
            DomainType::Semantics => AggregationMethod::Consensus,
            DomainType::CognitiveScience => AggregationMethod::Median,

            // Ambiente y Tecnología
            DomainType::Environment => AggregationMethod::Average,
            DomainType::Technology => AggregationMethod::Average,

            _ => AggregationMethod::Average,
        }
    }

    /// Fetch source values (mock por ahora, en producción usar WebSearchBridge)
    async fn fetch_source_values(
        &self,
        _question: &str,
        domain: DomainType,
    ) -> Result<Vec<f64>, String> {
        // Mock: generar valores basados en dominio
        match domain {
            DomainType::Environment => {
                // Clima: 21, 22, 23, 21, 23
                Ok(vec![21.0, 22.0, 23.0, 21.0, 23.0])
            }
            DomainType::Finance => {
                // Bitcoin price: 45231, 45245, 45230, 45240, 45235
                Ok(vec![45231.0, 45245.0, 45230.0, 45240.0, 45235.0])
            }
            DomainType::Health => {
                // Contaminación PM2.5: 45, 48, 42, 50, 47
                Ok(vec![45.0, 48.0, 42.0, 50.0, 47.0])
            }
            DomainType::Psychology => {
                // Nivel de estrés promedio (0-100): 65, 70, 62, 68, 66
                Ok(vec![65.0, 70.0, 62.0, 68.0, 66.0])
            }
            DomainType::Psychoanalysis => {
                // Índice de completion de análisis (0-1): 0.7, 0.75, 0.68, 0.72, 0.71
                Ok(vec![0.7, 0.75, 0.68, 0.72, 0.71])
            }
            DomainType::Neuroscience => {
                // Actividad neuronal (Hz): 40, 42, 38, 45, 41
                Ok(vec![40.0, 42.0, 38.0, 45.0, 41.0])
            }
            DomainType::Philosophy => {
                // Consenso filosófico (0-1): 0.6, 0.65, 0.58, 0.62, 0.61
                Ok(vec![0.6, 0.65, 0.58, 0.62, 0.61])
            }
            DomainType::Ethics => {
                // Score ético (0-100): 75, 80, 72, 78, 76
                Ok(vec![75.0, 80.0, 72.0, 78.0, 76.0])
            }
            DomainType::Sociology => {
                // Índice de cohesión social (0-100): 68, 72, 65, 70, 69
                Ok(vec![68.0, 72.0, 65.0, 70.0, 69.0])
            }
            DomainType::Economics => {
                // PIB per cápita (USD): 45000, 46000, 44500, 47000, 45500
                Ok(vec![45000.0, 46000.0, 44500.0, 47000.0, 45500.0])
            }
            DomainType::Mathematics => {
                // Probabilidad de solución (0-1): 0.85, 0.88, 0.82, 0.87, 0.86
                Ok(vec![0.85, 0.88, 0.82, 0.87, 0.86])
            }
            DomainType::Logic => {
                // Valididad lógica (0-1): 0.9, 0.92, 0.88, 0.91, 0.9
                Ok(vec![0.9, 0.92, 0.88, 0.91, 0.9])
            }
            DomainType::Geometry => {
                // Ángulo (grados): 90, 90.5, 89.5, 90.2, 89.8
                Ok(vec![90.0, 90.5, 89.5, 90.2, 89.8])
            }
            DomainType::Linguistics => {
                // Frecuencia de uso (por millón): 500, 520, 480, 510, 495
                Ok(vec![500.0, 520.0, 480.0, 510.0, 495.0])
            }
            DomainType::Semantics => {
                // Similaridad semántica (0-1): 0.8, 0.85, 0.78, 0.82, 0.81
                Ok(vec![0.8, 0.85, 0.78, 0.82, 0.81])
            }
            _ => {
                // Default: valores aleatorios
                Ok(vec![10.0, 11.0, 12.0, 10.0, 11.0])
            }
        }
    }

    /// Validar matemáticamente
    fn validate_mathematically(
        &self,
        values: &[f64],
        method: AggregationMethod,
    ) -> Result<MathematicalValidation, String> {
        if values.is_empty() {
            return Err("No values to validate".to_string());
        }

        // Calcular resultado usando el método
        let result = match method {
            AggregationMethod::Average => self.calculate_average(values),
            AggregationMethod::Median => self.calculate_median(values),
            AggregationMethod::WeightedAverage => {
                self.calculate_weighted_average(values, &vec![1.0; values.len()])
            }
            AggregationMethod::Consensus => self.calculate_consensus(values),
            AggregationMethod::Majority => self.calculate_majority(values),
            AggregationMethod::Mode => self.calculate_mode(values),
            AggregationMethod::GeometricMean => self.calculate_geometric_mean(values),
            AggregationMethod::HarmonicMean => self.calculate_harmonic_mean(values),
        };

        // Detectar outliers (Z-score > 3)
        let outliers = self.detect_outliers(values);

        // Calcular standard deviation
        let mean = self.calculate_average(values);
        let std_dev = self.calculate_std_dev(values, mean);

        // Calcular confidence interval (95% CI)
        let ci = self.calculate_confidence_interval(values, 0.95);

        // Calcular confidence score
        let confidence_score = self.calculate_confidence_score(values, &outliers, std_dev);

        Ok(MathematicalValidation {
            source_values: values.to_vec(),
            result,
            method,
            standard_deviation: std_dev,
            confidence_interval: ci,
            confidence_score,
            outliers,
        })
    }

    /// Calcular average
    pub fn calculate_average(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        values.iter().sum::<f64>() / values.len() as f64
    }

    /// Calcular median
    pub fn calculate_median(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        let mut sorted = values.to_vec();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let len = sorted.len();
        if len % 2 == 0 {
            (sorted[len / 2 - 1] + sorted[len / 2]) / 2.0
        } else {
            sorted[len / 2]
        }
    }

    /// Calcular weighted average
    pub fn calculate_weighted_average(&self, values: &[f64], weights: &[f64]) -> f64 {
        if values.is_empty() || weights.is_empty() || values.len() != weights.len() {
            return 0.0;
        }
        let sum_weighted: f64 = values.iter().zip(weights.iter()).map(|(v, w)| v * w).sum();
        let sum_weights: f64 = weights.iter().sum();
        if sum_weights == 0.0 {
            return 0.0;
        }
        sum_weighted / sum_weights
    }

    /// Calcular consensus (valor más cercano a todos)
    pub fn calculate_consensus(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        // Consensus = valor que minimiza la suma de distancias
        // Para simplificar, usamos median
        self.calculate_median(values)
    }

    /// Calcular majority (valor que aparece más)
    pub fn calculate_majority(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        // Para simplificar, usamos mode
        self.calculate_mode(values)
    }

    /// Calcular mode
    pub fn calculate_mode(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        // Para f64, no podemos usar HashMap directamente porque f64 no implementa Hash
        // En su lugar, ordenamos y contamos secuencias de valores iguales
        let mut sorted = values.to_vec();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

        let mut max_count = 0;
        let mut mode_value = sorted[0];
        let mut current_count = 1;
        let mut current_value = sorted[0];

        for i in 1..sorted.len() {
            if (sorted[i] - current_value).abs() < 1e-9 {
                // Consideramos iguales si la diferencia es muy pequeña
                current_count += 1;
            } else {
                if current_count > max_count {
                    max_count = current_count;
                    mode_value = current_value;
                }
                current_count = 1;
                current_value = sorted[i];
            }
        }

        // Check the last sequence
        if current_count > max_count {
            mode_value = current_value;
        }

        mode_value
    }

    /// Calcular geometric mean
    pub fn calculate_geometric_mean(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        let product: f64 = values.iter().product();
        if product <= 0.0 {
            return 0.0;
        }
        product.powf(1.0 / values.len() as f64)
    }

    /// Calcular harmonic mean
    pub fn calculate_harmonic_mean(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        let reciprocal_sum: f64 = values
            .iter()
            .map(|v| if *v != 0.0 { 1.0 / v } else { 0.0 })
            .sum();
        if reciprocal_sum == 0.0 {
            return 0.0;
        }
        values.len() as f64 / reciprocal_sum
    }

    /// Detectar outliers usando modified z-score sobre MAD (mediana de
    /// desviaciones absolutas). Un Z-score clásico no puede detectar un único
    /// outlier: el propio valor infla la desviación estándar (z máx ≈ √(n-1)).
    pub fn detect_outliers(&self, values: &[f64]) -> Vec<usize> {
        if values.len() < 2 {
            return vec![];
        }
        let median = self.calculate_median(values);
        let deviations: Vec<f64> = values.iter().map(|v| (v - median).abs()).collect();
        let mad = self.calculate_median(&deviations);
        if mad == 0.0 {
            return vec![];
        }
        values
            .iter()
            .enumerate()
            .filter(|(_, &v)| 0.6745 * (v - median).abs() / mad > 3.5)
            .map(|(i, _)| i)
            .collect()
    }

    /// Calcular standard deviation
    pub fn calculate_std_dev(&self, values: &[f64], mean: f64) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        let variance: f64 =
            values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / values.len() as f64;
        variance.sqrt()
    }

    /// Calcular confidence interval (95% CI)
    pub fn calculate_confidence_interval(&self, values: &[f64], _confidence: f64) -> (f64, f64) {
        if values.is_empty() {
            return (0.0, 0.0);
        }
        let mean = self.calculate_average(values);
        let std_dev = self.calculate_std_dev(values, mean);
        let n = values.len() as f64;
        // Z-score para 95% CI ≈ 1.96
        let z = 1.96;
        let margin = z * std_dev / n.sqrt();
        (mean - margin, mean + margin)
    }

    /// Calcular confidence score
    fn calculate_confidence_score(&self, values: &[f64], outliers: &[usize], std_dev: f64) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        let outlier_ratio = outliers.len() as f64 / values.len() as f64;
        // Confidence score disminuye con más outliers y mayor std_dev
        let base_score = 1.0 - outlier_ratio;
        let std_dev_penalty = (std_dev / 100.0).min(0.5); // Normalizar
        (base_score - std_dev_penalty).max(0.0).min(1.0)
    }

    /// Analizar impacto del dominio
    fn analyze_domain(&self, domain: DomainType, result: &f64) -> DomainImpactAnalysis {
        // Mock: análisis de impacto basado en dominio y resultado
        match domain {
            DomainType::Environment => {
                // Clima: si temperatura > 25°C, impacto negativo en bienestar digital
                let impact_score = if *result > 25.0 { -5.0 } else { 2.0 };
                DomainImpactAnalysis {
                    domain,
                    impact_score,
                    carbon_impact: Some(*result * 0.1), // Mock
                    esg_impact: Some(if *result > 25.0 { 60.0 } else { 80.0 }),
                    risk_level: if *result > 30.0 { 0.8 } else { 0.2 },
                    recommended_actions: if *result > 25.0 {
                        vec!["Activar CurfewAgent para reducir screen time".to_string()]
                    } else {
                        vec!["Normal operation".to_string()]
                    },
                }
            }
            DomainType::Health => {
                // Salud: si contaminación > 50, impacto negativo
                let impact_score = if *result > 50.0 { -8.0 } else { 3.0 };
                DomainImpactAnalysis {
                    domain,
                    impact_score,
                    carbon_impact: None,
                    esg_impact: Some(if *result > 50.0 { 50.0 } else { 90.0 }),
                    risk_level: if *result > 50.0 { 0.9 } else { 0.3 },
                    recommended_actions: if *result > 50.0 {
                        vec![
                            "Activar filtro de aire".to_string(),
                            "Reducir exposición".to_string(),
                        ]
                    } else {
                        vec!["Normal operation".to_string()]
                    },
                }
            }
            _ => DomainImpactAnalysis {
                domain,
                impact_score: 0.0,
                carbon_impact: None,
                esg_impact: None,
                risk_level: 0.0,
                recommended_actions: vec!["Normal operation".to_string()],
            },
        }
    }

    /// Generar respuesta
    fn generate_answer(
        &self,
        question: &str,
        validation: &MathematicalValidation,
        impact: &DomainImpactAnalysis,
        disclaimer: &str,
    ) -> String {
        let mut answer = format!("Pregunta: {}\n\n", question);
        answer.push_str(&format!("Respuesta: {:.2}\n\n", validation.result));
        answer.push_str(&format!("Método de agregación: {:?}\n", validation.method));
        answer.push_str(&format!(
            "Standard deviation: {:.2}\n",
            validation.standard_deviation
        ));
        answer.push_str(&format!(
            "Confidence interval: [{:.2}, {:.2}] (95% CI)\n",
            validation.confidence_interval.0, validation.confidence_interval.1
        ));
        answer.push_str(&format!(
            "Confidence score: {:.2}\n\n",
            validation.confidence_score
        ));

        if !impact.recommended_actions.is_empty() {
            answer.push_str("Acciones recomendadas:\n");
            for action in &impact.recommended_actions {
                answer.push_str(&format!("- {}\n", action));
            }
            answer.push('\n');
        }

        answer.push_str(disclaimer);
        answer
    }

    /// Actualizar source reliability (mock por ahora)
    fn update_source_reliability_mock(&self, _values: &[f64]) {
        // En producción, esto actualizaría source_reliability basado en accuracy
        // Por ahora, mock
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_ask_self_weather() {
        let engine = SelfQuestioningEngine::new();
        let answer = engine.ask_self("¿Cómo está el clima hoy?").await.unwrap();

        assert_eq!(answer.mathematical_validation.source_values.len(), 5);
        assert_eq!(
            answer.mathematical_validation.method,
            AggregationMethod::Average
        );
        assert_eq!(answer.impact_analysis.domain, DomainType::Environment);
        assert!(answer.confidence_score > 0.0);
        assert!(answer.answer.contains("22.00")); // Mock values: 21, 22, 23, 21, 23 → average = 22
        assert!(answer.answer.contains("DISCLAIMER"));
    }

    #[tokio::test]
    async fn test_ask_self_health() {
        let engine = SelfQuestioningEngine::new();
        let answer = engine
            .ask_self("¿Cuál es el nivel de contaminación?")
            .await
            .unwrap();

        assert_eq!(answer.impact_analysis.domain, DomainType::Health);
        assert_eq!(
            answer.mathematical_validation.method,
            AggregationMethod::Median
        );
        assert!(answer.requires_human_validation); // Health requires human validation
        assert!(answer.disclaimer.contains("médico"));
    }

    #[tokio::test]
    async fn test_ask_self_finance() {
        let engine = SelfQuestioningEngine::new();
        let answer = engine
            .ask_self("¿Cuál es el precio de Bitcoin?")
            .await
            .unwrap();

        assert_eq!(answer.impact_analysis.domain, DomainType::Finance);
        assert_eq!(
            answer.mathematical_validation.method,
            AggregationMethod::WeightedAverage
        );
        assert!(answer.requires_human_validation); // Finance requires human validation
        assert!(answer.disclaimer.contains("financiera"));
    }

    #[test]
    fn test_calculate_average() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        let result = engine.calculate_average(&values);
        assert_eq!(result, 3.0);
    }

    #[test]
    fn test_calculate_median() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        let result = engine.calculate_median(&values);
        assert_eq!(result, 3.0);
    }

    #[test]
    fn test_calculate_median_with_outliers() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 100.0, 5.0];
        let result = engine.calculate_median(&values);
        assert_eq!(result, 3.0); // Median ignores outlier
    }

    #[test]
    fn test_calculate_weighted_average() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0];
        let weights = vec![1.0, 2.0, 3.0];
        let result = engine.calculate_weighted_average(&values, &weights);
        // (1*1 + 2*2 + 3*3) / (1+2+3) = (1+4+9)/6 = 14/6 = 2.333...
        assert!((result - 2.3333).abs() < 0.001);
    }

    #[test]
    fn test_calculate_geometric_mean() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 4.0];
        let result = engine.calculate_geometric_mean(&values);
        // (1*2*4)^(1/3) = 8^(1/3) = 2
        assert!((result - 2.0).abs() < 0.001);
    }

    #[test]
    fn test_calculate_harmonic_mean() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 4.0];
        let result = engine.calculate_harmonic_mean(&values);
        // 3 / (1/1 + 1/2 + 1/4) = 3 / (1 + 0.5 + 0.25) = 3 / 1.75 = 1.714...
        assert!((result - 1.7143).abs() < 0.001);
    }

    #[test]
    fn test_detect_outliers() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 100.0, 5.0];
        let outliers = engine.detect_outliers(&values);
        assert_eq!(outliers.len(), 1);
        assert_eq!(outliers[0], 3); // index of 100.0
    }

    #[test]
    fn test_detect_outliers_none() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        let outliers = engine.detect_outliers(&values);
        assert_eq!(outliers.len(), 0);
    }

    #[test]
    fn test_calculate_std_dev() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        let mean = 3.0;
        let std_dev = engine.calculate_std_dev(&values, mean);
        // Variance = ((1-3)^2 + (2-3)^2 + (3-3)^2 + (4-3)^2 + (5-3)^2) / 5 = (4+1+0+1+4)/5 = 10/5 = 2
        // Std dev = sqrt(2) ≈ 1.414
        assert!((std_dev - 1.4142).abs() < 0.001);
    }

    #[test]
    fn test_calculate_confidence_interval() {
        let engine = SelfQuestioningEngine::new();
        let values = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        let ci = engine.calculate_confidence_interval(&values, 0.95);
        // Mean = 3, Std dev ≈ 1.414, n = 5
        // Margin = 1.96 * 1.414 / sqrt(5) ≈ 1.96 * 1.414 / 2.236 ≈ 1.24
        // CI = [3 - 1.24, 3 + 1.24] = [1.76, 4.24]
        assert!((ci.0 - 1.76).abs() < 0.1);
        assert!((ci.1 - 4.24).abs() < 0.1);
    }

    #[test]
    fn test_detect_domain() {
        let engine = SelfQuestioningEngine::new();
        assert_eq!(
            engine.detect_domain("¿Cómo está el clima hoy?").unwrap(),
            DomainType::Environment
        );
        assert_eq!(
            engine.detect_domain("¿Cuál es mi nivel de salud?").unwrap(),
            DomainType::Health
        );
        assert_eq!(
            engine.detect_domain("¿Cuánto dinero tengo?").unwrap(),
            DomainType::Finance
        );
        assert_eq!(
            engine.detect_domain("¿Qué aprender hoy?").unwrap(),
            DomainType::Education
        );
    }

    #[test]
    fn test_aggregation_method_for_domain() {
        let engine = SelfQuestioningEngine::new();
        assert_eq!(
            engine.aggregation_method_for_domain(DomainType::Health),
            AggregationMethod::Median
        );
        assert_eq!(
            engine.aggregation_method_for_domain(DomainType::Finance),
            AggregationMethod::WeightedAverage
        );
        assert_eq!(
            engine.aggregation_method_for_domain(DomainType::Environment),
            AggregationMethod::Average
        );
    }

    #[test]
    fn test_domain_disclaimer() {
        assert!(DomainType::Health.disclaimer().contains("médico"));
        assert!(DomainType::Finance.disclaimer().contains("financiera"));
        assert!(DomainType::Legal.disclaimer().contains("legal"));
        assert!(DomainType::Spirituality.disclaimer().contains("creencias"));
    }

    #[test]
    fn test_requires_human_validation() {
        assert!(DomainType::Health.requires_human_validation());
        assert!(DomainType::Finance.requires_human_validation());
        assert!(DomainType::Legal.requires_human_validation());
        assert!(DomainType::Safety.requires_human_validation());
        assert!(!DomainType::Environment.requires_human_validation());
        assert!(!DomainType::Technology.requires_human_validation());
    }
}
