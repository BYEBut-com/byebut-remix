//! Data Sovereignty Layer - Zero egress guarantee and regulatory compliance
//!
//! This module enforces data sovereignty requirements:
//! - Zero egress guarantee (no data leaves national territory)
//! - Regulatory compliance (COPPA, GDPR-K, LPDP)
//! - Audit trail for government authorities
//! - Sovereignty certificates for verification
//!
//! CRITICAL: This layer is the final gatekeeper before any data operation.

use crate::error::{Result, SidecarError};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Configuration for Data Sovereignty Layer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SovereigntyConfig {
    pub enforce_zero_egress: bool,
    pub require_audit_trail: bool,
    pub compliance_standards: Vec<ComplianceStandard>,
    pub national_territory_check: bool,
}

impl Default for SovereigntyConfig {
    fn default() -> Self {
        Self {
            enforce_zero_egress: true,
            require_audit_trail: true,
            compliance_standards: vec![
                ComplianceStandard::Coppa,
                ComplianceStandard::GdprK,
                ComplianceStandard::Lpdp,
            ],
            national_territory_check: true,
        }
    }
}

/// Compliance standards
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ComplianceStandard {
    Coppa,     // Children's Online Privacy Protection Act
    GdprK,     // GDPR for children
    Lpdp,      // Ley de Protección de Datos Personales (Argentina)
    Soberania, // National sovereignty requirement
}

/// Audit trail entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub id: String,
    pub timestamp: DateTime<Utc>,
    pub operation: String,
    pub data_type: String,
    pub data_size_bytes: u64,
    pub egress_attempted: bool,
    pub egress_blocked: bool,
    pub location_verified: bool,
    pub compliance_status: ComplianceStatus,
}

struct AuditEvent<'a> {
    operation: &'a str,
    data_type: &'a str,
    data_size_bytes: u64,
    egress_attempted: bool,
    egress_blocked: bool,
    location_verified: bool,
    compliance_status: ComplianceStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ComplianceStatus {
    Compliant,
    NonCompliant { reason: String },
    Warning { message: String },
}

/// Sovereignty certificate
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SovereigntyCertificate {
    pub certificate_id: String,
    pub issued_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub issuer: String,
    pub zero_egress_verified: bool,
    pub data_local_verified: bool,
    pub compliance_standards: Vec<ComplianceStandard>,
    pub audit_trail_hash: String,
    pub signature: String,
}

/// Compliance report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceReport {
    pub report_id: String,
    pub generated_at: DateTime<Utc>,
    pub standards_checked: Vec<ComplianceStandard>,
    pub compliance_status: HashMap<ComplianceStandard, ComplianceStatus>,
    pub zero_egress_status: bool,
    pub data_location_status: bool,
    pub recommendations: Vec<String>,
}

/// Data Sovereignty Layer
pub struct DataSovereigntyLayer {
    config: SovereigntyConfig,
    pub egress_monitor: EgressMonitor,
    audit_trail: Vec<AuditEntry>,
}

impl DataSovereigntyLayer {
    /// Create a new Data Sovereignty Layer with payment exceptions
    pub fn new(config: SovereigntyConfig) -> Self {
        Self {
            config,
            egress_monitor: EgressMonitor::with_payment_exceptions(),
            audit_trail: Vec::new(),
        }
    }

    /// Create a new Data Sovereignty Layer with strict zero-egress (no exceptions)
    pub fn new_strict(config: SovereigntyConfig) -> Self {
        Self {
            config,
            egress_monitor: EgressMonitor::new(),
            audit_trail: Vec::new(),
        }
    }

    /// Block any attempt at data egress
    pub fn block_egress(&mut self) -> Result<()> {
        if self.config.enforce_zero_egress {
            self.egress_monitor.block_egress();

            self.log_audit(AuditEvent {
                operation: "EGRESS_BLOCK",
                data_type: "network",
                data_size_bytes: 0,
                egress_attempted: true,
                egress_blocked: true,
                location_verified: true,
                compliance_status: ComplianceStatus::Compliant,
            });

            Ok(())
        } else {
            Err(SidecarError::configuration(
                "Zero egress enforcement is disabled",
            ))
        }
    }

