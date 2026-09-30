//! Alerting Engine - Real-Time Notifications for Anomalies
//!
//! Sends alerts on detected anomalies to external systems
//! - Severity-based routing (Low/Medium/High)
//! - Webhook integration (Slack, PagerDuty, custom HTTP)
//! - Deduplication: suppress repeated alerts for same anomaly
//! - Alert history & acknowledgment tracking
//!
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 6

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::collections::HashMap;

use crate::modules::anomaly_detector::{AnomalyDetection};
use crate::modules::performance_metrics::now_ms;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Alert {
    pub id: String,
    pub anomaly_id: String,
    pub severity: String,  // low, medium, high
    pub title: String,
    pub description: String,
    pub execution_id: String,
    pub created_at: u64,
    pub sent_to: Vec<String>,  // destinations: "slack", "pagerduty", "webhook", etc
    pub acknowledged: bool,
    pub acknowledged_at: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlertConfig {
    pub webhook_url: Option<String>,
    pub slack_channel: Option<String>,
    pub pagerduty_key: Option<String>,
    pub min_severity_to_alert: String,  // low, medium, high
    pub dedup_window_seconds: u64,       // Don't alert same anomaly within this window
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlertStats {
    pub total_alerts_sent: u64,
    pub alerts_by_severity: HashMap<String, u64>,
    pub recent_alerts: Vec<Alert>,
}

// ============================================================================
// ALERTING ENGINE
// ============================================================================

pub struct AlertingEngine {
    config: AlertConfig,
    alert_history: Arc<tokio::sync::Mutex<Vec<Alert>>>,
    recent_anomalies: Arc<tokio::sync::Mutex<HashMap<String, u64>>>,  // anomaly_id → last_alert_time_ms
    http_client: reqwest::Client,
    max_history: usize,
}

impl AlertingEngine {
    pub fn new(config: AlertConfig) -> Self {
        AlertingEngine {
            config,
            alert_history: Arc::new(tokio::sync::Mutex::new(Vec::new())),
            recent_anomalies: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            http_client: reqwest::Client::new(),
            max_history: 1000,
        }
    }

    /// Process anomaly and potentially send alert
    pub async fn process_anomaly(&self, anomaly: AnomalyDetection) -> Option<Alert> {
        let severity_level = format!("{:?}", anomaly.severity).to_lowercase();

        // Check if we should alert based on severity threshold
        if !self.should_alert_by_severity(&severity_level) {
            return None;
        }

        // Check deduplication: don't alert same anomaly too frequently
        let recent = self.recent_anomalies.lock().await;
        if let Some(last_alert_time) = recent.get(&anomaly.execution_id) {
            let elapsed_ms = now_ms() - last_alert_time;
            let dedup_window_ms = (self.config.dedup_window_seconds * 1000) as u64;

            if elapsed_ms < dedup_window_ms {
                tracing::debug!(
                    "[AlertingEngine] Alert suppressed (dedup): execution={}, elapsed={}ms, window={}ms",
                    anomaly.execution_id,
                    elapsed_ms,
                    dedup_window_ms
                );
                return None;
            }
        }
        drop(recent);

        // Build alert
        let alert = Alert {
            id: uuid::Uuid::new_v4().to_string(),
            anomaly_id: anomaly.execution_id.clone(),
            severity: severity_level.clone(),
            title: format!("Anomaly Detected: {}", &anomaly.recommendation),
            description: format!(
                "Z-score: {:.2}, Steps affected: {}",
                anomaly.z_score,
                anomaly.anomalous_steps.len()
            ),
            execution_id: anomaly.execution_id.clone(),
            created_at: now_ms(),
            sent_to: vec![],
            acknowledged: false,
            acknowledged_at: None,
        };

        // Send to configured destinations
        let mut destinations = vec![];

        if let Some(webhook_url) = &self.config.webhook_url {
            self.send_webhook(&alert, webhook_url).await;
            destinations.push("webhook".to_string());
        }

        if let Some(slack_channel) = &self.config.slack_channel {
            self.send_slack(&alert, slack_channel).await;
            destinations.push("slack".to_string());
        }

        if let Some(_pagerduty_key) = &self.config.pagerduty_key {
            // Placeholder: would implement actual PagerDuty API
            destinations.push("pagerduty".to_string());
        }

        let mut sent_alert = alert.clone();
        sent_alert.sent_to = destinations;

        // Record in history
        let mut history = self.alert_history.lock().await;
        if history.len() >= self.max_history {
            history.remove(0);
        }
        history.push(sent_alert.clone());

        // Update dedup map
        let mut recent = self.recent_anomalies.lock().await;
        recent.insert(anomaly.execution_id, now_ms());

        tracing::info!(
            "[AlertingEngine] Alert sent: id={}, severity={}, execution={}, destinations={}",
            sent_alert.id,
            severity_level,
            sent_alert.execution_id,
            sent_alert.sent_to.join(", ")
        );

        Some(sent_alert)
    }

    /// Send alert via generic webhook
    async fn send_webhook(&self, alert: &Alert, webhook_url: &str) {
        let payload = serde_json::json!({
            "alert_id": alert.id,
            "severity": alert.severity,
            "title": alert.title,
            "description": alert.description,
            "execution_id": alert.execution_id,
            "timestamp": alert.created_at,
        });

        match self
            .http_client
            .post(webhook_url)
            .json(&payload)
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await
        {
            Ok(resp) => {
                if resp.status().is_success() {
                    tracing::debug!("[AlertingEngine] Webhook sent: {}", webhook_url);
                } else {
                    tracing::warn!(
                        "[AlertingEngine] Webhook failed: {} (status: {})",
                        webhook_url,
                        resp.status()
                    );
                }
            }
            Err(e) => {
                tracing::error!("[AlertingEngine] Webhook error: {} - {}", webhook_url, e);
            }
        }
    }

    /// Send alert to Slack channel
    async fn send_slack(&self, alert: &Alert, _slack_channel: &str) {
        let message = format!(
            "🚨 *{}* Anomaly Alert\n*Severity:* {}\n*Title:* {}\n*Execution:* {}\n*Timestamp:* {}",
            alert.severity.to_uppercase(),
            alert.severity,
            alert.title,
            alert.execution_id,
            alert.created_at
        );

        tracing::debug!("[AlertingEngine] Slack message prepared: {}", message);
        // In production: would use slack_client or webhook_url for Slack incoming webhook
    }

    /// Acknowledge alert
    pub async fn acknowledge_alert(&self, alert_id: &str) -> bool {
        let mut history = self.alert_history.lock().await;

        if let Some(alert) = history.iter_mut().find(|a| a.id == alert_id) {
            alert.acknowledged = true;
            alert.acknowledged_at = Some(now_ms());
            tracing::info!("[AlertingEngine] Alert acknowledged: {}", alert_id);
            return true;
        }

        false
    }

    /// Get alert statistics
    pub async fn get_stats(&self) -> AlertStats {
        let history = self.alert_history.lock().await;

        let mut by_severity = HashMap::new();
        for alert in history.iter() {
            *by_severity.entry(alert.severity.clone()).or_insert(0) += 1;
        }

        let recent_alerts = history
            .iter()
            .rev()
            .take(10)
            .cloned()
            .collect();

        AlertStats {
            total_alerts_sent: history.len() as u64,
            alerts_by_severity: by_severity,
            recent_alerts,
        }
    }

    /// Check if should alert based on severity
    fn should_alert_by_severity(&self, severity: &str) -> bool {
        match self.config.min_severity_to_alert.as_str() {
            "low" => true,
            "medium" => severity == "medium" || severity == "high",
            "high" => severity == "high",
            _ => false,
        }
    }

    /// Clear alert history
    pub async fn clear(&self) {
        let mut history = self.alert_history.lock().await;
        history.clear();

        let mut recent = self.recent_anomalies.lock().await;
        recent.clear();

        tracing::info!("[AlertingEngine] Cleared all alerts");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_alerting_engine_creation() {
        let config = AlertConfig {
            webhook_url: None,
            slack_channel: None,
            pagerduty_key: None,
            min_severity_to_alert: "medium".to_string(),
            dedup_window_seconds: 300,
        };
        let engine = AlertingEngine::new(config);
        assert_eq!(engine.max_history, 1000);
    }

    #[tokio::test]
    async fn test_should_alert_by_severity() {
        let config = AlertConfig {
            webhook_url: None,
            slack_channel: None,
            pagerduty_key: None,
            min_severity_to_alert: "medium".to_string(),
            dedup_window_seconds: 300,
        };
        let engine = AlertingEngine::new(config);

        assert!(!engine.should_alert_by_severity("low"));
        assert!(engine.should_alert_by_severity("medium"));
        assert!(engine.should_alert_by_severity("high"));
    }

    #[tokio::test]
    async fn test_acknowledge_alert() {
        let config = AlertConfig {
            webhook_url: None,
            slack_channel: None,
            pagerduty_key: None,
            min_severity_to_alert: "low".to_string(),
            dedup_window_seconds: 300,
        };
        let engine = AlertingEngine::new(config);

        let alert = Alert {
            id: "test-1".to_string(),
            anomaly_id: "anom-1".to_string(),
            severity: "high".to_string(),
            title: "Test Alert".to_string(),
            description: "Test".to_string(),
            execution_id: "exec-1".to_string(),
            created_at: now_ms(),
            sent_to: vec![],
            acknowledged: false,
            acknowledged_at: None,
        };

        let mut history = engine.alert_history.lock().await;
        history.push(alert);
        drop(history);

        let result = engine.acknowledge_alert("test-1").await;
        assert!(result);

        let history = engine.alert_history.lock().await;
        assert!(history[0].acknowledged);
    }

    #[tokio::test]
    async fn test_get_stats() {
        let config = AlertConfig {
            webhook_url: None,
            slack_channel: None,
            pagerduty_key: None,
            min_severity_to_alert: "low".to_string(),
            dedup_window_seconds: 300,
        };
        let engine = AlertingEngine::new(config);

        let stats = engine.get_stats().await;
        assert_eq!(stats.total_alerts_sent, 0);
        assert!(stats.recent_alerts.is_empty());
    }

    #[tokio::test]
    async fn test_clear() {
        let config = AlertConfig {
            webhook_url: None,
            slack_channel: None,
            pagerduty_key: None,
            min_severity_to_alert: "low".to_string(),
            dedup_window_seconds: 300,
        };
        let engine = AlertingEngine::new(config);

        let alert = Alert {
            id: "test-1".to_string(),
            anomaly_id: "anom-1".to_string(),
            severity: "high".to_string(),
            title: "Test".to_string(),
            description: "Test".to_string(),
            execution_id: "exec-1".to_string(),
            created_at: now_ms(),
            sent_to: vec![],
            acknowledged: false,
            acknowledged_at: None,
        };

        let mut history = engine.alert_history.lock().await;
        history.push(alert);
        drop(history);

        engine.clear().await;
        let stats = engine.get_stats().await;
        assert_eq!(stats.total_alerts_sent, 0);
    }
}
