//! Landing DPG Optimizer
//!
//! Integrates DPG (Differentiable Procedural Generation) with BSRE for landing asset optimization.
//! Uses gradient descent to optimize layout and visual parameters for landing pages.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)
//! Phase 2 - Optimization: T4
//!
//! Features:
//! - Natural language → DPG parameters mapping
//! - Gradient descent for layout optimization
//! - Visual loss functions (contrast, alignment, balance, readability, spacing, hierarchy)
//! - Optimizes layout and visual parameters with learnable/procedural methods

use crate::modules::landing_generator::AppBlueprint;
use rust_shared_modules::fusion::dpg_engine::{DPGEngine, DPGParameters, DPGResult, LossFunction};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{debug, info, warn};

// ============================================================================
// Landing Layout Parameters
// ============================================================================

/// Landing layout parameters optimized by DPG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandingLayoutParameters {
    /// Hero section height (0.0-1.0 relative to viewport)
    pub hero_height: f32,
    /// Feature grid columns (2-6)
    pub feature_columns: f32,
    /// Feature grid spacing (0.0-1.0)
    pub feature_spacing: f32,
    /// CTA section prominence (0.0-1.0)
    pub cta_prominence: f32,
    /// Testimonial card size (0.0-1.0)
    pub testimonial_size: f32,
    /// Color contrast ratio (0.0-1.0)
    pub color_contrast: f32,
    /// Whitespace ratio (0.0-1.0)
    pub whitespace_ratio: f32,
    /// Animation intensity (0.0-1.0)
    pub animation_intensity: f32,
    /// Font scale factor (0.5-2.0)
    pub font_scale: f32,
    /// Border radius (0.0-1.0)
    pub border_radius: f32,
}

impl LandingLayoutParameters {
    /// Convert to DPG parameter vector
    pub fn to_dpg_params(&self) -> Vec<f32> {
        vec![
            self.hero_height,
            self.feature_columns / 6.0, // Normalize to 0-1
            self.feature_spacing,
            self.cta_prominence,
            self.testimonial_size,
            self.color_contrast,
            self.whitespace_ratio,
            self.animation_intensity,
            (self.font_scale - 0.5) / 1.5, // Normalize to 0-1
            self.border_radius,
        ]
    }

    /// Convert from DPG parameter vector
    pub fn from_dpg_params(params: &[f32]) -> Self {
        Self {
            hero_height: params.get(0).copied().unwrap_or(0.6),
            feature_columns: params.get(1).copied().unwrap_or(0.5) * 6.0,
            feature_spacing: params.get(2).copied().unwrap_or(0.3),
            cta_prominence: params.get(3).copied().unwrap_or(0.7),
            testimonial_size: params.get(4).copied().unwrap_or(0.5),
            color_contrast: params.get(5).copied().unwrap_or(0.8),
            whitespace_ratio: params.get(6).copied().unwrap_or(0.4),
            animation_intensity: params.get(7).copied().unwrap_or(0.3),
            font_scale: params.get(8).copied().unwrap_or(0.5) * 1.5 + 0.5,
            border_radius: params.get(9).copied().unwrap_or(0.1),
        }
    }

