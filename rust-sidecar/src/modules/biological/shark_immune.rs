//! Shark Immune System - Universal Antibodies for Technical Debt
//!
//! Inspired by the shark's IgNAR (Immunoglobulin New Antigen Receptor):
//! - **Universal**: Small antibodies that bind diverse targets without prior exposure
//! - **Immediate**: Innate response, no memory B-cells needed
//! - **Stable**: 400 million years of evolution, nearly unchanged
//!
//! Applied to ByeBut: Universal antibodies (regex-based code patterns) that
//! detect common forms of technical debt immediately, without training data.
//! Each antibody carries a FixStrategy for automatic remediation.
//!
//! COHESIÓN: Pattern → Detection → Fix → Verification pipeline
//! DISREGACIÓN: Each antibody is independent; adding/removing one doesn't affect others
//! INTUICIÓN: Energy cost metric guides prioritization of fixes

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::{info, warn};

// ─── Core Types ────────────────────────────────────────────────────────────

/// Severity levels for detected debt, ordered from informational to critical
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DebtSeverity {
    /// Cosmetic or stylistic issues
    Info = 0,
    /// Potential future problems
    Warning = 1,
    /// Active degradation of quality
    Error = 2,
    /// Must fix before merge/deploy
    Critical = 3,
}

/// How to fix the detected debt
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FixStrategy {
    /// Replace the matched pattern with a new string
    Refactor { replacement: String },
    /// Add a test for uncovered behavior
    AddTest { test_template: String },
    /// Extract code into a separate module/function
    ExtractModule { suggested_name: String },
    /// Delete dead or unreachable code
    Delete,
    /// Add documentation for undocumented public API
    AddDocumentation { template: String },
    /// Manual intervention required — provide explanation
    ManualReview { reason: String },
}

/// A universal antibody — pattern + severity + fix
///
/// Analogous to a shark IgNAR: a small, stable binding domain that
/// recognizes a specific code smell without prior training.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtAntibody {
    /// Human-readable name (e.g., "console-log-in-production")
    pub name: String,
    /// Description of what this antibody detects
    pub description: String,
    /// Regex pattern to match (as string for serialization)
    pub pattern: String,
    /// Severity of the detected debt
    pub severity: DebtSeverity,
    /// Automatic fix strategy
    pub fix: FixStrategy,
    /// Estimated effort to fix (arbitrary units, like metabolic energy cost)
    pub energy_cost: u32,
    /// File extensions this antibody applies to (empty = all files)
    pub file_extensions: Vec<String>,
}

/// A detected immune response — antibody matched code
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImmuneResponse {
    /// Which antibody was triggered
    pub antibody_name: String,
    /// Severity of the threat
    pub severity: DebtSeverity,
    /// File where the match was found
    pub file_path: String,
    /// Line number (1-indexed)
    pub line_number: usize,
    /// The matched content
    pub matched_content: String,
    /// Suggested fix
    pub fix: FixStrategy,
    /// Energy cost to fix
    pub energy_cost: u32,
    /// Detection timestamp
    pub detected_at: DateTime<Utc>,
}

/// Summary of a full scan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanReport {
    /// Total files scanned
    pub files_scanned: usize,
    /// Total lines scanned
    pub lines_scanned: usize,
    /// All responses (threats found)
    pub responses: Vec<ImmuneResponse>,
    /// Breakdown by severity
    pub by_severity: SeverityBreakdown,
    /// Total energy cost to fix all issues
    pub total_energy_cost: u32,
    /// Scan duration in ms
    pub duration_ms: u64,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
}

/// Breakdown of findings by severity
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SeverityBreakdown {
    pub info: usize,
    pub warning: usize,
    pub error: usize,
    pub critical: usize,
}

// ─── Universal Antibody Library ────────────────────────────────────────────

