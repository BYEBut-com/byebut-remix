//! Web Search Bridge - Mock Implementation for Week 2
//!
//! Simulates web search for investigation engine.
//! Week 3: Replace with real API (Brave Search, SerpAPI, etc)
//!
//! Features:
//! - LRU cache for search results
//! - Mock data for common error types
//! - Rate limiting placeholder
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 2

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

/// A search result from web search
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    pub snippet: String,
    pub source_type: String, // "documentation", "stackoverflow", "github", "blog"
}

/// LRU Cache for search results
struct LRUCache {
    cache: HashMap<String, (Vec<SearchResult>, u64)>, // (query, (results, timestamp))
    max_size: usize,
    ttl_seconds: u64,
}

impl LRUCache {
    fn new(max_size: usize, ttl_seconds: u64) -> Self {
        LRUCache {
            cache: HashMap::new(),
            max_size,
            ttl_seconds,
        }
    }

    fn get(&self, query: &str) -> Option<Vec<SearchResult>> {
        if let Some((results, timestamp)) = self.cache.get(query) {
            let elapsed = get_current_timestamp() - timestamp;
            if elapsed < self.ttl_seconds {
                return Some(results.clone());
            }
        }
        None
    }

    fn set(&mut self, query: String, results: Vec<SearchResult>) {
        // Simple LRU: if at capacity, remove a random entry
        if self.cache.len() >= self.max_size {
            if let Some(key) = self.cache.keys().next().cloned() {
                self.cache.remove(&key);
            }
        }
        self.cache.insert(query, (results, get_current_timestamp()));
    }

    fn clear(&mut self) {
        self.cache.clear();
    }
}

fn get_current_timestamp() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

/// Web Search Bridge with mock implementation
pub struct WebSearchBridge {
    cache: Arc<tokio::sync::Mutex<LRUCache>>,
    #[allow(dead_code)]
    mock_mode: bool,
}

impl WebSearchBridge {
    pub fn new() -> Self {
        WebSearchBridge {
            cache: Arc::new(tokio::sync::Mutex::new(LRUCache::new(100, 3600))), // 1 hour TTL
            mock_mode: true,                                                    // Week 2: mock mode
        }
    }

    /// Search for information (mock implementation)
    pub async fn search(&self, query: &str) -> Vec<SearchResult> {
        // Check cache first
        let cache = self.cache.lock().await;
        if let Some(results) = cache.get(query) {
            tracing::debug!("[WebSearch] Cache hit for query: {}", query);
            return results;
        }
        drop(cache);

        // Mock search logic
        let results = self.generate_mock_results(query).await;

        // Cache results
        let mut cache = self.cache.lock().await;
        cache.set(query.to_string(), results.clone());

        results
    }

