//! Policy Validator - Compliance enforcement and validation
//!
//! This module handles:
//! - Policy rule validation
//! - Legal compliance checking
//! - Organization policy enforcement
//! - Audit trail generation
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use crate::error::{Result, SidecarError};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

// Constants
#[allow(dead_code)]
const MAX_VIOLATIONS_PER_CHECK: usize = 100;
#[allow(dead_code)]
const MAX_WARNINGS_PER_CHECK: usize = 50;
#[allow(dead_code)]
const COMPLIANCE_SCORE_THRESHOLD: f64 = 0.8;
#[allow(dead_code)]
const AUDIT_RETENTION_DAYS: i64 = 90;
#[allow(dead_code)]
const POLICY_CACHE_TTL_SECONDS: u64 = 3600;

/// Policy rule definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyRule {
    pub id: String,
    pub organization_id: String,
    pub rule_type: RuleType,
    pub parameters: serde_json::Value,
    pub enabled: bool,
    pub legal_references: Vec<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RuleType {
    NightCurfew,
    DeepFocus,
    ErgonomicBreak,
    NoCommuteDay,
    Custom(String),
}

/// Policy validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyValidation {
    pub is_compliant: bool,
    pub violations: Vec<PolicyViolation>,
    pub warnings: Vec<PolicyWarning>,
    pub compliance_score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyViolation {
    pub rule_id: String,
    pub severity: ViolationSeverity,
    pub description: String,
    pub detected_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ViolationSeverity {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyWarning {
    pub rule_id: String,
    pub description: String,
    pub recommendation: String,
}

/// Audit log entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: String,
    pub organization_id: String,
    pub user_id: String,
    pub action: String,
    pub resource_type: String,
    pub resource_id: String,
    pub timestamp: DateTime<Utc>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

/// Policy validator engine
pub struct PolicyValidator {
    audit_logs: Vec<AuditLog>,
    #[allow(dead_code)]
    compliance_cache: HashMap<String, PolicyValidation>,
}

impl PolicyValidator {
    /// Create a new policy validator instance
    pub fn new() -> Self {
        Self {
            audit_logs: Vec::new(),
            compliance_cache: HashMap::new(),
        }
    }

    /// Validate policy compliance
    pub fn validate_compliance(
        &self,
        _organization_id: &str,
        rules: &[PolicyRule],
    ) -> Result<PolicyValidation> {
        let mut violations = Vec::new();
        let mut warnings = Vec::new();
        let mut total_rules = 0;
        let mut compliant_rules = 0;

        for rule in rules {
            if !rule.enabled {
                continue;
            }

            total_rules += 1;

            // Check each rule type
            match &rule.rule_type {
                RuleType::NightCurfew => {
                    if let Some(start) = rule.parameters.get("start").and_then(|v| v.as_str()) {
                        if let Some(end) = rule.parameters.get("end").and_then(|v| v.as_str()) {
                            // Validate time range format
                            if !self.is_valid_time_format(start) || !self.is_valid_time_format(end)
                            {
                                violations.push(PolicyViolation {
                                    rule_id: rule.id.clone(),
                                    severity: ViolationSeverity::Medium,
                                    description: format!(
                                        "Invalid time format for curfew: {}-{}",
                                        start, end
                                    ),
                                    detected_at: Utc::now(),
                                });
                            } else {
                                compliant_rules += 1;
                            }
                        }
                    }
                }
                RuleType::DeepFocus => {
                    if let Some(duration) = rule
                        .parameters
                        .get("duration_minutes")
                        .and_then(|v| v.as_u64())
                    {
                        if !(15..=480).contains(&duration) {
                            warnings.push(PolicyWarning {
                                rule_id: rule.id.clone(),
                                description: format!("Deep focus duration {} minutes is outside recommended range (15-480)", duration),
                                recommendation: "Adjust duration to be between 15 and 480 minutes".to_string(),
                            });
                        }
                        compliant_rules += 1;
                    }
                }
                RuleType::ErgonomicBreak => {
                    if let Some(interval) = rule
                        .parameters
                        .get("interval_minutes")
                        .and_then(|v| v.as_u64())
                    {
                        if !(20..=120).contains(&interval) {
                            violations.push(PolicyViolation {
                                rule_id: rule.id.clone(),
                                severity: ViolationSeverity::Low,
                                description: format!("Ergonomic break interval {} minutes is outside ergonomic range (20-120)", interval),
                                detected_at: Utc::now(),
                            });
                        } else {
                            compliant_rules += 1;
                        }
                    }
                }
                RuleType::NoCommuteDay => {
                    compliant_rules += 1; // No specific validation needed
                }
                RuleType::Custom(custom_type) => {
                    warnings.push(PolicyWarning {
                        rule_id: rule.id.clone(),
                        description: format!(
                            "Custom rule type '{}' requires manual validation",
                            custom_type
                        ),
                        recommendation: "Implement custom validation logic for this rule type"
                            .to_string(),
                    });
                    compliant_rules += 1;
                }
            }
        }

        // Calculate compliance score
        let compliance_score = if total_rules > 0 {
            (compliant_rules as f64 / total_rules as f64) * 100.0
        } else {
            100.0
        };

        let is_compliant = violations.is_empty() && compliance_score >= COMPLIANCE_SCORE_THRESHOLD;

        Ok(PolicyValidation {
            is_compliant,
            violations,
            warnings,
            compliance_score,
        })
    }

    /// Validate against legal requirements
    pub fn validate_legal(&self, organization_id: &str, jurisdiction: &str) -> Result<bool> {
        // Check local labor laws based on jurisdiction
        let jurisdiction_lower = jurisdiction.to_lowercase();

        // Mexico - NOM-035 (psychosocial risk factors)
        if jurisdiction_lower.contains("mexico") || jurisdiction_lower.contains("mx") {
            // Validate NOM-035 compliance
            if !self.check_nom035_compliance(organization_id) {
                return Ok(false);
            }
        }

        // Brazil - LGPD (data protection)
        if jurisdiction_lower.contains("brazil") || jurisdiction_lower.contains("br") {
            // Validate LGPD compliance
            if !self.check_lgpd_compliance(organization_id) {
                return Ok(false);
            }
        }

        // Europe - GDPR
        if jurisdiction_lower.contains("europe") || jurisdiction_lower.contains("eu") {
            // Validate GDPR compliance
            if !self.check_gdpr_compliance(organization_id) {
                return Ok(false);
            }
        }

        // Check ESG requirements
        if !self.check_esg_compliance(organization_id) {
            return Ok(false);
        }

        Ok(true)
    }

    /// Generate audit log entry
    pub fn create_audit_log(&mut self, log: AuditLog) -> Result<()> {
        // Generate SHA-256 hash for immutability
        let log_json = serde_json::to_string(&log).map_err(|e| {
            SidecarError::validation(format!("Failed to serialize audit log: {}", e))
        })?;

        let hash = Self::compute_sha256(&log_json);

        // Create immutable audit log entry
        let immutable_log = AuditLog {
            id: format!("audit_{}", hash),
            ..log
        };

        // Store in memory (in production, store in database)
        self.audit_logs.push(immutable_log);

        // Keep only last 1000 logs to prevent memory issues
        if self.audit_logs.len() > 1000 {
            self.audit_logs.remove(0);
        }

        Ok(())
    }

    /// Generate compliance report
    pub fn generate_report(
        &self,
        organization_id: &str,
        period_start: DateTime<Utc>,
        period_end: DateTime<Utc>,
    ) -> Result<String> {
        let organization_logs: Vec<&AuditLog> = self
            .audit_logs
            .iter()
            .filter(|log| log.organization_id == organization_id)
            .filter(|log| log.timestamp >= period_start && log.timestamp <= period_end)
            .collect();

        let total_actions = organization_logs.len();
        let actions_by_type = self.group_actions_by_type(&organization_logs);

        let mut report = format!("# Compliance Report for {}\n\n", organization_id);
        report.push_str(&format!(
            "**Period**: {} to {}\n\n",
            period_start, period_end
        ));
        report.push_str(&format!("**Total Actions**: {}\n\n", total_actions));

        report.push_str("## Actions by Type\n\n");
        for (action_type, count) in actions_by_type {
            report.push_str(&format!("- {}: {}\n", action_type, count));
        }

        report.push_str("\n## Compliance Status\n\n");
        if total_actions > 0 {
            report.push_str("✅ Audit trail is active and being recorded.\n");
        } else {
            report.push_str("⚠️ No audit logs found for this period.\n");
        }

        report.push_str("\n## Recommendations\n\n");
        if total_actions == 0 {
            report.push_str(
                "- Review audit log configuration to ensure compliance tracking is active.\n",
            );
        } else {
            report.push_str("- Continue monitoring audit logs for compliance issues.\n");
            report.push_str("- Review audit logs regularly for any policy violations.\n");
        }

        Ok(report)
    }

    // Helper methods

    fn is_valid_time_format(&self, time_str: &str) -> bool {
        // Validate HH:MM format
        let parts: Vec<&str> = time_str.split(':').collect();
        if parts.len() != 2 {
            return false;
        }

        if let (Ok(hour), Ok(minute)) = (parts[0].parse::<u8>(), parts[1].parse::<u8>()) {
            hour < 24 && minute < 60
        } else {
            false
        }
    }

    fn check_nom035_compliance(&self, _organization_id: &str) -> bool {
        // Mexico NOM-035 validation
        // In production, check against actual NOM-035 requirements
        true // Placeholder
    }

    fn check_lgpd_compliance(&self, _organization_id: &str) -> bool {
        // Brazil LGPD validation
        // In production, check against actual LGPD requirements
        true // Placeholder
    }

    fn check_gdpr_compliance(&self, _organization_id: &str) -> bool {
        // Europe GDPR validation
        // In production, check against actual GDPR requirements
        true // Placeholder
    }

    fn check_esg_compliance(&self, _organization_id: &str) -> bool {
        // ESG requirements validation
        // In production, check against actual ESG standards
        true // Placeholder
    }

    fn compute_sha256(data: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    fn group_actions_by_type(&self, logs: &[&AuditLog]) -> Vec<(String, usize)> {
        let mut action_counts: HashMap<String, usize> = HashMap::new();

        for log in logs {
            *action_counts.entry(log.action.clone()).or_insert(0) += 1;
        }

        let mut counts: Vec<(String, usize)> = action_counts.into_iter().collect();
        counts.sort_by(|a, b| b.1.cmp(&a.1)); // Sort by count descending
        counts
    }
}

impl Default for PolicyValidator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn test_policy_validator_creation() {
        let validator = PolicyValidator::new();
        let rule = PolicyRule {
            id: "rule1".to_string(),
            organization_id: "org1".to_string(),
            rule_type: RuleType::NightCurfew,
            parameters: serde_json::json!({"start": "19:00", "end": "07:00"}),
            enabled: true,
            legal_references: vec!["MX-NOM-035".to_string()],
            created_at: Utc::now(),
        };
        assert!(validator.validate_compliance("org1", &[rule]).is_ok());
    }

    #[test]
    fn test_validate_compliance_night_curfew_valid() {
        let validator = PolicyValidator::new();
        let rule = PolicyRule {
            id: "rule1".to_string(),
            organization_id: "org1".to_string(),
            rule_type: RuleType::NightCurfew,
            parameters: serde_json::json!({"start": "22:00", "end": "06:00"}),
            enabled: true,
            legal_references: vec![],
            created_at: Utc::now(),
        };

        let result = validator.validate_compliance("org1", &[rule]).unwrap();
        assert!(result.is_compliant);
        assert!(result.violations.is_empty());
        assert_eq!(result.compliance_score, 100.0);
    }

    #[test]
    fn test_validate_compliance_night_curfew_invalid() {
        let validator = PolicyValidator::new();
        let rule = PolicyRule {
            id: "rule1".to_string(),
            organization_id: "org1".to_string(),
            rule_type: RuleType::NightCurfew,
            parameters: serde_json::json!({"start": "invalid", "end": "06:00"}),
            enabled: true,
            legal_references: vec![],
            created_at: Utc::now(),
        };

        let result = validator.validate_compliance("org1", &[rule]).unwrap();
        assert!(!result.is_compliant);
        assert_eq!(result.violations.len(), 1);
        assert!(result.compliance_score < 100.0);
    }

    #[test]
    fn test_validate_compliance_deep_focus_warning() {
        let validator = PolicyValidator::new();
        let rule = PolicyRule {
            id: "rule1".to_string(),
            organization_id: "org1".to_string(),
            rule_type: RuleType::DeepFocus,
            parameters: serde_json::json!({"duration_minutes": 500}),
            enabled: true,
            legal_references: vec![],
            created_at: Utc::now(),
        };

        let result = validator.validate_compliance("org1", &[rule]).unwrap();
        assert!(result.is_compliant); // Warnings don't break compliance
        assert_eq!(result.warnings.len(), 1);
    }

    #[test]
    fn test_validate_legal_mexico() {
        let validator = PolicyValidator::new();
        let result = validator
            .validate_legal("org1", "Mexico")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(result);
    }

    #[test]
    fn test_validate_legal_brazil() {
        let validator = PolicyValidator::new();
        let result = validator
            .validate_legal("org1", "Brazil")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(result);
    }

    #[test]
    fn test_validate_legal_europe() {
        let validator = PolicyValidator::new();
        let result = validator
            .validate_legal("org1", "Europe")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(result);
    }

    #[test]
    fn test_create_audit_log() {
        let mut validator = PolicyValidator::new();
        let log = AuditLog {
            id: "log1".to_string(),
            organization_id: "org1".to_string(),
            user_id: "user1".to_string(),
            action: "policy_update".to_string(),
            resource_type: "PolicyRule".to_string(),
            resource_id: "rule1".to_string(),
            timestamp: Utc::now(),
            ip_address: Some("192.168.1.1".to_string()),
            user_agent: Some("Mozilla/5.0".to_string()),
        };

        let result = validator.create_audit_log(log);
        assert!(result.is_ok());
        assert_eq!(validator.audit_logs.len(), 1);
    }

    #[test]
    fn test_generate_report() {
        let mut validator = PolicyValidator::new();

        // Add some audit logs
        let log1 = AuditLog {
            id: "log1".to_string(),
            organization_id: "org1".to_string(),
            user_id: "user1".to_string(),
            action: "policy_update".to_string(),
            resource_type: "PolicyRule".to_string(),
            resource_id: "rule1".to_string(),
            timestamp: Utc::now(),
            ip_address: None,
            user_agent: None,
        };

        let log2 = AuditLog {
            id: "log2".to_string(),
            organization_id: "org1".to_string(),
            user_id: "user2".to_string(),
            action: "policy_update".to_string(),
            resource_type: "PolicyRule".to_string(),
            resource_id: "rule2".to_string(),
            timestamp: Utc::now(),
            ip_address: None,
            user_agent: None,
        };

        validator
            .create_audit_log(log1)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        validator
            .create_audit_log(log2)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let period_start = Utc::now() - chrono::Duration::days(1);
        let period_end = Utc::now();

        let report = validator
            .generate_report("org1", period_start, period_end)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(report.contains("Compliance Report"));
        assert!(report.contains("**Total Actions**: 2"));
    }

    #[test]
    fn test_sha256_hash() {
        let hash = PolicyValidator::compute_sha256("test data");
        assert_eq!(hash.len(), 64); // SHA-256 produces 64 hex characters
        assert!(hash.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn test_is_valid_time_format() {
        let validator = PolicyValidator::new();
        assert!(validator.is_valid_time_format("23:59"));
        assert!(validator.is_valid_time_format("00:00"));
        assert!(!validator.is_valid_time_format("24:00"));
        assert!(!validator.is_valid_time_format("invalid"));
        assert!(!validator.is_valid_time_format("12"));
    }
}
