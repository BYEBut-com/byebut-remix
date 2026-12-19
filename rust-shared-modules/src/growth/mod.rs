//! Dogfood Ads — core determinista del motor de crecimiento programático.
//!
//! Separación de responsabilidades (espejo de la arquitectura acordada):
//! - `campaign_spec`: tipos base que circulan por todo el pipeline.
//! - `psych_rules`: validador determinista de reglas psicológicas/neuromarketing
//!   (ética, carga cognitiva, fatiga, opt-in). Sin I/O.
//! - `bandit_scorer`: Thompson Sampling determinista sobre stats de
//!   atribución provistas por el caller (Postgres vive en Express).
//! - `offline_qr`: short codes firmados con HMAC-SHA256 para stickers,
//!   stands y canjes con partners.
//! - `attribution`: ventanas de atribución, holdout determinista, ROI barter.
//! - `ad_library`: clasificador heurístico de ángulo de anuncios de terceros.
//! - `audit_log`: registro inmutable de decisiones del motor.

pub mod ad_library;
pub mod attribution;
pub mod audit_log;
pub mod bandit_scorer;
pub mod campaign_spec;
pub mod offline_qr;
pub mod psych_rules;

pub use campaign_spec::{
    AdVariant, BiasType, CampaignOrigin, Channel, EngineError, PsychProfile, UserExposureState,
};
pub use psych_rules::PsychRuleValidator;