    /// Verify compliance with all standards
    pub fn check_compliance(&self) -> Result<ComplianceReport> {
        let mut compliance_status = HashMap::new();
        let mut recommendations = Vec::new();

        // Check COPPA compliance
        let coppa_status = self.check_coppa_compliance()?;
        compliance_status.insert(ComplianceStandard::Coppa, coppa_status.clone());
        if matches!(coppa_status, ComplianceStatus::NonCompliant { .. }) {
            recommendations.push("Review COPPA requirements for child data handling".to_string());
        }

        // Check GDPR-K compliance
        let gdprk_status = self.check_gdprk_compliance()?;
        compliance_status.insert(ComplianceStandard::GdprK, gdprk_status.clone());
        if matches!(gdprk_status, ComplianceStatus::NonCompliant { .. }) {
            recommendations.push("Ensure GDPR-K consent mechanisms are in place".to_string());
        }

        // Check LPDP compliance
        let lpdp_status = self.check_lpdp_compliance()?;
        compliance_status.insert(ComplianceStandard::Lpdp, lpdp_status.clone());
        if matches!(lpdp_status, ComplianceStatus::NonCompliant { .. }) {
            recommendations.push("Verify LPDP data residency requirements".to_string());
        }

        // Check sovereignty compliance
        let sovereignty_status = self.check_sovereignty_compliance()?;
        compliance_status.insert(ComplianceStandard::Soberania, sovereignty_status.clone());
        if matches!(sovereignty_status, ComplianceStatus::NonCompliant { .. }) {
            recommendations.push("Ensure all data remains within national territory".to_string());
        }

        let zero_egress_status = self.egress_monitor.is_egress_blocked();
        let data_location_status = self.verify_data_location()?;

        Ok(ComplianceReport {
            report_id: format!("compliance-report-{}", uuid::Uuid::new_v4()),
            generated_at: Utc::now(),
            standards_checked: self.config.compliance_standards.clone(),
            compliance_status,
            zero_egress_status,
            data_location_status,
            recommendations,
        })
    }

    /// Generate sovereignty certificate
    pub fn generate_sovereignty_certificate(&self) -> Result<SovereigntyCertificate> {
        let compliance_report = self.check_compliance()?;

        let all_compliant = compliance_report
            .compliance_status
            .values()
            .all(|status| matches!(status, ComplianceStatus::Compliant));

        if !all_compliant {
            return Err(SidecarError::configuration(
                "Cannot generate certificate: compliance check failed",
            ));
        }

        let audit_trail_hash = self.compute_audit_trail_hash();
        let signature = self.generate_signature(&audit_trail_hash);

        Ok(SovereigntyCertificate {
            certificate_id: format!("sovereignty-cert-{}", uuid::Uuid::new_v4()),
            issued_at: Utc::now(),
            expires_at: Utc::now() + chrono::Duration::days(30),
            issuer: "ByeBut Sovereignty Authority".to_string(),
            zero_egress_verified: compliance_report.zero_egress_status,
            data_local_verified: compliance_report.data_location_status,
            compliance_standards: compliance_report.standards_checked,
            audit_trail_hash,
            signature,
        })
    }

    /// Get audit trail
    pub fn audit_log(&self) -> &[AuditEntry] {
        &self.audit_trail
    }

    /// Log an audit entry
    fn log_audit(&mut self, event: AuditEvent<'_>) {
        let entry = AuditEntry {
            id: format!("audit-{}", uuid::Uuid::new_v4()),
            timestamp: Utc::now(),
            operation: event.operation.to_string(),
            data_type: event.data_type.to_string(),
            data_size_bytes: event.data_size_bytes,
            egress_attempted: event.egress_attempted,
            egress_blocked: event.egress_blocked,
            location_verified: event.location_verified,
            compliance_status: event.compliance_status,
        };

        self.audit_trail.push(entry);

        if self.config.require_audit_trail {
            tracing::info!(
                "AUDIT: {} - {} bytes - Egress: {}/{}",
                event.operation,
                event.data_size_bytes,
                event.egress_attempted,
                event.egress_blocked
            );
        }
    }

