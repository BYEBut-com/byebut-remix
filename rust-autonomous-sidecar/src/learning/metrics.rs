//! Execution Metrics & Learning System

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionMetrics {
    pub agent_name: String,
    pub task_type: String,
    pub success: bool,
    pub execution_time_ms: u64,
    pub timestamp: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningMetrics {
    pub total_executions: usize,
    pub successful_executions: usize,
    pub failed_executions: usize,
    pub success_rate: f64,
    pub average_execution_time_ms: f64,
    pub agent_performance: HashMap<String, AgentPerformance>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPerformance {
    pub agent_name: String,
    pub total_executions: usize,
    pub successful_executions: usize,
    pub success_rate: f64,
    pub average_execution_time_ms: f64,
    pub last_execution: String,
}

pub struct MetricsCollector {
    metrics_file: PathBuf,
    execution_history: Vec<ExecutionMetrics>,
}

impl MetricsCollector {
    pub fn new(metrics_file: PathBuf) -> Self {
        let execution_history = if metrics_file.exists() {
            fs::read_to_string(&metrics_file)
                .ok()
                .and_then(|content| serde_json::from_str(&content).ok())
                .unwrap_or_default()
        } else {
            Vec::new()
        };

        Self {
            metrics_file,
            execution_history,
        }
    }

    pub fn record_execution(&mut self, metrics: ExecutionMetrics) {
        self.execution_history.push(metrics);
        self.save();
    }

    pub fn get_learning_metrics(&self) -> LearningMetrics {
        let total = self.execution_history.len();
        let successful = self.execution_history.iter().filter(|m| m.success).count();
        let failed = total.saturating_sub(successful);
        let success_rate = if total > 0 {
            successful as f64 / total as f64
        } else {
            0.0
        };
        let avg_time = if total > 0 {
            self.execution_history.iter().map(|m| m.execution_time_ms).sum::<u64>() as f64 / total as f64
        } else {
            0.0
        };

        let mut agent_performance: HashMap<String, AgentPerformance> = HashMap::new();

        let agents: std::collections::HashSet<String> = self
            .execution_history
            .iter()
            .map(|m| m.agent_name.clone())
            .collect();

        for agent in agents {
            let agent_metrics: Vec<_> = self
                .execution_history
                .iter()
                .filter(|m| m.agent_name == agent)
                .collect();

            let agent_total = agent_metrics.len();
            let agent_successful = agent_metrics.iter().filter(|m| m.success).count();
            let agent_success_rate = if agent_total > 0 {
                agent_successful as f64 / agent_total as f64
            } else {
                0.0
            };
            let agent_avg_time = if agent_total > 0 {
                agent_metrics.iter().map(|m| m.execution_time_ms).sum::<u64>() as f64 / agent_total as f64
            } else {
                0.0
            };
            let last_execution = agent_metrics
                .last()
                .map(|m| m.timestamp.clone())
                .unwrap_or_default();

            agent_performance.insert(
                agent.clone(),
                AgentPerformance {
                    agent_name: agent.clone(),
                    total_executions: agent_total,
                    successful_executions: agent_successful,
                    success_rate: agent_success_rate,
                    average_execution_time_ms: agent_avg_time,
                    last_execution,
                },
            );
        }

        LearningMetrics {
            total_executions: total,
            successful_executions: successful,
            failed_executions: failed,
            success_rate,
            average_execution_time_ms: avg_time,
            agent_performance,
        }
    }

    fn save(&self) {
        if let Some(parent) = self.metrics_file.parent() {
            if !parent.as_os_str().is_empty() {
                let _ = fs::create_dir_all(parent);
            }
        }
        if let Ok(serialized) = serde_json::to_string_pretty(&self.execution_history) {
            let _ = fs::write(&self.metrics_file, serialized);
        }
    }
}
