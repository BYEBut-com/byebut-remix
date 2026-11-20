//! Continuous Improvement Module
//!
//! Enables agents to continuously improve:
//! - Kaizen (continuous improvement)
//! - Iterative optimization
//! - Performance tracking
//! - Benchmarking
//! - Excellence pursuit

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Improvement metric
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImprovementMetric {
    pub metric_id: String,
    pub name: String,
    pub current_value: f64,
    pub target_value: f64,
    pub historical_values: Vec<f64>,
    pub trend: ImprovementTrend,
}

/// Improvement trend
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ImprovementTrend {
    Improving,
    Stable,
    Declining,
    Volatile,
}

/// Improvement initiative
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImprovementInitiative {
    pub initiative_id: String,
    pub description: String,
    pub priority: Priority,
    pub status: InitiativeStatus,
    pub impact: f64,
}

/// Priority level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum Priority {
    Critical,
    High,
    Medium,
    Low,
}

/// Initiative status
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum InitiativeStatus {
    Proposed,
    InProgress,
    Completed,
    Abandoned,
}

/// Continuous improver
pub struct ContinuousImprover {
    pub metrics: HashMap<String, ImprovementMetric>,
    pub initiatives: HashMap<String, ImprovementInitiative>,
    pub improvements_log: Vec<ImprovementLog>,
}

/// Improvement log
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImprovementLog {
    pub timestamp: i64,
    pub metric_id: String,
    pub old_value: f64,
    pub new_value: f64,
    pub improvement_percent: f64,
}

impl ContinuousImprover {
    pub fn new() -> Self {
        Self {
            metrics: HashMap::new(),
            initiatives: HashMap::new(),
            improvements_log: vec![],
        }
    }

    pub fn track_metric(&mut self, metric: ImprovementMetric) {
        self.metrics.insert(metric.metric_id.clone(), metric);
    }

    pub fn update_metric(&mut self, metric_id: &str, new_value: f64) {
        if let Some(metric) = self.metrics.get_mut(metric_id) {
            let old_value = metric.current_value;
            metric.current_value = new_value;
            metric.historical_values.push(new_value);
            
            metric.trend = Self::calculate_trend(&metric.historical_values);
            
            let improvement_percent = if old_value > 0.0 {
                ((new_value - old_value) / old_value) * 100.0
            } else {
                0.0
            };
            
            self.improvements_log.push(ImprovementLog {
                timestamp: chrono::Utc::now().timestamp(),
                metric_id: metric_id.to_string(),
                old_value,
                new_value,
                improvement_percent,
            });
        }
    }

    pub fn propose_initiative(&mut self, initiative: ImprovementInitiative) {
        self.initiatives.insert(initiative.initiative_id.clone(), initiative);
    }

    pub fn complete_initiative(&mut self, initiative_id: &str) {
        if let Some(initiative) = self.initiatives.get_mut(initiative_id) {
            initiative.status = InitiativeStatus::Completed;
        }
    }

    pub fn get_improvement_rate(&self, metric_id: &str) -> f64 {
        if let Some(metric) = self.metrics.get(metric_id) {
            if metric.historical_values.len() < 2 {
                return 0.0;
            }
            
            let first = metric.historical_values.first().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
            let last = metric.historical_values.last().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
            
            if *first > 0.0 {
                ((last - first) / first) * 100.0
            } else {
                0.0
            }
        } else {
            0.0
        }
    }

    pub fn identify_improvement_opportunities(&self) -> Vec<ImprovementInitiative> {
        self.initiatives
            .values()
            .filter(|i| i.status == InitiativeStatus::Proposed && i.impact > 0.5)
            .cloned()
            .collect()
    }

    fn calculate_trend(values: &[f64]) -> ImprovementTrend {
        if values.len() < 3 {
            return ImprovementTrend::Stable;
        }
        
        let recent: Vec<f64> = values.iter().rev().take(5).cloned().collect();
        let avg_recent: f64 = recent.iter().sum::<f64>() / recent.len() as f64;
        let avg_earlier: f64 = values.iter().take(values.len() - 5).sum::<f64>() / (values.len() - 5) as f64;
        
        let diff = avg_recent - avg_earlier;
        let volatility = calculate_volatility(&recent);
        
        if volatility > 0.3 {
            ImprovementTrend::Volatile
        } else if diff > 0.05 {
            ImprovementTrend::Improving
        } else if diff < -0.05 {
            ImprovementTrend::Declining
        } else {
            ImprovementTrend::Stable
        }
    }
}

fn calculate_volatility(values: &[f64]) -> f64 {
    if values.len() < 2 {
        return 0.0;
    }
    
    let mean: f64 = values.iter().sum::<f64>() / values.len() as f64;
    let variance: f64 = values.iter()
        .map(|v| (v - mean).powi(2))
        .sum::<f64>() / values.len() as f64;
    
    variance.sqrt()
}

impl Default for ContinuousImprover {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_continuous_improver() {
        let mut improver = ContinuousImprover::new();
        let metric = ImprovementMetric {
            metric_id: "test-metric".to_string(),
            name: "Test Metric".to_string(),
            current_value: 0.5,
            target_value: 1.0,
            historical_values: vec![0.5],
            trend: ImprovementTrend::Stable,
        };
        improver.track_metric(metric);
        assert_eq!(improver.metrics.len(), 1);
    }
}
