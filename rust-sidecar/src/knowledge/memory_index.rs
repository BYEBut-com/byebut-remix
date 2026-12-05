//! Memory Index - Sistema de Indexación y Búsqueda
//!
//! CAPA 2 - EL ALMACÉN: Indexación y búsqueda semántica en memoria
//! Implementa búsqueda por similitud, búsqueda exacta, y retrieval por contexto
//! Soporta consolidación y síntesis de memoria

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;

/// Tipo de búsqueda
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SearchType {
    Exact,
    Fuzzy,
    Semantic,
    Contextual,
}

/// Query de búsqueda
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchQuery {
    pub query: String,
    pub search_type: SearchType,
    pub max_results: usize,
    pub min_score: f64,
    pub filters: HashMap<String, String>,
}

impl Default for SearchQuery {
    fn default() -> Self {
        Self {
            query: String::new(),
            search_type: SearchType::Semantic,
            max_results: 10,
            min_score: 0.5,
            filters: HashMap::new(),
        }
    }
}

/// Resultado de búsqueda
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub item_id: String,
    pub content: String,
    pub score: f64,
    pub relevance: f64,
    pub metadata: HashMap<String, String>,
    pub source: String,
}

/// Entrada indexada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexedItem {
    pub item_id: String,
    pub content: String,
    pub tokens: Vec<String>,
    pub embeddings: Option<Vec<f64>>, // Para búsqueda semántica (opcional)
    pub metadata: HashMap<String, String>,
    pub created_at: String,
    pub last_accessed: String,
    pub access_count: usize,
}

/// Configuración del índice
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryIndexConfig {
    pub max_items: usize,
    pub enable_fuzzy_search: bool,
    pub enable_semantic_search: bool,
    pub fuzzy_threshold: f64,
    pub semantic_threshold: f64,
    pub auto_consolidate: bool,
    pub consolidate_threshold: usize,
}

impl Default for MemoryIndexConfig {
    fn default() -> Self {
        Self {
            max_items: 10000,
            enable_fuzzy_search: true,
            enable_semantic_search: false, // Requiere embeddings
            fuzzy_threshold: 0.7,
            semantic_threshold: 0.8,
            auto_consolidate: true,
            consolidate_threshold: 1000,
        }
    }
}

/// Estadísticas del índice
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexStatistics {
    pub total_items: usize,
    pub total_tokens: usize,
    pub unique_tokens: usize,
    pub avg_item_size: f64,
    pub memory_usage_bytes: usize,
    pub last_updated: String,
}

/// Memory Index - Sistema de indexación y búsqueda
pub struct MemoryIndex {
    items: HashMap<String, IndexedItem>,
    token_index: HashMap<String, Vec<String>>, // token -> item_ids
    config: MemoryIndexConfig,
    index_path: PathBuf,
}

impl MemoryIndex {
    pub fn new(config: Option<MemoryIndexConfig>) -> Self {
        let config = config.unwrap_or_default();
        let index_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("data")
            .join("memory_index.json");

        let mut index = Self {
            items: HashMap::new(),
            token_index: HashMap::new(),
            config,
            index_path,
        };

        // Cargar índice existente si está disponible
        index.load_index();

        index
    }

    /// Agregar item al índice
    pub fn add_item(&mut self, item: IndexedItem) -> Result<()> {
        // Validar límite de items
        if self.items.len() >= self.config.max_items {
            // Aplicar LRU: eliminar item menos accedido
            self.evict_lru()?;
        }

        let item_id = item.item_id.clone();

        // Tokenizar contenido
        let tokens = self.tokenize(&item.content);

        // Crear item con tokens
        let mut indexed_item = item;
        indexed_item.tokens = tokens.clone();

        // Indexar tokens
        for token in &tokens {
            self.token_index
                .entry(token.clone())
                .or_default()
                .push(item_id.clone());
        }

        // Agregar item
        self.items.insert(item_id.clone(), indexed_item);

        // Persistir índice
        self.persist_index();

        // Consolidar si es necesario
        if self.config.auto_consolidate && self.items.len() >= self.config.consolidate_threshold {
            self.consolidate()?;
        }

        Ok(())
    }

