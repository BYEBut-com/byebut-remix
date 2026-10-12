//! Refactoring Engine - Intelligent automatic refactoring
//!
//! This system implements:
//! - Automatic refactoring suggestions
//! - Code smell detection
//! - Dead code elimination
use crate::error::Result;
/// - Duplicate code consolidation
/// - Complexity reduction
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Refactoring suggestion
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RefactoringSuggestion {
    pub id: String,
    pub refactoring_type: RefactoringType,
    pub description: String,
    pub current_code: String,
    pub suggested_code: String,
    pub confidence: f64,
    pub effort: super::code_evolution::EffortLevel,
    pub risk: super::code_evolution::RiskLevel,
    pub benefits: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RefactoringType {
    ExtractMethod,
    ExtractVariable,
    InlineMethod,
    InlineVariable,
    RenameVariable,
    ReplaceMagicNumber,
    SimplifyConditional,
    RemoveDeadCode,
    ConsolidateDuplicate,
    ReduceComplexity,
    ImproveNaming,
}

/// Code smell
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeSmell {
    pub id: String,
    pub smell_type: CodeSmellType,
    pub description: String,
    pub severity: CodeSmellSeverity,
    pub location: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CodeSmellType {
    LongMethod,
    LargeClass,
    DuplicateCode,
    ComplexConditional,
    MagicNumber,
    PoorNaming,
    DeadCode,
    GodObject,
    FeatureEnvy,
    DataClumps,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CodeSmellSeverity {
    Critical,
    High,
    Medium,
    Low,
}

/// Refactoring engine
pub struct RefactoringEngine {
    refactoring_patterns: HashMap<String, RefactoringPattern>,
    confidence_threshold: f64,
}

#[derive(Debug, Clone)]
struct RefactoringPattern {
    pattern: String,
    description: String,
    refactoring_type: RefactoringType,
    suggestion: String,
}

impl RefactoringEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            refactoring_patterns: HashMap::new(),
            confidence_threshold: 0.75,
        };
        engine.initialize_patterns();
        engine
    }

    fn initialize_patterns(&mut self) {
        // Magic number pattern
        self.refactoring_patterns.insert(
            "magic-number".to_string(),
            RefactoringPattern {
                pattern: r"\b\d{2,}\b".to_string(),
                description: "Magic number detected".to_string(),
                refactoring_type: RefactoringType::ReplaceMagicNumber,
                suggestion: "Replace with named constant".to_string(),
            },
        );

        // Long method pattern
        self.refactoring_patterns.insert(
            "long-method".to_string(),
            RefactoringPattern {
                pattern: "fn ".to_string(),
                description: "Consider extracting method".to_string(),
                refactoring_type: RefactoringType::ExtractMethod,
                suggestion: "Extract complex logic into separate methods".to_string(),
            },
        );

        // Duplicate code pattern
        self.refactoring_patterns.insert(
            "duplicate".to_string(),
            RefactoringPattern {
                pattern: "clone()".to_string(),
                description: "Potential duplicate code".to_string(),
                refactoring_type: RefactoringType::ConsolidateDuplicate,
                suggestion: "Extract common logic into shared function".to_string(),
            },
        );
    }

    /// Suggest refactorings for code
    pub async fn suggest_refactorings(&self, code: &str) -> Result<Vec<RefactoringSuggestion>> {
        let mut suggestions = Vec::new();
        let lines: Vec<&str> = code.lines().collect();

        // Detect code smells
        let smells = self.detect_code_smells(code)?;

        // Generate refactoring suggestions based on smells
        for smell in smells {
            let suggestion = self.generate_refactoring_suggestion(&smell, code)?;
            suggestions.push(suggestion);
        }

        // Pattern-based suggestions
        for (line_num, line) in lines.iter().enumerate() {
            for (pattern_id, pattern) in &self.refactoring_patterns {
                if self.matches_pattern(line, &pattern.pattern) {
                    suggestions.push(RefactoringSuggestion {
                        id: format!("refactor-{}-{}", pattern_id, line_num),
                        refactoring_type: pattern.refactoring_type.clone(),
                        description: pattern.description.clone(),
                        current_code: line.trim().to_string(),
                        suggested_code: self.apply_refactoring(line, &pattern.refactoring_type),
                        confidence: 0.8,
                        effort: super::code_evolution::EffortLevel::Moderate,
                        risk: super::code_evolution::RiskLevel::Low,
                        benefits: vec![pattern.suggestion.clone()],
                    });
                }
            }
        }

        // Filter by confidence threshold
        suggestions.retain(|s| s.confidence >= self.confidence_threshold);

        Ok(suggestions)
    }

    /// Detect code smells
    fn detect_code_smells(&self, code: &str) -> Result<Vec<CodeSmell>> {
        let mut smells = Vec::new();
        let lines: Vec<&str> = code.lines().collect();

        // Long method detection
        if lines.len() > 50 {
            smells.push(CodeSmell {
                id: "smell-long-method".to_string(),
                smell_type: CodeSmellType::LongMethod,
                description: "Method is too long (>50 lines)".to_string(),
                severity: CodeSmellSeverity::Medium,
                location: "function".to_string(),
            });
        }

        // Magic number detection
        for (line_num, line) in lines.iter().enumerate() {
            if line.chars().any(|c| c.is_ascii_digit())
                && !line.contains("const")
                && !line.contains("let ")
            {
                smells.push(CodeSmell {
                    id: format!("smell-magic-{}", line_num),
                    smell_type: CodeSmellType::MagicNumber,
                    description: "Magic number detected".to_string(),
                    severity: CodeSmellSeverity::Low,
                    location: format!("line {}", line_num + 1),
                });
            }
        }

        // Dead code detection
        if code.contains("TODO") || code.contains("FIXME") {
            smells.push(CodeSmell {
                id: "smell-dead-code".to_string(),
                smell_type: CodeSmellType::DeadCode,
                description: "Incomplete code detected (TODO/FIXME)".to_string(),
                severity: CodeSmellSeverity::Medium,
                location: "multiple".to_string(),
            });
        }

        Ok(smells)
    }

    /// Generate refactoring suggestion from code smell
    fn generate_refactoring_suggestion(
        &self,
        smell: &CodeSmell,
        _code: &str,
    ) -> Result<RefactoringSuggestion> {
        let refactoring_type = match smell.smell_type {
            CodeSmellType::LongMethod => RefactoringType::ExtractMethod,
            CodeSmellType::MagicNumber => RefactoringType::ReplaceMagicNumber,
            CodeSmellType::DeadCode => RefactoringType::RemoveDeadCode,
            CodeSmellType::DuplicateCode => RefactoringType::ConsolidateDuplicate,
            _ => RefactoringType::SimplifyConditional,
        };

        let suggested_code = self.generate_suggested_code(&refactoring_type);

        Ok(RefactoringSuggestion {
            id: smell.id.clone(),
            refactoring_type,
            description: smell.description.clone(),
            current_code: "Current code".to_string(),
            suggested_code,
            confidence: 0.85,
            effort: super::code_evolution::EffortLevel::Moderate,
            risk: super::code_evolution::RiskLevel::Low,
            benefits: vec![
                "Improved maintainability".to_string(),
                "Better readability".to_string(),
            ],
        })
    }

    /// Check if line matches pattern
    fn matches_pattern(&self, line: &str, pattern: &str) -> bool {
        if pattern.contains(r"\d") {
            // Regex-like pattern for numbers
            line.chars().any(|c| c.is_ascii_digit())
        } else {
            line.contains(pattern)
        }
    }

    /// Apply refactoring to code
    fn apply_refactoring(&self, line: &str, refactoring_type: &RefactoringType) -> String {
        match refactoring_type {
            RefactoringType::ReplaceMagicNumber => {
                // Replace numbers with constants
                line.chars()
                    .map(|c| if c.is_ascii_digit() { 'X' } else { c })
                    .collect()
            }
            RefactoringType::ExtractMethod => "// Extract to separate method".to_string(),
            _ => line.to_string(),
        }
    }

    /// Generate suggested code for refactoring type
    fn generate_suggested_code(&self, refactoring_type: &RefactoringType) -> String {
        match refactoring_type {
            RefactoringType::ReplaceMagicNumber => "const MAGIC_NUMBER: i32 = 42;".to_string(),
            RefactoringType::ExtractMethod => "// Extract complex logic here".to_string(),
            RefactoringType::RemoveDeadCode => "// Remove dead code".to_string(),
            RefactoringType::ConsolidateDuplicate => "// Consolidate duplicate code".to_string(),
            _ => "// Apply refactoring".to_string(),
        }
    }

    /// Calculate refactoring complexity
    pub fn calculate_complexity(&self, code: &str) -> f64 {
        let nesting_levels: f64 = code
            .lines()
            .map(|line| line.chars().take_while(|&c| c == ' ').count() as f64 / 4.0)
            .sum();

        let control_structures = code.matches("if|else|for|while|match|loop").count() as f64;

        nesting_levels + control_structures
    }
}

impl Default for RefactoringEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_refactoring_engine_creation() {
        let engine = RefactoringEngine::new();
        assert!(!engine.refactoring_patterns.is_empty());
    }

    #[tokio::test]
    async fn test_refactoring_suggestions() {
        let engine = RefactoringEngine::new();
        let code = "fn test() { let x = 42; }";
        let suggestions = engine.suggest_refactorings(code).await.unwrap();
        assert!(!suggestions.is_empty());
    }
}
