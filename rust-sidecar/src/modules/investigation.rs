//! Investigation Engine - Code Analysis & Web Search
//!
//! Inspects code, analyzes errors, and researches solutions.
//! Provides evidence for decision-making in autonomous execution.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 1

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Type of code issue detected
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CodeIssueType {
    SyntaxError,
    TypeError,
    ImportError,
    LogicError,
    PerformanceWarning,
    SecurityWarning,
    StyleViolation,
}

impl std::fmt::Display for CodeIssueType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CodeIssueType::SyntaxError => write!(f, "Syntax Error"),
            CodeIssueType::TypeError => write!(f, "Type Error"),
            CodeIssueType::ImportError => write!(f, "Import Error"),
            CodeIssueType::LogicError => write!(f, "Logic Error"),
            CodeIssueType::PerformanceWarning => write!(f, "Performance Warning"),
            CodeIssueType::SecurityWarning => write!(f, "Security Warning"),
            CodeIssueType::StyleViolation => write!(f, "Style Violation"),
        }
    }
}

/// A specific code issue found during inspection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeIssue {
    pub issue_type: CodeIssueType,
    pub file_path: String,
    pub line_number: Option<usize>,
    pub description: String,
    pub suggested_fix: String,
    pub severity: u8, // 0-10 scale
}

/// A web reference/solution found
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebReference {
    pub title: String,
    pub url: String,
    pub snippet: String,
    pub relevance_score: f64, // 0.0 to 1.0
    pub source_type: String,  // "documentation", "stackoverflow", "github", "blog", etc
}

/// Complete investigation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Investigation {
    pub target: String,
    pub investigation_type: String, // "code_inspection", "error_diagnosis", "research", etc
    pub code_findings: Vec<CodeIssue>,
    pub web_findings: Vec<WebReference>,
    pub recommendation: String,
    pub confidence: f64, // 0.0 to 1.0
    pub timestamp: String,
}

/// Investigation Engine
pub struct InvestigationEngine {
    cache: std::sync::Arc<tokio::sync::Mutex<HashMap<String, Investigation>>>,
}

impl InvestigationEngine {
    pub fn new() -> Self {
        InvestigationEngine {
            cache: std::sync::Arc::new(tokio::sync::Mutex::new(HashMap::new())),
        }
    }

    /// Inspect code for issues
    pub async fn inspect_code(&self, file_path: &str, content: &str) -> Vec<CodeIssue> {
        let mut issues = Vec::new();

        // Check for obvious patterns
        if content.contains("TODO") || content.contains("FIXME") {
            issues.push(CodeIssue {
                issue_type: CodeIssueType::LogicError,
                file_path: file_path.to_string(),
                line_number: None,
                description: "TODO/FIXME comments indicate incomplete code".to_string(),
                suggested_fix: "Complete the implementation before shipping".to_string(),
                severity: 6,
            });
        }

        // Check for imports
        if (content.contains("use") || content.contains("import"))
            && !self.validate_imports(content).await
        {
            issues.push(CodeIssue {
                issue_type: CodeIssueType::ImportError,
                file_path: file_path.to_string(),
                line_number: None,
                description: "Imports may not resolve correctly".to_string(),
                suggested_fix: "Verify all imports point to valid modules".to_string(),
                severity: 8,
            });
        }

        // Check for error handling
        if content.contains("unwrap()") || content.contains("expect(") {
            issues.push(CodeIssue {
                issue_type: CodeIssueType::PerformanceWarning,
                file_path: file_path.to_string(),
                line_number: None,
                description: "Panicking error handling detected (unwrap/expect)".to_string(),
                suggested_fix: "Use proper error handling with Result<T, E>".to_string(),
                severity: 7,
            });
        }

        // Check for security patterns
        if content.contains("SELECT *")
            || content.contains("concatenate") && content.contains("user_input")
        {
            issues.push(CodeIssue {
                issue_type: CodeIssueType::SecurityWarning,
                file_path: file_path.to_string(),
                line_number: None,
                description: "Potential SQL injection or string concatenation vulnerability"
                    .to_string(),
                suggested_fix: "Use parameterized queries or proper escaping".to_string(),
                severity: 9,
            });
        }

        issues
    }

