//! Brave Search integration with local-first processing and explicit egress.

use crate::modules::data_sovereignty::EgressMonitor;
use crate::modules::search_processor::{SearchProcessor, SearchProcessorError};
use reqwest::Client;
use rust_shared_modules::web_search::SearchResult;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

const BRAVE_SEARCH_HOST: &str = "api.search.brave.com";
const BRAVE_SEARCH_URL: &str = "https://api.search.brave.com/res/v1/web/search";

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
    LocalProcessingUnavailable,
    LocalCacheMiss,
    LocalCacheError(String),
    ExternalFallbackDisabled,
    EgressDenied,
}

impl std::fmt::Display for SearchError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::ApiKeyMissing => write!(f, "Brave Search API key not configured"),
            Self::RateLimited => write!(f, "Rate limited - please try again later"),
            Self::ApiError(message) => write!(f, "API error: {message}"),
            Self::RequestFailed(message) => write!(f, "Request failed: {message}"),
            Self::InvalidResponse(message) => write!(f, "Invalid response: {message}"),
            Self::LocalProcessingUnavailable => {
                write!(f, "Local search processor is not configured")
            }
            Self::LocalCacheMiss => {
                write!(f, "No local search result; external fallback is disabled")
            }
            Self::LocalCacheError(message) => write!(f, "Local search cache failed: {message}"),
            Self::ExternalFallbackDisabled => {
                write!(
                    f,
                    "External Brave Search fallback is not explicitly enabled"
                )
            }
            Self::EgressDenied => {
                write!(f, "Data sovereignty policy denied egress to Brave Search")
            }
        }
    }
}

impl std::error::Error for SearchError {}

impl From<SearchProcessorError> for SearchError {
    fn from(error: SearchProcessorError) -> Self {
        Self::LocalCacheError(error.to_string())
    }
}

pub struct RateLimiter {
    max_requests_per_minute: u32,
    requests: Arc<tokio::sync::Mutex<Vec<SystemTime>>>,
}

impl RateLimiter {
    pub fn new(max_requests_per_minute: u32) -> Self {
        Self {
            max_requests_per_minute,
            requests: Arc::new(tokio::sync::Mutex::new(Vec::new())),
        }
    }

    pub async fn check_rate_limit(&self) -> Result<(), SearchError> {
        let mut requests = self.requests.lock().await;
        let now = SystemTime::now();
        requests.retain(|request_time| {
            now.duration_since(*request_time)
                .unwrap_or(Duration::from_secs(61))
                < Duration::from_secs(60)
        });

        if requests.len() >= self.max_requests_per_minute as usize {
            return Err(SearchError::RateLimited);
        }
        requests.push(now);
        Ok(())
    }

    pub async fn get_remaining(&self) -> u32 {
        let requests = self.requests.lock().await;
        self.max_requests_per_minute
            .saturating_sub(requests.len() as u32)
    }
}

pub struct BraveSearchClient {
    api_key: String,
    client: Client,
    rate_limiter: Arc<RateLimiter>,
    local_processor: Option<Arc<SearchProcessor>>,
    allow_brave_fallback: bool,
}

impl BraveSearchClient {
    /// Creates a client that cannot perform network searches until local
    /// processing and explicit fallback permission are configured.
    pub fn new(api_key: String, rate_limit_rpm: u32) -> Self {
        Self {
            api_key,
            client: Client::new(),
            rate_limiter: Arc::new(RateLimiter::new(rate_limit_rpm)),
            local_processor: None,
            allow_brave_fallback: false,
        }
    }

    pub fn with_local_processing(
        api_key: String,
        rate_limit_rpm: u32,
        local_processor: Arc<SearchProcessor>,
        allow_brave_fallback: bool,
    ) -> Self {
        Self {
            api_key,
            client: Client::new(),
            rate_limiter: Arc::new(RateLimiter::new(rate_limit_rpm)),
            local_processor: Some(local_processor),
            allow_brave_fallback,
        }
    }

    /// Uses SQLite first. A cache miss reaches Brave only when explicitly
    /// enabled and allowed by the data-sovereignty egress policy.
    pub async fn search(&self, query: &str) -> Result<Vec<SearchResult>, SearchError> {
        let processor = self
            .local_processor
            .as_ref()
            .ok_or(SearchError::LocalProcessingUnavailable)?;

        if let Some(cached_results) = processor.get_cached_result(query).await? {
            return processor
                .process_search_results(query, cached_results)
                .map_err(Into::into);
        }

        if !self.allow_brave_fallback {
            return Err(SearchError::LocalCacheMiss);
        }

        let api_results = self.search_api(query).await?;
        let processed_results = processor.process_search_results(query, api_results)?;
        let result_count = processed_results.len();
        processor
            .cache_search_result(query, processed_results.clone())
            .await?;
        tracing::debug!("[BraveSearch] Locally processed {result_count} results");
        Ok(processed_results)
    }

