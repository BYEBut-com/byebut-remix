use super::platform_connector::{
    PlatformAuth, PlatformConnector, PlatformContent, PlatformMetrics, PublishResult,
    RateLimitStatus,
};
use async_trait::async_trait;
use chrono::Utc;
use serde_json::json;

#[derive(Debug, Clone)]
pub struct InstagramConnectorConfig {
    pub access_token: String,
    pub business_account_id: String, // Facebook Business Account ID
}

pub struct InstagramConnector {
    config: InstagramConnectorConfig,
    http_client: reqwest::Client,
}

impl InstagramConnector {
    pub fn new(config: InstagramConnectorConfig) -> Self {
        Self {
            config,
            http_client: reqwest::Client::new(),
        }
    }

    #[cfg(test)]
    fn get_aspect_ratio(content_type: &str) -> &'static str {
        match content_type {
            "reel" => "9:16",    // Reels: vertical
            "story" => "9:16",   // Stories: vertical
            "carousel" => "1:1", // Feed carousel: square
            _ => "1.91:1",       // Default feed: landscape
        }
    }

    #[cfg(test)]
    async fn validate_media_dimensions(
        &self,
        width: u32,
        height: u32,
        aspect_ratio: &str,
    ) -> Result<(), String> {
        let (target_w, target_h) = match aspect_ratio {
            "9:16" => (1080, 1920),
            "1:1" => (1080, 1080),
            "1.91:1" => (1200, 628),
            _ => return Err("Invalid aspect ratio".to_string()),
        };

        // Allow ±10% tolerance
        let tolerance = 0.1;
        let w_ratio = (width as f64) / (target_w as f64);
        let h_ratio = (height as f64) / (target_h as f64);

        if (w_ratio - 1.0).abs() > tolerance || (h_ratio - 1.0).abs() > tolerance {
            return Err(format!(
                "Media dimensions {}x{} don't match aspect ratio {} (expected ~{}x{})",
                width, height, aspect_ratio, target_w, target_h
            ));
        }
        Ok(())
    }
}

