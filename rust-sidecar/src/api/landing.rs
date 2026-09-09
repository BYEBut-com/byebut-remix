//! Landing page API endpoints for public metrics
//!
//! Provides HTTP endpoints for landing page metrics
//! without authentication requirements.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

/// Landing metrics payload (public data)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingMetrics {
    pub co2_kg: f64,
    pub families: u32,
    pub hours_off: u64,
    pub brotes: u64,
    pub timestamp: String,
}

/// Gamification preview payload
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GamificationPreview {
    pub current_xp: u32,
    pub current_level: u32,
    pub streak_days: u32,
    pub habits_completed_today: u32,
    pub potential_co2_savings: f64,
}

/// Landing metrics request
#[derive(Debug, Deserialize)]
pub struct LandingMetricsRequest {
    pub family_size: Option<u32>,
    pub region: Option<String>,
}

/// Landing handler state
#[derive(Clone)]
pub struct LandingHandler {
    metrics_cache: Arc<RwLock<LandingMetrics>>,
}

impl LandingHandler {
    pub fn new() -> Self {
        Self {
            metrics_cache: Arc::new(RwLock::new(Self::initial_metrics())),
        }
    }

    fn initial_metrics() -> LandingMetrics {
        LandingMetrics {
            co2_kg: 18420.0,
            families: 2418,
            hours_off: 341200,
            brotes: 89600,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    pub async fn get_metrics(&self) -> LandingMetrics {
        let cache = self.metrics_cache.read().await;
        cache.clone()
    }

    pub async fn update_metrics(&self) {
        let mut cache = self.metrics_cache.write().await;
        
        // Simulate real-time growth
        cache.co2_kg += 0.004;
        cache.hours_off += 1;
        cache.brotes += 1;
        cache.timestamp = chrono::Utc::now().to_rfc3339();
        
        info!("[Landing] Metrics updated: CO₂={:.1}kg, families={}, hours={}, brotes={}",
            cache.co2_kg, cache.families, cache.hours_off, cache.brotes);
    }

    pub async fn handle_gamification_preview(&self, request: LandingMetricsRequest) -> GamificationPreview {
        let family_size = request.family_size.unwrap_or(4);
        
        // Calculate potential CO₂ savings
        let hours_per_person_per_day = 2.0;
        let days_per_month = 30.0;
        let smartphone_power_kwh_per_hour = 0.005;
        let grid_intensity = 0.28; // Latam
        
        let total_hours = hours_per_person_per_day * days_per_month * family_size as f64;
        let total_kwh = total_hours * smartphone_power_kwh_per_hour;
        let co2_kg = total_kwh * grid_intensity;
        
        GamificationPreview {
            current_xp: 1250,
            current_level: 3,
            streak_days: 7,
            habits_completed_today: 3,
            potential_co2_savings: co2_kg,
        }
    }
}

impl Default for LandingHandler {
    fn default() -> Self {
        Self::new()
    }
}

/// GET /api/landing/metrics - HTTP endpoint for current landing metrics
pub async fn landing_metrics_handler(
    handler: web::Data<Arc<LandingHandler>>,
) -> impl Responder {
    let metrics = handler.get_metrics().await;
    HttpResponse::Ok().json(metrics)
}

/// POST /api/landing/gamification - HTTP endpoint for gamification preview
pub async fn landing_gamification_handler(
    handler: web::Data<Arc<LandingHandler>>,
    request: web::Json<LandingMetricsRequest>,
) -> impl Responder {
    let preview = handler.handle_gamification_preview(request.into_inner()).await;
    HttpResponse::Ok().json(preview)
}

/// GET /api/landing/health - Health check endpoint
pub async fn landing_health_handler(
    _handler: web::Data<Arc<LandingHandler>>,
) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// Configure landing routes
pub fn landing_routes() -> actix_web::Scope {
    web::scope("/landing")
        .route("/metrics", web::get().to(landing_metrics_handler))
        .route("/gamification", web::post().to(landing_gamification_handler))
        .route("/health", web::get().to(landing_health_handler))
}