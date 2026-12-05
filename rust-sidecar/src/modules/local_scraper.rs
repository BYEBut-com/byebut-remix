//! Local Scraper - Scraping local-first de docs y código
//!
//! Este módulo implementa scraping local de documentación y código para
//! obtener contexto sin egress externo (Fase 3).

use crate::modules::neural_learning_types::{LearningDomain, LearningError, LearningInsight};
use std::path::PathBuf;
use tracing::{debug, info};

/// Chunk de contexto local
#[derive(Debug, Clone)]
pub struct ContextChunk {
    pub source: String,
    pub content: String,
    pub relevance: f64,
}

/// Local Scraper
pub struct LocalScraper {
    base_path: PathBuf,
}

impl LocalScraper {
    /// Crear un nuevo scraper local
    pub fn new(base_path: PathBuf) -> Self {
        Self { base_path }
    }

    /// Crear scraper con path base por defecto
    pub fn default_scraper() -> Self {
        Self::new(PathBuf::from("."))
    }

    /// Scrapear contexto local basado en query
    pub async fn scrape_local_context(
        &self,
        query: &str,
    ) -> Result<Vec<ContextChunk>, LearningError> {
        info!("[LocalScraper] Scraping local context for query: {}", query);

        let mut chunks = Vec::new();

        // Scrapear AGENTS.md
        if let Ok(content) = self.scrape_file("AGENTS.md").await {
            let relevance = self.calculate_relevance(query, &content);
            if relevance > 0.3 {
                chunks.push(ContextChunk {
                    source: "AGENTS.md".to_string(),
                    content,
                    relevance,
                });
            }
        }

        // Scrapear docs relevantes
        let docs = self.find_relevant_docs(query).await?;
        for doc in docs {
            if let Ok(content) = self.scrape_file(&doc).await {
                let relevance = self.calculate_relevance(query, &content);
                if relevance > 0.3 {
                    chunks.push(ContextChunk {
                        source: doc.clone(),
                        content,
                        relevance,
                    });
                }
            }
        }

        // Scrapear código Rust relevante
        let rust_files = self.find_relevant_rust_files(query).await?;
        for file in rust_files {
            if let Ok(content) = self.scrape_file(&file).await {
                let relevance = self.calculate_relevance(query, &content);
                if relevance > 0.3 {
                    chunks.push(ContextChunk {
                        source: file.clone(),
                        content,
                        relevance,
                    });
                }
            }
        }

        // Ordenar por relevancia
        chunks.sort_by(|a, b| {
            b.relevance
                .partial_cmp(&a.relevance)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        debug!(
            "[LocalScraper] Found {} relevant chunks for query: {}",
            chunks.len(),
            query
        );

        Ok(chunks)
    }

    /// Scrapear un archivo específico
    async fn scrape_file(&self, relative_path: &str) -> Result<String, LearningError> {
        let full_path = self.base_path.join(relative_path);

        tokio::fs::read_to_string(&full_path).await.map_err(|e| {
            LearningError::StorageError(format!("Failed to read file {}: {}", relative_path, e))
        })
    }

    /// Calcular relevancia del contenido respecto al query
    fn calculate_relevance(&self, query: &str, content: &str) -> f64 {
        let query_lower = query.to_lowercase();
        let content_lower = content.to_lowercase();

        let mut relevance: f64 = 0.0;

        // Palabras clave del query en el contenido
        let keywords: Vec<&str> = query_lower.split_whitespace().collect();
        for keyword in keywords {
            if content_lower.contains(keyword) {
                relevance += 0.2;
            }
        }

        // Normalizar a 0-1
        relevance.min(1.0)
    }

    /// Encontrar docs relevantes
    async fn find_relevant_docs(&self, query: &str) -> Result<Vec<String>, LearningError> {
        let keywords = self.extract_keywords(query);
        let mut relevant_docs = Vec::new();

        let docs_path = self.base_path.join("docs");

        if !docs_path.exists() {
            return Ok(Vec::new());
        }

        let mut entries = tokio::fs::read_dir(&docs_path)
            .await
            .map_err(|e| LearningError::StorageError(format!("Failed to read docs: {}", e)))?;

        while let Some(entry) = entries
            .next_entry()
            .await
            .map_err(|e| LearningError::StorageError(format!("Failed to read entry: {}", e)))?
        {
            let path = entry.path();

            if path.extension().map(|e| e == "md").unwrap_or(false) {
                let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");

                if keywords
                    .iter()
                    .any(|kw| file_name.to_lowercase().contains(kw))
                {
                    let relative_path = path
                        .strip_prefix(&self.base_path)
                        .ok()
                        .and_then(|p| p.to_str())
                        .unwrap_or("")
                        .to_string();

                    relevant_docs.push(relative_path);
                }
            }
        }

        Ok(relevant_docs)
    }

    /// Encontrar archivos Rust relevantes
    async fn find_relevant_rust_files(&self, query: &str) -> Result<Vec<String>, LearningError> {
        let keywords = self.extract_keywords(query);
        let mut relevant_files = Vec::new();

        let rust_path = self.base_path.join("rust-sidecar/src");

        if !rust_path.exists() {
            return Ok(Vec::new());
        }

        let walk_result = walkdir::WalkDir::new(&rust_path)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().map(|ext| ext == "rs").unwrap_or(false));

        for entry in walk_result {
            let path = entry.path();

            let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");

            if keywords
                .iter()
                .any(|kw| file_name.to_lowercase().contains(kw))
            {
                let relative_path = path
                    .strip_prefix(&self.base_path)
                    .ok()
                    .and_then(|p| p.to_str())
                    .unwrap_or("")
                    .to_string();

                relevant_files.push(relative_path);
            }
        }

        Ok(relevant_files)
    }

    /// Extraer keywords del query
    fn extract_keywords(&self, query: &str) -> Vec<String> {
        query.split_whitespace().map(|s| s.to_lowercase()).collect()
    }

    /// Convertir chunks a LearningInsight
    pub fn chunks_to_insight(
        &self,
        domain: LearningDomain,
        query: &str,
        chunks: Vec<ContextChunk>,
    ) -> LearningInsight {
        let combined_content: String = chunks
            .iter()
            .map(|chunk| format!("**{}**\n{}\n\n", chunk.source, chunk.content))
            .collect();

        let answer = format!(
            "Basado en el contexto local encontrado:\n\n{}",
            combined_content
        );

        let _sources: Vec<String> = chunks.iter().map(|c| c.source.clone()).collect();

        LearningInsight::new(domain, query.to_string(), answer)
            .with_tags(vec!["local".to_string(), "scraped".to_string()])
    }
}

impl Default for LocalScraper {
    fn default() -> Self {
        Self::default_scraper()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scraper_creation() {
        let scraper = LocalScraper::default_scraper();
        assert_eq!(scraper.base_path, PathBuf::from("."));
    }

    #[test]
    fn test_keyword_extraction() {
        let scraper = LocalScraper::default_scraper();
        let keywords = scraper.extract_keywords("Rust async runtime");
        assert_eq!(keywords.len(), 3);
        assert!(keywords.contains(&"rust".to_string()));
    }

    #[test]
    fn test_relevance_calculation() {
        let scraper = LocalScraper::default_scraper();
        let content = "This is about Rust async programming";
        let relevance = scraper.calculate_relevance("rust async", content);
        assert!(relevance > 0.0);
    }
}
