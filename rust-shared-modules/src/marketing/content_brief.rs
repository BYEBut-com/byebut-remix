use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum Platform {
    #[serde(rename = "x")]
    X,
    #[serde(rename = "linkedin")]
    LinkedIn,
    #[serde(rename = "instagram")]
    Instagram,
    #[serde(rename = "tiktok")]
    TikTok,
    #[serde(rename = "youtube")]
    YouTube,
    #[serde(rename = "facebook")]
    Facebook,
    #[serde(rename = "discord")]
    Discord,
    #[serde(rename = "telegram")]
    Telegram,
    #[serde(rename = "reddit")]
    Reddit,
    #[serde(rename = "email")]
    Email,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum ContentType {
    #[serde(rename = "text")]
    Text,
    #[serde(rename = "image")]
    Image,
    #[serde(rename = "video")]
    Video,
    #[serde(rename = "carousel")]
    Carousel,
    #[serde(rename = "thread")]
    Thread,
    #[serde(rename = "article")]
    Article,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum Tone {
    #[serde(rename = "formal")]
    Formal,
    #[serde(rename = "casual")]
    Casual,
    #[serde(rename = "technical")]
    Technical,
    #[serde(rename = "friendly")]
    Friendly,
    #[serde(rename = "inspiring")]
    Inspiring,
    #[serde(rename = "urgent")]
    Urgent,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum CTA {
    #[serde(rename = "referral")]
    Referral,
    #[serde(rename = "signup")]
    Signup,
    #[serde(rename = "feature_demo")]
    FeatureDemo,
    #[serde(rename = "community")]
    Community,
    #[serde(rename = "download")]
    Download,
    #[serde(rename = "event")]
    Event,
    #[serde(rename = "webinar")]
    Webinar,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum Segment {
    #[serde(rename = "enterprise")]
    Enterprise,
    #[serde(rename = "hospital")]
    Hospital,
    #[serde(rename = "government")]
    Government,
    #[serde(rename = "office")]
    Office,
    #[serde(rename = "family")]
    Family,
    #[serde(rename = "school")]
    School,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualRequirements {
    pub style: String,           // 'cinematic' | 'minimalist' | 'vibrant' | 'corporate'
    pub colors: Vec<String>,     // hex codes
    pub aspect_ratio: String,    // '16:9' | '9:16' | '1:1' | '4:3'
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CopyVariant {
    pub tone: Tone,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContentBrief {
    pub id: String,
    pub segment: Segment,
    pub content_type: ContentType,
    pub topic: String,
    pub tone: Tone,
    pub cta: CTA,
    pub platforms: Vec<Platform>,
    pub estimated_engagement: f32, // 0.0-1.0
    pub suggested_time: DateTime<Utc>,
    pub suggested_timezone: String,
    pub copy_template: String, // 500 chars max
    pub copy_variants: Option<Vec<CopyVariant>>,
    pub visual_requirements: VisualRequirements,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

impl ContentBrief {
    /// Validate content brief structure
    /// Returns Ok(()) if valid, Err(String) with error message if invalid
    pub fn validate(&self) -> Result<(), String> {
        // Validate copy_template length (max 500 chars)
        if self.copy_template.len() > 500 {
            return Err(format!(
                "copy_template exceeds 500 character limit ({})",
                self.copy_template.len()
            ));
        }

        // Validate engagement is in range [0.0, 1.0]
        if !(0.0..=1.0).contains(&self.estimated_engagement) {
            return Err(format!(
                "estimated_engagement must be between 0.0 and 1.0, got {}",
                self.estimated_engagement
            ));
        }

        // Validate platforms list is not empty
        if self.platforms.is_empty() {
            return Err("platforms list cannot be empty".to_string());
        }

        // Validate expiry is after creation
        if self.expires_at <= self.created_at {
            return Err("expires_at must be after created_at".to_string());
        }

        // Validate colors are valid hex codes
        for color in &self.visual_requirements.colors {
            if !Self::is_valid_hex_color(color) {
                return Err(format!("Invalid hex color: {}", color));
            }
        }

        Ok(())
    }

    /// Check if a string is a valid hex color code
    fn is_valid_hex_color(color: &str) -> bool {
        color.starts_with('#') && (color.len() == 7 || color.len() == 9)
            && color[1..].chars().all(|c| c.is_ascii_hexdigit())
    }

    /// Convert ContentBrief to JSON
    pub fn to_json(&self) -> serde_json::Result<serde_json::Value> {
        serde_json::to_value(self)
    }

    /// Create ContentBrief from JSON
    pub fn from_json(value: &serde_json::Value) -> serde_json::Result<Self> {
        serde_json::from_value(value.clone())
    }

    /// Get a copy variant for a specific tone, or return template if none exists
    pub fn get_copy_for_tone(&self, tone: Tone) -> String {
        if let Some(variants) = &self.copy_variants {
            if let Some(variant) = variants.iter().find(|v| v.tone == tone) {
                return variant.text.clone();
            }
        }
        self.copy_template.clone()
    }

    /// Check if the brief is still valid (not expired)
    pub fn is_active(&self) -> bool {
        let now = Utc::now();
        now < self.expires_at && now >= self.created_at
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_copy_template_length() {
        let mut brief = create_test_brief();
        brief.copy_template = "x".repeat(501);
        assert!(brief.validate().is_err());

        brief.copy_template = "x".repeat(500);
        assert!(brief.validate().is_ok());
    }

    #[test]
    fn test_validate_engagement_range() {
        let mut brief = create_test_brief();
        brief.estimated_engagement = 1.5;
        assert!(brief.validate().is_err());

        brief.estimated_engagement = 0.5;
        assert!(brief.validate().is_ok());
    }

    #[test]
    fn test_validate_platforms_not_empty() {
        let mut brief = create_test_brief();
        brief.platforms.clear();
        assert!(brief.validate().is_err());
    }

    #[test]
    fn test_get_copy_for_tone() {
        let brief = create_test_brief();
        let copy = brief.get_copy_for_tone(Tone::Casual);
        assert!(!copy.is_empty());
    }

    #[test]
    fn test_is_valid_hex_color() {
        assert!(ContentBrief::is_valid_hex_color("#FFFFFF"));
        assert!(ContentBrief::is_valid_hex_color("#ffffff"));
        assert!(ContentBrief::is_valid_hex_color("#FFFFFF00"));
        assert!(!ContentBrief::is_valid_hex_color("FFFFFF"));
        assert!(!ContentBrief::is_valid_hex_color("#GGGGGG"));
    }

    fn create_test_brief() -> ContentBrief {
        ContentBrief {
            id: "test-1".to_string(),
            segment: Segment::Family,
            content_type: ContentType::Text,
            topic: "Test Topic".to_string(),
            tone: Tone::Casual,
            cta: CTA::Signup,
            platforms: vec![Platform::X],
            estimated_engagement: 0.75,
            suggested_time: Utc::now(),
            suggested_timezone: "UTC".to_string(),
            copy_template: "Test copy".to_string(),
            copy_variants: Some(vec![CopyVariant {
                tone: Tone::Casual,
                text: "Casual version".to_string(),
            }]),
            visual_requirements: VisualRequirements {
                style: "cinematic".to_string(),
                colors: vec!["#FFFFFF".to_string()],
                aspect_ratio: "16:9".to_string(),
            },
            created_at: Utc::now(),
            expires_at: Utc::now() + chrono::Duration::days(30),
        }
    }
}
