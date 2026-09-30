//! Web Search Client - Brave Search API Integration
//!
//! Implements real web search using Brave Search API
//! Fallback to mock if API is unavailable or rate limited
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 3

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use crate::modules::web_search_bridge::SearchResult;
use crate::modules::redis_cache_service::RedisCacheService;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
struct BraveSearchRequest {
    q: String,
    count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct BraveSearchResponse {
    web: Option<BraveWebResults>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct BraveWebResults {
    results: Vec<BraveSearchResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct BraveSearchResult {
    title: String,
    url: String,
    description: String,
}

#[derive(Debug)]
pub enum SearchError {
    ApiKeyMissing,
    RateLimited,
    ApiError(String),
    RequestFailed(String),
    InvalidResponse(String),
}

impl std::fmt::Display for SearchError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SearchError::ApiKeyMissing => write!(f, "Brave Search API key not configured"),
            SearchError::RateLimited => write!(f, "Rate limited - please try again later"),
            SearchError::ApiError(msg) => write!(f, "API error: {}", msg),
            SearchError::RequestFailed(msg) => write!(f, "Request failed: {}", msg),
            SearchError::InvalidResponse(msg) => write!(f, "Invalid response: {}", msg),
        }
    }
}

impl std::error::Error for SearchError {}

// ============================================================================
// RATE LIMITER
// ============================================================================

pub struct RateLimiter {
    max_requests_per_minute: u32,
    requests: Arc<tokio::sync::Mutex<Vec<SystemTime>>>,
}

impl RateLimiter {
    pub fn new(max_requests_per_minute: u32) -> Self {
        RateLimiter {
            max_requests_per_minute,
            requests: Arc::new(tokio::sync::Mutex::new(Vec::new())),
        }
    }

    pub async fn check_rate_limit(&self) -> Result<(), SearchError> {
        let mut requests = self.requests.lock().await;

        // Remove old requests (older than 1 minute)
        let now = SystemTime::now();
        requests.retain(|req_time| {
            now.duration_since(*req_time).unwrap_or(Duration::from_secs(61)) < Duration::from_secs(60)
        });

        if requests.len() >= self.max_requests_per_minute as usize {
            return Err(SearchError::RateLimited);
        }

        requests.push(now);
        Ok(())
    }

    pub async fn get_remaining(&self) -> u32 {
        let requests = self.requests.lock().await;
        self.max_requests_per_minute.saturating_sub(requests.len() as u32)
    }
}

// ============================================================================
// BRAVE SEARCH CLIENT
// ============================================================================

pub struct BraveSearchClient {
    api_key: String,
    client: Client,
    rate_limiter: Arc<RateLimiter>,
    cache: Option<Arc<RedisCacheService>>,
}

impl BraveSearchClient {
    pub fn new(api_key: String, rate_limit_rpm: u32) -> Self {
        BraveSearchClient {
            api_key,
            client: Client::new(),
            rate_limiter: Arc::new(RateLimiter::new(rate_limit_rpm)),
            cache: None,
        }
    }

    /// Create with Redis cache
    pub fn with_cache(api_key: String, rate_limit_rpm: u32, cache: Arc<RedisCacheService>) -> Self {
        BraveSearchClient {
            api_key,
            client: Client::new(),
            rate_limiter: Arc::new(RateLimiter::new(rate_limit_rpm)),
            cache: Some(cache),
        }
    }

