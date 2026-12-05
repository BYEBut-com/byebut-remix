use super::platform_connector::{
    PlatformAuth, PlatformConnector, PlatformContent, PlatformMetrics, PublishResult,
    RateLimitStatus,
};
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde_json::json;
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Clone)]
pub struct LinkedInConnectorConfig {
    pub access_token: String,
    pub user_id: String, // LinkedIn Person URN: urn:li:person:12345
    pub organization_id: Option<String>, // For company posts: urn:li:organization:67890
}

pub struct LinkedInConnector {
    config: LinkedInConnectorConfig,
    rate_limiter: Arc<RwLock<LinkedInRateLimiter>>,
    http_client: reqwest::Client,
}

#[derive(Debug, Clone)]
struct LinkedInRateLimiter {
    posts_per_hour: u32,
    posts_this_hour: u32,
    hour_started_at: DateTime<Utc>,
}

impl LinkedInRateLimiter {
    fn new() -> Self {
        Self {
            posts_per_hour: 1, // Conservative: 1 post per hour per account
            posts_this_hour: 0,
            hour_started_at: Utc::now(),
        }
    }

    fn can_post(&mut self) -> bool {
        let now = Utc::now();
        if now.signed_duration_since(self.hour_started_at).num_hours() >= 1 {
            // Reset hour counter
            self.hour_started_at = now;
            self.posts_this_hour = 0;
        }

        if self.posts_this_hour < self.posts_per_hour {
            self.posts_this_hour += 1;
            true
        } else {
            false
        }
    }
}

impl LinkedInConnector {
    pub fn new(config: LinkedInConnectorConfig) -> Self {
        Self {
            config,
            rate_limiter: Arc::new(RwLock::new(LinkedInRateLimiter::new())),
            http_client: reqwest::Client::new(),
        }
    }

    /// Adapta contenido para LinkedIn (article/post/document carousel)
    fn prepare_linkedin_content(content: &PlatformContent) -> serde_json::Value {
        let is_document =
            content.metadata.get("content_type").map(|v| v.as_str()) == Some(Some("article"));

        if is_document {
            // Document carousel (PDF, image carousel)
            json!({
                "commentary": &content.text,
                "content": {
                    "contentEntities": [
                        {
                            "entity": content.metadata.get("document_url")
                                .and_then(|v| v.as_str())
                                .unwrap_or(""),
                            "thumbnails": [
                                {
                                    "resolvedUrl": content.metadata.get("thumbnail_url")
                                        .and_then(|v| v.as_str())
                                        .unwrap_or("")
                                }
                            ]
                        }
                    ],
                    "title": content.metadata.get("document_title")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Shared Document")
                },
                "distribution": {
                    "feedDistribution": "MAIN_FEED",
                    "targetAudiences": []
                }
            })
        } else {
            // Simple text post
            json!({
                "commentary": &content.text,
                "visibility": {
                    "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
                }
            })
        }
    }

    async fn wait_rate_limit(&self) -> Result<(), String> {
        let mut limiter = self.rate_limiter.write().await;

        let mut attempts = 0;
        while !limiter.can_post() && attempts < 60 {
            drop(limiter);
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
            limiter = self.rate_limiter.write().await;
            attempts += 1;
        }

        if attempts >= 60 {
            return Err("Rate limit exceeded after 60s wait".to_string());
        }
        Ok(())
    }
}

#[async_trait]
impl PlatformConnector for LinkedInConnector {
    async fn authorize(&self, _oauth_code: String) -> Result<PlatformAuth, String> {
        // OAuth 2.0 code→token exchange
        Ok(PlatformAuth {
            access_token: self.config.access_token.clone(),
            refresh_token: None,
            expires_at: Some(Utc::now() + chrono::Duration::days(60)),
            scope: "w_member_social openid profile".to_string(),
        })
    }

    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String> {
        if let super::factcheck_gate::GateResult::Blocked(reason) =
            super::factcheck_gate::pre_publish_check(&content.text).await
        {
            return Err(format!("factcheck_blocked: {}", reason));
        }

        self.wait_rate_limit().await?;

        let _urn = match &self.config.organization_id {
            Some(org_id) => format!("urn:li:organization:{}", org_id),
            None => format!("urn:li:person:{}", self.config.user_id),
        };

        let payload = Self::prepare_linkedin_content(&content);

        match self
            .http_client
            .post("https://api.linkedin.com/v2/ugcPosts")
            .bearer_auth(&self.config.access_token)
            .json(&payload)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let headers = response.headers();
                let post_id = headers
                    .get("x-restli-id")
                    .and_then(|h| h.to_str().ok())
                    .unwrap_or("unknown")
                    .to_string();

                Ok(PublishResult {
                    platform: "linkedin".to_string(),
                    post_id: post_id.clone(),
                    url: format!("https://www.linkedin.com/feed/update/{}/", post_id),
                    published_at: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                Err(format!("LinkedIn API error {}: {}", status, body))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String> {
        // LinkedIn analytics API requires additional permissions
        // For POC, return placeholder metrics
        Ok(PlatformMetrics {
            post_id,
            impressions: 0,
            clicks: 0,
            shares: 0,
            engagement_rate: 0.0,
            timestamp: Utc::now(),
        })
    }

    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String> {
        let limiter = self.rate_limiter.read().await;
        Ok(RateLimitStatus {
            remaining_requests: (1 - limiter.posts_this_hour),
            reset_at: limiter.hour_started_at + chrono::Duration::hours(1),
        })
    }

    fn platform_name(&self) -> &str {
        "LinkedIn"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_linkedin_content_preparation_text() {
        let content = PlatformContent {
            platform: "linkedin".to_string(),
            text: "Join our webinar on productivity".to_string(),
            media_urls: vec![],
            reply_to_id: None,
            metadata: json!({}),
        };

        let prepared = LinkedInConnector::prepare_linkedin_content(&content);
        assert!(prepared["commentary"].as_str().is_some());
        assert_eq!(
            prepared["commentary"].as_str(),
            Some("Join our webinar on productivity")
        );
    }

    #[test]
    fn test_linkedin_content_preparation_document() {
        let content = PlatformContent {
            platform: "linkedin".to_string(),
            text: "Check out our whitepaper".to_string(),
            media_urls: vec![],
            reply_to_id: None,
            metadata: json!({
                "content_type": "article",
                "document_url": "https://example.com/doc.pdf",
                "document_title": "ByeBut Whitepaper",
                "thumbnail_url": "https://example.com/thumb.jpg"
            }),
        };

        let prepared = LinkedInConnector::prepare_linkedin_content(&content);
        assert!(prepared["content"]["contentEntities"].is_array());
        assert_eq!(
            prepared["content"]["title"].as_str(),
            Some("ByeBut Whitepaper")
        );
    }

    #[tokio::test]
    async fn test_linkedin_rate_limiter_allows_one_post() {
        let config = LinkedInConnectorConfig {
            access_token: "test".to_string(),
            user_id: "12345".to_string(),
            organization_id: None,
        };
        let connector = LinkedInConnector::new(config);

        let status = connector.rate_limit_status().await.unwrap();
        assert_eq!(status.remaining_requests, 1);
    }

    #[tokio::test]
    async fn test_linkedin_platform_name() {
        let config = LinkedInConnectorConfig {
            access_token: "test".to_string(),
            user_id: "12345".to_string(),
            organization_id: None,
        };
        let connector = LinkedInConnector::new(config);

        assert_eq!(connector.platform_name(), "LinkedIn");
    }
}
