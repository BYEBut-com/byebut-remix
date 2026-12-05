use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformAuth {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at: Option<DateTime<Utc>>,
    pub scope: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformContent {
    pub platform: String,
    pub text: String,
    pub media_urls: Vec<String>,
    pub reply_to_id: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublishResult {
    pub platform: String,
    pub post_id: String,
    pub url: String,
    pub published_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformMetrics {
    pub post_id: String,
    pub impressions: u32,
    pub clicks: u32,
    pub shares: u32,
    pub engagement_rate: f64,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RateLimitStatus {
    pub remaining_requests: u32,
    pub reset_at: DateTime<Utc>,
}

#[async_trait]
pub trait PlatformConnector: Send + Sync {
    async fn authorize(&self, oauth_code: String) -> Result<PlatformAuth, String>;
    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String>;
    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String>;
    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String>;
    fn platform_name(&self) -> &str;
}

// ============================================================================
// X (TWITTER) CONNECTOR IMPLEMENTATION
// ============================================================================

#[derive(Debug, Clone)]
pub struct XConnectorConfig {
    pub consumer_key: String,
    pub consumer_secret: String,
    pub access_token: String,
    pub access_token_secret: String,
}

pub struct XConnector {
    config: XConnectorConfig,
    rate_limiter: Arc<RwLock<TokenBucket>>,
    http_client: reqwest::Client,
}

#[derive(Debug, Clone)]
struct TokenBucket {
    tokens: f64,
    max_tokens: f64,
    refill_rate: f64, // tokens per second
    last_refill: std::time::Instant,
}

impl TokenBucket {
    fn new(max_tokens: f64, refill_rate: f64) -> Self {
        Self {
            tokens: max_tokens,
            max_tokens,
            refill_rate,
            last_refill: std::time::Instant::now(),
        }
    }

    fn try_consume(&mut self, tokens: f64) -> bool {
        let now = std::time::Instant::now();
        let elapsed = now.duration_since(self.last_refill).as_secs_f64();
        self.tokens = (self.tokens + elapsed * self.refill_rate).min(self.max_tokens);
        self.last_refill = now;

        if self.tokens >= tokens {
            self.tokens -= tokens;
            true
        } else {
            false
        }
    }
}

impl XConnector {
    pub fn new(config: XConnectorConfig) -> Self {
        // X API v2 Free tier: 450 requests per 15 minutes = 0.5 req/sec
        let rate_limiter = Arc::new(RwLock::new(TokenBucket::new(450.0, 0.5)));

        Self {
            config,
            rate_limiter,
            http_client: reqwest::Client::new(),
        }
    }

    async fn wait_rate_limit(&self) -> Result<(), String> {
        let mut bucket = self.rate_limiter.write().await;

        // Spin-wait until token available (with jitter)
        let mut attempts = 0;
        while !bucket.try_consume(1.0) && attempts < 30 {
            drop(bucket);
            tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
            bucket = self.rate_limiter.write().await;
            attempts += 1;
        }

        if attempts >= 30 {
            return Err("Rate limit exceeded after 3s wait".to_string());
        }
        Ok(())
    }

    fn normalize_text_for_tweet(text: &str, referral_link: Option<&str>) -> String {
        // Remove platform branding if multi-platform
        let clean = text.replace("📱 @ByeBut", "").trim().to_string();

        // Estimate: tweet = 280 chars, referral link ≈ 24 chars (shortened)
        let mut result = clean;

        if let Some(link) = referral_link {
            if result.len() + link.len() < 280 {
                result.push(' ');
                result.push_str(link);
            }
        }

        // Truncate if necessary (shouldn't happen with proper briefs)
        if result.len() > 280 {
            result.truncate(277);
            result.push_str("...");
        }

        result
    }
}

#[async_trait]
impl PlatformConnector for XConnector {
    async fn authorize(&self, _oauth_code: String) -> Result<PlatformAuth, String> {
        // OAuth 2.0 code→token exchange (simplified)
        // In production: POST to https://twitter.com/2/oauth2/token with code + PKCE verifier

        Ok(PlatformAuth {
            access_token: self.config.access_token.clone(),
            refresh_token: Some(self.config.access_token_secret.clone()),
            expires_at: Some(Utc::now() + chrono::Duration::days(90)),
            scope: "tweet.write tweet.read offline.access".to_string(),
        })
    }

    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String> {
        if let super::factcheck_gate::GateResult::Blocked(reason) =
            super::factcheck_gate::pre_publish_check(&content.text).await
        {
            return Err(format!("factcheck_blocked: {}", reason));
        }

        self.wait_rate_limit().await?;

        // Normalize text (280 char max, add referral link if space)
        let tweet_text = Self::normalize_text_for_tweet(
            &content.text,
            content
                .metadata
                .get("referral_link")
                .and_then(|v| v.as_str()),
        );

        // POST to X API v2: POST /2/tweets
        let payload = serde_json::json!({
            "text": tweet_text,
        });

        match self
            .http_client
            .post("https://api.twitter.com/2/tweets")
            .bearer_auth(&self.config.access_token)
            .json(&payload)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let tweet_data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let post_id = tweet_data["data"]["id"]
                    .as_str()
                    .ok_or("Missing tweet ID in response")?
                    .to_string();

                Ok(PublishResult {
                    platform: "x".to_string(),
                    post_id: post_id.clone(),
                    url: format!("https://twitter.com/i/web/status/{}", post_id),
                    published_at: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                Err(format!("X API error {}: {}", status, body))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String> {
        self.wait_rate_limit().await?;

        // GET /2/tweets/{id}?tweet.fields=public_metrics
        let url = format!(
            "https://api.twitter.com/2/tweets/{}?tweet.fields=public_metrics",
            post_id
        );

        match self
            .http_client
            .get(&url)
            .bearer_auth(&self.config.access_token)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let tweet_data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let metrics = &tweet_data["data"]["public_metrics"];

                let impressions = metrics["impression_count"].as_u64().unwrap_or(0) as u32;
                let clicks = metrics["reply_count"].as_u64().unwrap_or(0) as u32;
                let shares = metrics["retweet_count"].as_u64().unwrap_or(0) as u32;

                let engagement_rate = if impressions > 0 {
                    ((clicks + shares) as f64) / (impressions as f64)
                } else {
                    0.0
                };

                Ok(PlatformMetrics {
                    post_id,
                    impressions,
                    clicks,
                    shares,
                    engagement_rate,
                    timestamp: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                Err(format!("X API error {}", status))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String> {
        let bucket = self.rate_limiter.read().await;
        Ok(RateLimitStatus {
            remaining_requests: bucket.tokens as u32,
            reset_at: Utc::now() + chrono::Duration::seconds(900), // 15 min window
        })
    }

    fn platform_name(&self) -> &str {
        "X (Twitter)"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_text_for_tweet() {
        let text = "Join ByeBut and reduce screen time!";
        let normalized = XConnector::normalize_text_for_tweet(text, Some("https://t.co/abc123"));
        assert!(normalized.len() <= 280);
        assert!(normalized.contains("https://t.co/abc123"));
    }

    #[test]
    fn test_normalize_truncates_over_280() {
        let text = "x".repeat(300);
        let normalized = XConnector::normalize_text_for_tweet(&text, None);
        assert_eq!(normalized.len(), 280);
    }

    #[tokio::test]
    async fn test_rate_limiter_allows_consume() {
        let mut bucket = TokenBucket::new(10.0, 1.0);
        assert!(bucket.try_consume(5.0));
        assert_eq!(bucket.tokens as i32, 5);
    }

    #[tokio::test]
    async fn test_rate_limiter_blocks_over_limit() {
        let mut bucket = TokenBucket::new(10.0, 1.0);
        assert!(bucket.try_consume(10.0));
        assert!(!bucket.try_consume(1.0)); // Should fail
    }
}
