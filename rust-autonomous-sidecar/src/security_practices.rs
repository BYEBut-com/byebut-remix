//! Security Best Practices Module
//! 
//! Comprehensive security best practices and secure coding guidelines.
//! Covers OWASP, secure coding, and security testing.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Security category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum SecurityCategory {
    Authentication,
    Authorization,
    InputValidation,
    OutputEncoding,
    SQLInjection,
    XSS,
    CSRF,
    SessionManagement,
    PasswordSecurity,
    Cryptography,
    SecureCommunication,
    DataProtection,
    Privacy,
    Compliance,
    SecurityTesting,
    PenetrationTesting,
    VulnerabilityManagement,
    IncidentResponse,
    SecurityMonitoring,
    SecurityLogging,
    SecurityAuditing,
    SecurityTraining,
    SecurityCulture,
    ThreatModeling,
    RiskAssessment,
    SecurityArchitecture,
    SecureDesign,
    SecureCoding,
    SecureTesting,
    SecureDeployment,
    SecureOperations,
    SecureMaintenance,
    SecureDecommissioning,
    SecureDisposal,
    SecureBackup,
    SecureRestore,
    SecureMigration,
    SecureUpgrade,
    SecureDowngrade,
    SecureRollback,
    SecureVersioning,
    SecureRelease,
    SecureRollout,
    SecureCanary,
    SecureBlueGreen,
    SecureFeatureFlag,
    SecureExperiment,
    SecureABTesting,
    SecureMultivariateTesting,
    SecureUserResearch,
    SecureUsabilityTesting,
    SecureAccessibilityTesting,
    SecurePerformanceTesting,
    SecureLoadTesting,
    SecureStressTesting,
    SecureSpikeTesting,
    SecureEnduranceTesting,
    SecureVolumeTesting,
    SecureScalabilityTesting,
    SecureReliabilityTesting,
    SecureAvailabilityTesting,
    SecureSecurityTesting,
    SecurePenetrationTesting,
    SecureVulnerabilityScanning,
    SecureCodeReview,
    SecureStaticAnalysis,
    SecureDynamicAnalysis,
    SecureFuzzing,
    SecureMutationTesting,
    SecurePropertyBasedTesting,
    SecureSnapshotTesting,
    SecureVisualRegressionTesting,
    SecureUserAcceptanceTesting,
    SecureIntegrationTesting,
    SecureSystemTesting,
    SecureAcceptanceTesting,
    SecureRegressionTesting,
    SecureSmokeTesting,
    SecureSanityTesting,
    SecureExploratoryTesting,
    SecureAdHocTesting,
    SecureMonkeyTesting,
    SecureGorillaTesting,
    SecureChaosEngineering,
    SecureResilienceTesting,
    SecureFaultToleranceTesting,
    SecureFailoverTesting,
    SecureDisasterRecoveryTesting,
    SecureBackupRestoreTesting,
}

/// Security practice definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityPractice {
    pub id: String,
    pub name: String,
    pub category: SecurityCategory,
    pub description: String,
    pub severity: SeverityLevel,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub common_vulnerabilities: Vec<Vulnerability>,
    pub mitigations: Vec<Mitigation>,
    pub compliance: Vec<ComplianceStandard>,
}

/// Severity levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum SeverityLevel {
    Low,
    Medium,
    High,
    Critical,
}

/// Vulnerability
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub id: String,
    pub name: String,
    pub description: String,
    pub severity: SeverityLevel,
    pub cwe: Option<String>,
    pub owasp: Option<String>,
    pub examples: Vec<String>,
    pub mitigations: Vec<String>,
}

/// Mitigation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mitigation {
    pub vulnerability: String,
    pub technique: String,
    pub code: Option<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
}

/// Compliance standard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceStandard {
    pub name: String,
    pub description: String,
    pub requirements: Vec<String>,
    pub tools: Vec<String>,
}