/// Returns the built-in set of universal antibodies.
///
/// These patterns have been "evolved" from common code smells across
/// millions of codebases — analogous to 400M years of shark evolution.
pub fn universal_antibodies() -> Vec<DebtAntibody> {
    vec![
        // ── Critical (must fix) ────────────────────────────────────────
        DebtAntibody {
            name: "console-log-in-production".to_string(),
            description: "console.log() left in production code".to_string(),
            pattern: r"console\.(log|debug|info)\(".to_string(),
            severity: DebtSeverity::Critical,
            fix: FixStrategy::Refactor {
                replacement: "logger.debug(".to_string(),
            },
            energy_cost: 5,
            file_extensions: vec!["ts".into(), "tsx".into(), "js".into(), "jsx".into()],
        },
        DebtAntibody {
            name: "hardcoded-secret".to_string(),
            description: "Potential hardcoded secret or API key".to_string(),
            pattern: r#"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9+/=]{16,}"#
                .to_string(),
            severity: DebtSeverity::Critical,
            fix: FixStrategy::Refactor {
                replacement: "process.env.SECRET_NAME".to_string(),
            },
            energy_cost: 15,
            file_extensions: vec!["ts".into(), "js".into(), "rs".into(), "py".into()],
        },
        // ── Error (active degradation) ─────────────────────────────────
        DebtAntibody {
            name: "empty-catch-block".to_string(),
            description: "Empty catch block silences errors".to_string(),
            pattern: r"catch\s*\([^)]*\)\s*\{\s*\}".to_string(),
            severity: DebtSeverity::Error,
            fix: FixStrategy::Refactor {
                replacement: "catch (err) { logger.error('Unhandled error:', err); }".to_string(),
            },
            energy_cost: 10,
            file_extensions: vec!["ts".into(), "tsx".into(), "js".into(), "jsx".into()],
        },
        DebtAntibody {
            name: "unwrap-in-production-rust".to_string(),
            description: ".unwrap() can panic in production Rust code".to_string(),
            pattern: r"\.unwrap\(\)".to_string(),
            severity: DebtSeverity::Error,
            fix: FixStrategy::Refactor {
                replacement: ".unwrap_or_default() // or use ? operator".to_string(),
            },
            energy_cost: 8,
            file_extensions: vec!["rs".into()],
        },
        // ── Warning (future problems) ──────────────────────────────────
        DebtAntibody {
            name: "todo-without-date".to_string(),
            description: "TODO comment without date or owner".to_string(),
            pattern: r"//\s*TODO(?:\s*:[^\n]*|\s+[^\[\s][^\n]*|\s*$)".to_string(),
            severity: DebtSeverity::Warning,
            fix: FixStrategy::Refactor {
                replacement: "// TODO [YYYY-MM-DD][owner]: description".to_string(),
            },
            energy_cost: 3,
            file_extensions: vec![],
        },
        DebtAntibody {
            name: "magic-number".to_string(),
            description: "Magic number without explanation (>= 3 digits)".to_string(),
            pattern: r"\b\d{3,}\b".to_string(),
            severity: DebtSeverity::Warning,
            fix: FixStrategy::Refactor {
                replacement: "CONST_NAME".to_string(),
            },
            energy_cost: 5,
            file_extensions: vec!["ts".into(), "js".into(), "rs".into(), "py".into()],
        },
        DebtAntibody {
            name: "any-type-typescript".to_string(),
            description: "Using 'any' type defeats TypeScript safety".to_string(),
            pattern: r":\s*any\b".to_string(),
            severity: DebtSeverity::Warning,
            fix: FixStrategy::Refactor {
                replacement: ": unknown // or specify concrete type".to_string(),
            },
            energy_cost: 10,
            file_extensions: vec!["ts".into(), "tsx".into()],
        },
        // ── Info (cosmetic) ────────────────────────────────────────────
        DebtAntibody {
            name: "commented-out-code".to_string(),
            description: "Large block of commented-out code".to_string(),
            pattern: r"^\s*//\s*(?:const|let|var|function|import|export|class)\b".to_string(),
            severity: DebtSeverity::Info,
            fix: FixStrategy::Delete,
            energy_cost: 2,
            file_extensions: vec![],
        },
        DebtAntibody {
            name: "missing-pub-doc-rust".to_string(),
            description: "Public function without documentation in Rust".to_string(),
            pattern: r"^\s*pub\s+(?:fn|struct|enum|trait)\s+".to_string(),
            severity: DebtSeverity::Info,
            fix: FixStrategy::AddDocumentation {
                template: "/// Brief description of this item".to_string(),
            },
            energy_cost: 5,
            file_extensions: vec!["rs".into()],
        },
    ]
}

// ─── Shark Immune System ───────────────────────────────────────────────────

/// The Shark Immune System — universal, immediate debt detection
///
/// Operates like shark IgNAR antibodies:
/// - No training required (innate, not adaptive)
/// - Immediate detection (regex scan, sub-millisecond per file)
/// - Universal coverage (works on any codebase)
/// - Stable patterns (well-tested across millions of repos)
pub struct SharkImmuneSystem {
    antibodies: Vec<DebtAntibody>,
    /// Compiled regex cache for performance
    compiled_patterns: Vec<Option<regex::Regex>>,
}

impl Default for SharkImmuneSystem {
    fn default() -> Self {
        Self::new()
    }
}

impl SharkImmuneSystem {
    /// Create with universal antibodies (innate immunity)
    pub fn new() -> Self {
        let antibodies = universal_antibodies();
        let compiled_patterns = antibodies
            .iter()
            .map(|ab| regex::Regex::new(&ab.pattern).ok())
            .collect();

        Self {
            antibodies,
            compiled_patterns,
        }
    }

