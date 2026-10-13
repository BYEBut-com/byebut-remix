//! Data Loss Prevention (DLP) Module
#![allow(deprecated)]
//!
//! Prevents exfiltration of sensitive data through:
//! - Email filtering
//! - File upload restrictions
//! - S3 export validation
//! - Content inspection before external storage
//!
//! Integrates with rule_engine for DPI-based content analysis.

use crate::error::Result;
use crate::modules::intelligence_engine::DpiPatternDatabaseEngine as DpiPatternDatabase;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// DLP Policy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DlpPolicy {
    pub block_email_attachments: bool,
    pub block_s3_exports: bool,
    pub allowed_s3_buckets: Vec<String>,
    pub max_file_size_mb: u64,
    pub blocked_file_types: Vec<String>,
    pub require_content_scan: bool,
}

impl Default for DlpPolicy {
    fn default() -> Self {
        Self {
            block_email_attachments: true,
            block_s3_exports: false, // Allow by default with validation
            allowed_s3_buckets: vec![
                "byebut-secure-backup".to_string(),
                "byebut-logs-archive".to_string(),
            ],
            max_file_size_mb: 10,
            blocked_file_types: vec![
                ".exe".to_string(),
                ".bat".to_string(),
                ".sh".to_string(),
                ".scr".to_string(),
            ],
            require_content_scan: true,
        }
    }
}

/// DLP Violation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DlpViolation {
    pub violation_id: String,
    pub timestamp: DateTime<Utc>,
    pub violation_type: DlpViolationType,
    pub severity: String,
    pub details: String,
    pub blocked: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum DlpViolationType {
    EmailAttachment,
    S3ExportUnauthorized,
    SensitiveDataInContent,
    FileSizeExceeded,
    BlockedFileType,
    UnknownDestination,
}

/// Data Loss Prevention Engine
pub struct DlpEngine {
    policy: DlpPolicy,
    dpi_patterns: DpiPatternDatabase,
    violation_log: Vec<DlpViolation>,
    // Allowed destinations for data export
    allowed_destinations: HashSet<String>,
}

impl DlpEngine {
    pub fn new(policy: DlpPolicy) -> Self {
        let allowed_destinations: HashSet<String> = policy
            .allowed_s3_buckets
            .iter()
            .map(|bucket| format!("{}.s3.amazonaws.com", bucket))
            .collect();

        Self {
            policy,
            dpi_patterns: DpiPatternDatabase::new(),
            violation_log: Vec::new(),
            allowed_destinations,
        }
    }

    /// Validate email attachment
    pub fn validate_email_attachment(
        &mut self,
        file_size_bytes: u64,
        file_type: &str,
    ) -> Result<bool> {
        if self.policy.block_email_attachments {
            self.log_violation(
                DlpViolationType::EmailAttachment,
                "HIGH",
                format!(
                    "Email attachment blocked: {} ({} bytes)",
                    file_type, file_size_bytes
                ),
                true,
            );
            return Ok(false);
        }

        // Check file size
        let file_size_mb = file_size_bytes / (1024 * 1024);
        if file_size_mb > self.policy.max_file_size_mb {
            self.log_violation(
                DlpViolationType::FileSizeExceeded,
                "MEDIUM",
                format!(
                    "File size exceeds limit: {}MB > {}MB",
                    file_size_mb, self.policy.max_file_size_mb
                ),
                true,
            );
            return Ok(false);
        }

        // Check blocked file types
        if self
            .policy
            .blocked_file_types
            .iter()
            .any(|blocked| file_type.ends_with(blocked))
        {
            self.log_violation(
                DlpViolationType::BlockedFileType,
                "HIGH",
                format!("Blocked file type: {}", file_type),
                true,
            );
            return Ok(false);
        }

        Ok(true)
    }

    /// Validate S3 export
    pub fn validate_s3_export(&mut self, bucket: &str, content: Option<&str>) -> Result<bool> {
        if self.policy.block_s3_exports {
            self.log_violation(
                DlpViolationType::S3ExportUnauthorized,
                "CRITICAL",
                format!("S3 export blocked for bucket: {}", bucket),
                true,
            );
            return Ok(false);
        }

        // Check if bucket is in allowlist
        let bucket_domain = format!("{}.s3.amazonaws.com", bucket);
        if !self.allowed_destinations.contains(&bucket_domain) {
            self.log_violation(
                DlpViolationType::S3ExportUnauthorized,
                "HIGH",
                format!("S3 bucket not in allowlist: {}", bucket),
                true,
            );
            return Ok(false);
        }

        // Scan content if provided
        if let Some(content_data) = content {
            if self.policy.require_content_scan {
                let risk_score = self.dpi_patterns.calculate_risk_score(content_data);
                if risk_score > 0.5 {
                    self.log_violation(
                        DlpViolationType::SensitiveDataInContent,
                        "CRITICAL",
                        format!(
                            "Sensitive data detected in S3 export (risk score: {:.2})",
                            risk_score
                        ),
                        true,
                    );
                    return Ok(false);
                }
            }
        }

        Ok(true)
    }

