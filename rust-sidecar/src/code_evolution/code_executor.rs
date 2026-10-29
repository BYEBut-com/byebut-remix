//! Code Executor - Safe code execution and file modification
//!
//! This system implements:
//! - Safe file reading and writing
//! - Code execution with validation
//! - Change tracking and rollback
//! - Permission-based operations
//! - Audit logging for all modifications

use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

/// File operation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileOperationResult {
    pub operation_id: String,
    pub operation_type: OperationType,
    pub file_path: String,
    pub success: bool,
    pub changes_made: Vec<String>,
    pub validation_result: ValidationResult,
    pub timestamp: String,
}

/// Operation type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum OperationType {
    Read,
    Write,
    Modify,
    Delete,
    Execute,
    Create,
}

/// Validation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationResult {
    pub is_valid: bool,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
    pub confidence: f64,
}

/// Code change proposal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeChange {
    pub file_path: String,
    pub original_content: String,
    pub new_content: String,
    pub change_description: String,
    pub risk_level: RiskLevel,
}

/// Risk level for operations
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RiskLevel {
    Low,
    Medium,
    High,
    Critical,
}

/// Execution context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionContext {
    pub allowed_directories: Vec<String>,
    pub forbidden_patterns: Vec<String>,
    pub max_file_size: usize,
    pub require_approval: bool,
}

/// Safe code executor
pub struct CodeExecutor {
    context: ExecutionContext,
    operation_history: Vec<FileOperationResult>,
    change_log: Vec<CodeChange>,
}

impl CodeExecutor {
    pub fn new(context: ExecutionContext) -> Self {
        Self {
            context,
            operation_history: Vec::new(),
            change_log: Vec::new(),
        }
    }

    pub fn with_default_context() -> Self {
        Self {
            context: ExecutionContext {
                allowed_directories: vec![
                    "src".to_string(),
                    "tests".to_string(),
                    "benches".to_string(),
                ],
                forbidden_patterns: vec![
                    "rm -rf".to_string(),
                    "format".to_string(),
                    "shutdown".to_string(),
                ],
                max_file_size: 10 * 1024 * 1024, // 10MB
                require_approval: true,
            },
            operation_history: Vec::new(),
            change_log: Vec::new(),
        }
    }

    /// Read file safely
    pub fn read_file(&mut self, file_path: &str) -> Result<FileOperationResult> {
        self.validate_operation(file_path, OperationType::Read)?;

        let path = PathBuf::from(file_path);

        if !path.exists() {
            return Err(SidecarError::validation(format!(
                "File does not exist: {}",
                file_path
            )));
        }

        let content = fs::read_to_string(&path)
            .map_err(|e| SidecarError::internal(format!("Failed to read file: {}", e)))?;

        let result = FileOperationResult {
            operation_id: format!("op-{}", uuid::Uuid::new_v4()),
            operation_type: OperationType::Read,
            file_path: file_path.to_string(),
            success: true,
            changes_made: vec![format!("Read {} bytes", content.len())],
            validation_result: ValidationResult {
                is_valid: true,
                errors: vec![],
                warnings: vec![],
                confidence: 1.0,
            },
            timestamp: chrono::Utc::now().to_rfc3339(),
        };

        self.operation_history.push(result.clone());
        Ok(result)
    }

