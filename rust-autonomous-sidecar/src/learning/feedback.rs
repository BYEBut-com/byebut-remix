//! Feedback Loop & Agent Suggestion Engine

use super::metrics::{ExecutionMetrics, LearningMetrics, MetricsCollector};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::Mutex;

pub struct FeedbackLoop {
    metrics_collector: Arc<Mutex<MetricsCollector>>,
}

impl FeedbackLoop {
    pub fn new(metrics_file: PathBuf) -> Self {
        Self {
            metrics_collector: Arc::new(Mutex::new(MetricsCollector::new(metrics_file))),
        }
    }

    pub async fn record_execution(&self, metrics: ExecutionMetrics) {
        let mut collector = self.metrics_collector.lock().await;
        collector.record_execution(metrics);
    }

    pub async fn get_learning_metrics(&self) -> LearningMetrics {
        let collector = self.metrics_collector.lock().await;
        collector.get_learning_metrics()
    }

    pub async fn get_agent_suggestion(&self, task_type: &str) -> Option<String> {
        let metrics = self.get_learning_metrics().await;

        let normalized = task_type.to_lowercase();
        let best_agent = metrics
            .agent_performance
            .values()
            .filter(|ap| ap.agent_name.to_lowercase().contains(&normalized))
            .max_by(|a, b| {
                a.success_rate
                    .partial_cmp(&b.success_rate)
                    .unwrap_or(std::cmp::Ordering::Equal)
            });

        best_agent.map(|ap| ap.agent_name.clone())
    }
}
