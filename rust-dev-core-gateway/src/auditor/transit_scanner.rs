// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Transit Security Scanner

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransitSecurityFinding {
    pub rule: String,
    pub description: String,
    pub severity: String,
}

pub struct TransitScanner;

impl TransitScanner {
    pub fn scan_payload(path: &str, body: &[u8]) -> Vec<TransitSecurityFinding> {
        let mut findings = Vec::new();

        // Basic pattern detection on transit
        if let Ok(text) = std::str::from_utf8(body) {
            let lower = text.to_lowercase();
            if lower.contains("bearer eyj")
                || lower.contains("private_key")
                || lower.contains("ghp_")
            {
                findings.push(TransitSecurityFinding {
                    rule: "LEAKED_CREDENTIAL_IN_TRANSIT".to_string(),
                    description: format!(
                        "Possible leaked secret or raw JWT token found in transit to {}",
                        path
                    ),
                    severity: "HIGH".to_string(),
                });
            }
        }

        findings
    }
}