    /// Default parameters for a domain
    pub fn default_for_domain(domain: &str) -> Self {
        match domain {
            "fitness" => Self {
                hero_height: 0.7,
                feature_columns: 3.0,
                feature_spacing: 0.4,
                cta_prominence: 0.8,
                testimonial_size: 0.6,
                color_contrast: 0.9,
                whitespace_ratio: 0.3,
                animation_intensity: 0.5,
                font_scale: 1.1,
                border_radius: 0.15,
            },
            "ecommerce" => Self {
                hero_height: 0.6,
                feature_columns: 4.0,
                feature_spacing: 0.3,
                cta_prominence: 0.9,
                testimonial_size: 0.5,
                color_contrast: 0.85,
                whitespace_ratio: 0.25,
                animation_intensity: 0.4,
                font_scale: 1.0,
                border_radius: 0.1,
            },
            "dashboard" | "saas" => Self {
                hero_height: 0.65,
                feature_columns: 3.0,
                feature_spacing: 0.35,
                cta_prominence: 0.75,
                testimonial_size: 0.55,
                color_contrast: 0.8,
                whitespace_ratio: 0.35,
                animation_intensity: 0.3,
                font_scale: 1.05,
                border_radius: 0.12,
            },
            "messaging" => Self {
                hero_height: 0.68,
                feature_columns: 2.0,
                feature_spacing: 0.45,
                cta_prominence: 0.7,
                testimonial_size: 0.6,
                color_contrast: 0.75,
                whitespace_ratio: 0.4,
                animation_intensity: 0.6,
                font_scale: 1.0,
                border_radius: 0.2,
            },
            _ => Self {
                hero_height: 0.65,
                feature_columns: 3.0,
                feature_spacing: 0.35,
                cta_prominence: 0.75,
                testimonial_size: 0.55,
                color_contrast: 0.8,
                whitespace_ratio: 0.35,
                animation_intensity: 0.3,
                font_scale: 1.0,
                border_radius: 0.12,
            },
        }
    }
}

// ============================================================================
// Visual Loss Functions
// ============================================================================

/// Visual loss metrics for layout optimization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualLossMetrics {
    /// Contrast loss (target: high contrast for readability)
    pub contrast_loss: f32,
    /// Alignment loss (target: elements aligned to grid)
    pub alignment_loss: f32,
    /// Balance loss (target: visual balance across sections)
    pub balance_loss: f32,
    /// Readability loss (target: optimal font sizes and spacing)
    pub readability_loss: f32,
    /// Spacing loss (target: consistent whitespace)
    pub spacing_loss: f32,
    /// Hierarchy loss (target: clear visual hierarchy)
    pub hierarchy_loss: f32,
    /// Total weighted loss
    pub total_loss: f32,
}

impl VisualLossMetrics {
    /// Calculate visual loss from layout parameters
    pub fn calculate(params: &LandingLayoutParameters) -> Self {
        // Contrast loss: penalize low contrast
        let contrast_loss = (1.0 - params.color_contrast).powi(2);

        // Alignment loss: penalize non-integer column counts
        let ideal_columns = params.feature_columns.round();
        let alignment_loss = (params.feature_columns - ideal_columns).abs() / 6.0;

        // Balance loss: penalize extreme hero heights
        let ideal_hero = 0.65;
        let balance_loss = (params.hero_height - ideal_hero).abs() / ideal_hero;

        // Readability loss: penalize extreme font scales
        let ideal_font = 1.0;
        let readability_loss = (params.font_scale - ideal_font).abs() / ideal_font;

        // Spacing loss: penalize extreme spacing
        let ideal_spacing = 0.35;
        let spacing_loss = (params.feature_spacing - ideal_spacing).abs() / ideal_spacing;

        // Hierarchy loss: penalize low CTA prominence
        let hierarchy_loss = (1.0 - params.cta_prominence).powi(2);

        // Weighted total loss
        let total_loss = contrast_loss * 0.25
            + alignment_loss * 0.15
            + balance_loss * 0.15
            + readability_loss * 0.2
            + spacing_loss * 0.15
            + hierarchy_loss * 0.1;

        Self {
            contrast_loss,
            alignment_loss,
            balance_loss,
            readability_loss,
            spacing_loss,
            hierarchy_loss,
            total_loss,
        }
    }
}

// ============================================================================
// Natural Language to DPG Parameters
// ============================================================================

