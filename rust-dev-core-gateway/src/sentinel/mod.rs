// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Memory Sentinel Module

pub mod oom_preventer;
pub mod process_monitor;

use crate::config::GatewayConfig;
use oom_preventer::{OomAction, OomPreventer};
use process_monitor::ProcessMonitor;
use rust_shared_modules::spark::SparkEngine;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SentinelStatus {
    pub total_system_memory_mb: f64,
    pub used_system_memory_mb: f64,
    pub usage_percentage: f64,
    pub active_processes_monitored: usize,
    pub last_actions: Vec<String>,
}

pub struct MemorySentinel {
    config: GatewayConfig,
    spark: Arc<tokio::sync::Mutex<SparkEngine>>,
    preventer: OomPreventer,
    status: Arc<RwLock<SentinelStatus>>,
}

impl MemorySentinel {
    pub fn new(config: GatewayConfig) -> Self {
        let spark = Arc::new(tokio::sync::Mutex::new(SparkEngine::new(
            "gateway-sentinel",
        )));
        let preventer = OomPreventer::new(0.80, 0.95);
        let status = Arc::new(RwLock::new(SentinelStatus {
            total_system_memory_mb: 0.0,
            used_system_memory_mb: 0.0,
            usage_percentage: 0.0,
            active_processes_monitored: 0,
            last_actions: Vec::new(),
        }));

        Self {
            config,
            spark,
            preventer,
            status,
        }
    }

    pub fn status(&self) -> Arc<RwLock<SentinelStatus>> {
        self.status.clone()
    }

    pub fn spark(&self) -> Arc<tokio::sync::Mutex<SparkEngine>> {
        self.spark.clone()
    }

    pub fn spawn_monitoring_task(&self) {
        let config = self.config.clone();
        let spark = self.spark.clone();
        let preventer = OomPreventer::new(0.80, 0.95);
        let status = self.status.clone();

        tokio::spawn(async move {
            let mut monitor = ProcessMonitor::new(config.monitored_processes.clone());
            let interval_duration = std::time::Duration::from_secs(config.sentinel_interval_secs);
            let mut interval = tokio::time::interval(interval_duration);

            loop {
                interval.tick().await;

                let samples = monitor.scan();
                let total_mem = monitor.total_memory_bytes();
                let used_mem = monitor.used_memory_bytes();
                let usage_ratio = if total_mem > 0 {
                    used_mem as f64 / total_mem as f64
                } else {
                    0.0
                };

                let total_mb = total_mem as f64 / (1024.0 * 1024.0);
                let used_mb = used_mem as f64 / (1024.0 * 1024.0);

                let mut current_actions = Vec::new();

                // Evaluate with SPARK engine
                {
                    let mut sp = spark.lock().await;
                    let total_rss_monitored: u64 =
                        samples.values().map(|s| s.memory_rss_bytes).sum();
                    sp.record_memory(total_rss_monitored, used_mem);
                    let (_leak, oom) = sp.evaluate_system(used_mem, total_mem);
                    if oom.risk_level == rust_shared_modules::spark::OomRiskLevel::High
                        || oom.risk_level == rust_shared_modules::spark::OomRiskLevel::Critical
                    {
                        let alert = format!(
                            "[SPARK OOM WARNING] Risk: {:?}, Seconds to OOM: {:.1?}, Action: {:?}",
                            oom.risk_level, oom.estimated_seconds_to_oom, oom.recommended_action
                        );
                        log::warn!("{}", alert);
                        current_actions.push(alert);
                    }
                }

                for (name, sample) in &samples {
                    let rss_mb = sample.memory_rss_bytes as f64 / (1024.0 * 1024.0);
                    let proc_ratio = if total_mem > 0 {
                        sample.memory_rss_bytes as f64 / total_mem as f64
                    } else {
                        0.0
                    };

                    if let Some(action) =
                        preventer.evaluate_risk(proc_ratio.max(usage_ratio), name, rss_mb)
                    {
                        match action {
                            OomAction::EmergencyThrottle { ref target_service } => {
                                let msg = format!(
                                    "[CRITICAL OOM RISK] Throttling service: {}",
                                    target_service
                                );
                                log::error!("{}", msg);
                                current_actions.push(msg);
                            }
                            OomAction::AlertUser { ref message, .. } => {
                                log::warn!("{}", message);
                                current_actions.push(message.clone());
                            }
                            _ => {}
                        }
                    }
                }

                // Update status struct
                {
                    let mut st = status.write().await;
                    st.total_system_memory_mb = total_mb;
                    st.used_system_memory_mb = used_mb;
                    st.usage_percentage = usage_ratio * 100.0;
                    st.active_processes_monitored = samples.len();
                    if !current_actions.is_empty() {
                        st.last_actions = current_actions;
                    }
                }
            }
        });
    }
}