    /// Buscar items
    pub fn search(&self, query: &SearchQuery) -> Result<Vec<SearchResult>> {
        let mut results = match query.search_type {
            SearchType::Exact => self.search_exact(query)?,
            SearchType::Fuzzy => self.search_fuzzy(query)?,
            SearchType::Semantic => self.search_semantic(query)?,
            SearchType::Contextual => self.search_contextual(query)?,
        };

        // Ordenar por score y limitar resultados
        results.sort_by(|a, b| {
            b.score
                .partial_cmp(&a.score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(query.max_results);

        // Filtrar por score mínimo
        results.retain(|r| r.score >= query.min_score);

        Ok(results)
    }

    /// Búsqueda exacta
    fn search_exact(&self, query: &SearchQuery) -> Result<Vec<SearchResult>> {
        let mut results = Vec::new();

        for (item_id, item) in &self.items {
            // Aplicar filtros
            if !self.matches_filters(item, &query.filters) {
                continue;
            }

            // Búsqueda exacta en contenido
            if item
                .content
                .to_lowercase()
                .contains(&query.query.to_lowercase())
            {
                results.push(SearchResult {
                    item_id: item_id.clone(),
                    content: item.content.clone(),
                    score: 1.0,
                    relevance: 1.0,
                    metadata: item.metadata.clone(),
                    source: "exact_search".to_string(),
                });
            }
        }

        Ok(results)
    }

    /// Búsqueda fuzzy (similitud de Levenshtein)
    fn search_fuzzy(&self, query: &SearchQuery) -> Result<Vec<SearchResult>> {
        let mut results = Vec::new();
        let query_tokens = self.tokenize(&query.query);

        for (item_id, item) in &self.items {
            // Aplicar filtros
            if !self.matches_filters(item, &query.filters) {
                continue;
            }

            // Calcular similitud fuzzy
            let score = self.calculate_fuzzy_similarity(&query_tokens, &item.tokens);

            if score >= self.config.fuzzy_threshold {
                results.push(SearchResult {
                    item_id: item_id.clone(),
                    content: item.content.clone(),
                    score,
                    relevance: score,
                    metadata: item.metadata.clone(),
                    source: "fuzzy_search".to_string(),
                });
            }
        }

        Ok(results)
    }

    /// Búsqueda semántica (usando embeddings si están disponibles)
    fn search_semantic(&self, query: &SearchQuery) -> Result<Vec<SearchResult>> {
        let mut results = Vec::new();

        if !self.config.enable_semantic_search {
            // Fallback a fuzzy search si semantic no está habilitado
            return self.search_fuzzy(query);
        }

        // Generar embedding de query (simplificado - en producción usar modelo real)
        let query_embedding = self.generate_embedding(&query.query)?;

        for (item_id, item) in &self.items {
            // Aplicar filtros
            if !self.matches_filters(item, &query.filters) {
                continue;
            }

            // Calcular similitud coseno si tiene embeddings
            if let Some(ref item_embedding) = item.embeddings {
                let similarity = self.cosine_similarity(&query_embedding, item_embedding);

                if similarity >= self.config.semantic_threshold {
                    results.push(SearchResult {
                        item_id: item_id.clone(),
                        content: item.content.clone(),
                        score: similarity,
                        relevance: similarity,
                        metadata: item.metadata.clone(),
                        source: "semantic_search".to_string(),
                    });
                }
            }
        }

        Ok(results)
    }

    /// Búsqueda contextual (por metadata y contexto)
    fn search_contextual(&self, query: &SearchQuery) -> Result<Vec<SearchResult>> {
        let mut results = Vec::new();

        for (item_id, item) in &self.items {
            // Aplicar filtros
            if !self.matches_filters(item, &query.filters) {
                continue;
            }

            // Buscar en metadata
            let mut score: f64 = 0.0;
            for (key, value) in &item.metadata {
                if value.to_lowercase().contains(&query.query.to_lowercase()) {
                    score += 0.3;
                }
                if key.to_lowercase().contains(&query.query.to_lowercase()) {
                    score += 0.2;
                }
            }

            // Buscar en contenido
            if item
                .content
                .to_lowercase()
                .contains(&query.query.to_lowercase())
            {
                score += 0.5;
            }

            if score > 0.0 {
                results.push(SearchResult {
                    item_id: item_id.clone(),
                    content: item.content.clone(),
                    score: score.min(1.0),
                    relevance: score.min(1.0),
                    metadata: item.metadata.clone(),
                    source: "contextual_search".to_string(),
                });
            }
        }

        Ok(results)
    }

    /// Tokenizar texto
    fn tokenize(&self, text: &str) -> Vec<String> {
        text.to_lowercase()
            .split_whitespace()
            .map(|s| s.to_string())
            .collect()
    }

    /// Calcular similitud fuzzy (Levenshtein)
    fn calculate_fuzzy_similarity(&self, query_tokens: &[String], item_tokens: &[String]) -> f64 {
        if query_tokens.is_empty() || item_tokens.is_empty() {
            return 0.0;
        }

        let mut matches = 0;
        for query_token in query_tokens {
            for item_token in item_tokens {
                if self.levenshtein_distance(query_token, item_token) <= 2 {
                    matches += 1;
                    break;
                }
            }
        }

        matches as f64 / query_tokens.len().max(1) as f64
    }

    /// Distancia de Levenshtein
    fn levenshtein_distance(&self, s1: &str, s2: &str) -> usize {
        let s1: Vec<char> = s1.chars().collect();
        let s2: Vec<char> = s2.chars().collect();
        let len1 = s1.len();
        let len2 = s2.len();

        if len1 == 0 {
            return len2;
        }
        if len2 == 0 {
            return len1;
        }

        let mut matrix = vec![vec![0; len2 + 1]; len1 + 1];

        for (i, row) in matrix.iter_mut().enumerate() {
            row[0] = i;
        }
        for j in 0..=len2 {
            matrix[0][j] = j;
        }

        for i in 1..=len1 {
            let (previous_rows, current_rows) = matrix.split_at_mut(i);
            let previous_row = &previous_rows[i - 1];
            let row = &mut current_rows[0];
            for j in 1..=len2 {
                let cost = if s1[i - 1] == s2[j - 1] { 0 } else { 1 };
                row[j] = *[
                    previous_row[j] + 1,        // deletion
                    row[j - 1] + 1,             // insertion
                    previous_row[j - 1] + cost, // substitution
                ]
                .iter()
                .min()
                .unwrap();
            }
        }

        matrix[len1][len2]
    }

    /// Generar embedding (simplificado - en producción usar modelo real)
    fn generate_embedding(&self, text: &str) -> Result<Vec<f64>> {
        // Generar embedding simplificado basado en hash de tokens
        let tokens = self.tokenize(text);
        let mut embedding = vec![0.0; 128]; // 128-dimensional embedding

        for token in tokens.iter() {
            let hash = self.hash_token(token);
            let idx = hash % 128;
            embedding[idx] += 1.0;
        }

        // Normalizar
        let norm: f64 = embedding.iter().map(|x| x * x).sum::<f64>().sqrt();
        if norm > 0.0 {
            for v in embedding.iter_mut() {
                *v /= norm;
            }
        }

        Ok(embedding)
    }

    /// Hash de token
    fn hash_token(&self, token: &str) -> usize {
        let mut hash: usize = 5381;
        for c in token.bytes() {
            hash = ((hash << 5).wrapping_add(hash)).wrapping_add(c as usize);
        }
        hash
    }

    /// Similitud coseno
    fn cosine_similarity(&self, a: &[f64], b: &[f64]) -> f64 {
        if a.len() != b.len() {
            return 0.0;
        }

        let dot_product: f64 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
        let norm_a: f64 = a.iter().map(|x| x * x).sum::<f64>().sqrt();
        let norm_b: f64 = b.iter().map(|x| x * x).sum::<f64>().sqrt();

        if norm_a == 0.0 || norm_b == 0.0 {
            0.0
        } else {
            dot_product / (norm_a * norm_b)
        }
    }

    /// Verificar si item coincide con filtros
    fn matches_filters(&self, item: &IndexedItem, filters: &HashMap<String, String>) -> bool {
        for (key, value) in filters {
            match item.metadata.get(key) {
                Some(item_value) if item_value == value => continue,
                _ => return false,
            }
        }
        true
    }

    /// Evict item menos recientemente usado (LRU)
    fn evict_lru(&mut self) -> Result<()> {
        let item_id_to_remove = if let Some((item_id, _)) =
            self.items.iter().min_by_key(|(_, item)| item.access_count)
        {
            item_id.clone()
        } else {
            return Ok(());
        };

        self.remove_item(&item_id_to_remove)?;
        Ok(())
    }

    /// Remover item del índice
    pub fn remove_item(&mut self, item_id: &str) -> Result<()> {
        if let Some(item) = self.items.remove(item_id) {
            // Remover de token_index
            for token in &item.tokens {
                if let Some(items) = self.token_index.get_mut(token) {
                    items.retain(|id| id != item_id);
                    if items.is_empty() {
                        self.token_index.remove(token);
                    }
                }
            }
        }

        self.persist_index();
        Ok(())
    }

    /// Consolidar índice (eliminar items duplicados y similar)
    pub fn consolidate(&mut self) -> Result<()> {
        let mut to_remove = HashSet::new();

        // Encontrar items duplicados (mismo contenido)
        let content_map: HashMap<String, Vec<String>> = self
            .items
            .iter()
            .map(|(id, item)| (item.content.clone(), id.clone()))
            .fold(HashMap::new(), |mut acc, (content, id)| {
                acc.entry(content).or_default().push(id);
                acc
            });

        for (_, ids) in content_map {
            if ids.len() > 1 {
                // Mantener el más accedido, eliminar los demás
                let mut ids_with_count: Vec<(String, usize)> = ids
                    .into_iter()
                    .map(|id| {
                        let count = self
                            .items
                            .get(&id)
                            .map(|item| item.access_count)
                            .unwrap_or(0);
                        (id, count)
                    })
                    .collect();

                ids_with_count.sort_by(|a, b| b.1.cmp(&a.1));

                // Mantener el primero, eliminar el resto
                for (id, _) in ids_with_count.iter().skip(1) {
                    to_remove.insert(id.clone());
                }
            }
        }

        // Remover items consolidados
        for id in to_remove {
            self.remove_item(&id)?;
        }

        Ok(())
    }

    /// Obtener estadísticas del índice
    pub fn statistics(&self) -> IndexStatistics {
        let total_items = self.items.len();
        let total_tokens: usize = self.items.values().map(|item| item.tokens.len()).sum();
        let unique_tokens = self.token_index.len();
        let avg_item_size = if total_items > 0 {
            self.items
                .values()
                .map(|item| item.content.len())
                .sum::<usize>() as f64
                / total_items as f64
        } else {
            0.0
        };

        let memory_usage_bytes = self
            .items
            .values()
            .map(|item| item.content.len() + item.tokens.len() * 8)
            .sum::<usize>();

        IndexStatistics {
            total_items,
            total_tokens,
            unique_tokens,
            avg_item_size,
            memory_usage_bytes,
            last_updated: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Persistir índice a disco
    fn persist_index(&self) {
        if let Some(parent) = self.index_path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        let serialized = serde_json::to_string_pretty(&self.items).unwrap_or_default();
        let _ = fs::write(&self.index_path, serialized);
    }

    /// Cargar índice desde disco
    fn load_index(&mut self) {
        if let Ok(content) = fs::read_to_string(&self.index_path) {
            if let Ok(loaded_items) = serde_json::from_str::<HashMap<String, IndexedItem>>(&content)
            {
                // Reconstruir token_index
                for (item_id, item) in &loaded_items {
                    for token in &item.tokens {
                        self.token_index
                            .entry(token.clone())
                            .or_default()
                            .push(item_id.clone());
                    }
                }
                self.items = loaded_items;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_memory_index_initialization() {
        let index = MemoryIndex::new(None);
        assert!(index.index_path.exists());
    }

    #[test]
    fn test_add_item() {
        let mut index = MemoryIndex::new(None);
        let item = IndexedItem {
            item_id: "test-1".to_string(),
            content: "Test content".to_string(),
            tokens: vec!["test".to_string(), "content".to_string()],
            embeddings: None,
            metadata: HashMap::new(),
            created_at: chrono::Utc::now().to_rfc3339(),
            last_accessed: chrono::Utc::now().to_rfc3339(),
            access_count: 0,
        };

        index.add_item(item).unwrap();
        assert_eq!(index.items.len(), 1);
    }

    #[test]
    fn test_search_exact() {
        let mut index = MemoryIndex::new(None);
        let item = IndexedItem {
            item_id: "test-1".to_string(),
            content: "Test content for search".to_string(),
            tokens: vec![
                "test".to_string(),
                "content".to_string(),
                "search".to_string(),
            ],
            embeddings: None,
            metadata: HashMap::new(),
            created_at: chrono::Utc::now().to_rfc3339(),
            last_accessed: chrono::Utc::now().to_rfc3339(),
            access_count: 0,
        };

        index.add_item(item).unwrap();

        let query = SearchQuery {
            query: "search".to_string(),
            search_type: SearchType::Exact,
            ..Default::default()
        };

        let results = index.search(&query).unwrap();
        assert_eq!(results.len(), 1);
    }

    #[test]
    fn test_levenshtein_distance() {
        let index = MemoryIndex::new(None);
        let dist = index.levenshtein_distance("kitten", "sitting");
        assert_eq!(dist, 3);
    }
}
