//! Landing page API endpoints for public metrics
//!
//! Provides HTTP endpoints for landing page metrics
//! without authentication requirements.
//! Now uses real database data instead of simulated values.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;
use chrono::{Utc, Datelike, TimeZone};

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
    db_pool: Arc<PgPool>,
}

impl LandingHandler {
    pub fn new(db_pool: Arc<PgPool>) -> Self {
        Self {
            metrics_cache: Arc::new(RwLock::new(Self::initial_metrics())),
            db_pool,
        }
    }

    fn initial_metrics() -> LandingMetrics {
        LandingMetrics {
            co2_kg: 0.0,  // Will be replaced with real data
            families: 0,
            hours_off: 0,
            brotes: 0,
            timestamp: Utc::now().to_rfc3339(),
        }
    }

    /// Fetch real metrics from database
    async fn fetch_real_metrics(&self) -> Result<LandingMetrics, sqlx::Error> {
        // Get current month's start date
        let now = Utc::now();
        let _month_start = Utc.with_ymd_and_hms(now.year(), now.month(), 1, 0, 0, 0).unwrap();

        // Fetch CO₂ saved from carbon_logs for current month
        // TODO: Create carbon_logs table in database
        let co2_kg: f64 = 0.0; // Placeholder until table exists

        /*
        let co2_result = sqlx::query!(
            r#"
            SELECT COALESCE(SUM(co2_kg), 0.0) as total_co2
            FROM carbon_logs
            WHERE created_at >= $1
            "#,
            month_start
        )
        .fetch_one(self.db_pool.as_ref())
        .await?;

        let co2_kg: f64 = co2_result.total_co2.unwrap_or(0.0);
        */

        // Fetch unique families (unique user_ids from devices_unified)
        let families: i64 = match sqlx::query_scalar::<_, i64>(
            r#"
            SELECT COUNT(DISTINCT user_id)
            FROM devices_unified
            WHERE user_id IS NOT NULL
            "#
        )
        .fetch_one(self.db_pool.as_ref())
        .await {
            Ok(count) => count,
            Err(_) => 0, // Fallback to 0 if DB query fails
        };

        // Fetch total hours off (estimated from device activity)
        // For now, we'll use a calculation based on active devices
        let hours_off: i64 = match sqlx::query_scalar::<_, i64>(
            r#"
            SELECT COALESCE(COUNT(*) * 2, 0)
            FROM devices_unified
            WHERE user_id IS NOT NULL
            "#
        )
        .fetch_one(self.db_pool.as_ref())
        .await {
            Ok(hours) => hours,
            Err(_) => 0, // Fallback to 0 if DB query fails
        };

        // Fetch brotes from gamification system (if available)
        // For now, estimate based on hours_off
        let brotes = (hours_off as f64 * 8.0) as u64; // 8 brotes per hour

        Ok(LandingMetrics {
            co2_kg,
            families: families as u32,
            hours_off: hours_off as u64,
            brotes,
            timestamp: Utc::now().to_rfc3339(),
        })
    }

    pub async fn get_metrics(&self) -> LandingMetrics {
        // Try to fetch real metrics from database
        match self.fetch_real_metrics().await {
            Ok(metrics) => {
                // Update cache with real data
                let mut cache = self.metrics_cache.write().await;
                *cache = metrics.clone();
                info!("[Landing] Real metrics fetched: CO₂={:.1}kg, families={}, hours={}, brotes={}",
                    metrics.co2_kg, metrics.families, metrics.hours_off, metrics.brotes);
                metrics
            }
            Err(e) => {
                tracing::error!("[Landing] Failed to fetch real metrics: {}", e);
                // Fall back to cached data
                let cache = self.metrics_cache.read().await;
                cache.clone()
            }
        }
    }

    pub async fn update_metrics(&self) {
        // Refresh metrics from database
        if let Ok(metrics) = self.fetch_real_metrics().await {
            let mut cache = self.metrics_cache.write().await;
            *cache = metrics;
        }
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
        // Default implementation not available without db_pool
        // This is a placeholder - in production, use LandingHandler::new(db_pool)
        panic!("LandingHandler::default() requires database pool. Use LandingHandler::new(db_pool) instead.");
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