/// Natural language intent for layout
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LayoutIntent {
    pub keywords: Vec<String>,
    pub desired_style: LayoutStyle,
    pub target_audience: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LayoutStyle {
    Minimal,
    Bold,
    Professional,
    Playful,
    Elegant,
    Modern,
}

impl LayoutStyle {
    /// Extract style from natural language
    pub fn from_text(text: &str) -> Self {
        let text_lower = text.to_lowercase();

        if text_lower.contains("minimal")
            || text_lower.contains("clean")
            || text_lower.contains("simple")
        {
            return Self::Minimal;
        }
        if text_lower.contains("bold")
            || text_lower.contains("strong")
            || text_lower.contains("impactful")
        {
            return Self::Bold;
        }
        if text_lower.contains("professional")
            || text_lower.contains("corporate")
            || text_lower.contains("business")
        {
            return Self::Professional;
        }
        if text_lower.contains("playful")
            || text_lower.contains("fun")
            || text_lower.contains("vibrant")
        {
            return Self::Playful;
        }
        if text_lower.contains("elegant")
            || text_lower.contains("luxury")
            || text_lower.contains("premium")
        {
            return Self::Elegant;
        }

        Self::Modern
    }

    /// Get layout parameters for this style
    pub fn to_layout_params(&self, base: &LandingLayoutParameters) -> LandingLayoutParameters {
        let mut params = base.clone();

        match self {
            LayoutStyle::Minimal => {
                params.whitespace_ratio = 0.5;
                params.animation_intensity = 0.2;
                params.border_radius = 0.05;
                params.font_scale = 0.95;
            }
            LayoutStyle::Bold => {
                params.color_contrast = 0.95;
                params.cta_prominence = 0.95;
                params.animation_intensity = 0.6;
                params.font_scale = 1.15;
            }
            LayoutStyle::Professional => {
                params.color_contrast = 0.85;
                params.whitespace_ratio = 0.35;
                params.animation_intensity = 0.25;
                params.font_scale = 1.0;
                params.border_radius = 0.08;
            }
            LayoutStyle::Playful => {
                params.animation_intensity = 0.7;
                params.border_radius = 0.25;
                params.color_contrast = 0.75;
                params.font_scale = 1.05;
            }
            LayoutStyle::Elegant => {
                params.whitespace_ratio = 0.45;
                params.animation_intensity = 0.3;
                params.border_radius = 0.15;
                params.font_scale = 1.0;
                params.color_contrast = 0.8;
            }
            LayoutStyle::Modern => {
                params.animation_intensity = 0.4;
                params.border_radius = 0.12;
                params.color_contrast = 0.85;
                params.font_scale = 1.0;
            }
        }

        params
    }
}

// ============================================================================
// Landing DPG Optimizer
// ============================================================================

/// Landing DPG Optimizer - Optimizes landing layouts using DPG
pub struct LandingDpgOptimizer {
    /// Learning rate for gradient descent
    learning_rate: f32,
    /// Number of optimization iterations
    optimization_iterations: usize,
}

impl LandingDpgOptimizer {
    /// Create new optimizer
    pub fn new(learning_rate: f32, optimization_iterations: usize) -> Self {
        Self {
            learning_rate,
            optimization_iterations,
        }
    }

    /// Optimize layout parameters for a blueprint
    pub fn optimize_layout(
        &mut self,
        blueprint: &AppBlueprint,
        user_intent: Option<&str>,
    ) -> Result<LandingLayoutParameters, String> {
        info!(
            "[LandingDpgOptimizer] Optimizing layout for: {} ({})",
            blueprint.app_name, blueprint.app_type
        );

        // Start with domain defaults
        let domain = &blueprint.app_type;
        let mut params = LandingLayoutParameters::default_for_domain(domain);

        // Apply natural language intent if provided
        if let Some(intent) = user_intent {
            let style = LayoutStyle::from_text(intent);
            params = style.to_layout_params(&params);
            debug!("[LandingDpgOptimizer] Applied style: {:?}", style);
        }

        // Convert to DPG parameters
        let dpg_params_vec = params.to_dpg_params();
        let initial_loss = VisualLossMetrics::calculate(&params).total_loss;

        debug!("[LandingDpgOptimizer] Initial loss: {:.4}", initial_loss);

        // Optimize using gradient descent
        let optimized_params = self.gradient_descent_optimization(&params)?;

        let final_loss = VisualLossMetrics::calculate(&optimized_params).total_loss;

        info!(
            "[LandingDpgOptimizer] Optimization complete: {:.4} -> {:.4}",
            initial_loss, final_loss
        );

        Ok(optimized_params)
    }

    /// Gradient descent optimization for layout parameters
    fn gradient_descent_optimization(
        &mut self,
        initial_params: &LandingLayoutParameters,
    ) -> Result<LandingLayoutParameters, String> {
        let mut params = initial_params.clone();
        let mut best_params = params.clone();
        let mut best_loss = VisualLossMetrics::calculate(&params).total_loss;

        for iteration in 0..self.optimization_iterations {
            // Calculate current loss
            let metrics = VisualLossMetrics::calculate(&params);
            let loss = metrics.total_loss;

            // Update best if improved
            if loss < best_loss {
                best_loss = loss;
                best_params = params.clone();
            }

            // Compute gradients (manual gradient computation for layout parameters)
            let gradients = self.compute_gradients(&params, &metrics);

            // Apply gradients
            params.hero_height -= self.learning_rate * gradients[0];
            params.feature_columns -= self.learning_rate * gradients[1];
            params.feature_spacing -= self.learning_rate * gradients[2];
            params.cta_prominence -= self.learning_rate * gradients[3];
            params.testimonial_size -= self.learning_rate * gradients[4];
            params.color_contrast -= self.learning_rate * gradients[5];
            params.whitespace_ratio -= self.learning_rate * gradients[6];
            params.animation_intensity -= self.learning_rate * gradients[7];
            params.font_scale -= self.learning_rate * gradients[8];
            params.border_radius -= self.learning_rate * gradients[9];

            // Clamp parameters to valid ranges
            params.hero_height = params.hero_height.clamp(0.4, 0.9);
            params.feature_columns = params.feature_columns.clamp(2.0, 6.0);
            params.feature_spacing = params.feature_spacing.clamp(0.1, 0.6);
            params.cta_prominence = params.cta_prominence.clamp(0.5, 1.0);
            params.testimonial_size = params.testimonial_size.clamp(0.3, 0.8);
            params.color_contrast = params.color_contrast.clamp(0.5, 1.0);
            params.whitespace_ratio = params.whitespace_ratio.clamp(0.1, 0.6);
            params.animation_intensity = params.animation_intensity.clamp(0.0, 1.0);
            params.font_scale = params.font_scale.clamp(0.7, 1.5);
            params.border_radius = params.border_radius.clamp(0.0, 0.3);

            if iteration % 10 == 0 {
                debug!(
                    "[LandingDpgOptimizer] Iteration {}: loss={:.4}",
                    iteration, loss
                );
            }
        }

        Ok(best_params)
    }

    /// Compute gradients for layout parameters
    fn compute_gradients(
        &self,
        params: &LandingLayoutParameters,
        metrics: &VisualLossMetrics,
    ) -> Vec<f32> {
        // Numerical gradient approximation
        let epsilon = 1e-4;
        let mut gradients = vec![0.0; 10];

        let params_vec = params.to_dpg_params();

        for i in 0..10 {
            let mut params_plus = params.clone();
            let mut params_vec_plus = params_vec.clone();
            params_vec_plus[i] += epsilon;
            params_plus = LandingLayoutParameters::from_dpg_params(&params_vec_plus);

            let loss_plus = VisualLossMetrics::calculate(&params_plus).total_loss;

            let mut params_minus = params.clone();
            let mut params_vec_minus = params_vec.clone();
            params_vec_minus[i] -= epsilon;
            params_minus = LandingLayoutParameters::from_dpg_params(&params_vec_minus);

            let loss_minus = VisualLossMetrics::calculate(&params_minus).total_loss;

            gradients[i] = (loss_plus - loss_minus) / (2.0 * epsilon);
        }

        gradients
    }

    /// Get BSRE generation parameters from optimized layout
    pub fn to_bsre_params(&self, params: &LandingLayoutParameters) -> HashMap<String, f32> {
        let mut bsre_params = HashMap::new();

        bsre_params.insert("plasma_intensity".to_string(), params.animation_intensity);
        bsre_params.insert("voronoi_intensity".to_string(), params.color_contrast * 0.7);
        bsre_params.insert("noise_intensity".to_string(), 1.0 - params.whitespace_ratio);
        bsre_params.insert("anim_speed".to_string(), params.animation_intensity * 2.0);

        bsre_params
    }

    /// Generate BSRE prompt from layout parameters
    pub fn generate_bsre_prompt(
        &self,
        blueprint: &AppBlueprint,
        params: &LandingLayoutParameters,
    ) -> String {
        let style_desc = if params.animation_intensity > 0.6 {
            "dynamic animated"
        } else if params.animation_intensity < 0.3 {
            "static minimalist"
        } else {
            "balanced modern"
        };

        let contrast_desc = if params.color_contrast > 0.8 {
            "high contrast"
        } else if params.color_contrast < 0.6 {
            "soft muted"
        } else {
            "moderate contrast"
        };

        format!(
            "{} {} landing hero, {} style, {}, for {} app",
            blueprint.app_name, blueprint.app_type, style_desc, contrast_desc, blueprint.app_type
        )
    }
}

impl Default for LandingDpgOptimizer {
    fn default() -> Self {
        Self::new(0.01, 50)
    }
}

// ============================================================================
// Optimization Result
// ============================================================================

/// Result of DPG optimization
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DpgOptimizationResult {
    /// Optimized layout parameters
    pub layout_parameters: LandingLayoutParameters,
    /// Visual loss metrics
    pub loss_metrics: VisualLossMetrics,
    /// BSRE generation parameters
    pub bsre_params: HashMap<String, f32>,
    /// BSRE prompt
    pub bsre_prompt: String,
    /// Optimization iterations performed
    pub iterations: usize,
    /// Total optimization time (ms)
    pub optimization_time_ms: u64,
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_layout_parameters_conversion() {
        let params = LandingLayoutParameters::default_for_domain("fitness");
        let dpg_vec = params.to_dpg_params();
        let restored = LandingLayoutParameters::from_dpg_params(&dpg_vec);

        assert!((params.hero_height - restored.hero_height).abs() < 1e-6);
        assert!((params.feature_columns - restored.feature_columns).abs() < 1e-6);
    }

    #[test]
    fn test_visual_loss_calculation() {
        let params = LandingLayoutParameters::default_for_domain("ecommerce");
        let metrics = VisualLossMetrics::calculate(&params);

        assert!(metrics.total_loss >= 0.0);
        assert!(metrics.contrast_loss >= 0.0);
        assert!(metrics.total_loss <= 1.0);
    }

    #[test]
    fn test_layout_style_extraction() {
        let style = LayoutStyle::from_text("I want a minimal clean design");
        assert_eq!(style, LayoutStyle::Minimal);

        let style = LayoutStyle::from_text("Make it bold and impactful");
        assert_eq!(style, LayoutStyle::Bold);
    }

    #[test]
    fn test_dpg_optimizer() {
        let mut optimizer = LandingDpgOptimizer::new(0.01, 10);

        let blueprint = AppBlueprint {
            app_name: "TestApp".to_string(),
            app_type: "saas".to_string(),
            features: vec!["auth".to_string()],
            template: "default".to_string(),
            user_message: "professional design".to_string(),
        };

        let result = optimizer.optimize_layout(&blueprint, Some("professional design"));

        assert!(result.is_ok());
        let params = result.unwrap();
        assert!(params.hero_height > 0.0);
        assert!(params.hero_height < 1.0);
    }

    #[test]
    fn test_bsre_params_generation() {
        let optimizer = LandingDpgOptimizer::default();
        let params = LandingLayoutParameters::default_for_domain("fitness");

        let bsre_params = optimizer.to_bsre_params(&params);

        assert!(bsre_params.contains_key("plasma_intensity"));
        assert!(bsre_params.contains_key("voronoi_intensity"));
    }
}
