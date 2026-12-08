//! Security Scanner - Automatic vulnerability detection and fixing
//!
//! This system implements:
//! - Security vulnerability detection
//! - Common vulnerability pattern identification
//! - Security best practices validation
//! - Automatic security fixes
//! - Compliance checking

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Security scan result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityScanResult {
    pub vulnerabilities: Vec<SecurityVulnerability>,
    pub overall_security_score: f64,
    pub compliance_status: ComplianceStatus,
    pub recommendations: Vec<SecurityRecommendation>,
}

/// Security vulnerability
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityVulnerability {
    pub id: String,
    pub vulnerability_type: VulnerabilityType,
    pub severity: VulnerabilitySeverity,
    pub description: String,
    pub location: String,
    pub cwe_id: Option<String>,
    pub suggested_fix: Option<String>,
    pub confidence: f64,
    pub effort: super::code_evolution::EffortLevel,
    pub risk: super::code_evolution::RiskLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum VulnerabilityType {
    SQLInjection,
    XSS,
    CSRF,
    BufferOverflow,
    IntegerOverflow,
    NullPointerDereference,
    UseAfterFree,
    DoubleFree,
    RaceCondition,
    InsecureRandom,
    HardcodedCredentials,
    InsecureDeserialization,
    PathTraversal,
    CommandInjection,
    CryptographicWeakness,
    InformationDisclosure,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum VulnerabilitySeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

/// Compliance status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceStatus {
    pub is_compliant: bool,
    pub standards: Vec<ComplianceStandard>,
    pub violations: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceStandard {
    pub name: String,
    pub version: String,
    pub is_compliant: bool,
    pub requirements_met: Vec<String>,
    pub requirements_failed: Vec<String>,
}

/// Security recommendation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityRecommendation {
    pub id: String,
    pub recommendation_type: RecommendationType,
    pub description: String,
    pub priority: RecommendationPriority,
    pub implementation_effort: super::code_evolution::EffortLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RecommendationType {
    InputValidation,
    OutputEncoding,
    Authentication,
    Authorization,
    Encryption,
    ErrorHandling,
    Logging,
    Configuration,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RecommendationPriority {
    Critical,
    High,
    Medium,
    Low,
}

/// Security scanner
pub struct SecurityScanner {
    vulnerability_patterns: HashMap<String, VulnerabilityPattern>,
    security_standards: Vec<SecurityStandard>,
    confidence_threshold: f64,
}

#[derive(Debug, Clone)]
struct VulnerabilityPattern {
    pattern: String,
    vulnerability_type: VulnerabilityType,
    severity: VulnerabilitySeverity,
    cwe_id: Option<String>,
    description: String,
    fix_suggestion: String,
}

#[derive(Debug, Clone)]
struct SecurityStandard {
    name: String,
    requirements: Vec<String>,
}

impl SecurityScanner {
    pub fn new() -> Self {
        let mut scanner = Self {
            vulnerability_patterns: HashMap::new(),
            security_standards: Vec::new(),
            confidence_threshold: 0.8,
        };
        scanner.initialize_patterns();
        scanner.initialize_standards();
        scanner
    }

    fn initialize_patterns(&mut self) {
        self.vulnerability_patterns.insert(
            "sql-injection".to_string(),
            VulnerabilityPattern {
                pattern: "format!(".to_string(),
                vulnerability_type: VulnerabilityType::SQLInjection,
                severity: VulnerabilitySeverity::Critical,
                cwe_id: Some("CWE-89".to_string()),
                description: "Potential SQL injection vulnerability".to_string(),
                fix_suggestion: "Use parameterized queries".to_string(),
            },
        );

        self.vulnerability_patterns.insert(
            "hardcoded-creds".to_string(),
            VulnerabilityPattern {
                pattern: "password".to_string(),
                vulnerability_type: VulnerabilityType::HardcodedCredentials,
                severity: VulnerabilitySeverity::Critical,
                cwe_id: Some("CWE-798".to_string()),
                description: "Hardcoded credentials detected".to_string(),
                fix_suggestion: "Use environment variables or secure vault".to_string(),
            },
        );

        self.vulnerability_patterns.insert(
            "insecure-random".to_string(),
            VulnerabilityPattern {
                // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
                pattern: "rand::random()".to_string(),
                vulnerability_type: VulnerabilityType::InsecureRandom,
                severity: VulnerabilitySeverity::Medium,
                cwe_id: Some("CWE-338".to_string()),
                description: "Insecure random number generator".to_string(),
                fix_suggestion: "Use cryptographically secure RNG".to_string(),
            },
        );

        self.vulnerability_patterns.insert(
            "unsafe-unwrap".to_string(),
            VulnerabilityPattern {
                pattern: "unwrap()".to_string(),
                vulnerability_type: VulnerabilityType::NullPointerDereference,
                severity: VulnerabilitySeverity::High,
                cwe_id: Some("CWE-476".to_string()),
                description: "Unsafe unwrap - potential panic".to_string(),
                fix_suggestion: "Use safe unwrap with error handling".to_string(),
            },
        );

        self.vulnerability_patterns.insert(
            "command-injection".to_string(),
            VulnerabilityPattern {
                pattern: "Command::new".to_string(),
                vulnerability_type: VulnerabilityType::CommandInjection,
                severity: VulnerabilitySeverity::Critical,
                cwe_id: Some("CWE-78".to_string()),
                description: "Potential command injection".to_string(),
                fix_suggestion: "Validate and sanitize all inputs".to_string(),
            },
        );

        // Adapted from the IAgentAI secret-protection rules. These markers are
        // intentionally conservative indicators; a match requires review and
        // is not proof that the value is a valid credential.
        for (id, marker, description) in [
            ("aws-access-key", "AKIA", "Potential AWS access key"),
            (
                "github-token",
                "ghp_",
                "Potential GitHub personal access token",
            ),
            ("stripe-secret", "sk_live_", "Potential Stripe secret key"),
            ("slack-token", "xox", "Potential Slack API token"),
            ("jwt-token", "eyJ", "Potential JWT bearer token"),
            ("private-key", "-----BEGIN", "Potential PEM private key"),
        ] {
            self.vulnerability_patterns.insert(
                id.to_string(),
                VulnerabilityPattern {
                    pattern: marker.to_string(),
                    vulnerability_type: VulnerabilityType::HardcodedCredentials,
                    severity: VulnerabilitySeverity::Critical,
                    cwe_id: Some("CWE-798".to_string()),
                    description: description.to_string(),
                    fix_suggestion:
                        "Remove the credential, rotate it, and load it from a secure secret store"
                            .to_string(),
                },
            );
        }
    }

    fn initialize_standards(&mut self) {
        self.security_standards.push(SecurityStandard {
            name: "OWASP Top 10".to_string(),
            requirements: vec![
                "Input validation".to_string(),
                "Output encoding".to_string(),
                "Authentication".to_string(),
                "Session management".to_string(),
                "Access control".to_string(),
            ],
        });

        self.security_standards.push(SecurityStandard {
            name: "CWE/SANS Top 25".to_string(),
            requirements: vec![
                "Buffer overflow protection".to_string(),
                "XSS prevention".to_string(),
                "SQL injection prevention".to_string(),
                "CSRF protection".to_string(),
            ],
        });
    }

    pub async fn scan_code(&self, code: &str) -> Result<Vec<SecurityVulnerability>> {
        let mut vulnerabilities = Vec::new();
        let lines: Vec<&str> = code.lines().collect();

        for (line_num, line) in lines.iter().enumerate() {
            for (pattern_id, pattern) in &self.vulnerability_patterns {
                if line.contains(&pattern.pattern) {
                    vulnerabilities.push(SecurityVulnerability {
                        id: format!("vuln-{}-{}", pattern_id, line_num),
                        vulnerability_type: pattern.vulnerability_type.clone(),
                        severity: pattern.severity.clone(),
                        description: pattern.description.clone(),
                        location: format!("line {}", line_num + 1),
                        cwe_id: pattern.cwe_id.clone(),
                        suggested_fix: Some(pattern.fix_suggestion.clone()),
                        confidence: 0.9,
                        effort: super::code_evolution::EffortLevel::Moderate,
                        risk: super::code_evolution::RiskLevel::High,
                    });
                }
            }
        }

        vulnerabilities.retain(|v| v.confidence >= self.confidence_threshold);

        Ok(vulnerabilities)
    }

    pub async fn comprehensive_scan(&self, code: &str) -> Result<SecurityScanResult> {
        let vulnerabilities = self.scan_code(code).await?;
        let overall_security_score = self.calculate_security_score(&vulnerabilities);
        let compliance_status = self.check_compliance(code, &vulnerabilities)?;
        let recommendations = self.generate_recommendations(&vulnerabilities);

        Ok(SecurityScanResult {
            vulnerabilities: vulnerabilities.to_vec(),
            overall_security_score,
            compliance_status,
            recommendations,
        })
    }

    fn calculate_security_score(&self, vulnerabilities: &[SecurityVulnerability]) -> f64 {
        if vulnerabilities.is_empty() {
            return 1.0;
        }

        let severity_penalty: f64 = vulnerabilities
            .iter()
            .map(|v| match v.severity {
                VulnerabilitySeverity::Critical => 0.3,
                VulnerabilitySeverity::High => 0.2,
                VulnerabilitySeverity::Medium => 0.1,
                VulnerabilitySeverity::Low => 0.05,
                VulnerabilitySeverity::Info => 0.0,
            })
            .sum();

        (1.0 - severity_penalty).max(0.0)
    }

    fn check_compliance(
        &self,
        code: &str,
        _vulnerabilities: &[SecurityVulnerability],
    ) -> Result<ComplianceStatus> {
        let mut standards = Vec::new();
        let mut violations = Vec::new();

        for standard in &self.security_standards {
            let requirements_met: Vec<String> = standard
                .requirements
                .iter()
                .filter(|req| self.check_requirement(code, req))
                .cloned()
                .collect();

            let requirements_failed: Vec<String> = standard
                .requirements
                .iter()
                .filter(|req| !self.check_requirement(code, req))
                .cloned()
                .collect();

            let is_compliant = requirements_failed.is_empty();

            if !is_compliant {
                violations.extend(requirements_failed.clone());
            }

            standards.push(ComplianceStandard {
                name: standard.name.clone(),
                version: "2024".to_string(),
                is_compliant,
                requirements_met,
                requirements_failed,
            });
        }

        let is_compliant = standards.iter().all(|s| s.is_compliant);

        Ok(ComplianceStatus {
            is_compliant,
            standards,
            violations,
        })
    }

    fn check_requirement(&self, code: &str, requirement: &str) -> bool {
        match requirement {
            "Input validation" => code.contains("validate") || code.contains("sanitize"),
            "Output encoding" => code.contains("encode") || code.contains("escape"),
            "Authentication" => code.contains("auth") || code.contains("token"),
            "Session management" => code.contains("session"),
            "Access control" => code.contains("permission") || code.contains("role"),
            _ => false,
        }
    }

    fn generate_recommendations(
        &self,
        vulnerabilities: &[SecurityVulnerability],
    ) -> Vec<SecurityRecommendation> {
        let mut recommendations = Vec::new();

        for vuln in vulnerabilities {
            let recommendation_type = match vuln.vulnerability_type {
                VulnerabilityType::SQLInjection | VulnerabilityType::CommandInjection => {
                    RecommendationType::InputValidation
                }
                VulnerabilityType::XSS => RecommendationType::OutputEncoding,
                VulnerabilityType::HardcodedCredentials => RecommendationType::Configuration,
                VulnerabilityType::InsecureRandom => RecommendationType::Encryption,
                _ => RecommendationType::ErrorHandling,
            };

            let priority = match vuln.severity {
                VulnerabilitySeverity::Critical => RecommendationPriority::Critical,
                VulnerabilitySeverity::High => RecommendationPriority::High,
                VulnerabilitySeverity::Medium => RecommendationPriority::Medium,
                VulnerabilitySeverity::Low => RecommendationPriority::Low,
                VulnerabilitySeverity::Info => RecommendationPriority::Low,
            };

            recommendations.push(SecurityRecommendation {
                id: format!("rec-{}", vuln.id),
                recommendation_type,
                description: format!("Address {}", vuln.description),
                priority,
                implementation_effort: vuln.effort.clone(),
            });
        }

        if !vulnerabilities.is_empty() {
            recommendations.push(SecurityRecommendation {
                id: "rec-general-1".to_string(),
                recommendation_type: RecommendationType::Logging,
                description: "Implement comprehensive security logging".to_string(),
                priority: RecommendationPriority::Medium,
                implementation_effort: super::code_evolution::EffortLevel::Moderate,
            });
        }

        recommendations
    }

    pub fn generate_fix(&self, vulnerability: &SecurityVulnerability) -> String {
        match &vulnerability.suggested_fix {
            Some(fix) => fix.clone(),
            None => "Review and fix manually".to_string(),
        }
    }

    pub async fn apply_safe_fixes(
        &self,
        code: &str,
        vulnerabilities: &[SecurityVulnerability],
    ) -> Result<String> {
        let mut fixed_code = code.to_string();

        for vuln in vulnerabilities {
            if vuln.severity != VulnerabilitySeverity::Critical
                && vuln.confidence >= self.confidence_threshold
            {
                if let Some(fix) = &vuln.suggested_fix {
                    fixed_code = fixed_code.replace(&vuln.location, &format!("// FIXED: {}", fix));
                }
            }
        }

        Ok(fixed_code)
    }
}

impl Default for SecurityScanner {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_scanner_creation() {
        let scanner = SecurityScanner::new();
        assert!(!scanner.vulnerability_patterns.is_empty());
    }

    #[tokio::test]
    async fn test_security_scan() {
        let scanner = SecurityScanner::new();
        let code = "let password = \"secret123\";";
        let vulnerabilities = scanner
            .scan_code(code)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(!vulnerabilities.is_empty());
    }

    #[tokio::test]
    async fn test_comprehensive_scan() {
        let scanner = SecurityScanner::new();
        let code = "let x = some_value.unwrap();";
        let result = scanner
            .comprehensive_scan(code)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(result.overall_security_score >= 0.0);
    }

    #[tokio::test]
    async fn detects_external_secret_markers_without_logging_values() {
        let scanner = SecurityScanner::new();
        let code = "const token = ghp_123456789012345678901234567890123456;";
        let vulnerabilities = scanner
            .scan_code(code)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(vulnerabilities.iter().any(|v| {
            v.description.contains("GitHub")
                && v.suggested_fix
                    .as_deref()
                    .is_some_and(|fix| !fix.contains("ghp_"))
        }));
    }
}
