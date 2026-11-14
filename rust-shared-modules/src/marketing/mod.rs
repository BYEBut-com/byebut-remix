//! Marketing Schema Module
//! Defines content briefs, platforms, and referral engine for ByeBut marketing campaigns

pub mod content_brief;
pub mod factcheck_gate;
pub mod platform_connector;
pub mod referral_engine;
pub mod linkedin_connector;
pub mod instagram_connector;
pub mod email_connector; // Recovered 2026-11-11
pub mod youtube_connector; // Recovered 2026-11-11

#[cfg(test)]
mod platform_connector_tests;

pub use content_brief::{
    CTA, ContentBrief, ContentType, CopyVariant, Platform, Tone, VisualRequirements, Segment,
};
pub use platform_connector::{
    PlatformConnector, XConnector, XConnectorConfig, PublishResult, PlatformMetrics,
    PlatformAuth, PlatformContent, RateLimitStatus,
};
pub use referral_engine::{PlaybookConfig, ReferralEngine, RewardPackage};
pub use linkedin_connector::{LinkedInConnector, LinkedInConnectorConfig};
pub use instagram_connector::{InstagramConnector, InstagramConnectorConfig};
pub use email_connector::{EmailConnector, EmailConnectorConfig};
pub use youtube_connector::{YouTubeConnector, YouTubeConnectorConfig};
