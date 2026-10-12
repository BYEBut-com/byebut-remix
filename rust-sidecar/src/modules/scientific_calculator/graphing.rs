//! Graphing Calculator Mode - 2D function plotting
//!
//! Implements:
//! - 2D function plotting
//! - Graph evaluation
//! - Plot metadata
//! - Export representations

use super::types::{CalculatorInput, CalculatorOutput};
use std::time::Instant;

/// Graph configuration
#[derive(Debug, Clone)]
pub struct GraphConfig {
    pub x_min: f64,
    pub x_max: f64,
    pub y_min: f64,
    pub y_max: f64,
    pub resolution: usize,
}

impl Default for GraphConfig {
    fn default() -> Self {
        Self {
            x_min: -10.0,
            x_max: 10.0,
            y_min: -10.0,
            y_max: 10.0,
            resolution: 1000,
        }
    }
}

/// Plot result with metadata
#[derive(Debug, Clone)]
pub struct PlotResult {
    pub points: Vec<(f64, f64)>,
    pub metadata: PlotMetadata,
}

/// Plot metadata
#[derive(Debug, Clone)]
pub struct PlotMetadata {
    pub function: String,
    pub x_range: (f64, f64),
    pub y_range: (f64, f64),
    pub point_count: usize,
}

/// Calculate graph
pub fn calculate_graph(input: &CalculatorInput) -> Result<CalculatorOutput, String> {
    let start = Instant::now();

    // Validate input
    if input.expression.trim().is_empty() {
        return Err("Expression cannot be empty".to_string());
    }

    // Create default graph config
    let config = GraphConfig::default();

    // Generate plot
    let plot = generate_plot(&input.expression, &config)?;

    // Create output with plot data in result field
    let output = CalculatorOutput::new(
        plot.points.len() as f64, // Use point count as numeric result
        input.expression.clone(),
        start.elapsed().as_millis() as u64,
    );

    Ok(output)
}

/// Generate plot points
fn generate_plot(expression: &str, config: &GraphConfig) -> Result<PlotResult, String> {
    let mut points = Vec::with_capacity(config.resolution);

    let x_step = (config.x_max - config.x_min) / config.resolution as f64;

    for i in 0..=config.resolution {
        let x = config.x_min + (i as f64) * x_step;
        let y = evaluate_function(expression, x)?;
        points.push((x, y));
    }

    // Calculate y range from points
    let y_values: Vec<f64> = points.iter().map(|(_, y)| *y).collect();
    let y_min = y_values.iter().cloned().fold(f64::INFINITY, f64::min);
    let y_max = y_values.iter().cloned().fold(f64::NEG_INFINITY, f64::max);

    let metadata = PlotMetadata {
        function: expression.to_string(),
        x_range: (config.x_min, config.x_max),
        y_range: (y_min, y_max),
        point_count: points.len(),
    };

    Ok(PlotResult { points, metadata })
}

/// Evaluate function at x using scientific expression engine
fn evaluate_function(expression: &str, x: f64) -> Result<f64, String> {
    let x_str = format!("({})", x);
    let mut replaced = String::new();
    let chars: Vec<char> = expression.chars().collect();
    let len = chars.len();
    let mut i = 0;

    while i < len {
        let c = chars[i];
        if c == 'x' || c == 'X' {
            let prev_alpha = if i > 0 {
                chars[i - 1].is_alphabetic()
            } else {
                false
            };
            let next_alpha = if i + 1 < len {
                chars[i + 1].is_alphabetic()
            } else {
                false
            };
            if !prev_alpha && !next_alpha {
                replaced.push_str(&x_str);
                i += 1;
                continue;
            }
        }
        replaced.push(c);
        i += 1;
    }

    super::scientific::evaluate_scientific_expression(&replaced, super::AngleMode::Radians)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_graph_config_default() {
        let config = GraphConfig::default();
        assert_eq!(config.x_min, -10.0);
        assert_eq!(config.x_max, 10.0);
        assert_eq!(config.resolution, 1000);
    }

    #[test]
    fn test_evaluate_function() {
        assert!((evaluate_function("x", 5.0).unwrap() - 5.0).abs() < 0.001);
        assert!((evaluate_function("sin(x)", 0.0).unwrap() - 0.0).abs() < 0.001);
        assert!((evaluate_function("x^2 + 1", 3.0).unwrap() - 10.0).abs() < 0.001);
        assert!((evaluate_function("2 * cos(x)", 0.0).unwrap() - 2.0).abs() < 0.001);
    }
}