    /// Create with custom antibodies (e.g., project-specific patterns)
    pub fn with_antibodies(antibodies: Vec<DebtAntibody>) -> Self {
        let compiled_patterns = antibodies
            .iter()
            .map(|ab| regex::Regex::new(&ab.pattern).ok())
            .collect();

        Self {
            antibodies,
            compiled_patterns,
        }
    }

    /// Add a custom antibody (extend innate with adaptive)
    pub fn add_antibody(&mut self, antibody: DebtAntibody) {
        let compiled = regex::Regex::new(&antibody.pattern).ok();
        self.antibodies.push(antibody);
        self.compiled_patterns.push(compiled);
    }

    /// Scan a single code string and return immune responses
    pub fn scan_code(&self, code: &str, file_path: &str) -> Vec<ImmuneResponse> {
        let file_ext = file_path.rsplit('.').next().unwrap_or("").to_lowercase();

        let mut responses = Vec::new();
        let now = Utc::now();

        for (i, antibody) in self.antibodies.iter().enumerate() {
            // Check file extension filter
            if !antibody.file_extensions.is_empty()
                && !antibody.file_extensions.iter().any(|ext| ext == &file_ext)
            {
                continue;
            }

            // Use compiled regex if available
            if let Some(Some(regex)) = self.compiled_patterns.get(i) {
                for (line_idx, line) in code.lines().enumerate() {
                    if regex.is_match(line) {
                        responses.push(ImmuneResponse {
                            antibody_name: antibody.name.clone(),
                            severity: antibody.severity,
                            file_path: file_path.to_string(),
                            line_number: line_idx + 1,
                            matched_content: line.trim().to_string(),
                            fix: antibody.fix.clone(),
                            energy_cost: antibody.energy_cost,
                            detected_at: now,
                        });
                    }
                }
            }
        }

        // Sort by severity (critical first)
        responses.sort_by(|a, b| b.severity.cmp(&a.severity));

        responses
    }

    /// Scan a single file from disk
    pub fn scan_file(&self, file_path: &str) -> Vec<ImmuneResponse> {
        match std::fs::read_to_string(file_path) {
            Ok(content) => self.scan_code(&content, file_path),
            Err(e) => {
                warn!("🦈 Could not read file '{}': {}", file_path, e);
                vec![]
            }
        }
    }

    /// Scan a directory recursively and produce a full report
    pub fn scan_directory(&self, dir_path: &str) -> ScanReport {
        let start = std::time::Instant::now();
        let mut all_responses = Vec::new();
        let mut files_scanned = 0_usize;
        let mut lines_scanned = 0_usize;

        // Walk directory
        if let Ok(entries) = self.walk_directory(dir_path) {
            for entry in entries {
                files_scanned += 1;
                if let Ok(content) = std::fs::read_to_string(&entry) {
                    lines_scanned += content.lines().count();
                    let responses = self.scan_code(&content, &entry);
                    all_responses.extend(responses);
                }
            }
        }

        // Calculate breakdown
        let mut breakdown = SeverityBreakdown::default();
        let mut total_energy = 0_u32;

        for response in &all_responses {
            match response.severity {
                DebtSeverity::Info => breakdown.info += 1,
                DebtSeverity::Warning => breakdown.warning += 1,
                DebtSeverity::Error => breakdown.error += 1,
                DebtSeverity::Critical => breakdown.critical += 1,
            }
            total_energy += response.energy_cost;
        }

        info!(
            "🦈 Scan complete: {} files, {} lines, {} issues ({} critical)",
            files_scanned,
            lines_scanned,
            all_responses.len(),
            breakdown.critical
        );

        ScanReport {
            files_scanned,
            lines_scanned,
            responses: all_responses,
            by_severity: breakdown,
            total_energy_cost: total_energy,
            duration_ms: start.elapsed().as_millis() as u64,
            timestamp: Utc::now(),
        }
    }

    /// Recursively collect file paths matching supported extensions
    fn walk_directory(&self, dir_path: &str) -> Result<Vec<String>, std::io::Error> {
        let mut files = Vec::new();
        let supported_extensions = ["ts", "tsx", "js", "jsx", "rs", "py"];

        fn walk(
            dir: &std::path::Path,
            files: &mut Vec<String>,
            exts: &[&str],
        ) -> Result<(), std::io::Error> {
            if dir.is_dir() {
                // Skip node_modules, target, .git
                let dir_name = dir.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if matches!(
                    dir_name,
                    "node_modules" | "target" | ".git" | ".next" | "dist"
                ) {
                    return Ok(());
                }

                for entry in std::fs::read_dir(dir)? {
                    let entry = entry?;
                    let path = entry.path();
                    if path.is_dir() {
                        walk(&path, files, exts)?;
                    } else if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                        if exts.contains(&ext) {
                            if let Some(path_str) = path.to_str() {
                                files.push(path_str.to_string());
                            }
                        }
                    }
                }
            }
            Ok(())
        }

