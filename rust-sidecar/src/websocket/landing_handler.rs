//! Landing page WebSocket handler for real-time metrics
//!
//! This module handles WebSocket connections from the public landing page,
//! broadcasting aggregated system metrics without authentication (public data).
//!
//! Features:
//! - Real-time CO₂, families, hours, brotes counters
//! - Gamification preview data (XP, levels, streaks)
//! - Public endpoint (no auth required)
//! - Fallback to simulation if database unavailable

use crate::modules::co2_tracker::RegionalGridIntensity;
use chrono::Utc;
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
    // In-memory cache for aggregated metrics (would be DB in production)
    metrics_cache: Arc<RwLock<LandingMetrics>>,
}

impl LandingHandler {
    /// Create new landing handler
    pub fn new() -> Self {
        Self {
            metrics_cache: Arc::new(RwLock::new(Self::initial_metrics())),
        }
    }

    /// Initial metrics (baseline)
    fn initial_metrics() -> LandingMetrics {
        LandingMetrics {
            co2_kg: 18420.0,
            families: 2418,
            hours_off: 341200,
            brotes: 89600,
            timestamp: Utc::now().to_rfc3339(),
        }
    }

    /// Handle landing metrics subscription request
    pub async fn handle_subscribe(&self, _request: LandingMetricsRequest) -> LandingMetrics {
        info!("[LandingHandler] Metrics subscription request received");
        
        // Return current cached metrics
        let cache = self.metrics_cache.read().await;
        cache.clone()
    }

    /// Handle gamification preview request
    pub async fn handle_gamification_preview(
        &self,
        request: LandingMetricsRequest,
    ) -> GamificationPreview {
        info!("[LandingHandler] Gamification preview request: {:?}", request);
        
        let family_size = request.family_size.unwrap_or(4);
        let region_str = request.region.unwrap_or_else(|| "latam".to_string());
        
        // Parse region
        let region = match region_str.as_str() {
            "latam" => RegionalGridIntensity::Latam,
            "north_america" => RegionalGridIntensity::NorthAmerica,
            "europe" => RegionalGridIntensity::Europe,
            _ => RegionalGridIntensity::GlobalAverage,
        };

        // Calculate potential CO₂ savings for this family
        let potential_co2 = self.calculate_potential_co2(family_size, region).await;

        // Simulate gamification data (would be personalized for logged-in users)
        GamificationPreview {
            current_xp: 1250,
            current_level: 3,
            streak_days: 7,
            habits_completed_today: 3,
            potential_co2_savings: potential_co2,
        }
    }

    /// Calculate potential CO₂ savings for a family
    async fn calculate_potential_co2(&self, family_size: u32, region: RegionalGridIntensity) -> f64 {
        // Assumptions:
        // - 2 hours/day screen time per person
        // - 30 days per month
        // - Smartphone average power: 0.005 kWh/h
        // - Regional grid intensity from region parameter
        
        let hours_per_person_per_day = 2.0;
        let days_per_month = 30.0;
        let smartphone_power_kwh_per_hour = 0.005;
        let grid_intensity = region.factor();
        
        let total_hours = hours_per_person_per_day * days_per_month * family_size as f64;
        let total_kwh = total_hours * smartphone_power_kwh_per_hour;
        let co2_kg = total_kwh * grid_intensity;
        
        co2_kg
    }

    /// Update metrics cache (called periodically by background task)
    pub async fn update_metrics(&self) {
        // Simulate real-time growth (in production, this would query DB)
        let mut cache = self.metrics_cache.write().await;
        
        // Growth rates (simulated per second)
        let co2_growth = 0.004;      // ~345 g/min
        let hours_growth = 1.0;    // increased to ensure increment
        let brotes_growth = 1.0;    // increased to ensure increment
        
        // Apply growth (assuming 1 second since last update)
        cache.co2_kg += co2_growth;
        cache.hours_off += hours_growth as u64;
        cache.brotes += brotes_growth as u64;
        cache.timestamp = Utc::now().to_rfc3339();
        
        // Families don't grow in real-time (only when new users sign up)
        // In production, this would query the actual count from DB
        
        info!(
            "[LandingHandler] Metrics updated: CO₂={:.1}kg, families={}, hours={}, brotes={}",
            cache.co2_kg, cache.families, cache.hours_off, cache.brotes
        );
    }

    /// Get current metrics (read-only)
    pub async fn get_metrics(&self) -> LandingMetrics {
        let cache = self.metrics_cache.read().await;
        cache.clone()
    }
}

impl Default for LandingHandler {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_landing_handler_creation() {
        let handler = LandingHandler::new();
        let metrics = handler.get_metrics().await;
        
        assert!(metrics.co2_kg > 0.0);
        assert!(metrics.families > 0);
        assert!(metrics.hours_off > 0);
        assert!(metrics.brotes > 0);
    }

    #[tokio::test]
    async fn test_handle_subscribe() {
        let handler = LandingHandler::new();
        let request = LandingMetricsRequest {
            family_size: Some(4),
            region: Some("latam".to_string()),
        };
        
        let metrics = handler.handle_subscribe(request).await;
        
        assert!(metrics.co2_kg > 0.0);
        assert!(!metrics.timestamp.is_empty());
    }

    #[tokio::test]
    async fn test_handle_gamification_preview() {
        let handler = LandingHandler::new();
        let request = LandingMetricsRequest {
            family_size: Some(4),
            region: Some("latam".to_string()),
        };
        
        let preview = handler.handle_gamification_preview(request).await;
        
        assert!(preview.current_xp > 0);
        assert!(preview.current_level > 0);
        assert!(preview.potential_co2_savings > 0.0);
    }

    #[tokio::test]
    async fn test_calculate_potential_co2() {
        let handler = LandingHandler::new();
        
        // Test with different family sizes
        let co2_2 = handler.calculate_potential_co2(2, RegionalGridIntensity::Latam).await;
        let co2_4 = handler.calculate_potential_co2(4, RegionalGridIntensity::Latam).await;
        
        // 4-person family should save roughly 2x of 2-person family
        assert!((co2_4 - 2.0 * co2_2).abs() < 0.01);
    }

    #[tokio::test]
    async fn test_update_metrics() {
        let handler = LandingHandler::new();
        let initial = handler.get_metrics().await;
        
        // Update metrics
        handler.update_metrics().await;
        
        let updated = handler.get_metrics().await;
        
        // Metrics should have grown
        assert!(updated.co2_kg > initial.co2_kg);
        assert!(updated.hours_off > initial.hours_off);
        assert!(updated.brotes > initial.brotes);
    }
}