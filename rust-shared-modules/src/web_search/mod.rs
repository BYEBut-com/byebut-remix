//! Web Search Bridge - Mock Implementation
//!
//! Simulates web search for investigation engine.
//! Can be replaced with real API (Brave Search, SerpAPI, etc)

pub mod bridge;

pub use bridge::{SearchResult, WebSearchBridge};

/// Provider de búsqueda web inyectable (local-first: SQLite/Candle,
/// Brave Search como fallback opt-in). Lo consume
/// `rust-sidecar/src/autonomous/subagents/investigation.rs`.
#[async_trait::async_trait]
pub trait WebSearchProvider: Send + Sync {
    async fn search(&self, query: &str) -> Result<Vec<SearchResult>, String>;
}

#[async_trait::async_trait]
impl WebSearchProvider for WebSearchBridge {
    async fn search(&self, query: &str) -> Result<Vec<SearchResult>, String> {
        Ok(WebSearchBridge::search(self, query).await)
    }
}
