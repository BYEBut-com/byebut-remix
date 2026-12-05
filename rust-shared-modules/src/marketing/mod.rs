//! Marketing Schema Module
//! Defines content briefs, platforms, and referral engine for ByeBut marketing campaigns

pub mod content_brief;
pub mod email_connector; // Recovered 2026-11-11
pub mod factcheck_gate;
pub mod instagram_connector;
pub mod linkedin_connector;
pub mod platform_connector;
pub mod referral_engine;
pub mod youtube_connector; // Recovered 2026-11-11

#[cfg(test)]
mod platform_connector_tests;

pub use content_brief::{
    ContentBrief, ContentType, CopyVariant, Platform, Segment, Tone, VisualRequirements, CTA,
};
pub use email_connector::{EmailConnector, EmailConnectorConfig};
pub use instagram_connector::{InstagramConnector, InstagramConnectorConfig};
pub use linkedin_connector::{LinkedInConnector, LinkedInConnectorConfig};
pub use platform_connector::{
    PlatformAuth, PlatformConnector, PlatformContent, PlatformMetrics, PublishResult,
    RateLimitStatus, XConnector, XConnectorConfig,
};
pub use referral_engine::{PlaybookConfig, ReferralEngine, RewardPackage};
pub use youtube_connector::{YouTubeConnector, YouTubeConnectorConfig};
