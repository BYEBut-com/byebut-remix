//! HTTP API para Dogfood Ads + conectores de marketing.
//!
//! Expone en actix-web (`/api/v1/marketing/connectors/*` y
//! `/api/v1/growth/*`):
//!
//! - Conectores orgánicos (X, LinkedIn, Instagram, YouTube, Email) via
//!   `MarketingIntegration` — credenciales por env, 503 honesto si falta.
//! - Core determinista de `rust_shared_modules::growth`: validate, select
//!   (Thompson Sampling), qr mint/verify, classify-angle, holdout.
//!
//! El sidecar NO toca Postgres: el caller (Express `growth.ts`) agrega
//! stats de `growth_attribution_events` y pasa los números acá. Rust
//! queda puro y testeable; la DB vive en una sola capa.

use actix_web::{web, HttpResponse};
use rust_shared_modules::growth::ad_library::AdLibraryClassifier;
use rust_shared_modules::growth::attribution;
use rust_shared_modules::growth::bandit_scorer::{select_among_valid, BanditScorer, VariantStats};
use rust_shared_modules::growth::campaign_spec::{
    AdVariant, UserExposureState,
};
use rust_shared_modules::growth::offline_qr::OfflineQr;
use rust_shared_modules::growth::psych_rules::PsychRuleValidator;
use rust_shared_modules::marketing::platform_connector::PlatformContent;
use std::sync::OnceLock;

use crate::modules::marketing_integration::{MarketingError, MarketingIntegration};

static MARKETING: OnceLock<MarketingIntegration> = OnceLock::new();

fn marketing() -> &'static MarketingIntegration {
    MARKETING.get_or_init(MarketingIntegration::from_env)
}

fn marketing_error_response(e: MarketingError) -> HttpResponse {
    let (status, code) = match &e {
        MarketingError::UnknownPlatform(_) => (404, "unknown_platform"),
        MarketingError::NotConfigured { .. } => (503, "not_configured"),
        MarketingError::FactCheckBlocked(_) => (422, "factcheck_blocked"),
        MarketingError::Connector(_) => (502, "connector_error"),
    };
    HttpResponse::build(actix_web::http::StatusCode::from_u16(status).unwrap())
        .json(serde_json::json!({
            "success": false,
            "error": code,
            "message": e.to_string(),
        }))
}

// ─── Marketing connectors ─────────────────────────────────────────────

/// GET /api/v1/marketing/connectors/status — plataformas + configured sí/no.
pub async fn connectors_status() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "platforms": marketing().platform_status(),
    }))
}

#[derive(serde::Deserialize)]
pub struct PublishRequest {
    pub platform: String,
    pub text: String,
    #[serde(default)]
    pub media_urls: Vec<String>,
    #[serde(default)]
    pub reply_to_id: Option<String>,
    #[serde(default)]
    pub metadata: serde_json::Value,
}

/// POST /api/v1/marketing/connectors/publish
/// Body: { platform, text, media_urls?, reply_to_id?, metadata? }
pub async fn connectors_publish(body: web::Json<PublishRequest>) -> HttpResponse {
    let content = PlatformContent {
        platform: body.platform.clone(),
        text: body.text.clone(),
        media_urls: body.media_urls.clone(),
        reply_to_id: body.reply_to_id.clone(),
        metadata: if body.metadata.is_null() {
            serde_json::json!({})
        } else {
            body.metadata.clone()
        },
    };

    match marketing().publish(&body.platform, content).await {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": result,
        })),
        Err(e) => marketing_error_response(e),
    }
}

/// GET /api/v1/marketing/connectors/{platform}/metrics/{post_id}
pub async fn connectors_metrics(
    path: web::Path<(String, String)>,
) -> HttpResponse {
    let (platform, post_id) = path.into_inner();
    match marketing().metrics(&platform, post_id).await {
        Ok(m) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": m,
        })),
        Err(e) => marketing_error_response(e),
    }
}

// ─── Growth engine (Dogfood Ads) ──────────────────────────────────────

/// GET /api/v1/growth/status — health del motor determinista.
pub async fn growth_status() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "engine": "dogfood_ads",
        "modules": ["campaign_spec", "psych_rules", "bandit_scorer", "offline_qr", "attribution", "ad_library", "audit_log"],
        "qr_secret_configured": std::env::var("GROWTH_QR_SECRET")
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false),
    }))
}

