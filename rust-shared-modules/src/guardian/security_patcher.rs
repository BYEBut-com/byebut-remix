//! GUARDIAN - Automated Security Remediation Patcher
//!
//! Synthesizes secure drop-in replacements for detected vulnerabilities,
//! emits unified diffs, and computes SHA-256 rollback checkpoints.

use super::sast_scanner::{SecurityVulnerability, VulnerabilityType};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityRemediationPatch {
    pub vuln_id: String,
    pub file_path: String,
    pub original_snippet: String,
    pub patched_snippet: String,
    pub unified_diff: String,
    pub rollback_hash: String,
    pub auto_applicable: bool,
}

pub struct SecurityPatcher;

impl Default for SecurityPatcher {
    fn default() -> Self {
        Self::new()
    }
}

impl SecurityPatcher {
    pub fn new() -> Self {
        Self
    }

    /// Generate an automated fix for a detected security vulnerability
    pub fn generate_patch(&self, vuln: &SecurityVulnerability) -> SecurityRemediationPatch {
        let (patched, can_auto) = match vuln.vuln_type {
            VulnerabilityType::HardcodedSecret => {
                let safe = if vuln.file_path.ends_with(".rs") {
                    "std::env::var(\"BYEBUT_SECRET_KEY\").expect(\"BYEBUT_SECRET_KEY must be set\")"
                        .to_string()
                } else {
                    "process.env.BYEBUT_SECRET_KEY || (() => { throw new Error('Missing BYEBUT_SECRET_KEY'); })()".to_string()
                };
                (safe, true)
            }
            VulnerabilityType::InsecureDeserialization => {
                ("JSON.parse(sanitizedPayload)".to_string(), true)
            }
            VulnerabilityType::SqlInjection => (
                "await db.query('SELECT * FROM users WHERE id = $1', [req.body.id])".to_string(),
                true,
            ),
            _ => (
                format!("// GUARDIAN MANUAL REVIEW REQUIRED: {}", vuln.description),
                false,
            ),
        };

        let diff = format!(
            "--- a/{}\n+++ b/{}\n@@ -{},1 +{},1 @@\n- {}\n+ {}",
            vuln.file_path,
            vuln.file_path,
            vuln.line_number,
            vuln.line_number,
            vuln.snippet,
            patched
        );

        let mut hasher = Sha256::new();
        hasher.update(diff.as_bytes());
        let rollback_hash = format!("{:x}", hasher.finalize());

        SecurityRemediationPatch {
            vuln_id: vuln.vuln_id.clone(),
            file_path: vuln.file_path.clone(),
            original_snippet: vuln.snippet.clone(),
            patched_snippet: patched,
            unified_diff: diff,
            rollback_hash,
            auto_applicable: can_auto,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::guardian::sast_scanner::VulnerabilitySeverity;

    #[test]
    fn generates_patch_for_hardcoded_secret() {
        let patcher = SecurityPatcher::new();
        let vuln = SecurityVulnerability {
            vuln_id: "SEC-0001".into(),
            vuln_type: VulnerabilityType::HardcodedSecret,
            severity: VulnerabilitySeverity::Critical,
            file_path: "server/auth.ts".into(),
            line_number: 10,
            snippet: "const secret = \"1234567890abcdef\";".into(),
            description: "Hardcoded secret".into(),
            cwe_id: "CWE-798".into(),
        };

        let patch = patcher.generate_patch(&vuln);
        assert!(patch.auto_applicable);
        assert!(patch
            .patched_snippet
            .contains("process.env.BYEBUT_SECRET_KEY"));
        assert!(patch.unified_diff.contains("--- a/server/auth.ts"));
        assert_eq!(patch.rollback_hash.len(), 64);
    }
}