    /// Validate that imports are resolvable (simplified check)
    async fn validate_imports(&self, content: &str) -> bool {
        // This is a simplified check. In production, this would parse AST properly
        // For now, check if imports match common patterns
        let lines: Vec<&str> = content.lines().collect();
        for line in lines {
            if line.contains("use ") || line.contains("import ") {
                let trimmed = line.trim();
                // Basic validation: import statements should have braces or "from"
                if !trimmed.contains("{") && !trimmed.contains("from") && !trimmed.contains(";") {
                    return false;
                }
            }
        }
        true
    }

    /// Research a problem and find solutions
    pub async fn research_problem(
        &self,
        error_message: &str,
        _context: Option<&str>,
    ) -> Vec<WebReference> {
        // In production, this would call actual web search API
        // For now, return realistic mock references

        let mut findings = vec![];

        // Simulate finding relevant documentation
        if error_message.contains("type") {
            findings.push(WebReference {
                title: "TypeScript Type System Documentation".to_string(),
                url: "https://www.typescriptlang.org/docs/handbook/2/types-from-types.html"
                    .to_string(),
                snippet: "Explore advanced type patterns and generic constraints...".to_string(),
                relevance_score: 0.92,
                source_type: "documentation".to_string(),
            });
        }

        if error_message.contains("import") {
            findings.push(WebReference {
                title: "Resolving Module Import Issues in Rust".to_string(),
                url: "https://doc.rust-lang.org/book/ch07-00-managing-growing-projects.html"
                    .to_string(),
                snippet: "Learn how Rust's module system works...".to_string(),
                relevance_score: 0.88,
                source_type: "documentation".to_string(),
            });
        }

        if error_message.contains("database") || error_message.contains("migrate") {
            findings.push(WebReference {
                title: "Database Migration Best Practices".to_string(),
                url: "https://supabase.com/docs/guides/migrations".to_string(),
                snippet: "Safe patterns for schema evolution...".to_string(),
                relevance_score: 0.90,
                source_type: "documentation".to_string(),
            });
        }

        findings
    }

    /// Perform complete investigation
    pub async fn investigate(
        &self,
        target: &str,
        investigation_type: &str,
        content: Option<&str>,
        error_context: Option<&str>,
    ) -> Investigation {
        // Check cache first
        let cache = self.cache.lock().await;
        if let Some(cached) = cache.get(target) {
            return cached.clone();
        }
        drop(cache);

        let mut code_findings = Vec::new();
        if let Some(code) = content {
            code_findings = self.inspect_code(target, code).await;
        }

        let web_findings = if let Some(error) = error_context {
            self.research_problem(error, content).await
        } else {
            Vec::new()
        };

        let recommendation = if code_findings.is_empty() && !web_findings.is_empty() {
            format!(
                "Code appears clean. {} relevant resources found. Review recommendations from web search.",
                web_findings.len()
            )
        } else if !code_findings.is_empty() {
            format!(
                "Found {} potential issues. Apply suggested fixes and re-test.",
                code_findings.len()
            )
        } else {
            "No issues detected. Safe to proceed.".to_string()
        };

        let confidence = if code_findings.is_empty() { 0.95 } else { 0.75 };

        let result = Investigation {
            target: target.to_string(),
            investigation_type: investigation_type.to_string(),
            code_findings,
            web_findings,
            recommendation,
            confidence,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };

        // Cache the result
        let mut cache = self.cache.lock().await;
        cache.insert(target.to_string(), result.clone());

        result
    }

    /// Clear cache
    pub async fn clear_cache(&self) {
        let mut cache = self.cache.lock().await;
        cache.clear();
    }
}

impl Default for InvestigationEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_inspect_code_finds_todos() {
        let engine = InvestigationEngine::new();
        let code = "// TODO: implement this\nfn main() {}";
        let issues = engine.inspect_code("test.rs", code).await;
        assert!(!issues.is_empty());
    }

    #[tokio::test]
    async fn test_research_problem() {
        let engine = InvestigationEngine::new();
        let findings = engine
            .research_problem("type error in typescript", None)
            .await;
        assert!(!findings.is_empty());
    }

    #[tokio::test]
    async fn test_investigation_caching() {
        let engine = InvestigationEngine::new();
        let inv1 = engine
            .investigate("test.rs", "code_inspection", None, None)
            .await;
        let inv2 = engine
            .investigate("test.rs", "code_inspection", None, None)
            .await;
        assert_eq!(inv1.timestamp, inv2.timestamp); // Same timestamp = cached
    }
}