    /// Write file safely with validation
    pub fn write_file(
        &mut self,
        file_path: &str,
        content: &str,
        description: &str,
    ) -> Result<FileOperationResult> {
        self.validate_operation(file_path, OperationType::Write)?;

        let path = PathBuf::from(file_path);

        // Read original content if file exists
        let original_content = if path.exists() {
            fs::read_to_string(&path)?
        } else {
            String::new()
        };

        // Validate the change
        let validation = self.validate_change(&original_content, content, file_path)?;

        if !validation.is_valid && self.context.require_approval {
            return Err(SidecarError::validation(format!(
                "Change validation failed: {}",
                validation.errors.join(", ")
            )));
        }

        // Create parent directories if needed
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| {
                SidecarError::internal(format!("Failed to create directory: {}", e))
            })?;
        }

        // Write the file
        fs::write(&path, content)
            .map_err(|e| SidecarError::internal(format!("Failed to write file: {}", e)))?;

        // Log the change
        let change = CodeChange {
            file_path: file_path.to_string(),
            original_content,
            new_content: content.to_string(),
            change_description: description.to_string(),
            risk_level: self.assess_risk(file_path, content),
        };
        self.change_log.push(change);

        let result = FileOperationResult {
            operation_id: format!("op-{}", uuid::Uuid::new_v4()),
            operation_type: OperationType::Write,
            file_path: file_path.to_string(),
            success: true,
            changes_made: vec![format!("Wrote {} bytes", content.len())],
            validation_result: validation,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };

        self.operation_history.push(result.clone());
        Ok(result)
    }

    /// Modify file with specific changes
    pub fn modify_file(
        &mut self,
        file_path: &str,
        changes: Vec<(String, String)>,
        description: &str,
    ) -> Result<FileOperationResult> {
        let path = PathBuf::from(file_path);

        let original_content = fs::read_to_string(&path)?;
        let mut new_content = original_content.clone();

        for (old_text, new_text) in changes {
            new_content = new_content.replace(&old_text, &new_text);
        }

        self.write_file(file_path, &new_content, description)
    }

    /// Validate operation against context
    fn validate_operation(&self, file_path: &str, operation_type: OperationType) -> Result<()> {
        let path = PathBuf::from(file_path);

        // Check if path is in allowed directories
        let is_allowed = self
            .context
            .allowed_directories
            .iter()
            .any(|dir| path.starts_with(dir));

        if !is_allowed {
            return Err(SidecarError::validation(format!(
                "Path '{}' is not in allowed directories",
                file_path
            )));
        }

        // Check for forbidden patterns in path
        for pattern in &self.context.forbidden_patterns {
            if file_path.contains(pattern) {
                return Err(SidecarError::validation(format!(
                    "Path contains forbidden pattern: {}",
                    pattern
                )));
            }
        }

        // For write operations, check file size
        if operation_type == OperationType::Write && path.exists() {
            let metadata = fs::metadata(&path)?;
            if metadata.len() as usize > self.context.max_file_size {
                return Err(SidecarError::validation(
                    "File size exceeds maximum allowed size".to_string(),
                ));
            }
        }

        Ok(())
    }

    /// Validate code change
    fn validate_change(
        &self,
        original: &str,
        new_content: &str,
        file_path: &str,
    ) -> Result<ValidationResult> {
        let mut errors = Vec::new();
        let mut warnings = Vec::new();
        let mut confidence = 1.0;

        // Basic syntax validation for Rust files
        if file_path.ends_with(".rs") {
            if !new_content.contains("fn ")
                && !new_content.contains("struct ")
                && !new_content.contains("impl ")
            {
                warnings.push("New content may not contain valid Rust code".to_string());
                confidence *= 0.8;
            }

            // Check for basic syntax errors
            if new_content.contains(";;") {
                errors.push("Double semicolon detected".to_string());
                confidence *= 0.5;
            }
        }

        // Check for dangerous patterns
        let dangerous_patterns = vec!["unsafe", "panic!", "unwrap()", "expect("];

        for pattern in dangerous_patterns {
            if new_content.contains(pattern) && !original.contains(pattern) {
                warnings.push(format!("Added potentially unsafe pattern: {}", pattern));
                confidence *= 0.9;
            }
        }

        // Check if change is too large
        if new_content.len() > original.len() * 10 {
            warnings.push("Change size is significantly larger than original".to_string());
            confidence *= 0.8;
        }

        Ok(ValidationResult {
            is_valid: errors.is_empty(),
            errors,
            warnings,
            confidence,
        })
    }

    /// Assess risk level of operation
    fn assess_risk(&self, file_path: &str, content: &str) -> RiskLevel {
        let mut risk = RiskLevel::Low;

        // Higher risk for core files
        if file_path.contains("lib.rs") || file_path.contains("main.rs") {
            risk = RiskLevel::High;
        }

        // Higher risk for test files
        if file_path.contains("test") || file_path.contains("spec") {
            risk = RiskLevel::Medium;
        }

        // Higher risk for files with unsafe code
        if content.contains("unsafe") {
            risk = match risk {
                RiskLevel::Low => RiskLevel::Medium,
                RiskLevel::Medium => RiskLevel::High,
                RiskLevel::High => RiskLevel::Critical,
                RiskLevel::Critical => RiskLevel::Critical,
            };
        }

        risk
    }

    /// Get operation history
    pub fn get_operation_history(&self) -> &[FileOperationResult] {
        &self.operation_history
    }

    /// Get change log
    pub fn get_change_log(&self) -> &[CodeChange] {
        &self.change_log
    }

    /// Rollback last change
    pub fn rollback_last_change(&mut self) -> Result<FileOperationResult> {
        if let Some(last_change) = self.change_log.last().cloned() {
            self.write_file(
                &last_change.file_path,
                &last_change.original_content,
                &format!("Rollback: {}", last_change.change_description),
            )
        } else {
            Err(SidecarError::validation(
                "No changes to rollback".to_string(),
            ))
        }
    }
}

impl Default for CodeExecutor {
    fn default() -> Self {
        Self::with_default_context()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_code_executor_creation() {
        let executor = CodeExecutor::with_default_context();
        assert_eq!(executor.context.allowed_directories.len(), 3);
    }

    #[test]
    fn test_operation_validation() {
        let executor = CodeExecutor::with_default_context();
        let result = executor.validate_operation("src/test.rs", OperationType::Read);
        assert!(result.is_ok());
    }

    #[test]
    fn test_forbidden_pattern_detection() {
        let executor = CodeExecutor::with_default_context();
        let result = executor.validate_operation("src/rm -rf-test.rs", OperationType::Write);
        // The pattern "rm -rf" should be detected as forbidden
        assert!(result.is_err());
    }
}