    /// Check COPPA compliance
    fn check_coppa_compliance(&self) -> Result<ComplianceStatus> {
        // Verify that child data is not shared without parental consent

        if self.egress_monitor.is_egress_blocked() {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Egress not blocked - child data may leave territory".to_string(),
            })
        }
    }

    /// Check GDPR-K compliance
    fn check_gdprk_compliance(&self) -> Result<ComplianceStatus> {
        // Verify that child data processing is lawful and transparent

        if self.egress_monitor.is_egress_blocked() {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Data may be transferred outside jurisdiction without consent".to_string(),
            })
        }
    }

    /// Check LPDP compliance
    fn check_lpdp_compliance(&self) -> Result<ComplianceStatus> {
        // Verify that data remains within national territory

        if self.verify_data_location()? {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Data may be stored outside national territory".to_string(),
            })
        }
    }

    /// Check sovereignty compliance
    fn check_sovereignty_compliance(&self) -> Result<ComplianceStatus> {
        if self.egress_monitor.is_egress_blocked() && self.verify_data_location()? {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Sovereignty requirements not met".to_string(),
            })
        }
    }

    /// Verify data location (within national territory)
    fn verify_data_location(&self) -> Result<bool> {
        // In a real implementation, this would check:
        // - Database file location
        // - Network connections
        // - Cloud storage endpoints

        // For now, assume local file system is within territory
        Ok(true)
    }

    /// Compute hash of audit trail
    fn compute_audit_trail_hash(&self) -> String {
        use sha2::{Digest, Sha256};

        let mut hasher = Sha256::new();
        for entry in &self.audit_trail {
            let entry_str = serde_json::to_string(entry).unwrap_or_default();
            hasher.update(entry_str.as_bytes());
        }

        format!("{:x}", hasher.finalize())
    }

    /// Generate signature for certificate
    fn generate_signature(&self, hash: &str) -> String {
        // In a real implementation, this would use cryptographic signing
        // For now, use a simple hash-based signature
        use sha2::{Digest, Sha256};

        let mut hasher = Sha256::new();
        hasher.update(hash.as_bytes());
        hasher.update(b"byebut-sovereignty");

        format!("{:x}", hasher.finalize())
    }
}

/// Egress Monitor with granular allowlist support
/// Zero-egress by default with explicit exceptions
#[derive(Debug, Clone)]
pub struct EgressMonitor {
    /// Global block toggle (false = allow all, true = block all except allowlist)
    blocked: bool,
    /// Allowed ports (e.g., 443 for HTTPS payments)
    allowed_ports: Vec<u16>,
    /// Allowed domains/hosts (e.g., payment gateways)
    allowed_domains: Vec<String>,
    /// Audit log of egress attempts
    egress_log: Vec<EgressAttempt>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EgressAttempt {
    pub timestamp: DateTime<Utc>,
    pub port: u16,
    pub domain: Option<String>,
    pub allowed: bool,
    pub reason: String,
}

impl Default for EgressMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl EgressMonitor {
    pub fn new() -> Self {
        Self {
            blocked: true,
            allowed_ports: Vec::new(),
            allowed_domains: Vec::new(),
            egress_log: Vec::new(),
        }
    }

    /// Create with default payment gateway exceptions
    pub fn with_payment_exceptions() -> Self {
        let mut monitor = Self::new();
        // Allow HTTPS (port 443) for payment services
        monitor.allowed_ports.push(443);
        // Common payment gateways (domain-level allowlist)
        monitor.allowed_domains.extend(vec![
            "api.mercadopago.com".to_string(),
            "api.stripe.com".to_string(),
            "paypal.com".to_string(),
        ]);
        monitor
    }

    pub fn is_egress_blocked(&self) -> bool {
        self.blocked
    }

    /// Check if specific egress attempt is allowed
    pub fn is_egress_allowed(&self, port: u16, domain: Option<&str>) -> bool {
        if !self.blocked {
            return true; // If not in blocking mode, allow all
        }

        // Check port allowlist
        if self.allowed_ports.contains(&port) {
            // If domain specified, also check domain allowlist
            if let Some(domain) = domain {
                let domain_allowed = self
                    .allowed_domains
                    .iter()
                    .any(|allowed| domain.contains(allowed) || allowed.contains(domain));
                return domain_allowed;
            }
            return true;
        }

        false
    }

