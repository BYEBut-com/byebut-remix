//! Documentation Agent - Automatic documentation generation and drift detection
//!
//! This subagent handles:
//! - Scanning for modified Rust files in last 24h
//! - Comparing code with existing docs
//! - Detecting drift between code and documentation
//! - Auto-generating docs for new modules
//! - Updating AGENTS.md when contracts change

use super::{Subagent, SubagentResult, Task};
use crate::modules::console_alert_system::{AlertSeverity, AlertType, ConsoleAlertSystem};
use crate::modules::documentation_generator::{generate_documentation, DocumentationConfig};
use async_trait::async_trait;
use chrono::{Duration, Utc};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tracing::info;
use walkdir::WalkDir;

/// Documentation automation subagent (renamed to avoid conflict with investigation::DocumentationAgent)
pub struct AutomationDocumentationAgent {
    project_root: String,
    docs_path: String,
    console_alert_system: Option<Arc<ConsoleAlertSystem>>,
}

impl AutomationDocumentationAgent {
    /// Create a new documentation agent
    pub fn new(project_root: String, docs_path: String) -> Self {
        Self {
            project_root,
            docs_path,
            console_alert_system: None,
        }
    }

    /// Set console alert system
    pub fn with_console_alert_system(
        mut self,
        console_alert_system: Arc<ConsoleAlertSystem>,
    ) -> Self {
        self.console_alert_system = Some(console_alert_system);
        self
    }

    /// Scan for modified Rust files in last 24h
    fn scan_modified_files(&self) -> Vec<String> {
        let mut modified_files = Vec::new();
        let cutoff = Utc::now() - Duration::hours(24);

        let entries = WalkDir::new(&self.project_root).into_iter();
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("rs") {
                if let Ok(metadata) = fs::metadata(path) {
                    if let Ok(modified) = metadata.modified() {
                        let modified_time = chrono::DateTime::<Utc>::from(modified);
                        if modified_time > cutoff {
                            if let Some(path_str) = path.to_str() {
                                modified_files.push(path_str.to_string());
                            }
                        }
                    }
                }
            }
        }

        modified_files
    }

    /// Detect drift between code and documentation
    fn detect_drift(&self, file_path: &str) -> DriftResult {
        let file_name = Path::new(file_path)
            .file_stem()
            .and_then(|n| n.to_str())
            .unwrap_or("unknown");

        let doc_path = format!("{}/{}.md", self.docs_path, file_name);

        if !Path::new(&doc_path).exists() {
            return DriftResult {
                has_drift: true,
                drift_type: DriftType::MissingDocumentation,
                missing_functions: 0,
                missing_structs: 0,
                message: format!("Documentation file missing: {}", doc_path),
            };
        }

        // Read code and docs
        let code_content = fs::read_to_string(file_path).unwrap_or_default();
        let doc_content = fs::read_to_string(&doc_path).unwrap_or_default();

        // Extract public functions from code
        let code_functions = self.extract_public_functions(&code_content);
        let code_structs = self.extract_public_structs(&code_content);

        // Check if functions are mentioned in docs
        let mut missing_functions = 0;
        for func in &code_functions {
            if !doc_content.contains(func) {
                missing_functions += 1;
            }
        }

        // Check if structs are mentioned in docs
        let mut missing_structs = 0;
        for struct_name in &code_structs {
            if !doc_content.contains(struct_name) {
                missing_structs += 1;
            }
        }

        let has_drift = missing_functions > 0 || missing_structs > 0;

        DriftResult {
            has_drift,
            drift_type: if has_drift {
                DriftType::Outdated
            } else {
                DriftType::None
            },
            missing_functions,
            missing_structs,
            message: if has_drift {
                format!(
                    "Drift detected: {} functions, {} structs not documented",
                    missing_functions, missing_structs
                )
            } else {
                "Documentation is up to date".to_string()
            },
        }
    }

    /// Extract public function names from code
    fn extract_public_functions(&self, code: &str) -> Vec<String> {
        let mut functions = Vec::new();
        for line in code.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("pub fn ") {
                // Extract function name: "pub fn function_name("
                if let Some(start) = trimmed.find("pub fn ") {
                    let rest = &trimmed[start + 7..];
                    if let Some(end) = rest.find('(') {
                        let func_name = rest[..end].trim();
                        functions.push(func_name.to_string());
                    }
                }
            }
        }
        functions
    }

    /// Extract public struct names from code
    fn extract_public_structs(&self, code: &str) -> Vec<String> {
        let mut structs = Vec::new();
        for line in code.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("pub struct ") {
                // Extract struct name: "pub struct StructName"
                if let Some(start) = trimmed.find("pub struct ") {
                    let rest = &trimmed[start + 11..];
                    let struct_name = rest.split_whitespace().next().unwrap_or("");
                    if !struct_name.is_empty() {
                        structs.push(struct_name.to_string());
                    }
                }
            }
        }
        structs
    }

    /// Generate documentation for a module using DocumentationGenerator
    fn generate_docs(&self, module_name: &str, file_path: &str) -> Result<String, String> {
        // Read the source file to extract information
        let code_content = fs::read_to_string(file_path)
            .map_err(|e| format!("Failed to read source file: {}", e))?;

        // Extract module description from doc comments
        let description = self.extract_description(&code_content);

        // Create a files HashMap for DocumentationGenerator
        let mut files = HashMap::new();
        files.insert(file_path.to_string(), code_content);

        // Create DocumentationConfig
        let config = DocumentationConfig {
            app_name: module_name.to_string(),
            app_description: description,
            app_type: "rust".to_string(),
            author: "ByeBut Automation".to_string(),
            license: "MIT".to_string(),
            enable_openapi: false, // Rust modules don't need OpenAPI
            enable_architecture: true,
        };

        // Generate documentation using DocumentationGenerator
        let output = generate_documentation(&config, &files);

        // Write the README to docs directory
        let doc_path = format!("{}/{}.md", self.docs_path, module_name);
        fs::write(&doc_path, output.readme)
            .map_err(|e| format!("Failed to write documentation file: {}", e))?;

        // Write architecture doc if enabled
        if let Some(arch_doc) = output.architecture_doc {
            let arch_path = format!("{}/{}_ARCHITECTURE.md", self.docs_path, module_name);
            fs::write(&arch_path, arch_doc)
                .map_err(|e| format!("Failed to write architecture doc: {}", e))?;
        }

        Ok(doc_path)
    }

    /// Extract module description from doc comments
    fn extract_description(&self, code: &str) -> String {
        // Look for module-level doc comments (//!)
        let lines: Vec<&str> = code.lines().collect();
        let mut description_lines = Vec::new();

        for line in lines.iter().take(20) {
            // Check first 20 lines
            let trimmed = line.trim();
            if trimmed.starts_with("//!") {
                let desc = trimmed.trim_start_matches("//!").trim();
                if !desc.is_empty() {
                    description_lines.push(desc);
                }
            } else if !trimmed.is_empty() && !trimmed.starts_with("//") {
                // Stop at first non-comment line
                break;
            }
        }

        if description_lines.is_empty() {
            "Auto-generated module documentation".to_string()
        } else {
            description_lines.join(" ")
        }
    }

    /// Alert about documentation issues
    fn alert(&self, message: String, severity: AlertSeverity) {
        if let Some(alert_system) = &self.console_alert_system {
            let alert = crate::modules::console_alert_system::ConsoleAlert::new(
                AlertType::Documentation,
                severity,
                "DocumentationAgent".to_string(),
                message,
            );
            alert_system.add_alert(alert);
        }
    }
}

