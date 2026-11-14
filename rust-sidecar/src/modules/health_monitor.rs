//! Health Monitor - Real-time health monitoring for deployments
//!
//! Provides continuous health monitoring:
//! - Health checks at configurable intervals
//! - Anomaly detection using Z-score
//! - Metrics collection (latency, error rate, uptime)
//! - Alerts to SelfHealingOrchestrator
//! - Deployment health tracking

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{info, warn};

/// Health status of a deployment
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum HealthStatus {
    Healthy,
    Degraded,
    Unhealthy,
    Unknown,
}

/// Deployment health metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentHealth {
    pub deployment_id: String,
    pub status: HealthStatus,
    pub uptime_percent: f64,
    pub error_rate: f64,
    pub avg_latency_ms: f64,
    pub last_check: DateTime<Utc>,
    pub consecutive_failures: u32,
    pub last_error: Option<String>,
}

/// Health check result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthCheckResult {
    pub deployment_id: String,
    pub healthy: bool,
    pub latency_ms: u64,
    pub error: Option<String>,
    pub timestamp: DateTime<Utc>,
}

/// Health monitor configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthMonitorConfig {
    pub check_interval_seconds: u64,
    pub anomaly_threshold: f64, // Z-score threshold for anomaly detection
    pub max_consecutive_failures: u32,
    pub latency_threshold_ms: u64,
    pub error_rate_threshold: f64,
}

impl Default for HealthMonitorConfig {
    fn default() -> Self {
        Self {
            check_interval_seconds: 30,
            anomaly_threshold: 2.0, // 2 standard deviations
            max_consecutive_failures: 3,
            latency_threshold_ms: 5000,
            error_rate_threshold: 0.05, // 5% error rate
        }
    }
}

/// Health monitor
pub struct HealthMonitor {
    deployments: Arc<RwLock<HashMap<String, DeploymentHealth>>>,
    config: HealthMonitorConfig,
    historical_metrics: Arc<RwLock<HashMap<String, Vec<f64>>>>,
}

