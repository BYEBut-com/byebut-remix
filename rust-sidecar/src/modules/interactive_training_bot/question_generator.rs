//! Question Generator - Generador de preguntas inteligentes

use super::TrainingQuestion;

/// Generador de preguntas
pub struct QuestionGenerator {
    domain: String,
    depth_level: u8,
    question_templates: Vec<QuestionTemplate>,
}

#[derive(Debug, Clone)]
struct QuestionTemplate {
    topic: String,
    template: String,
    difficulty: u8,
    code_template: Option<String>,
}

impl QuestionGenerator {
    pub fn new(domain: String, depth_level: u8) -> Self {
        let question_templates = Self::load_templates(&domain, depth_level);

        Self {
            domain,
            depth_level,
            question_templates,
        }
    }

    /// Generar pregunta basada en topic
    pub async fn generate_question(&self, topic: &str) -> Result<TrainingQuestion, String> {
        let template = self
            .question_templates
            .iter()
            .filter(|t| t.topic == topic || t.topic == "general")
            .min_by_key(|t| {
                // Preferir templates con dificultad cercana al depth_level
                (t.difficulty as i32 - self.depth_level as i32).abs()
            })
            .ok_or_else(|| format!("No template found for topic: {}", topic))?;

        let question = TrainingQuestion {
            id: uuid::Uuid::new_v4().to_string(),
            topic: topic.to_string(),
            question: template.template.clone(),
            context: Some(format!(
                "Domain: {}, Depth: {}",
                self.domain, self.depth_level
            )),
            expected_concepts: Self::extract_concepts(&template.template),
            difficulty: template.difficulty,
            code_template: template.code_template.clone(),
        };

        Ok(question)
    }

    /// Cargar templates de preguntas
    fn load_templates(domain: &str, depth_level: u8) -> Vec<QuestionTemplate> {
        let mut templates = Vec::new();

        // Templates específicos para Rust
        if domain == "rust" {
            templates.extend(Self::rust_templates(depth_level));
        }

        // Templates específicos para Blockchain
        if domain == "blockchain" {
            templates.extend(Self::blockchain_templates(depth_level));
        }

        // Templates generales
        templates.extend(Self::general_templates(depth_level));

        templates
    }

    /// Templates específicos de Rust
    fn rust_templates(depth_level: u8) -> Vec<QuestionTemplate> {
        let mut templates = Vec::new();

        match depth_level {
            1..=2 => {
                // Básico-Intermedio
                templates.push(QuestionTemplate {
                    topic: "ownership".to_string(),
                    template: "¿Cómo implementaría un struct con ownership en Rust para manejar un recurso externo?".to_string(),
                    difficulty: 2,
                    code_template: Some("struct ResourceHandler {\n    resource: ...\n}".to_string()),
                });
                templates.push(QuestionTemplate {
                    topic: "lifetimes".to_string(),
                    template:
                        "¿Cómo usaría lifetimes para asegurar que una referencia es válida en Rust?"
                            .to_string(),
                    difficulty: 2,
                    code_template: Some("fn process<'a>(data: &'a Data) -> &'a Result".to_string()),
                });
            }
            3..=4 => {
                // Avanzado-Experto
                templates.push(QuestionTemplate {
                    topic: "async".to_string(),
                    template: "¿Cómo implementaría un async runtime con Tokio para manejar concurrencia masiva?".to_string(),
                    difficulty: 3,
                    code_template: Some("async fn handle_requests() -> Result<...>".to_string()),
                });
                templates.push(QuestionTemplate {
                    topic: "unsafe".to_string(),
                    template:
                        "¿Cuándo y cómo usaría unsafe en Rust, y cómo garantizaría seguridad?"
                            .to_string(),
                    difficulty: 4,
                    code_template: Some("unsafe { ... }".to_string()),
                });
            }
            _ => {}
        }

        templates
    }

    /// Templates específicos de Blockchain
    fn blockchain_templates(depth_level: u8) -> Vec<QuestionTemplate> {
        let mut templates = Vec::new();

        match depth_level {
            1..=2 => {
                templates.push(QuestionTemplate {
                    topic: "merkle".to_string(),
                    template:
                        "¿Cómo implementaría un Merkle Tree para verificar integridad de datos?"
                            .to_string(),
                    difficulty: 2,
                    code_template: Some("struct MerkleTree { ... }".to_string()),
                });
            }
            3..=4 => {
                templates.push(QuestionTemplate {
                    topic: "consensus".to_string(),
                    template: "¿Cómo implementaría un algoritmo de Proof-of-Impact como consenso de blockchain?".to_string(),
                    difficulty: 4,
                    code_template: Some("trait Consensus { fn validate_block(...) }".to_string()),
                });
                templates.push(QuestionTemplate {
                    topic: "p2p".to_string(),
                    template:
                        "¿Cómo implementaría una red P2P con libp2p para comunicación entre nodos?"
                            .to_string(),
                    difficulty: 3,
                    code_template: Some("use libp2p::Swarm;".to_string()),
                });
            }
            _ => {}
        }

        templates
    }

    /// Templates generales
    fn general_templates(depth_level: u8) -> Vec<QuestionTemplate> {
        vec![
            QuestionTemplate {
                topic: "architecture".to_string(),
                template: "¿Cuál es el mejor patrón de arquitectura para este problema y por qué?"
                    .to_string(),
                difficulty: depth_level,
                code_template: None,
            },
            QuestionTemplate {
                topic: "performance".to_string(),
                template: "¿Cómo optimizaría este código para rendimiento máximo?".to_string(),
                difficulty: depth_level,
                code_template: None,
            },
            QuestionTemplate {
                topic: "security".to_string(),
                template: "¿Qué vulnerabilidades de seguridad considerarías y cómo mitigarías?"
                    .to_string(),
                difficulty: depth_level,
                code_template: None,
            },
        ]
    }

    /// Extraer conceptos de la pregunta
    fn extract_concepts(template: &str) -> Vec<String> {
        let keywords = vec![
            "ownership",
            "lifetimes",
            "async",
            "unsafe",
            "trait",
            "struct",
            "merkle",
            "consensus",
            "p2p",
            "blockchain",
            "architecture",
            "performance",
            "security",
            "optimization",
        ];

        let template_lower = template.to_lowercase();

        keywords
            .into_iter()
            .filter(|k| template_lower.contains(k))
            .map(|s| s.to_string())
            .collect()
    }
}