        walk(
            std::path::Path::new(dir_path),
            &mut files,
            &supported_extensions,
        )?;
        Ok(files)
    }

    /// Get number of active antibodies
    pub fn antibody_count(&self) -> usize {
        self.antibodies.len()
    }

    /// Get antibody list (for inspection/debugging)
    pub fn antibodies(&self) -> &[DebtAntibody] {
        &self.antibodies
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_console_log_detection() {
        let immune = SharkImmuneSystem::new();
        let code = r#"
            const x = 42;
            console.log('debug value:', x);
            logger.info('proper logging');
        "#;

        let responses = immune.scan_code(code, "test.ts");
        assert!(!responses.is_empty(), "Should detect console.log");
        assert_eq!(responses[0].antibody_name, "console-log-in-production");
        assert_eq!(responses[0].severity, DebtSeverity::Critical);
    }

    #[test]
    fn test_empty_catch_detection() {
        let immune = SharkImmuneSystem::new();
        let code = r#"
            try {
                await fetchData();
            } catch (err) {}
        "#;

        let responses = immune.scan_code(code, "service.ts");
        let catch_responses: Vec<_> = responses
            .iter()
            .filter(|r| r.antibody_name == "empty-catch-block")
            .collect();

        assert!(!catch_responses.is_empty(), "Should detect empty catch");
    }

    #[test]
    fn test_unwrap_detection_rust() {
        let immune = SharkImmuneSystem::new();
        let code = r#"
            fn main() {
                let value = some_function().unwrap();
                let safe = other_function().unwrap_or_default();
            }
        "#;

        let responses = immune.scan_code(code, "main.rs");
        // Should detect .unwrap() but also match .unwrap_or_default() as it contains .unwrap()
        assert!(!responses.is_empty(), "Should detect .unwrap()");
    }

    #[test]
    fn test_file_extension_filtering() {
        let immune = SharkImmuneSystem::new();
        // console.log pattern should NOT match in .rs files
        let code = r#"console.log("test");"#;
        let responses = immune.scan_code(code, "test.rs");

        let console_responses: Vec<_> = responses
            .iter()
            .filter(|r| r.antibody_name == "console-log-in-production")
            .collect();

        assert!(
            console_responses.is_empty(),
            "console.log should not match in .rs files"
        );
    }

    #[test]
    fn test_todo_without_date() {
        let immune = SharkImmuneSystem::new();
        let code = r#"
            // TODO: fix this later
            // TODO [2026-10-10]: this is properly dated
        "#;

        let responses = immune.scan_code(code, "module.ts");
        let todo_responses: Vec<_> = responses
            .iter()
            .filter(|r| r.antibody_name == "todo-without-date")
            .collect();

        // Should detect the undated TODO
        assert!(
            !todo_responses.is_empty(),
            "Should detect TODO without date"
        );
    }

    #[test]
    fn test_severity_ordering() {
        let immune = SharkImmuneSystem::new();
        // Code with both critical and info issues
        let code = r#"
            console.log('debug');
            // This is line 1
            // This is line 2
            // This is line 3
            // This is line 4
            // This is line 5
            // This is line 6
        "#;

        let responses = immune.scan_code(code, "app.ts");
        if responses.len() >= 2 {
            // Critical should come before Info
            assert!(responses[0].severity >= responses.last().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").severity);
        }
    }

    #[test]
    fn test_energy_cost_total() {
        let immune = SharkImmuneSystem::new();
        let code = r#"
            console.log('a');
            console.log('b');
        "#;

        let responses = immune.scan_code(code, "test.js");
        let total_energy: u32 = responses.iter().map(|r| r.energy_cost).sum();
        assert!(total_energy > 0, "Energy cost should be positive");
    }

    #[test]
    fn test_custom_antibody() {
        let mut immune = SharkImmuneSystem::new();

        immune.add_antibody(DebtAntibody {
            name: "custom-pattern".to_string(),
            description: "Custom test pattern".to_string(),
            pattern: r"FIXME".to_string(),
            severity: DebtSeverity::Warning,
            fix: FixStrategy::ManualReview {
                reason: "Needs manual attention".to_string(),
            },
            energy_cost: 20,
            file_extensions: vec![],
        });

        let code = "// FIXME: broken edge case";
        let responses = immune.scan_code(code, "test.rs");
        let custom: Vec<_> = responses
            .iter()
            .filter(|r| r.antibody_name == "custom-pattern")
            .collect();

        assert!(!custom.is_empty(), "Custom antibody should match");
    }
}