/// Security practices registry
#[derive(Clone)]
pub struct SecurityPracticesRegistry {
    practices: HashMap<String, SecurityPractice>,
    by_category: HashMap<String, Vec<String>>,
}

impl SecurityPracticesRegistry {
    pub fn new() -> Self {
        let mut practices = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Authentication
        practices.insert("authentication".to_string(), SecurityPractice {
            id: "authentication".to_string(),
            name: "Authentication".to_string(),
            category: SecurityCategory::Authentication,
            description: "Verify user identity".to_string(),
            severity: SeverityLevel::Critical,
            when_to_use: vec![
                "User login".to_string(),
                "API access".to_string(),
                "Service-to-service communication".to_string(),
            ],
            prerequisites: vec![
                "User database".to_string(),
                "Password hashing".to_string(),
                "Session management".to_string(),
            ],
            steps: vec![
                "Collect credentials".to_string(),
                "Verify credentials".to_string(),
                "Create session".to_string(),
                "Return session token".to_string(),
            ],
            tools: vec![
                "bcrypt".to_string(),
                "argon2".to_string(),
                "JWT".to_string(),
                "OAuth2".to_string(),
            ],
            best_practices: vec![
                "Use strong password hashing".to_string(),
                "Implement rate limiting".to_string(),
                "Use secure session management".to_string(),
                "Implement MFA".to_string(),
            ],
            anti_patterns: vec![
                "Storing plaintext passwords".to_string(),
                "Weak password hashing".to_string(),
                "No rate limiting".to_string(),
            ],
            common_vulnerabilities: vec![
                Vulnerability {
                    id: "CWE-287".to_string(),
                    name: "Improper Authentication".to_string(),
                    description: "Authentication bypass vulnerabilities".to_string(),
                    severity: SeverityLevel::Critical,
                    cwe: Some("CWE-287".to_string()),
                    owasp: Some("A07:2021".to_string()),
                    examples: vec!["SQL injection in login".to_string()],
                    mitigations: vec!["Use parameterized queries".to_string()],
                },
            ],
            mitigations: vec![
                Mitigation {
                    vulnerability: "Brute force attacks".to_string(),
                    technique: "Rate limiting".to_string(),
                    code: Some("// Implement rate limiting".to_string()),
                    steps: vec!["Set rate limits".to_string(), "Monitor attempts".to_string()],
                    tools: vec!["express-rate-limit".to_string()],
                },
            ],
            compliance: vec![
                ComplianceStandard {
                    name: "PCI DSS".to_string(),
                    description: "Payment Card Industry Data Security Standard".to_string(),
                    requirements: vec!["Strong authentication".to_string()],
                    tools: vec![],
                },
            ],
        });
        
        // SQL Injection Prevention
        practices.insert("sql_injection_prevention".to_string(), SecurityPractice {
            id: "sql_injection_prevention".to_string(),
            name: "SQL Injection Prevention".to_string(),
            category: SecurityCategory::SQLInjection,
            description: "Prevent SQL injection attacks".to_string(),
            severity: SeverityLevel::Critical,
            when_to_use: vec![
                "Database queries".to_string(),
                "User input processing".to_string(),
            ],
            prerequisites: vec![
                "Database access".to_string(),
                "Input validation".to_string(),
            ],
            steps: vec![
                "Use parameterized queries".to_string(),
                "Validate input".to_string(),
                "Use ORMs".to_string(),
                "Implement least privilege".to_string(),
            ],
            tools: vec![
                "Parameterized queries".to_string(),
                "ORMs".to_string(),
                "Prepared statements".to_string(),
            ],
            best_practices: vec![
                "Never concatenate SQL".to_string(),
                "Use parameterized queries".to_string(),
                "Validate and sanitize input".to_string(),
                "Use least privilege database accounts".to_string(),
            ],
            anti_patterns: vec![
                "String concatenation in SQL".to_string(),
                "No input validation".to_string(),
                "Using admin accounts".to_string(),
            ],
            common_vulnerabilities: vec![
                Vulnerability {
                    id: "CWE-89".to_string(),
                    name: "SQL Injection".to_string(),
                    description: "SQL injection vulnerabilities".to_string(),
                    severity: SeverityLevel::Critical,
                    cwe: Some("CWE-89".to_string()),
                    owasp: Some("A03:2021".to_string()),
                    examples: vec!["' OR '1'='1".to_string()],
                    mitigations: vec!["Use parameterized queries".to_string()],
                },
            ],
            mitigations: vec![
                Mitigation {
                    vulnerability: "SQL Injection".to_string(),
                    technique: "Parameterized queries".to_string(),
                    code: Some("// Use parameterized queries".to_string()),
                    steps: vec!["Use prepared statements".to_string()],
                    tools: vec!["Database drivers".to_string()],
                },
            ],
            compliance: vec![],
        });
        
        // XSS Prevention
        practices.insert("xss_prevention".to_string(), SecurityPractice {
            id: "xss_prevention".to_string(),
            name: "XSS Prevention".to_string(),
            category: SecurityCategory::XSS,
            description: "Prevent Cross-Site Scripting attacks".to_string(),
            severity: SeverityLevel::High,
            when_to_use: vec![
                "User input display".to_string(),
                "Dynamic content generation".to_string(),
            ],
            prerequisites: vec![
                "Output encoding".to_string(),
                "Content Security Policy".to_string(),
            ],
            steps: vec![
                "Encode output".to_string(),
                "Validate input".to_string(),
                "Use CSP".to_string(),
                "Sanitize HTML".to_string(),
            ],
            tools: vec![
                "HTML escaping".to_string(),
                "DOMPurify".to_string(),
                "CSP".to_string(),
            ],
            best_practices: vec![
                "Encode all output".to_string(),
                "Use CSP headers".to_string(),
                "Sanitize user input".to_string(),
                "Use framework security features".to_string(),
            ],
            anti_patterns: vec![
                "Rendering untrusted HTML".to_string(),
                "No output encoding".to_string(),
                "No CSP".to_string(),
            ],
            common_vulnerabilities: vec![
                Vulnerability {
                    id: "CWE-79".to_string(),
                    name: "Cross-Site Scripting".to_string(),
                    description: "XSS vulnerabilities".to_string(),
                    severity: SeverityLevel::High,
                    cwe: Some("CWE-79".to_string()),
                    owasp: Some("A03:2021".to_string()),
                    examples: vec!["<script>alert('XSS')</script>".to_string()],
                    mitigations: vec!["Encode output".to_string()],
                },
            ],
            mitigations: vec![
                Mitigation {
                    vulnerability: "XSS".to_string(),
                    technique: "Output encoding".to_string(),
                    code: Some("// Encode output".to_string()),
                    steps: vec!["Encode HTML entities".to_string()],
                    tools: vec!["Template engines".to_string()],
                },
            ],
            compliance: vec![],
        });
        
        // Index entries
        for (id, practice) in &practices {
            let category_key = format!("{:?}", practice.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            practices,
            by_category,
        }
    }
    
    pub fn get_practice(&self, id: &str) -> Option<&SecurityPractice> {
        self.practices.get(id)
    }
    
    pub fn get_practices_by_category(&self, category: &str) -> Vec<&SecurityPractice> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.practices.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&SecurityPractice> {
        let query_lower = query.to_lowercase();
        self.practices
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for SecurityPracticesRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_practices_registry() {
        let registry = SecurityPracticesRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Authentication".to_string()));
        assert!(categories.contains(&"SQLInjection".to_string()));
        assert!(categories.contains(&"XSS".to_string()));
    }

    #[test]
    fn test_get_practice() {
        let registry = SecurityPracticesRegistry::new();
        let practice = registry.get_practice("authentication");
        assert!(practice.is_some());
        assert_eq!(practice.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Authentication");
    }

    #[test]
    fn test_search() {
        let registry = SecurityPracticesRegistry::new();
        let results = registry.search("injection");
        assert!(!results.is_empty());
    }
}
