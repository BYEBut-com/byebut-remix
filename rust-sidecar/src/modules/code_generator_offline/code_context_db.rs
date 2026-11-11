//! Code Context DB - Caché de código y patterns
//!
//! Almacena patterns aprendidos y código generado para reutilización.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Pattern almacenado (alias para evitar conflicto con pattern_matcher)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredPattern {
    pub id: String,
    pub language: String,
    pub pattern_type: String,
    pub code_snippet: String,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
}

/// Código generado en caché
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedCodeCache {
    pub id: String,
    pub prompt_hash: String,
    pub generated_code: String,
    pub quality_score: f64,
    pub timestamp: DateTime<Utc>,
}

/// Code Context DB (implementación en memoria, en producción usar SQLite)
pub struct CodeContextDB {
    #[allow(dead_code)]
    cache_size_mb: usize,
    patterns: HashMap<String, Vec<StoredPattern>>,
    generated_cache: HashMap<String, GeneratedCodeCache>,
}

impl CodeContextDB {
    pub fn new(cache_size_mb: usize) -> Self {
        Self {
            cache_size_mb,
            patterns: HashMap::new(),
            generated_cache: HashMap::new(),
        }
    }

    /// Almacenar pattern aprendido
    pub async fn store_pattern(
        &mut self,
        language: &str,
        fingerprint: &super::static_analysis::CodeFingerprint,
    ) -> Result<(), String> {
        let pattern = StoredPattern {
            id: uuid::Uuid::new_v4().to_string(),
            language: language.to_string(),
            pattern_type: "learned".to_string(),
            code_snippet: String::new(), // En producción, extraer snippet real
            metadata: {
                let mut m = HashMap::new();
                m.insert(
                    "complexity".to_string(),
                    fingerprint.complexity_score.to_string(),
                );
                m
            },
            created_at: Utc::now(),
        };

        self.patterns
            .entry(language.to_string())
            .or_insert_with(Vec::new)
            .push(pattern);

        Ok(())
    }

    /// Encontrar patterns por lenguaje
    pub async fn find_patterns_by_language(
        &self,
        language: &str,
    ) -> Result<Vec<super::pattern_matcher::CodePattern>, String> {
        let mut patterns = vec![];

        if let Some(stored) = self.patterns.get(language) {
            for stored in stored {
                patterns.push(super::pattern_matcher::CodePattern {
                    id: stored.id.clone(),
                    pattern_type: stored.pattern_type.clone(),
                    language: stored.language.clone(),
                    code_snippet: stored.code_snippet.clone(),
                    metadata: stored.metadata.clone(),
                });
            }
        }

        Ok(patterns)
    }

    /// Cachear código generado
    pub async fn cache_generated_code(
        &mut self,
        prompt: &str,
        code: &str,
        quality_score: f64,
    ) -> Result<(), String> {
        let prompt_hash = self.hash_prompt(prompt);

        let cache_entry = GeneratedCodeCache {
            id: uuid::Uuid::new_v4().to_string(),
            prompt_hash,
            generated_code: code.to_string(),
            quality_score,
            timestamp: Utc::now(),
        };

        self.generated_cache
            .insert(cache_entry.id.clone(), cache_entry);

        Ok(())
    }

    /// Buscar código en caché
    pub async fn find_in_cache(&self, prompt: &str) -> Option<GeneratedCodeCache> {
        let prompt_hash = self.hash_prompt(prompt);

        self.generated_cache
            .values()
            .find(|c| c.prompt_hash == prompt_hash)
            .cloned()
    }

    /// Hash simple de prompt
    fn hash_prompt(&self, prompt: &str) -> String {
        use std::collections::hash_map::DefaultHasher;
        use std::hash::{Hash, Hasher};

        let mut hasher = DefaultHasher::new();
        prompt.hash(&mut hasher);
        format!("{:x}", hasher.finish())
    }
}