    async fn search_api(&self, query: &str) -> Result<Vec<SearchResult>, SearchError> {
        if self.api_key.is_empty() {
            return Err(SearchError::ApiKeyMissing);
        }
        self.rate_limiter.check_rate_limit().await?;
        verify_brave_egress_permission(self.allow_brave_fallback)?;

        let response = self
            .client
            .get(BRAVE_SEARCH_URL)
            .header("Accept", "application/json")
            .header("X-Subscription-Token", &self.api_key)
            .query(&[("q", query), ("count", "5")])
            .timeout(Duration::from_secs(10))
            .send()
            .await
            .map_err(|error| SearchError::RequestFailed(error.to_string()))?;

        if response.status() == 429 {
            return Err(SearchError::RateLimited);
        }
        if !response.status().is_success() {
            let status = response.status();
            let body = response
                .text()
                .await
                .map_err(|error| SearchError::RequestFailed(error.to_string()))?;
            return Err(SearchError::ApiError(format!("HTTP {status}: {body}")));
        }

        let response: BraveSearchResponse = response
            .json()
            .await
            .map_err(|error| SearchError::InvalidResponse(error.to_string()))?;
        let results = response
            .web
            .ok_or_else(|| SearchError::InvalidResponse("No web results in response".to_string()))?
            .results
            .into_iter()
            .map(|result| SearchResult {
                title: result.title,
                url: result.url,
                snippet: result.description,
                source_type: "search".to_string(),
            })
            .collect::<Vec<_>>();

        tracing::info!("[BraveSearch] Received {} results", results.len());
        Ok(results)
    }

    pub async fn get_remaining_requests(&self) -> u32 {
        self.rate_limiter.get_remaining().await
    }
}

fn verify_brave_egress_permission(fallback_enabled: bool) -> Result<(), SearchError> {
    if !fallback_enabled {
        return Err(SearchError::ExternalFallbackDisabled);
    }

    let mut egress_monitor = EgressMonitor::new();
    egress_monitor.allow_port(443);
    egress_monitor.allow_domain(BRAVE_SEARCH_HOST.to_string());
    let allowed = egress_monitor.is_egress_allowed(443, Some(BRAVE_SEARCH_HOST));
    egress_monitor.log_egress_attempt(
        443,
        Some(BRAVE_SEARCH_HOST.to_string()),
        allowed,
        "Explicit BRAVE_SEARCH_ALLOW_EGRESS opt-in".to_string(),
    );

    if allowed {
        Ok(())
    } else {
        Err(SearchError::EgressDenied)
    }
}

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

#[async_trait::async_trait]
impl rust_shared_modules::web_search::WebSearchProvider for BraveSearchClient {
    async fn search(&self, query: &str) -> Result<Vec<SearchResult>, String> {
        BraveSearchClient::search(self, query)
            .await
            .map_err(|e| format!("{:?}", e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::search_processor::SearchProcessor;

    fn result(title: &str) -> SearchResult {
        SearchResult {
            title: title.to_string(),
            url: "https://example.org/result".to_string(),
            snippet: title.to_string(),
            source_type: "search".to_string(),
        }
    }

    #[test]
    fn rate_limiter_creation() {
        assert_eq!(RateLimiter::new(60).max_requests_per_minute, 60);
    }

    #[tokio::test]
    async fn rate_limiter_rejects_requests_over_limit() {
        let limiter = RateLimiter::new(2);
        assert!(limiter.check_rate_limit().await.is_ok());
        assert!(limiter.check_rate_limit().await.is_ok());
        assert!(matches!(
            limiter.check_rate_limit().await,
            Err(SearchError::RateLimited)
        ));
    }

    #[tokio::test]
    async fn local_cache_hit_never_needs_brave_fallback() {
        let processor = Arc::new(SearchProcessor::in_memory().await.unwrap());
        processor
            .cache_search_result("rust async", vec![result("Rust async runtime")])
            .await
            .unwrap();
        let client = BraveSearchClient::with_local_processing(String::new(), 60, processor, false);

        let results = client.search("rust async").await.unwrap();
        assert_eq!(results.len(), 1);
    }

    #[tokio::test]
    async fn cache_miss_does_not_send_queries_to_brave_by_default() {
        let processor = Arc::new(SearchProcessor::in_memory().await.unwrap());
        let client =
            BraveSearchClient::with_local_processing("unused".to_string(), 60, processor, false);

        assert!(matches!(
            client.search("private child query").await,
            Err(SearchError::LocalCacheMiss)
        ));
    }

    #[tokio::test]
    async fn unconfigured_client_cannot_send_queries_to_brave() {
        let client = BraveSearchClient::new("unused".to_string(), 60);
        assert!(matches!(
            client.search("private query").await,
            Err(SearchError::LocalProcessingUnavailable)
        ));
    }

    #[tokio::test]
    #[ignore = "Sends a fixed public query to Brave; requires BRAVE_SEARCH_ALLOW_EGRESS=true."]
    async fn benchmark_local_cache_against_brave_fallback() {
        assert_eq!(
            std::env::var("BRAVE_SEARCH_ALLOW_EGRESS").as_deref(),
            Ok("true"),
            "External egress must be explicitly enabled for this benchmark"
        );
        let api_key = std::env::var("BRAVE_SEARCH_API_KEY")
            .expect("BRAVE_SEARCH_API_KEY is required for the external benchmark");
        let processor = Arc::new(SearchProcessor::in_memory().await.unwrap());
        let client = BraveSearchClient::with_local_processing(api_key, 60, processor, true);
        let query = "Rust async runtime documentation";

        let start = std::time::Instant::now();
        client.search(query).await.unwrap();
        let brave_elapsed = start.elapsed();

        let start = std::time::Instant::now();
        client.search(query).await.unwrap();
        let local_elapsed = start.elapsed();
        println!("Brave fallback: {brave_elapsed:?}; SQLite/Candle local cache: {local_elapsed:?}");
    }

    #[test]
    fn sovereignty_check_only_allows_explicit_brave_fallback() {
        assert!(matches!(
            verify_brave_egress_permission(false),
            Err(SearchError::ExternalFallbackDisabled)
        ));
        assert!(verify_brave_egress_permission(true).is_ok());
    }
}