    /// Search using Brave Search API (with cache)
    pub async fn search(&self, query: &str) -> Result<Vec<SearchResult>, SearchError> {
        // Try cache first
        if let Some(cache_svc) = &self.cache {
            match cache_svc.get_cached_web_search(query).await {
                Ok(Some(cached_results)) => {
                    tracing::info!("[BraveSearch] Cache HIT for: {}", query);
                    return Ok(cached_results);
                }
                Ok(None) => {
                    tracing::trace!("[BraveSearch] Cache miss for: {}", query);
                }
                Err(e) => {
                    tracing::warn!("[BraveSearch] Cache lookup error (continuing): {}", e);
                }
            }
        }

        // Cache miss or no cache → call API
        self.search_api(query).await.and_then(|results| {
            // Cache the results
            if let Some(cache_svc) = &self.cache {
                let cache = cache_svc.clone();
                let query_copy = query.to_string();
                let results_copy = results.clone();
                tokio::spawn(async move {
                    if let Err(e) = cache.cache_web_search(&query_copy, results_copy).await {
                        tracing::warn!("[BraveSearch] Failed to cache results: {}", e);
                    }
                });
            }
            Ok(results)
        })
    }

    /// Internal API search (no cache)
    /// Internal API search (no cache)
    async fn search_api(&self, query: &str) -> Result<Vec<SearchResult>, SearchError> {
        // Check rate limit
        self.rate_limiter.check_rate_limit().await?;

        tracing::info!("[BraveSearch] Searching API: {}", query);

        let url = "https://api.search.brave.com/res/v1/web/search";

        let response = self
            .client
            .get(url)
            .header("Accept", "application/json")
            .header("X-Subscription-Token", &self.api_key)
            .query(&[("q", query), ("count", "5")])
            .timeout(Duration::from_secs(10))
            .send()
            .await
            .map_err(|e| SearchError::RequestFailed(e.to_string()))?;

        if response.status() == 429 {
            return Err(SearchError::RateLimited);
        }

        if !response.status().is_success() {
            return Err(SearchError::ApiError(format!(
                "HTTP {}: {}",
                response.status(),
                response.text().await.unwrap_or_default()
            )));
        }

        let brave_response: BraveSearchResponse = response
            .json()
            .await
            .map_err(|e| SearchError::InvalidResponse(e.to_string()))?;

        let results: Vec<SearchResult> = brave_response
            .web
            .ok_or_else(|| SearchError::InvalidResponse("No web results in response".to_string()))?
            .results
            .into_iter()
            .map(|r| SearchResult {
                title: r.title,
                url: r.url,
                snippet: r.description,
                source_type: "search".to_string(),
            })
            .collect();

        tracing::info!("[BraveSearch] Found {} results for: {}", results.len(), query);

        Ok(results)
    }

    pub async fn get_remaining_requests(&self) -> u32 {
        self.rate_limiter.get_remaining().await
    }
}

// ============================================================================
// WEB SEARCH TRAIT (para switchear mock ↔ real)
// ============================================================================

#[async_trait::async_trait]
pub trait WebSearchProvider: Send + Sync {
    async fn search(&self, query: &str) -> Result<Vec<SearchResult>, SearchError>;
}

#[async_trait::async_trait]
impl WebSearchProvider for BraveSearchClient {
    async fn search(&self, query: &str) -> Result<Vec<SearchResult>, SearchError> {
        BraveSearchClient::search(self, query).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rate_limiter_creation() {
        let limiter = RateLimiter::new(60);
        assert_eq!(limiter.max_requests_per_minute, 60);
    }

    #[tokio::test]
    async fn test_rate_limit_check() {
        let limiter = RateLimiter::new(2);
        assert!(limiter.check_rate_limit().await.is_ok());
        assert!(limiter.check_rate_limit().await.is_ok());
        assert!(limiter.check_rate_limit().await.is_err()); // Third request should fail
    }

    #[tokio::test]
    #[ignore]  // Requires valid Brave API key
    async fn test_brave_search() {
        let api_key = std::env::var("BRAVE_SEARCH_API_KEY").unwrap_or_default();
        if api_key.is_empty() {
            println!("Skipping test - BRAVE_SEARCH_API_KEY not set");
            return;
        }

        let client = BraveSearchClient::new(api_key, 60);
        let results = client.search("Rust programming language").await;
        assert!(results.is_ok());
        let results = results.unwrap();
        assert!(!results.is_empty());
    }
}
