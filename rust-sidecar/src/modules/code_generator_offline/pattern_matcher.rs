//! Pattern Matcher Engine - Transformación de código
//!
//! Detecta patterns y transforma código existente en nuevas implementaciones.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

use super::code_context_db::CodeContextDB;

/// Pattern de código detectado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub id: String,
    pub pattern_type: String, // "CRUD", "repository", "service", "blockchain", etc.
    pub language: String,
    pub code_snippet: String,
    pub metadata: HashMap<String, String>,
}

/// Transformación de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternTransformation {
    pub from_pattern: String,
    pub to_pattern: String,
    pub transformation_rules: Vec<String>,
}

/// Pattern Matcher Engine
pub struct PatternMatcher {
    context_db: Arc<RwLock<CodeContextDB>>,
    // Patterns predefinidos (en producción, se cargarían desde DB)
    predefined_patterns: HashMap<String, Vec<CodePattern>>,
}

impl PatternMatcher {
    pub fn new(context_db: Arc<RwLock<CodeContextDB>>) -> Self {
        let mut predefined_patterns = HashMap::new();

        // Patterns predefinidos para Rust
        predefined_patterns.insert(
            "rust".to_string(),
            vec![
                CodePattern {
                    id: "blockchain_consensus".to_string(),
                    pattern_type: "blockchain".to_string(),
                    language: "rust".to_string(),
                    code_snippet: r#"
pub struct ConsensusEngine {
    validators: HashMap<String, Validator>,
    block_time_ms: u64,
}

impl ConsensusEngine {
    pub fn new(block_time_ms: u64) -> Self {
        Self {
            validators: HashMap::new(),
            block_time_ms,
        }
    }
    
    pub fn validate_block(&self, block: &Block) -> bool {
        // Validation logic
        true
    }
}
"#
                    .to_string(),
                    metadata: {
                        let mut m = HashMap::new();
                        m.insert("use_case".to_string(), "blockchain_core".to_string());
                        m
                    },
                },
                CodePattern {
                    id: "p2p_network".to_string(),
                    pattern_type: "p2p".to_string(),
                    language: "rust".to_string(),
                    code_snippet: r#"
use libp2p::{Swarm, PeerId};

pub struct P2PNetwork {
    swarm: Swarm<MyBehaviour>,
}

impl P2PNetwork {
    pub async fn new() -> Result<Self, Error> {
        let swarm = Swarm::new(MyBehaviour::new()).await?;
        Ok(Self { swarm })
    }
    
    pub async fn start(&mut self) {
        // Start P2P network
    }
}
"#
                    .to_string(),
                    metadata: {
                        let mut m = HashMap::new();
                        m.insert("use_case".to_string(), "p2p_network".to_string());
                        m
                    },
                },
                CodePattern {
                    id: "rpc_server".to_string(),
                    pattern_type: "rpc".to_string(),
                    language: "rust".to_string(),
                    code_snippet: r#"
use jsonrpc_core::*;
use jsonrpc_http_server::*;

pub struct RpcServer {
    io: Arc<Mutex<IoHandler>>,
}

impl RpcServer {
    pub fn new() -> Self {
        let io = IoHandler::new();
        Self { io: Arc::new(Mutex::new(io)) }
    }
    
    pub fn start(&self, addr: &str) {
        let server = jsonrpc_http_server::Server::new(addr)
            .start(self.io.clone())
            .unwrap();
    }
}
"#
                    .to_string(),
                    metadata: {
                        let mut m = HashMap::new();
                        m.insert("use_case".to_string(), "rpc_server".to_string());
                        m
                    },
                },
            ],
        );

        Self {
            context_db,
            predefined_patterns,
        }
    }

    /// Encontrar patterns relevantes para un prompt
    pub async fn find_patterns(
        &self,
        prompt: &str,
        language: &str,
    ) -> Result<Vec<CodePattern>, String> {
        tracing::info!(
            "[PatternMatcher] Finding patterns for: {} ({})",
            prompt,
            language
        );

        let mut matched_patterns = vec![];

        // Buscar en patterns predefinidos
        if let Some(patterns) = self.predefined_patterns.get(language) {
            for pattern in patterns {
                if self.pattern_matches_prompt(prompt, pattern) {
                    matched_patterns.push(pattern.clone());
                }
            }
        }

        // Buscar en DB (patterns aprendidos)
        let db = self.context_db.read().await;
        let learned_patterns = db.find_patterns_by_language(language).await?;

        for pattern in learned_patterns {
            if self.pattern_matches_prompt(prompt, &pattern) {
                matched_patterns.push(pattern);
            }
        }

        Ok(matched_patterns)
    }

    /// Verificar si un pattern matchea el prompt
    fn pattern_matches_prompt(&self, prompt: &str, pattern: &CodePattern) -> bool {
        let prompt_lower = prompt.to_lowercase();
        let pattern_type_lower = pattern.pattern_type.to_lowercase();

        // Match simple por palabras clave
        prompt_lower.contains(&pattern_type_lower)
            || pattern_type_lower.contains("blockchain") && prompt_lower.contains("blockchain")
            || pattern_type_lower.contains("p2p") && prompt_lower.contains("p2p")
            || pattern_type_lower.contains("rpc") && prompt_lower.contains("rpc")
    }

    /// Transformar código usando un pattern
    pub async fn transform_code(
        &self,
        code: &str,
        transformation: &PatternTransformation,
    ) -> Result<String, String> {
        tracing::info!(
            "[PatternMatcher] Transforming code: {} -> {}",
            transformation.from_pattern,
            transformation.to_pattern
        );

        // Implementación básica: return código original (en producción, transformación real)
        Ok(code.to_string())
    }
}