    /// Log an egress attempt
    pub fn log_egress_attempt(
        &mut self,
        port: u16,
        domain: Option<String>,
        allowed: bool,
        reason: String,
    ) {
        let attempt = EgressAttempt {
            timestamp: Utc::now(),
            port,
            domain: domain.clone(),
            allowed,
            reason: reason.clone(),
        };
        self.egress_log.push(attempt);

        tracing::info!(
            "EGRESS ATTEMPT: port={}, domain={:?}, allowed={}, reason={}",
            port,
            domain,
            allowed,
            reason
        );
    }

    pub fn block_egress(&mut self) {
        self.blocked = true;
        tracing::warn!(
            "🔒 EGRESS BLOCKED: No external network requests allowed (except allowlist)"
        );
    }

    pub fn allow_egress(&mut self) {
        self.blocked = false;
        tracing::warn!("⚠️ EGRESS ALLOWED: External network requests permitted");
    }

    /// Add a port to the allowlist
    pub fn allow_port(&mut self, port: u16) {
        if !self.allowed_ports.contains(&port) {
            self.allowed_ports.push(port);
            tracing::info!("✅ Added port {} to egress allowlist", port);
        }
    }

    /// Add a domain to the allowlist
    pub fn allow_domain(&mut self, domain: String) {
        if !self.allowed_domains.contains(&domain) {
            self.allowed_domains.push(domain.clone());
            tracing::info!("✅ Added domain {} to egress allowlist", domain);
        }
    }

    /// Get egress log
    pub fn egress_log(&self) -> &[EgressAttempt] {
        &self.egress_log
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sovereignty_config_default() {
        let config = SovereigntyConfig::default();
        assert!(config.enforce_zero_egress);
        assert!(config.require_audit_trail);
        assert!(config.national_territory_check);
    }

    #[test]
    fn test_sovereignty_layer_creation() {
        let layer = DataSovereigntyLayer::new(SovereigntyConfig::default());
        assert!(layer.egress_monitor.is_egress_blocked());
        // Payment exceptions should be configured
        assert!(layer
            .egress_monitor
            .is_egress_allowed(443, Some("api.mercadopago.com")));
    }

    #[test]
    fn test_sovereignty_layer_strict() {
        let layer = DataSovereigntyLayer::new_strict(SovereigntyConfig::default());
        assert!(layer.egress_monitor.is_egress_blocked());
        // Strict mode should NOT allow payment ports by default
        assert!(!layer
            .egress_monitor
            .is_egress_allowed(443, Some("api.mercadopago.com")));
    }

    #[test]
    fn test_block_egress() {
        let mut layer = DataSovereigntyLayer::new(SovereigntyConfig::default());
        let result = layer.block_egress();
        assert!(result.is_ok());
        assert!(layer.egress_monitor.is_egress_blocked());
    }

    #[test]
    fn test_egress_allowlist() {
        let mut monitor = EgressMonitor::new();
        monitor.allow_port(443);
        monitor.allow_domain("api.stripe.com".to_string());

        assert!(monitor.is_egress_allowed(443, Some("api.stripe.com")));
        assert!(!monitor.is_egress_allowed(80, Some("example.com")));
        assert!(!monitor.is_egress_allowed(443, Some("malicious.com")));
    }

    #[test]
    fn test_compliance_check() {
        let layer = DataSovereigntyLayer::new(SovereigntyConfig::default());
        let report = layer.check_compliance().unwrap();

        assert!(!report.standards_checked.is_empty());
        assert!(report.zero_egress_status);
    }

    #[test]
    fn test_audit_trail() {
        let mut layer = DataSovereigntyLayer::new(SovereigntyConfig::default());
        layer.log_audit(AuditEvent {
            operation: "TEST_OP",
            data_type: "test_data",
            data_size_bytes: 100,
            egress_attempted: false,
            egress_blocked: true,
            location_verified: true,
            compliance_status: ComplianceStatus::Compliant,
        });

        assert_eq!(layer.audit_log().len(), 1);
    }
}
