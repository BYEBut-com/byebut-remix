//! Landing Learning Engine
//!
//! Tracks user engagement with generated landing pages and learns from conversion rates.
//! Optimizes BSRE prompts based on feedback and learns success patterns by domain.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)
//! Phase 2 - Optimization: T5
//!
//! Features:
//! - Track user engagement with landings generated
//! - Learn from conversion rates
//! - Optimize prompts of BSRE based on feedback
//! - Learning of success patterns by domain (fitness, ecommerce, saas, etc.)
//! - Feedback loop with meta-learning engine

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};
use uuid::Uuid;

use crate::modules::landing_dpg_optimizer::LandingLayoutParameters;
use crate::modules::landing_generator::AppBlueprint;
use crate::modules::meta_learning_engine::LearningEngine;

// ============================================================================
// Landing Engagement Metrics
// ============================================================================

/// User engagement metrics for a landing page
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingEngagementMetrics {
    /// Landing page ID
    pub landing_id: Uuid,
    /// Session ID
    pub session_id: Uuid,
    /// Blueprint used
    pub blueprint: AppBlueprint,
    /// Layout parameters used
    pub layout_parameters: LandingLayoutParameters,
    /// BSRE prompt used
    pub bsre_prompt: String,
    /// Timestamp when landing was generated
    pub generated_at: DateTime<Utc>,
    /// Page views
    pub page_views: u64,
    /// Unique visitors
    pub unique_visitors: u64,
    /// Time on page (seconds)
    pub avg_time_on_page: f64,
    /// Bounce rate (0.0-1.0)
    pub bounce_rate: f64,
    /// CTA clicks
    pub cta_clicks: u64,
    /// Conversions (signups, purchases, etc.)
    pub conversions: u64,
    /// Conversion rate (0.0-1.0)
    pub conversion_rate: f64,
    /// Scroll depth (0.0-1.0)
    pub avg_scroll_depth: f64,
    /// User feedback score (1-5)
    pub user_feedback_score: Option<f32>,
}

impl LandingEngagementMetrics {
    /// Calculate conversion rate
    pub fn calculate_conversion_rate(&mut self) {
        if self.unique_visitors > 0 {
            self.conversion_rate = self.conversions as f64 / self.unique_visitors as f64;
        }
    }

    /// Calculate engagement score (0-100)
    pub fn engagement_score(&self) -> f64 {
        let time_score = (self.avg_time_on_page / 60.0).min(1.0) * 20.0; // Max 20 points
        let scroll_score = self.avg_scroll_depth * 20.0; // Max 20 points
        let bounce_score = (1.0 - self.bounce_rate) * 20.0; // Max 20 points
        let conversion_score = self.conversion_rate * 40.0; // Max 40 points

        time_score + scroll_score + bounce_score + conversion_score
    }
}

// ============================================================================
// Domain Success Patterns
// ============================================================================

/// Success patterns learned for a specific domain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomainSuccessPattern {
    /// Domain type (fitness, ecommerce, saas, etc.)
    pub domain: String,
    /// Total landings analyzed
    pub total_landings: u64,
    /// Average engagement score
    pub avg_engagement_score: f64,
    /// Average conversion rate
    pub avg_conversion_rate: f64,
    /// Best performing layout parameters
    pub best_layout_parameters: Option<LandingLayoutParameters>,
    /// Best performing BSRE prompt keywords
    pub best_prompt_keywords: Vec<String>,
    /// Success factors learned
    pub success_factors: HashMap<String, f64>,
    /// Last updated
    pub last_updated: DateTime<Utc>,
}

impl DomainSuccessPattern {
    /// Create new pattern for domain
    pub fn new(domain: String) -> Self {
        Self {
            domain,
            total_landings: 0,
            avg_engagement_score: 0.0,
            avg_conversion_rate: 0.0,
            best_layout_parameters: None,
            best_prompt_keywords: Vec::new(),
            success_factors: HashMap::new(),
            last_updated: Utc::now(),
        }
    }

