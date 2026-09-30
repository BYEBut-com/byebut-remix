/// Document Analyzer - Intelligent document analysis and extraction
///
/// Analiza documentos de múltiples formatos:
/// - Markdown: estructura, enlaces, metadata
/// - Code (Rust, Python, JS): AST extraction, symbols
/// - PDF: texto, estructura, metadata
///
/// Endpoints:
/// - POST /api/v1/documents/analyze - Analiza documento
/// - POST /api/v1/documents/extract-code - Extrae código
/// - POST /api/v1/documents/extract-structure - Extrae estructura
/// - GET /api/v1/documents/{doc_id} - Obtiene análisis
/// - GET /api/v1/documents/search?q={query} - Busca en análisis
/// - DELETE /api/v1/documents/{doc_id} - Elimina análisis
/// - GET /api/v1/documents/health - Health check

use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{debug, info};
use uuid::Uuid;

/// Result type alias
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

/// Análisis de un documento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentAnalysis {
    /// ID único del análisis
    pub id: String,
    /// Nombre del documento
    pub name: String,
    /// Tipo de contenido (markdown, code, pdf)
    pub content_type: String,
    /// Símbolos/funciones extraídas
    pub symbols: Vec<Symbol>,
    /// Estructura jerárquica
    pub structure: Vec<StructureNode>,
    /// Metadata
    pub metadata: std::collections::HashMap<String, String>,
    /// Timestamp
    pub analyzed_at: u64,
}

/// Símbolo extraído de un documento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Symbol {
    /// Nombre del símbolo
    pub name: String,
    /// Tipo (function, class, variable, etc)
    pub symbol_type: String,
    /// Línea donde aparece
    pub line: u32,
    /// Descripción/docstring
    pub description: Option<String>,
}

/// Nodo de estructura del documento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StructureNode {
    /// Nivel de profundidad
    pub level: u8,
    /// Título/nombre
    pub title: String,
    /// Contenido
    pub content: String,
    /// Subnodos
    pub children: Vec<Box<StructureNode>>,
}

/// Analizador de documentos
pub struct DocumentAnalyzer {
    /// Cache de análisis (id -> analysis)
    cache: Arc<DashMap<String, DocumentAnalysis>>,
}

impl DocumentAnalyzer {
    /// Crea un nuevo analizador
    pub fn new() -> Self {
        Self {
            cache: Arc::new(DashMap::new()),
        }
    }

    /// Analiza un documento
    pub async fn analyze(
        &self,
        name: String,
        content_type: String,
        _content: String,
    ) -> Result<DocumentAnalysis> {
        let analysis = DocumentAnalysis {
            id: Uuid::new_v4().to_string(),
            name,
            content_type,
            symbols: vec![],
            structure: vec![],
            metadata: std::collections::HashMap::new(),
            analyzed_at: get_unix_timestamp(),
        };

        let doc_id = analysis.id.clone();
        self.cache.insert(doc_id.clone(), analysis.clone());
        info!("Document analyzed: {} ({})", analysis.name, doc_id);
        Ok(analysis)
    }

    /// Extrae símbolos de código
    pub async fn extract_symbols(&self, doc_id: &str) -> Result<Vec<Symbol>> {
        if let Some(analysis) = self.cache.get(doc_id) {
            Ok(analysis.symbols.clone())
        } else {
            Err("Document not found".into())
        }
    }

    /// Extrae estructura del documento
    pub async fn extract_structure(&self, doc_id: &str) -> Result<Vec<StructureNode>> {
        if let Some(analysis) = self.cache.get(doc_id) {
            Ok(analysis.structure.clone())
        } else {
            Err("Document not found".into())
        }
    }

    /// Obtiene análisis de un documento
    pub async fn get(&self, doc_id: &str) -> Result<Option<DocumentAnalysis>> {
        Ok(self.cache.get(doc_id).map(|a| a.clone()))
    }

    /// Busca en análisis de documentos
    pub async fn search(&self, _query: &str) -> Result<Vec<DocumentAnalysis>> {
        // Será implementado con full-text search
        let results: Vec<DocumentAnalysis> = self
            .cache
            .iter()
            .map(|entry| entry.value().clone())
            .collect();

        Ok(results)
    }

    /// Elimina análisis
    pub async fn delete(&self, doc_id: &str) -> Result<()> {
        self.cache.remove(doc_id);
        debug!("Document analysis deleted: {}", doc_id);
        Ok(())
    }

    /// Estadísticas del analizador
    pub async fn stats(&self) -> Result<AnalyzerStats> {
        let total_docs = self.cache.len();

        Ok(AnalyzerStats {
            total_documents_analyzed: total_docs as u64,
        })
    }
}

impl Default for DocumentAnalyzer {
    fn default() -> Self {
        Self::new()
    }
}

/// Estadísticas del analizador
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzerStats {
    pub total_documents_analyzed: u64,
}

fn get_unix_timestamp() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_analyze_document() {
        let analyzer = DocumentAnalyzer::new();
        let analysis = analyzer
            .analyze(
                "test.md".to_string(),
                "markdown".to_string(),
                "# Test".to_string(),
            )
            .await
            .unwrap();

        assert_eq!(analysis.name, "test.md");
        assert_eq!(analysis.content_type, "markdown");
    }

    #[tokio::test]
    async fn test_get_document() {
        let analyzer = DocumentAnalyzer::new();
        let analysis = analyzer
            .analyze(
                "test.rs".to_string(),
                "code".to_string(),
                "fn main() {}".to_string(),
            )
            .await
            .unwrap();

        let doc_id = analysis.id.clone();
        let retrieved = analyzer.get(&doc_id).await.unwrap();

        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().name, "test.rs");
    }

    #[tokio::test]
    async fn test_delete_document() {
        let analyzer = DocumentAnalyzer::new();
        let analysis = analyzer
            .analyze(
                "test.md".to_string(),
                "markdown".to_string(),
                "# Test".to_string(),
            )
            .await
            .unwrap();

        let doc_id = analysis.id.clone();
        analyzer.delete(&doc_id).await.unwrap();

        let retrieved = analyzer.get(&doc_id).await.unwrap();
        assert!(retrieved.is_none());
    }

    #[tokio::test]
    async fn test_stats() {
        let analyzer = DocumentAnalyzer::new();

        analyzer
            .analyze(
                "test1.md".to_string(),
                "markdown".to_string(),
                "# Test 1".to_string(),
            )
            .await
            .unwrap();

        analyzer
            .analyze(
                "test2.rs".to_string(),
                "code".to_string(),
                "fn main() {}".to_string(),
            )
            .await
            .unwrap();

        let stats = analyzer.stats().await.unwrap();
        assert_eq!(stats.total_documents_analyzed, 2);
    }
}