    /// Validate content for any export
    pub fn validate_content_export(
        &mut self,
        content: &str,
        destination: Option<&str>,
    ) -> Result<bool> {
        if self.policy.require_content_scan {
            let detected_patterns = self.dpi_patterns.scan_content(content);
            if !detected_patterns.is_empty() {
                let pattern_names: Vec<String> =
                    detected_patterns.iter().map(|p| p.name.clone()).collect();

                self.log_violation(
                    DlpViolationType::SensitiveDataInContent,
                    "HIGH",
                    format!("Sensitive patterns detected: {:?}", pattern_names),
                    true,
                );
                return Ok(false);
            }
        }

        // Check destination
        if let Some(dest) = destination {
            if !self.is_destination_allowed(dest) {
                self.log_violation(
                    DlpViolationType::UnknownDestination,
                    "MEDIUM",
                    format!("Unknown destination: {}", dest),
                    true,
                );
                return Ok(false);
            }
        }

        Ok(true)
    }

    /// Check if destination is allowed
    fn is_destination_allowed(&self, destination: &str) -> bool {
        // Payment gateways are always allowed
        let payment_domains = ["api.mercadopago.com", "api.stripe.com", "paypal.com"];

        if payment_domains
            .iter()
            .any(|domain| destination.contains(domain))
        {
            return true;
        }

        // Check S3 allowlist
        self.allowed_destinations
            .iter()
            .any(|allowed| destination.contains(allowed))
    }

    /// Add allowed S3 bucket
    pub fn add_allowed_bucket(&mut self, bucket: String) {
        self.policy.allowed_s3_buckets.push(bucket.clone());
        let bucket_domain = format!("{}.s3.amazonaws.com", bucket);
        self.allowed_destinations.insert(bucket_domain);
    }

    /// Log a DLP violation
    fn log_violation(
        &mut self,
        violation_type: DlpViolationType,
        severity: &str,
        details: String,
        blocked: bool,
    ) {
        let violation = DlpViolation {
            violation_id: format!("dlp-violation-{}", uuid::Uuid::new_v4()),
            timestamp: Utc::now(),
            violation_type,
            severity: severity.to_string(),
            details: details.clone(),
            blocked,
        };

        self.violation_log.push(violation);

        tracing::warn!(
            "🚨 DLP VIOLATION: type={:?}, severity={}, blocked={}, details={}",
            violation_type,
            severity,
            blocked,
            details
        );
    }

    /// Get violation log
    pub fn violation_log(&self) -> &[DlpViolation] {
        &self.violation_log
    }

    /// Get violation count
    pub fn violation_count(&self) -> usize {
        self.violation_log.len()
    }

    /// Clear violation log
    pub fn clear_violation_log(&mut self) {
        self.violation_log.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dlp_email_attachment_blocked() {
        let policy = DlpPolicy::default();
        let mut engine = DlpEngine::new(policy);

        let result = engine.validate_email_attachment(1024 * 1024, ".pdf");
        assert!(result.is_ok());
        assert!(!result.unwrap()); // Should be blocked
    }

    #[test]
    fn test_dlp_s3_export_allowed_bucket() {
        let mut policy = DlpPolicy::default();
        policy.block_s3_exports = false;
        let mut engine = DlpEngine::new(policy);

        let result = engine.validate_s3_export("byebut-secure-backup", None);
        assert!(result.is_ok());
        assert!(result.unwrap()); // Should be allowed
    }

    #[test]
    fn test_dlp_s3_export_unauthorized_bucket() {
        let mut policy = DlpPolicy::default();
        policy.block_s3_exports = false;
        let mut engine = DlpEngine::new(policy);

        let result = engine.validate_s3_export("unknown-bucket", None);
        assert!(result.is_ok());
        assert!(!result.unwrap()); // Should be blocked
    }

    #[test]
    fn test_dlp_sensitive_data_in_content() {
        let mut policy = DlpPolicy::default();
        policy.require_content_scan = true;
        let mut engine = DlpEngine::new(policy);

        let content = "My credit card is 4111-1111-1111-1111";
        let result = engine.validate_content_export(content, Some("example.com"));
        assert!(result.is_ok());
        assert!(!result.unwrap()); // Should be blocked
    }

    #[test]
    fn test_dlp_safe_content_allowed() {
        let mut policy = DlpPolicy::default();
        policy.require_content_scan = true;
        let mut engine = DlpEngine::new(policy);

        let content = "Hello world, this is safe content";
        let result =
            engine.validate_content_export(content, Some("byebut-secure-backup.s3.amazonaws.com"));
        assert!(result.is_ok());
        assert!(result.unwrap()); // Should be allowed
    }
}