#[async_trait]
impl PlatformConnector for InstagramConnector {
    async fn authorize(&self, _oauth_code: String) -> Result<PlatformAuth, String> {
        Ok(PlatformAuth {
            access_token: self.config.access_token.clone(),
            refresh_token: None,
            expires_at: Some(Utc::now() + chrono::Duration::days(60)),
            scope: "instagram_business_basic,instagram_business_content_publish".to_string(),
        })
    }

    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String> {
        if let super::factcheck_gate::GateResult::Blocked(reason) =
            super::factcheck_gate::pre_publish_check(&content.text).await
        {
            return Err(format!("factcheck_blocked: {}", reason));
        }

        let _content_type = content
            .metadata
            .get("content_type")
            .and_then(|v| v.as_str())
            .unwrap_or("post");

        // Step 1: Upload media
        let media_id = if !content.media_urls.is_empty() {
            let media_url = &content.media_urls[0];
            let upload_payload = json!({
                "image_url": media_url,
                "caption": &content.text,
            });

            match self
                .http_client
                .post(format!(
                    "https://graph.instagram.com/v18.0/{}/media",
                    self.config.business_account_id
                ))
                .bearer_auth(&self.config.access_token)
                .json(&upload_payload)
                .send()
                .await
            {
                Ok(response) if response.status().is_success() => {
                    let data: serde_json::Value = response
                        .json()
                        .await
                        .map_err(|e| format!("JSON parse error: {}", e))?;
                    data["id"].as_str().ok_or("Missing media ID")?.to_string()
                }
                Ok(response) => {
                    let body = response.text().await.unwrap_or_default();
                    return Err(format!("Media upload failed: {}", body));
                }
                Err(e) => return Err(format!("HTTP error: {}", e)),
            }
        } else {
            return Err("Instagram posts require media".to_string());
        };

        // Step 2: Publish media
        let publish_payload = json!({
            "media_id": &media_id,
            "caption": &content.text,
        });

        match self
            .http_client
            .post(format!(
                "https://graph.instagram.com/v18.0/{}/media_publish",
                self.config.business_account_id
            ))
            .bearer_auth(&self.config.access_token)
            .json(&publish_payload)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let post_id = data["id"].as_str().ok_or("Missing post ID")?.to_string();

                Ok(PublishResult {
                    platform: "instagram".to_string(),
                    post_id: post_id.clone(),
                    url: format!("https://instagram.com/p/{}/", post_id),
                    published_at: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                Err(format!("Instagram API error {}: {}", status, body))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String> {
        match self.http_client
            .get(format!(
                "https://graph.instagram.com/v18.0/{}?fields=insights.metric(likes,comments,shares,reach,impressions)",
                post_id
            ))
            .bearer_auth(&self.config.access_token)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let data: serde_json::Value = response.json().await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let insights = &data["insights"]["data"];
                let likes = insights.as_array()
                    .and_then(|arr| arr.iter()
                        .find(|i| i["name"] == "likes")
                        .and_then(|i| i["values"][0]["value"].as_u64()))
                    .unwrap_or(0) as u32;
                let reach = insights.as_array()
                    .and_then(|arr| arr.iter()
                        .find(|i| i["name"] == "reach")
                        .and_then(|i| i["values"][0]["value"].as_u64()))
                    .unwrap_or(1) as u32;

                Ok(PlatformMetrics {
                    post_id,
                    impressions: reach,
                    clicks: likes,
                    shares: 0, // Not available via Instagram API
                    engagement_rate: if reach > 0 { (likes as f64) / (reach as f64) } else { 0.0 },
                    timestamp: Utc::now(),
                })
            }
            Ok(response) => Err(format!("Instagram API error {}", response.status())),
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String> {
        // Instagram has 1 media publish per 1 hour rate limit
        Ok(RateLimitStatus {
            remaining_requests: 1,
            reset_at: Utc::now() + chrono::Duration::hours(1),
        })
    }

    fn platform_name(&self) -> &str {
        "Instagram"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_instagram_aspect_ratio_detection() {
        assert_eq!(InstagramConnector::get_aspect_ratio("reel"), "9:16");
        assert_eq!(InstagramConnector::get_aspect_ratio("story"), "9:16");
        assert_eq!(InstagramConnector::get_aspect_ratio("carousel"), "1:1");
        assert_eq!(InstagramConnector::get_aspect_ratio("post"), "1.91:1");
    }

    #[tokio::test]
    async fn test_instagram_media_validation_9_16() {
        let config = InstagramConnectorConfig {
            access_token: "test".to_string(),
            business_account_id: "test".to_string(),
        };
        let connector = InstagramConnector::new(config);

        // 9:16 aspect ratio: 1080x1920 should pass
        assert!(connector
            .validate_media_dimensions(1080, 1920, "9:16")
            .await
            .is_ok());
    }

    #[tokio::test]
    async fn test_instagram_media_validation_1_1() {
        let config = InstagramConnectorConfig {
            access_token: "test".to_string(),
            business_account_id: "test".to_string(),
        };
        let connector = InstagramConnector::new(config);

        // 1:1 aspect ratio: 1080x1080 should pass
        assert!(connector
            .validate_media_dimensions(1080, 1080, "1:1")
            .await
            .is_ok());
    }

    #[tokio::test]
    async fn test_instagram_media_validation_wrong_ratio() {
        let config = InstagramConnectorConfig {
            access_token: "test".to_string(),
            business_account_id: "test".to_string(),
        };
        let connector = InstagramConnector::new(config);

        // Wrong ratio should fail
        assert!(connector
            .validate_media_dimensions(500, 500, "9:16")
            .await
            .is_err());
    }

    #[tokio::test]
    async fn test_instagram_platform_name() {
        let config = InstagramConnectorConfig {
            access_token: "test".to_string(),
            business_account_id: "test".to_string(),
        };
        let connector = InstagramConnector::new(config);

        assert_eq!(connector.platform_name(), "Instagram");
    }

    #[tokio::test]
    async fn test_instagram_rate_limit_status() {
        let config = InstagramConnectorConfig {
            access_token: "test".to_string(),
            business_account_id: "test".to_string(),
        };
        let connector = InstagramConnector::new(config);

        let status = connector.rate_limit_status().await.unwrap();
        assert_eq!(status.remaining_requests, 1);
    }

    #[test]
    fn test_instagram_connector_creation() {
        let config = InstagramConnectorConfig {
            access_token: "test_token".to_string(),
            business_account_id: "123456".to_string(),
        };
        let _connector = InstagramConnector::new(config);
        // If we get here without panicking, constructor works
    }
}