    /// Update pattern with new engagement data
    pub fn update(&mut self, metrics: &LandingEngagementMetrics) {
        self.total_landings += 1;

        // Update averages
        let engagement = metrics.engagement_score();
        self.avg_engagement_score = (self.avg_engagement_score * (self.total_landings - 1) as f64
            + engagement)
            / self.total_landings as f64;

        self.avg_conversion_rate = (self.avg_conversion_rate * (self.total_landings - 1) as f64
            + metrics.conversion_rate)
            / self.total_landings as f64;

        // Update best layout if this one performed better
        if engagement > self.avg_engagement_score {
            self.best_layout_parameters = Some(metrics.layout_parameters.clone());
        }

        // Extract and track prompt keywords
        let keywords: Vec<String> = metrics
            .bsre_prompt
            .split_whitespace()
            .map(|w| w.to_lowercase())
            .collect();

        for keyword in keywords {
            *self.success_factors.entry(keyword).or_insert(0.0) += metrics.conversion_rate;
        }

        self.last_updated = Utc::now();
    }

    /// Get recommended layout parameters based on learned patterns
    pub fn recommended_layout(&self) -> Option<LandingLayoutParameters> {
        self.best_layout_parameters.clone()
    }

    /// Get recommended prompt keywords
    pub fn recommended_keywords(&self, top_n: usize) -> Vec<String> {
        let mut factors: Vec<_> = self.success_factors.iter().collect();
        factors.sort_by(|a, b| b.1.partial_cmp(a.1).unwrap_or(std::cmp::Ordering::Equal));

        factors
            .into_iter()
            .take(top_n)
            .map(|(k, _)| k.clone())
            .collect()
    }
}

// ============================================================================
// BSRE Prompt Optimization
// ============================================================================

/// Optimized BSRE prompt with learned improvements
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizedPrompt {
    /// Original prompt
    pub original: String,
    /// Optimized prompt
    pub optimized: String,
    /// Improvements made
    pub improvements: Vec<String>,
    /// Confidence score (0-1)
    pub confidence: f64,
}

/// BSRE Prompt Optimizer
pub struct BsrePromptOptimizer {
    /// Domain success patterns
    domain_patterns: Arc<RwLock<HashMap<String, DomainSuccessPattern>>>,
}