#[derive(serde::Deserialize)]
pub struct ValidateRequest {
    pub variant: AdVariant,
    pub exposure: UserExposureState,
    #[serde(default)]
    pub max_cognitive_load: Option<u8>,
}

/// POST /api/v1/growth/validate — corre psych_rules sobre una variante.
pub async fn growth_validate(body: web::Json<ValidateRequest>) -> HttpResponse {
    let validator = PsychRuleValidator {
        max_allowed_cognitive_load: body.max_cognitive_load.unwrap_or(4),
    };
    let violations = validator.violations(&body.variant, &body.exposure);
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "data": {
            "valid": violations.is_empty(),
            "violations": violations,
        }
    }))
}

#[derive(serde::Deserialize)]
pub struct SelectRequest {
    /// Semilla para reproducibilidad (p.ej. hash del request/día).
    /// Si falta se usa un hash del payload — determinista igual.
    #[serde(default)]
    pub seed: Option<u64>,
    pub variants: Vec<AdVariant>,
    #[serde(default)]
    pub stats: Vec<VariantStats>,
    pub exposure: UserExposureState,
}

/// POST /api/v1/growth/select — psych_rules + Thompson Sampling.
/// Devuelve la variante ganadora o las violaciones si ninguna pasa.
pub async fn growth_select(body: web::Json<SelectRequest>) -> HttpResponse {
    let validator = PsychRuleValidator::default();
    let seed = body.seed.unwrap_or_else(|| {
        use std::collections::hash_map::DefaultHasher;
        use std::hash::{Hash, Hasher};
        let mut h = DefaultHasher::new();
        body.variants.len().hash(&mut h);
        for v in &body.variants {
            v.id.hash(&mut h);
        }
        body.exposure.anon_user_hash.hash(&mut h);
        h.finish()
    });

    let scorer = BanditScorer;
    match select_among_valid(
        &scorer,
        &validator,
        seed,
        &body.variants,
        &body.stats,
        &body.exposure,
    ) {
        Ok(v) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": {
                "variant_id": v.id,
                "channel": v.channel.as_str(),
                "seed": seed,
            }
        })),
        Err(msg) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": {
                "variant_id": null,
                "reason": msg,
                "seed": seed,
            }
        })),
    }
}

#[derive(serde::Deserialize)]
pub struct QrRequest {
    pub campaign_id: String,
    pub variant_id: String,
    #[serde(default = "default_asset_type")]
    pub asset_type: String,
    pub partner: Option<String>,
}

fn default_asset_type() -> String {
    "sticker".to_string()
}

/// POST /api/v1/growth/qr — mintea short_code + firma + URL de tracking.
/// 503 si falta GROWTH_QR_SECRET (nunca firmar con secreto vacío).
pub async fn growth_qr(body: web::Json<QrRequest>) -> HttpResponse {
    let secret = match std::env::var("GROWTH_QR_SECRET") {
        Ok(s) if !s.trim().is_empty() => s,
        _ => {
            return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "success": false,
                "error": "GROWTH_QR_SECRET not configured",
            }));
        }
    };

    let asset = OfflineQr::mint(
        &secret,
        &body.campaign_id,
        &body.variant_id,
        &body.asset_type,
        body.partner.as_deref(),
    );
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "data": asset,
    }))
}

#[derive(serde::Deserialize)]
pub struct HoldoutRequest {
    pub campaign_id: String,
    pub anon_user_hash: String,
    #[serde(default)]
    pub holdout_pct: f64,
}

/// POST /api/v1/growth/holdout — asignación determinista de grupo control.
pub async fn growth_holdout(body: web::Json<HoldoutRequest>) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "data": {
            "is_holdout": attribution::is_holdout(
                &body.campaign_id,
                &body.anon_user_hash,
                body.holdout_pct,
            ),
        }
    }))
}

#[derive(serde::Deserialize)]
pub struct AngleRequest {
    pub text: String,
}

/// POST /api/v1/growth/classify-angle — ángulo publicitario de un ad externo.
pub async fn growth_classify_angle(body: web::Json<AngleRequest>) -> HttpResponse {
    match AdLibraryClassifier::classify(&body.text) {
        Some(c) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": c,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "data": { "bias_type": null, "confidence": 0.0 },
            "note": "no angle terms matched",
        })),
    }
}
