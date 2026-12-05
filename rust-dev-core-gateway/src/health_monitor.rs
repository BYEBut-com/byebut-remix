// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Health Monitor Module

use crate::dispatcher::TaskDispatcher;
use rust_shared_modules::nexus::{AgentStatus, MeshAutoHealing};
use std::sync::Arc;
use std::time::Duration;
use tokio::time::interval;
use tracing::{info, warn};

/// Health monitor configuration
#[derive(Debug, Clone)]
pub struct HealthMonitorConfig {
    /// Interval between health checks in seconds
    pub check_interval_secs: u64,
    /// Timeout for agent heartbeat in seconds before marking as offline
    pub heartbeat_timeout_secs: u64,
}

impl Default for HealthMonitorConfig {
    fn default() -> Self {
        Self {
            check_interval_secs: 30,
            heartbeat_timeout_secs: 90, // 3 missed heartbeats
        }
    }
}

/// Health monitor for NEXUS mesh agents
pub struct HealthMonitor {
    dispatcher: Arc<TaskDispatcher>,
    config: HealthMonitorConfig,
    auto_healing: MeshAutoHealing,
}

impl HealthMonitor {
    pub fn new(dispatcher: Arc<TaskDispatcher>, config: HealthMonitorConfig) -> Self {
        let auto_healing = MeshAutoHealing::new(config.heartbeat_timeout_secs * 1000);
        Self {
            dispatcher,
            config,
            auto_healing,
        }
    }

    /// Start the health monitoring task
    pub fn spawn_monitoring_task(self) {
        tokio::spawn(async move {
            let mut interval = interval(Duration::from_secs(self.config.check_interval_secs));
            let heartbeat_timeout_ms = self.config.heartbeat_timeout_secs * 1000;

            info!(
                "Health monitor started (interval: {}s, timeout: {}s)",
                self.config.check_interval_secs, self.config.heartbeat_timeout_secs
            );

            loop {
                interval.tick().await;
                self.check_agent_health(heartbeat_timeout_ms).await;
            }
        });
    }

    /// Check health of all registered agents
    async fn check_agent_health(&self, _heartbeat_timeout_ms: u64) {
        let nexus = self.dispatcher.nexus();
        let mut nexus_guard = nexus
            .lock()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let mesh = nexus_guard.mesh_mut();

        let current_time_ms = chrono::Utc::now().timestamp_millis() as u64;

        // Apply auto-healing
        let healing_events = self.auto_healing.audit_and_heal(mesh, current_time_ms);

        if !healing_events.is_empty() {
            info!("Auto-healing applied {} events", healing_events.len());
            for event in &healing_events {
                info!(
                    "Agent {}: {} -> {} - {}",
                    event.agent_id,
                    format!("{:?}", event.previous_status),
                    format!("{:?}", event.new_status),
                    event.action_taken
                );
            }
        }

        // Count statuses
        let nodes = mesh.list_nodes();
        let healthy_count = nodes
            .iter()
            .filter(|n| n.status == AgentStatus::Healthy)
            .count();
        let degraded_count = nodes
            .iter()
            .filter(|n| n.status == AgentStatus::Degraded)
            .count();
        let offline_count = nodes
            .iter()
            .filter(|n| n.status == AgentStatus::Offline)
            .count();

        info!(
            "Health check completed: {} healthy, {} degraded, {} offline",
            healthy_count, degraded_count, offline_count
        );
    }

    /// Check health of a specific upstream service
    pub async fn check_upstream_health(&self, url: &str) -> bool {
        match reqwest::get(url).await {
            Ok(response) => response.status().is_success(),
            Err(e) => {
                warn!("Failed to check upstream health for {}: {}", url, e);
                false
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_has_sensible_defaults() {
        let config = HealthMonitorConfig::default();
        assert_eq!(config.check_interval_secs, 30);
        assert_eq!(config.heartbeat_timeout_secs, 90);
    }
}