impl HealthMonitor {
    /// Create a new health monitor
    pub fn new(config: HealthMonitorConfig) -> Self {
        Self {
            deployments: Arc::new(RwLock::new(HashMap::new())),
            config,
            historical_metrics: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Register a deployment for monitoring
    pub fn register_deployment(&self, deployment_id: String) {
        let mut deployments = self.deployments.write().unwrap_or_else(|e| e.into_inner());
        deployments.insert(
            deployment_id.clone(),
            DeploymentHealth {
                deployment_id: deployment_id.clone(),
                status: HealthStatus::Unknown,
                uptime_percent: 100.0,
                error_rate: 0.0,
                avg_latency_ms: 0.0,
                last_check: Utc::now(),
                consecutive_failures: 0,
                last_error: None,
            },
        );
        info!("[HealthMonitor] Registered deployment: {}", deployment_id);
    }

    /// Unregister a deployment
    pub fn unregister_deployment(&self, deployment_id: &str) {
        let mut deployments = self.deployments.write().unwrap_or_else(|e| e.into_inner());
        deployments.remove(deployment_id);
        info!("[HealthMonitor] Unregistered deployment: {}", deployment_id);
    }

    /// Perform a health check on a deployment
    pub fn health_check(&self, deployment_id: &str) -> HealthCheckResult {
        // Placeholder implementation - in real system, this would make HTTP requests
        // to the deployment's health endpoint
        let start = std::time::Instant::now();

        // Simulate health check
        let healthy = true; // Placeholder
        let latency_ms = start.elapsed().as_millis() as u64;
        let error = None;

        let result = HealthCheckResult {
            deployment_id: deployment_id.to_string(),
            healthy,
            latency_ms,
            error,
            timestamp: Utc::now(),
        };

        // Update deployment health
        self.update_deployment_health(deployment_id, &result);

        result
    }

    /// Update deployment health based on check result
    fn update_deployment_health(&self, deployment_id: &str, result: &HealthCheckResult) {
        let mut deployments = self.deployments.write().unwrap_or_else(|e| e.into_inner());

        if let Some(health) = deployments.get_mut(deployment_id) {
            health.last_check = result.timestamp;
            health.avg_latency_ms = result.latency_ms as f64;

            if result.healthy {
                health.consecutive_failures = 0;
                health.status = HealthStatus::Healthy;
                health.last_error = None;
            } else {
                health.consecutive_failures += 1;
                health.status =
                    if health.consecutive_failures >= self.config.max_consecutive_failures {
                        HealthStatus::Unhealthy
                    } else {
                        HealthStatus::Degraded
                    };
                health.last_error = result.error.clone();
            }

            // Calculate error rate (simplified)
            health.error_rate = if health.consecutive_failures > 0 {
                health.consecutive_failures as f64 / 10.0 // Placeholder calculation
            } else {
                0.0
            };

            // Calculate uptime (simplified)
            health.uptime_percent = if health.status == HealthStatus::Healthy {
                100.0
            } else {
                100.0 - (health.error_rate * 100.0)
            };
        }
    }

    /// Get health status of a deployment
    pub fn get_deployment_health(&self, deployment_id: &str) -> Option<DeploymentHealth> {
        let deployments = self.deployments.read().unwrap_or_else(|e| e.into_inner());
        deployments.get(deployment_id).cloned()
    }

    /// Get all deployments health
    pub fn get_all_deployments_health(&self) -> Vec<DeploymentHealth> {
        let deployments = self.deployments.read().unwrap_or_else(|e| e.into_inner());
        deployments.values().cloned().collect()
    }

    /// Check for anomalies in metrics
    pub fn detect_anomaly(&self, deployment_id: &str, metric_value: f64) -> bool {
        let mut historical = self
            .historical_metrics
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let metrics = historical.entry(deployment_id.to_string()).or_default();

        // Add new metric
        metrics.push(metric_value);

        // Keep only last 100 data points
        if metrics.len() > 100 {
            metrics.remove(0);
        }

        // Calculate mean and standard deviation
        if metrics.len() < 5 {
            return false; // Not enough data
        }

        let mean: f64 = metrics.iter().sum::<f64>() / metrics.len() as f64;
        let variance: f64 =
            metrics.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / metrics.len() as f64;
        let std_dev = variance.sqrt();

        // Calculate Z-score
        let z_score = if std_dev > 0.0 {
            (metric_value - mean) / std_dev
        } else {
            0.0
        };

        // Check if anomaly
        let is_anomaly = z_score.abs() > self.config.anomaly_threshold;

        if is_anomaly {
            warn!(
                "[HealthMonitor] Anomaly detected for {}: value={}, z-score={}",
                deployment_id, metric_value, z_score
            );
        }

        is_anomaly
    }

    /// Get deployments that need healing
    pub fn get_unhealthy_deployments(&self) -> Vec<String> {
        let deployments = self.deployments.read().unwrap_or_else(|e| e.into_inner());
        deployments
            .iter()
            .filter(|(_, health)| health.status == HealthStatus::Unhealthy)
            .map(|(id, _)| id.clone())
            .collect()
    }

    /// Start continuous health monitoring (would run in background task)
    pub fn start_monitoring(&self) {
        info!("[HealthMonitor] Starting continuous health monitoring...");

        // This would be a background task that periodically checks all deployments
        // For now, it's a placeholder
    }

    /// Stop continuous health monitoring
    pub fn stop_monitoring(&self) {
        info!("[HealthMonitor] Stopping continuous health monitoring");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_register_deployment() {
        let monitor = HealthMonitor::default();
        monitor.register_deployment("test-deployment".to_string());

        let health = monitor.get_deployment_health("test-deployment");
        assert!(health.is_some());
        assert_eq!(health.unwrap().deployment_id, "test-deployment");
    }

    #[test]
    fn test_health_check() {
        let monitor = HealthMonitor::default();
        monitor.register_deployment("test-deployment".to_string());

        let result = monitor.health_check("test-deployment");
        assert_eq!(result.deployment_id, "test-deployment");
        assert!(result.healthy); // Placeholder always returns true
    }

    #[test]
    fn test_update_deployment_health() {
        let monitor = HealthMonitor::default();
        monitor.register_deployment("test-deployment".to_string());

        let result = HealthCheckResult {
            deployment_id: "test-deployment".to_string(),
            healthy: false,
            latency_ms: 1000,
            error: Some("Test error".to_string()),
            timestamp: Utc::now(),
        };

        monitor.update_deployment_health("test-deployment", &result);

        let health = monitor.get_deployment_health("test-deployment");
        assert!(health.is_some());
        let health = health.unwrap();
        assert_eq!(health.consecutive_failures, 1);
        assert_eq!(health.status, HealthStatus::Degraded);
    }

    #[test]
    fn test_detect_anomaly() {
        let monitor = HealthMonitor::default();

        // Add normal values
        for _ in 0..10 {
            monitor.detect_anomaly("test", 100.0);
        }

        // Add anomalous value
        let is_anomaly = monitor.detect_anomaly("test", 500.0);
        assert!(is_anomaly);
    }

    #[test]
    fn test_get_unhealthy_deployments() {
        let monitor = HealthMonitor::default();
        monitor.register_deployment("healthy-deployment".to_string());
        monitor.register_deployment("unhealthy-deployment".to_string());

        // Mark one as unhealthy
        let result = HealthCheckResult {
            deployment_id: "unhealthy-deployment".to_string(),
            healthy: false,
            latency_ms: 1000,
            error: Some("Error".to_string()),
            timestamp: Utc::now(),
        };

        for _ in 0..5 {
            monitor.update_deployment_health("unhealthy-deployment", &result);
        }

        let unhealthy = monitor.get_unhealthy_deployments();
        assert_eq!(unhealthy.len(), 1);
        assert!(unhealthy.contains(&"unhealthy-deployment".to_string()));
    }
}

impl Default for HealthMonitor {
    fn default() -> Self {
        Self::new(HealthMonitorConfig::default())
    }
}
