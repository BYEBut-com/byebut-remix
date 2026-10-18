//! Scrapping Integration - Aprendizaje de código existente
//!
//! Integra con el Scrapping Engine para aprender patterns de código.

use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

use super::code_context_db::CodeContextDB;

/// Scrapping Integration
pub struct ScrappingIntegration {
    context_db: Arc<RwLock<CodeContextDB>>,
}

impl ScrappingIntegration {
    pub fn new(context_db: Arc<RwLock<CodeContextDB>>) -> Self {
        Self { context_db }
    }

    /// Cargar patterns desde Scrapping Engine
    pub async fn load_patterns_from_scrapping(
        &self,
        patterns: HashMap<String, Vec<String>>,
    ) -> Result<(), String> {
        tracing::info!(
            "[ScrappingIntegration] Loading {} language patterns from scrapping engine",
            patterns.len()
        );

        let mut db = self.context_db.write().await;

        for (language, pattern_list) in patterns {
            for pattern_code in pattern_list {
                // En producción, analizar pattern_code y extraer metadata
                // Por ahora, almacenar como learned pattern
                let fingerprint = super::static_analysis::CodeFingerprint {
                    language: language.clone(),
                    file_count: 1,
                    function_count: pattern_code.matches("fn ").count(),
                    struct_count: pattern_code.matches("struct ").count(),
                    trait_count: pattern_code.matches("trait ").count(),
                    impl_count: pattern_code.matches("impl ").count(),
                    dependencies: Default::default(),
                    patterns: vec![],
                    complexity_score: 0.5,
                };

                db.store_pattern(language.as_str(), &fingerprint).await?;
            }
        }

        Ok(())
    }
}