#[async_trait]
impl Subagent for AutomationDocumentationAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Scan for modified files
        let modified_files = self.scan_modified_files();
        info!(
            "[DocumentationAgent] Found {} modified files in last 24h",
            modified_files.len()
        );

        let mut drift_results = Vec::new();
        let mut docs_generated = 0;

        for file_path in &modified_files {
            let drift = self.detect_drift(file_path);
            let drift_message = drift.message.clone();
            let drift_type = drift.drift_type.clone();
            let has_drift = drift.has_drift;
            drift_results.push((file_path.clone(), drift.clone()));

            if has_drift {
                let file_name = Path::new(file_path)
                    .file_stem()
                    .and_then(|n| n.to_str())
                    .unwrap_or("unknown");

                if drift_type == DriftType::MissingDocumentation {
                    // Generate docs for new module
                    match self.generate_docs(file_name, file_path) {
                        Ok(doc_path) => {
                            docs_generated += 1;
                            self.alert(
                                format!(
                                    "Generated documentation for new module: {} at {}",
                                    file_name, doc_path
                                ),
                                AlertSeverity::Info,
                            );
                        }
                        Err(e) => {
                            self.alert(
                                format!("Failed to generate docs for {}: {}", file_name, e),
                                AlertSeverity::Medium,
                            );
                        }
                    }
                } else {
                    self.alert(
                        format!(
                            "Documentation drift detected in {}: {}",
                            file_name, drift_message
                        ),
                        AlertSeverity::Medium,
                    );
                }
            }
        }

        let result = serde_json::json!({
            "task_type": "documentation_scan",
            "modified_files_count": modified_files.len(),
            "drift_detected": drift_results.iter().filter(|(_, d)| d.has_drift).count(),
            "docs_generated": docs_generated,
            "drift_details": drift_results,
            "scanned_at": Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "AutomationDocumentationAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "doc_scanning".to_string(),
            "doc_generation".to_string(),
            "drift_detection".to_string(),
            "contract_sync".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2 // Medium priority
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(AutomationDocumentationAgent::new(
            self.project_root.clone(),
            self.docs_path.clone(),
        ))
    }
}

/// Drift detection result
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct DriftResult {
    has_drift: bool,
    drift_type: DriftType,
    missing_functions: usize,
    missing_structs: usize,
    message: String,
}

impl DriftResult {
    fn clone(&self) -> Self {
        Self {
            has_drift: self.has_drift,
            drift_type: self.drift_type.clone(),
            missing_functions: self.missing_functions,
            missing_structs: self.missing_structs,
            message: self.message.clone(),
        }
    }
}

/// Type of documentation drift
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
enum DriftType {
    None,
    MissingDocumentation,
    Outdated,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_documentation_agent_creation() {
        let agent = AutomationDocumentationAgent::new(".".to_string(), "docs".to_string());
        assert_eq!(agent.name(), "AutomationDocumentationAgent");
        assert!(agent.capabilities().contains(&"doc_scanning".to_string()));
    }
}
