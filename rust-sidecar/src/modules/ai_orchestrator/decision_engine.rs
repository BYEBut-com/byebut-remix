//! Decision Engine — Clasificación semántica, intenciones y routing inteligente
//!
//! Analiza la entrada del usuario o agente y determina:
//! 1. Intención principal (NLP / Media / Prediction / Hybrid / System)
//! 2. Nivel de criticidad y necesidad de aprobación humana
//! 3. Sub-rutas de ejecución en Rust

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum DecisionIntent {
    NlpAnalysis,          // Safety, sentiment, DPI, moderation
    KnowledgeRetrieval,   // Hybrid RAG, local docs, embeddings
    MediaGenerationVideo, // Sovereign Rust video generator
    MediaGenerationImage, // Sovereign procedural / algorithmic image generator
    PredictionAnalysis,   // Impact, cost, risks, forecast
    DataVisualization,    // ESG/Predictions charts, dashboards optimization (FASE 5)
    AutonomousWorkflow,   // Multi-step complex orchestration
    GeneralInquiry,       // General assistance / system inquiry
    CodeGeneration,       // Generate code with CodeGenerationAgent
    CodeAnalysis,         // Analyze code with CodeAnalysisAgent
    SecurityAnalysis,     // Security analysis with SecurityAgent
    Testing,              // Testing with TestExecutionAgent
    Documentation,        // Documentation with DocumentationAgent
    AutoRepair,           // Auto-repair with AutoRepairAgent
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntentClassification {
    pub intent: DecisionIntent,
    pub confidence: f64,
    pub detected_domain: String,
    pub entities: Vec<String>,
    pub requires_human_approval: bool,
    pub sovereign_capable: bool,
}

pub struct DecisionEngine;

impl Default for DecisionEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl DecisionEngine {
    pub fn new() -> Self {
        Self
    }

    /// Clasifica rápidamente una solicitud basada en patrones semánticos y keywords
    pub fn classify(&self, prompt: &str, domain_hint: Option<&str>) -> IntentClassification {
        let lower = prompt.to_lowercase();
        let domain = domain_hint.unwrap_or("general").to_string();

        // 1. Detección de Generación de Video (100% Soberana en Rust)
        if lower.contains("video")
            || lower.contains("render video")
            || lower.contains("animar")
            || lower.contains("animacion")
        {
            return IntentClassification {
                intent: DecisionIntent::MediaGenerationVideo,
                confidence: 0.95,
                detected_domain: domain,
                entities: vec!["video_renderer".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 2. Detección de Generación de Imagen (Procedural / Algorítmica Soberana)
        if lower.contains("imagen")
            || lower.contains("image")
            || lower.contains("dibujo")
            || lower.contains("grafico")
            || lower.contains("logo")
        {
            return IntentClassification {
                intent: DecisionIntent::MediaGenerationImage,
                confidence: 0.92,
                detected_domain: domain,
                entities: vec!["procedural_image_renderer".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 3. Detección de Data Visualization (ESG, Predictions, Charts, Landing, Todos los Dashboards Verticales) - FASE 5
        let dashboard_keywords = vec![
            "chart",
            "grafico",
            "visualiz",
            "dashboard",
            "esg",
            "metric",
            "deuda visual",
            "family",
            "school",
            "enterprise",
            "healthcare",
            "government",
            "retail",
            "casino",
            "video-studio",
            "video studio",
            "esg-certificates",
            "esg certificates",
            "wallet",
            "carbon",
            "nft",
            "marketplace",
            "billing",
            "devices",
            "settings",
            "landing",
            "hero",
            "benefits",
            "ecosystem",
            "pricing",
            "optimize",
            "optimizar",
            "accesibilidad",
            "accessibility",
            "performance",
            "diseño",
            "design",
            "ide",
            "dashboard ide",
        ];

        if dashboard_keywords.iter().any(|&kw| lower.contains(kw)) {
            // Detectar dominio específico
            let detected_domain = if lower.contains("landing") {
                "landing".to_string()
            } else if lower.contains("family") {
                "family".to_string()
            } else if lower.contains("school") {
                "school".to_string()
            } else if lower.contains("enterprise") {
                "enterprise".to_string()
            } else if lower.contains("healthcare") {
                "healthcare".to_string()
            } else if lower.contains("government") {
                "government".to_string()
            } else if lower.contains("retail") {
                "retail".to_string()
            } else if lower.contains("casino") {
                "casino".to_string()
            } else if lower.contains("video-studio") || lower.contains("video studio") {
                "video-studio".to_string()
            } else if lower.contains("esg-certificates") || lower.contains("esg certificates") {
                "esg-certificates".to_string()
            } else if lower.contains("wallet") {
                "wallet".to_string()
            } else if lower.contains("carbon") {
                "carbon".to_string()
            } else if lower.contains("nft") {
                "nft".to_string()
            } else if lower.contains("marketplace") {
                "marketplace".to_string()
            } else if lower.contains("billing") {
                "billing".to_string()
            } else if lower.contains("devices") {
                "devices".to_string()
            } else if lower.contains("settings") {
                "settings".to_string()
            } else if lower.contains("ide") {
                "ide".to_string()
            } else {
                "data_viz".to_string()
            };

            return IntentClassification {
                intent: DecisionIntent::DataVisualization,
                confidence: 0.92,
                detected_domain,
                entities: vec!["dataviz_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 4. Detección de Predicciones y Forecasting
        if lower.contains("predecir")
            || lower.contains("predict")
            || lower.contains("forecast")
            || lower.contains("impacto")
            || lower.contains("costo")
            || lower.contains("riesgo")
        {
            return IntentClassification {
                intent: DecisionIntent::PredictionAnalysis,
                confidence: 0.90,
                detected_domain: domain,
                entities: vec!["prediction_learning_engine".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 5. Detección de NLP / Child Safety / Moderación / DLP
        if lower.contains("analizar texto")
            || lower.contains("sentiment")
            || lower.contains("seguridad")
            || lower.contains("bullying")
            || lower.contains("filtro")
            || lower.contains("dpi")
        {
            return IntentClassification {
                intent: DecisionIntent::NlpAnalysis,
                confidence: 0.94,
                detected_domain: "child_safety".to_string(),
                entities: vec!["intelligence_engine_nlp".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 5. Búsqueda y RAG de conocimiento
        if lower.contains("buscar en")
            || lower.contains("knowledge")
            || lower.contains("documentacion")
            || lower.contains("como funciona")
        {
            return IntentClassification {
                intent: DecisionIntent::KnowledgeRetrieval,
                confidence: 0.88,
                detected_domain: domain,
                entities: vec!["hybrid_rag_storage".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 6. Workflow autónomo de acción crítica (requiere aprobación humana)
        if lower.contains("ejecutar accion")
            || lower.contains("desplegar")
            || lower.contains("eliminar")
            || lower.contains("modificar esquema")
        {
            return IntentClassification {
                intent: DecisionIntent::AutonomousWorkflow,
                confidence: 0.85,
                detected_domain: domain,
                entities: vec!["workflow_orchestrator".to_string()],
                requires_human_approval: true,
                sovereign_capable: true,
            };
        }

        // 7. Code Generation
        if lower.contains("generar codigo")
            || lower.contains("generate code")
            || lower.contains("implementar")
            || lower.contains("implement")
        {
            return IntentClassification {
                intent: DecisionIntent::CodeGeneration,
                confidence: 0.90,
                detected_domain: domain,
                entities: vec!["code_generation_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 8. Code Analysis
        if lower.contains("analizar codigo")
            || lower.contains("analyze code")
            || lower.contains("code review")
            || lower.contains("revisar codigo")
        {
            return IntentClassification {
                intent: DecisionIntent::CodeAnalysis,
                confidence: 0.88,
                detected_domain: domain,
                entities: vec!["code_analysis_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 9. Security Analysis
        if lower.contains("seguridad")
            || lower.contains("security")
            || lower.contains("vulnerabilidad")
            || lower.contains("vulnerability")
        {
            return IntentClassification {
                intent: DecisionIntent::SecurityAnalysis,
                confidence: 0.92,
                detected_domain: "security".to_string(),
                entities: vec!["security_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 10. Testing
        if lower.contains("test")
            || lower.contains("prueba")
            || lower.contains("testing")
            || lower.contains("ejecutar test")
        {
            return IntentClassification {
                intent: DecisionIntent::Testing,
                confidence: 0.87,
                detected_domain: domain,
                entities: vec!["test_execution_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 11. Documentation
        if lower.contains("documentacion")
            || lower.contains("documentation")
            || lower.contains("doc")
            || lower.contains("docs")
        {
            return IntentClassification {
                intent: DecisionIntent::Documentation,
                confidence: 0.86,
                detected_domain: domain,
                entities: vec!["documentation_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // 12. Auto-Repair
        if lower.contains("reparar")
            || lower.contains("repair")
            || lower.contains("fix")
            || lower.contains("corregir")
        {
            return IntentClassification {
                intent: DecisionIntent::AutoRepair,
                confidence: 0.89,
                detected_domain: domain,
                entities: vec!["auto_repair_agent".to_string()],
                requires_human_approval: false,
                sovereign_capable: true,
            };
        }

        // Default: Consulta General / Diálogo Asistido
        IntentClassification {
            intent: DecisionIntent::GeneralInquiry,
            confidence: 0.75,
            detected_domain: domain,
            entities: vec![],
            requires_human_approval: false,
            sovereign_capable: true,
        }
    }
}
