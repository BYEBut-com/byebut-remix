// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Memory Sentinel OOM Preventer

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OomAction {
    LogWarning {
        message: String,
        process: String,
    },
    AlertUser {
        message: String,
        current_usage_mb: f64,
    },
    RequestGc {
        process: String,
    },
    EmergencyThrottle {
        target_service: String,
    },
}

pub struct OomPreventer {
    warning_threshold: f64,
    critical_threshold: f64,
}

impl OomPreventer {
    pub fn new(warning_threshold: f64, critical_threshold: f64) -> Self {
        Self {
            warning_threshold,
            critical_threshold,
        }
    }

    pub fn evaluate_risk(
        &self,
        used_ratio: f64,
        process_name: &str,
        rss_mb: f64,
    ) -> Option<OomAction> {
        if used_ratio >= self.critical_threshold {
            Some(OomAction::EmergencyThrottle {
                target_service: process_name.to_string(),
            })
        } else if used_ratio >= self.warning_threshold {
            Some(OomAction::AlertUser {
                message: format!(
                    "High memory alert for {}: {:.1} MB in use ({:.1}% of memory)",
                    process_name,
                    rss_mb,
                    used_ratio * 100.0
                ),
                current_usage_mb: rss_mb,
            })
        } else {
            None
        }
    }
}