impl BsrePromptOptimizer {
    /// Create new optimizer
    pub fn new() -> Self {
        Self {
            domain_patterns: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Optimize BSRE prompt based on learned patterns
    pub async fn optimize_prompt(
        &self,
        domain: &str,
        original_prompt: &str,
    ) -> Result<OptimizedPrompt, String> {
        let patterns = self.domain_patterns.read().await;
        let pattern = patterns.get(domain);

        if let Some(pattern) = pattern {
            if pattern.total_landings < 5 {
                // Not enough data to optimize
                return Ok(OptimizedPrompt {
                    original: original_prompt.to_string(),
                    optimized: original_prompt.to_string(),
                    improvements: vec!["Insufficient data for optimization".to_string()],
                    confidence: 0.3,
                });
            }

            let keywords = pattern.recommended_keywords(5);
            let mut optimized = original_prompt.to_string();
            let mut improvements = Vec::new();

            // Add high-performing keywords if not present
            for keyword in &keywords {
                if !optimized.to_lowercase().contains(keyword) {
                    optimized = format!("{} {}", optimized, keyword);
                    improvements.push(format!("Added keyword: {}", keyword));
                }
            }

            // Apply style recommendations
            if pattern.avg_engagement_score > 60.0 {
                if !optimized.contains("modern") {
                    optimized = format!("modern {}", optimized);
                    improvements.push("Added 'modern' style".to_string());
                }
            }

            let confidence = (pattern.total_landings as f64 / 50.0).min(1.0);

            Ok(OptimizedPrompt {
                original: original_prompt.to_string(),
                optimized,
                improvements,
                confidence,
            })
        } else {
            // No pattern for this domain yet
            Ok(OptimizedPrompt {
                original: original_prompt.to_string(),
                optimized: original_prompt.to_string(),
                improvements: vec!["No domain pattern established yet".to_string()],
                confidence: 0.2,
            })
        }
    }

    /// Update domain patterns with new metrics
    pub async fn update_patterns(&self, metrics: &LandingEngagementMetrics) {
        let domain = metrics.blueprint.app_type.clone();
        let mut patterns = self.domain_patterns.write().await;

        let pattern = patterns
            .entry(domain.clone())
            .or_insert_with(|| DomainSuccessPattern::new(domain));

        pattern.update(metrics);
    }

    /// Get domain success pattern
    pub async fn get_domain_pattern(&self, domain: &str) -> Option<DomainSuccessPattern> {
        let patterns = self.domain_patterns.read().await;
        patterns.get(domain).cloned()
    }
}

impl Default for BsrePromptOptimizer {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// Landing Learning Engine
// ============================================================================

/// Landing Learning Engine - Main learning system for landing generation
pub struct LandingLearningEngine {
    /// Engagement metrics history
    engagement_history: Arc<RwLock<Vec<LandingEngagementMetrics>>>,
    /// BSRE prompt optimizer
    prompt_optimizer: BsrePromptOptimizer,
    /// Meta-learning engine integration
    meta_learning_engine: Option<Arc<LearningEngine>>,
    /// Maximum history size
    max_history_size: usize,
}

impl LandingLearningEngine {
    /// Create new learning engine
    pub fn new() -> Self {
        Self {
            engagement_history: Arc::new(RwLock::new(Vec::new())),
            prompt_optimizer: BsrePromptOptimizer::new(),
            meta_learning_engine: None,
            max_history_size: 10000,
        }
    }

    /// Create with meta-learning engine integration
    pub fn with_meta_learning(mut self, engine: Arc<LearningEngine>) -> Self {
        self.meta_learning_engine = Some(engine);
        self
    }

    /// Record landing engagement metrics
    pub async fn record_engagement(&self, metrics: LandingEngagementMetrics) -> Result<(), String> {
        info!(
            "[LandingLearningEngine] Recording engagement for landing: {} (conversion rate: {:.2}%)",
            metrics.landing_id,
            metrics.conversion_rate * 100.0
        );

        // Store in history
        {
            let mut history = self.engagement_history.write().await;
            if history.len() >= self.max_history_size {
                history.remove(0);
            }
            history.push(metrics.clone());
        }

        // Update domain patterns
        self.prompt_optimizer.update_patterns(&metrics).await;

        // Sync with meta-learning engine if available
        if let Some(ref meta_engine) = self.meta_learning_engine {
            // Convert engagement metrics to execution metrics for meta-learning
            // This allows cross-domain learning with other ByeBut systems
            let execution_id = metrics.landing_id.to_string();
            let duration_ms = (metrics.avg_time_on_page * 1000.0) as u64;
            let success = metrics.conversion_rate > 0.05; // 5% conversion threshold

            meta_engine
                .process_real_execution(
                    &execution_id,
                    duration_ms,
                    vec![("landing_generation".to_string(), duration_ms)],
                    success,
                )
                .await;
        }

        Ok(())
    }

    /// Get engagement metrics for a landing
    pub async fn get_engagement(&self, landing_id: Uuid) -> Option<LandingEngagementMetrics> {
        let history = self.engagement_history.read().await;
        history.iter().find(|m| m.landing_id == landing_id).cloned()
    }

    /// Get all engagement metrics for a domain
    pub async fn get_domain_engagement(&self, domain: &str) -> Vec<LandingEngagementMetrics> {
        let history = self.engagement_history.read().await;
        history
            .iter()
            .filter(|m| m.blueprint.app_type == domain)
            .cloned()
            .collect()
    }

    /// Get domain success pattern
    pub async fn get_domain_pattern(&self, domain: &str) -> Option<DomainSuccessPattern> {
        self.prompt_optimizer.get_domain_pattern(domain).await
    }

    /// Optimize BSRE prompt for a domain
    pub async fn optimize_bsre_prompt(
        &self,
        domain: &str,
        prompt: &str,
    ) -> Result<OptimizedPrompt, String> {
        self.prompt_optimizer.optimize_prompt(domain, prompt).await
    }

    /// Get recommended layout parameters for a domain
    pub async fn get_recommended_layout(&self, domain: &str) -> Option<LandingLayoutParameters> {
        let pattern = self.prompt_optimizer.get_domain_pattern(domain).await?;
        pattern.recommended_layout()
    }

    /// Get learning statistics
    pub async fn get_learning_stats(&self) -> LearningStats {
        let history = self.engagement_history.read().await;
        let total_landings = history.len() as u64;

        let avg_conversion_rate = if !history.is_empty() {
            history.iter().map(|m| m.conversion_rate).sum::<f64>() / history.len() as f64
        } else {
            0.0
        };

        let avg_engagement_score = if !history.is_empty() {
            history.iter().map(|m| m.engagement_score()).sum::<f64>() / history.len() as f64
        } else {
            0.0
        };

        // Domain breakdown
        let mut domain_counts: HashMap<String, u64> = HashMap::new();
        for metrics in history.iter() {
            *domain_counts
                .entry(metrics.blueprint.app_type.clone())
                .or_insert(0) += 1;
        }

        LearningStats {
            total_landings,
            avg_conversion_rate,
            avg_engagement_score,
            domain_counts,
            last_updated: Utc::now(),
        }
    }

    /// Clear learning history
    pub async fn clear(&self) {
        let mut history = self.engagement_history.write().await;
        history.clear();
        info!("[LandingLearningEngine] Cleared all learning history");
    }
}

impl Default for LandingLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// Learning Statistics
// ============================================================================

/// Learning engine statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningStats {
    /// Total landings tracked
    pub total_landings: u64,
    /// Average conversion rate across all landings
    pub avg_conversion_rate: f64,
    /// Average engagement score across all landings
    pub avg_engagement_score: f64,
    /// Landing count by domain
    pub domain_counts: HashMap<String, u64>,
    /// Last update timestamp
    pub last_updated: DateTime<Utc>,
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_engagement_score_calculation() {
        let mut metrics = LandingEngagementMetrics {
            landing_id: Uuid::new_v4(),
            session_id: Uuid::new_v4(),
            blueprint: AppBlueprint {
                app_name: "Test".to_string(),
                app_type: "saas".to_string(),
                features: vec![],
                template: "default".to_string(),
                user_message: "test".to_string(),
            },
            layout_parameters: LandingLayoutParameters::default_for_domain("saas"),
            bsre_prompt: "test prompt".to_string(),
            generated_at: Utc::now(),
            page_views: 100,
            unique_visitors: 80,
            avg_time_on_page: 120.0, // 2 minutes
            bounce_rate: 0.3,
            cta_clicks: 20,
            conversions: 8,
            conversion_rate: 0.0,
            avg_scroll_depth: 0.7,
            user_feedback_score: Some(4.5),
        };

        metrics.calculate_conversion_rate();
        let score = metrics.engagement_score();

        assert!(metrics.conversion_rate > 0.0);
        assert!(score > 0.0);
        assert!(score <= 100.0);
    }

    #[test]
    fn test_domain_success_pattern() {
        let mut pattern = DomainSuccessPattern::new("fitness".to_string());

        let metrics = LandingEngagementMetrics {
            landing_id: Uuid::new_v4(),
            session_id: Uuid::new_v4(),
            blueprint: AppBlueprint {
                app_name: "Test".to_string(),
                app_type: "fitness".to_string(),
                features: vec![],
                template: "default".to_string(),
                user_message: "test".to_string(),
            },
            layout_parameters: LandingLayoutParameters::default_for_domain("fitness"),
            bsre_prompt: "modern fitness landing hero".to_string(),
            generated_at: Utc::now(),
            page_views: 100,
            unique_visitors: 80,
            avg_time_on_page: 120.0,
            bounce_rate: 0.3,
            cta_clicks: 20,
            conversions: 8,
            conversion_rate: 0.1,
            avg_scroll_depth: 0.7,
            user_feedback_score: Some(4.5),
        };

        pattern.update(&metrics);

        assert_eq!(pattern.total_landings, 1);
        assert!(pattern.avg_conversion_rate > 0.0);
    }

    #[tokio::test]
    async fn test_prompt_optimizer() {
        let optimizer = BsrePromptOptimizer::new();

        let result = optimizer
            .optimize_prompt("fitness", "fitness landing hero")
            .await
            .unwrap();

        assert_eq!(result.original, "fitness landing hero");
        assert!(result.confidence >= 0.0);
        assert!(result.confidence <= 1.0);
    }

    #[tokio::test]
    async fn test_landing_learning_engine() {
        let engine = LandingLearningEngine::new();

        let metrics = LandingEngagementMetrics {
            landing_id: Uuid::new_v4(),
            session_id: Uuid::new_v4(),
            blueprint: AppBlueprint {
                app_name: "Test".to_string(),
                app_type: "saas".to_string(),
                features: vec![],
                template: "default".to_string(),
                user_message: "test".to_string(),
            },
            layout_parameters: LandingLayoutParameters::default_for_domain("saas"),
            bsre_prompt: "test prompt".to_string(),
            generated_at: Utc::now(),
            page_views: 100,
            unique_visitors: 80,
            avg_time_on_page: 120.0,
            bounce_rate: 0.3,
            cta_clicks: 20,
            conversions: 8,
            conversion_rate: 0.1,
            avg_scroll_depth: 0.7,
            user_feedback_score: Some(4.5),
        };

        let result = engine.record_engagement(metrics).await;
        assert!(result.is_ok());

        let stats = engine.get_learning_stats().await;
        assert_eq!(stats.total_landings, 1);
    }
}
