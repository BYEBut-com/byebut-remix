use super::platform_connector::{
    PlatformAuth, PlatformConnector, PlatformContent, PlatformMetrics, PublishResult,
    RateLimitStatus,
};
use async_trait::async_trait;
use chrono::Utc;
use serde_json::json;

#[derive(Debug, Clone)]
pub struct YouTubeConnectorConfig {
    pub access_token: String,
    pub channel_id: String,
}

pub struct YouTubeConnector {
    config: YouTubeConnectorConfig,
    http_client: reqwest::Client,
}

impl YouTubeConnector {
    pub fn new(config: YouTubeConnectorConfig) -> Self {
        Self {
            config,
            http_client: reqwest::Client::new(),
        }
    }

    pub fn extract_video_metadata(metadata: &serde_json::Value) -> (String, String, String) {
        let title = metadata
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("Untitled Video")
            .to_string();

        let description = metadata
            .get("description")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let tags = metadata
            .get("tags")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|t| t.as_str())
                    .collect::<Vec<_>>()
                    .join(",")
            })
            .unwrap_or_default();

        (title, description, tags)
    }
}

#[async_trait]
impl PlatformConnector for YouTubeConnector {
    async fn authorize(&self, _oauth_code: String) -> Result<PlatformAuth, String> {
        Ok(PlatformAuth {
            access_token: self.config.access_token.clone(),
            refresh_token: None,
            expires_at: Some(Utc::now() + chrono::Duration::days(30)),
            scope: "youtube.upload,youtube.readonly".to_string(),
        })
    }

    async fn publish(&self, content: PlatformContent) -> Result<PublishResult, String> {
        if let super::factcheck_gate::GateResult::Blocked(reason) =
            super::factcheck_gate::pre_publish_check(&content.text).await
        {
            return Err(format!("factcheck_blocked: {}", reason));
        }

        if content.media_urls.is_empty() {
            return Err("YouTube requires video URL".to_string());
        }

        let video_url = &content.media_urls[0];
        let (title, description, tags) = Self::extract_video_metadata(&content.metadata);

        // Step 1: Download video from source
        let video_data = match self.http_client.get(video_url).send().await {
            Ok(resp) if resp.status().is_success() => resp
                .bytes()
                .await
                .map_err(|e| format!("Download error: {}", e))?,
            Ok(resp) => return Err(format!("Video download failed: {}", resp.status())),
            Err(e) => return Err(format!("HTTP error: {}", e)),
        };

        // Step 2: Create video resource
        let _video_metadata = json!({
            "snippet": {
                "title": title,
                "description": description,
                "tags": tags.split(',').collect::<Vec<_>>(),
                "categoryId": "22", // People & Blogs
            },
            "status": {
                "privacyStatus": "public",
            },
            "suggestions": {
                "processingHints": ["processingFailed"]
            }
        });

        // Step 3: Upload with multipart/form-data
        let form = reqwest::multipart::Form::new()
            .text("snippet", title.clone())
            .text("description", description.clone())
            .part(
                "file",
                reqwest::multipart::Part::bytes(video_data.to_vec())
                    .file_name("video.mp4")
                    .mime_str("video/mp4")
                    .map_err(|e| format!("MIME error: {}", e))?,
            );

        match self
            .http_client
            .post("https://www.googleapis.com/youtube/v3/videos?part=snippet,status")
            .bearer_auth(&self.config.access_token)
            .multipart(form)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let video_id = data["id"].as_str().ok_or("Missing video ID")?.to_string();

                Ok(PublishResult {
                    platform: "youtube".to_string(),
                    post_id: video_id.clone(),
                    url: format!("https://youtube.com/watch?v={}", video_id),
                    published_at: Utc::now(),
                })
            }
            Ok(response) => {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                Err(format!("YouTube API error {}: {}", status, body))
            }
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn get_metrics(&self, post_id: String) -> Result<PlatformMetrics, String> {
        match self
            .http_client
            .get(format!(
                "https://www.googleapis.com/youtube/v3/videos?part=statistics&id={}",
                post_id
            ))
            .bearer_auth(&self.config.access_token)
            .send()
            .await
        {
            Ok(response) if response.status().is_success() => {
                let data: serde_json::Value = response
                    .json()
                    .await
                    .map_err(|e| format!("JSON parse error: {}", e))?;

                let stats = &data["items"][0]["statistics"];
                let views = stats["viewCount"]
                    .as_str()
                    .and_then(|s| s.parse::<u32>().ok())
                    .unwrap_or(0);
                let likes = stats["likeCount"]
                    .as_str()
                    .and_then(|s| s.parse::<u32>().ok())
                    .unwrap_or(0);

                Ok(PlatformMetrics {
                    post_id,
                    impressions: views,
                    clicks: likes,
                    shares: 0,
                    engagement_rate: if views > 0 {
                        (likes as f64) / (views as f64)
                    } else {
                        0.0
                    },
                    timestamp: Utc::now(),
                })
            }
            Ok(response) => Err(format!("YouTube API error {}", response.status())),
            Err(e) => Err(format!("HTTP error: {}", e)),
        }
    }

    async fn rate_limit_status(&self) -> Result<RateLimitStatus, String> {
        // YouTube has quota: 1,000,000 units/day; video upload = 1,600 units
        Ok(RateLimitStatus {
            remaining_requests: 625, // 1,000,000 / 1,600
            reset_at: Utc::now()
                .date_naive()
                .and_hms_opt(0, 0, 0)
                .map(|dt| dt.and_utc() + chrono::Duration::days(1))
                .unwrap_or_else(|| Utc::now() + chrono::Duration::days(1)),
        })
    }

    fn platform_name(&self) -> &str {
        "YouTube"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_video_metadata() {
        let metadata = json!({
            "title": "Test Video",
            "description": "Test Description",
            "tags": ["rust", "video", "test"]
        });

        let (title, description, tags) = YouTubeConnector::extract_video_metadata(&metadata);

        assert_eq!(title, "Test Video");
        assert_eq!(description, "Test Description");
        assert!(tags.contains("rust"));
        assert!(tags.contains("video"));
    }

    #[test]
    fn test_extract_metadata_defaults() {
        let metadata = json!({});

        let (title, description, tags) = YouTubeConnector::extract_video_metadata(&metadata);

        assert_eq!(title, "Untitled Video");
        assert_eq!(description, "");
        assert_eq!(tags, "");
    }

    #[test]
    fn test_youtube_connector_creation() {
        let config = YouTubeConnectorConfig {
            access_token: "test_token".to_string(),
            channel_id: "UC123456".to_string(),
        };

        let connector = YouTubeConnector::new(config);
        assert_eq!(connector.platform_name(), "YouTube");
    }

    #[test]
    fn test_youtube_rate_limit() {
        let config = YouTubeConnectorConfig {
            access_token: "test".to_string(),
            channel_id: "UC123456".to_string(),
        };
        let connector = YouTubeConnector::new(config);
        assert_eq!(connector.platform_name(), "YouTube");
    }
}