    /// Generate mock search results based on query
    async fn generate_mock_results(&self, query: &str) -> Vec<SearchResult> {
        let query_lower = query.to_lowercase();

        if query_lower.contains("type") || query_lower.contains("typescript") {
            vec![
                SearchResult {
                    title: "TypeScript Handbook - Advanced Types".to_string(),
                    url: "https://www.typescriptlang.org/docs/handbook/2/types-from-types.html"
                        .to_string(),
                    snippet:
                        "Explore advanced type patterns, type guards, and conditional types..."
                            .to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "TypeScript Union Types Explained".to_string(),
                    url: "https://dev.to/typescript-in-depth".to_string(),
                    snippet: "How to use union types effectively in TypeScript projects..."
                        .to_string(),
                    source_type: "blog".to_string(),
                },
            ]
        } else if query_lower.contains("import") || query_lower.contains("module") {
            vec![
                SearchResult {
                    title: "ES6 Module Import/Export Guide".to_string(),
                    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import".to_string(),
                    snippet: "Learn how to use import statements to load modules...".to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "Common Module Resolution Issues".to_string(),
                    url: "https://stackoverflow.com/questions/module-import-issues".to_string(),
                    snippet: "Solutions for 'Cannot find module' errors...".to_string(),
                    source_type: "stackoverflow".to_string(),
                },
            ]
        } else if query_lower.contains("database") || query_lower.contains("migrate") {
            vec![
                SearchResult {
                    title: "Supabase Migrations Guide".to_string(),
                    url: "https://supabase.com/docs/guides/migrations".to_string(),
                    snippet: "Best practices for writing and managing database migrations..."
                        .to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "PostgreSQL Schema Versioning".to_string(),
                    url: "https://github.com/flyway/flyway".to_string(),
                    snippet: "Flyway tool for managing database migrations...".to_string(),
                    source_type: "github".to_string(),
                },
            ]
        } else if query_lower.contains("error") || query_lower.contains("fix") {
            vec![
                SearchResult {
                    title: "Common Rust Compilation Errors".to_string(),
                    url: "https://doc.rust-lang.org/error-index.html".to_string(),
                    snippet: "Reference guide for Rust compiler errors with solutions..."
                        .to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "Stack Overflow - Error Solutions".to_string(),
                    url: "https://stackoverflow.com/search?q=error".to_string(),
                    snippet: "Community Q&A for debugging common programming errors...".to_string(),
                    source_type: "stackoverflow".to_string(),
                },
            ]
        } else if query_lower.contains("performance") || query_lower.contains("optimization") {
            vec![
                SearchResult {
                    title: "Web Performance Optimization Guide".to_string(),
                    url: "https://developer.mozilla.org/en-US/docs/Web/Performance".to_string(),
                    snippet:
                        "Techniques for measuring and improving web application performance..."
                            .to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "Database Query Optimization".to_string(),
                    url: "https://use-the-index-luke.com/".to_string(),
                    snippet: "How to write efficient SQL queries with proper indexing..."
                        .to_string(),
                    source_type: "blog".to_string(),
                },
            ]
        } else if query_lower.contains("security") {
            vec![
                SearchResult {
                    title: "OWASP Security Guidelines".to_string(),
                    url: "https://owasp.org/".to_string(),
                    snippet: "Best practices for secure coding and vulnerability prevention...".to_string(),
                    source_type: "documentation".to_string(),
                },
                SearchResult {
                    title: "SQL Injection Prevention".to_string(),
                    url: "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention.html".to_string(),
                    snippet: "Comprehensive guide to preventing SQL injection attacks...".to_string(),
                    source_type: "documentation".to_string(),
                },
            ]
        } else {
            // Generic fallback results
            vec![SearchResult {
                title: format!("Search results for: {}", query),
                url: format!(
                    "https://www.google.com/search?q={}",
                    urlencoding::encode(query)
                ),
                snippet: "Generic documentation and reference materials...".to_string(),
                source_type: "documentation".to_string(),
            }]
        }
    }

    /// Clear cache (for testing)
    pub async fn clear_cache(&self) {
        let mut cache = self.cache.lock().await;
        cache.clear();
        tracing::info!("[WebSearch] Cache cleared");
    }

    /// Get cache stats (for monitoring)
    pub async fn cache_stats(&self) -> (usize, usize) {
        let cache = self.cache.lock().await;
        (cache.cache.len(), cache.max_size)
    }
}

impl Default for WebSearchBridge {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_search_type_query() {
        let bridge = WebSearchBridge::new();
        let results = bridge.search("typescript type error").await;
        assert!(!results.is_empty());
        assert!(results[0].title.contains("TypeScript") || results[0].title.contains("type"));
    }

    #[tokio::test]
    async fn test_search_caching() {
        let bridge = WebSearchBridge::new();
        let query = "database migration";

        let results1 = bridge.search(query).await;
        let (size1, _) = bridge.cache_stats().await;

        let results2 = bridge.search(query).await;
        let (size2, _) = bridge.cache_stats().await;

        assert_eq!(results1[0].title, results2[0].title);
        assert_eq!(size1, size2); // Cache didn't grow
    }

    #[tokio::test]
    async fn test_search_generic_fallback() {
        let bridge = WebSearchBridge::new();
        let results = bridge.search("obscure query xyz123").await;
        assert!(!results.is_empty());
        assert!(
            results[0].url.contains("google.com") || results[0].title.contains("Search results")
        );
    }
}
