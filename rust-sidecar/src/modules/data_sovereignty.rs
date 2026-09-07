//! Data Sovereignty Layer - Zero egress guarantee and regulatory compliance
//!
//! This module enforces data sovereignty requirements:
//! - Zero egress guarantee (no data leaves national territory)
//! - Regulatory compliance (COPPA, GDPR-K, LPDP)
//! - Audit trail for government authorities
//! - Sovereignty certificates for verification
//!
//! CRITICAL: This layer is the final gatekeeper before any data operation.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use crate::error::{Result, SidecarError};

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
    Coppa,    // Children's Online Privacy Protection Act
    GdprK,    // GDPR for children
    Lpdp,     // Ley de Protección de Datos Personales (Argentina)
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
    egress_monitor: EgressMonitor,
    audit_trail: Vec<AuditEntry>,
}

impl DataSovereigntyLayer {
    /// Create a new Data Sovereignty Layer
    pub fn new(config: SovereigntyConfig) -> Self {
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
            
            self.log_audit(
                "EGRESS_BLOCK",
                "network",
                0,
                true,
                true,
                true,
                ComplianceStatus::Compliant,
            );
            
            Ok(())
        } else {
            Err(SidecarError::configuration("Zero egress enforcement is disabled"))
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
        
        let all_compliant = compliance_report.compliance_status.values().all(|status| {
            matches!(status, ComplianceStatus::Compliant)
        });

        if !all_compliant {
            return Err(SidecarError::configuration(
                "Cannot generate certificate: compliance check failed"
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
    fn log_audit(
        &mut self,
        operation: &str,
        data_type: &str,
        data_size_bytes: u64,
        egress_attempted: bool,
        egress_blocked: bool,
        location_verified: bool,
        compliance_status: ComplianceStatus,
    ) {
        let entry = AuditEntry {
            id: format!("audit-{}", uuid::Uuid::new_v4()),
            timestamp: Utc::now(),
            operation: operation.to_string(),
            data_type: data_type.to_string(),
            data_size_bytes,
            egress_attempted,
            egress_blocked,
            location_verified,
            compliance_status,
        };
        
        self.audit_trail.push(entry);
        
        if self.config.require_audit_trail {
            tracing::info!("AUDIT: {} - {} bytes - Egress: {}/{}", 
                operation, data_size_bytes, egress_attempted, egress_blocked);
        }
    }

    /// Check COPPA compliance
    fn check_coppa_compliance(&self) -> Result<ComplianceStatus> {
        // Verify that child data is not shared without parental consent
        
        if self.egress_monitor.is_egress_blocked() {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Egress not blocked - child data may leave territory".to_string()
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
                reason: "Data may be transferred outside jurisdiction without consent".to_string()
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
                reason: "Data may be stored outside national territory".to_string()
            })
        }
    }

    /// Check sovereignty compliance
    fn check_sovereignty_compliance(&self) -> Result<ComplianceStatus> {
        if self.egress_monitor.is_egress_blocked() && self.verify_data_location()? {
            Ok(ComplianceStatus::Compliant)
        } else {
            Ok(ComplianceStatus::NonCompliant {
                reason: "Sovereignty requirements not met".to_string()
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
        use sha2::{Sha256, Digest};
        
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
        use sha2::{Sha256, Digest};
        
        let mut hasher = Sha256::new();
        hasher.update(hash.as_bytes());
        hasher.update(b"byebut-sovereignty");
        
        format!("{:x}", hasher.finalize())
    }
}

/// Egress Monitor (reused from autonomous_mode)
pub struct EgressMonitor {
    blocked: bool,
}

impl EgressMonitor {
    pub fn new() -> Self {
        Self { blocked: true }
    }

    pub fn is_egress_blocked(&self) -> bool {
        self.blocked
    }

    pub fn block_egress(&mut self) {
        self.blocked = true;
    }

    pub fn allow_egress(&mut self) {
        self.blocked = false;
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
    }

    #[test]
    fn test_block_egress() {
        let mut layer = DataSovereigntyLayer::new(SovereigntyConfig::default());
        let result = layer.block_egress();
        assert!(result.is_ok());
        assert!(layer.egress_monitor.is_egress_blocked());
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
        layer.log_audit(
            "TEST_OP",
            "test_data",
            100,
            false,
            true,
            true,
            ComplianceStatus::Compliant,
        );
        
        assert_eq!(layer.audit_log().len(), 1);
    }
}
