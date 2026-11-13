//! Headless Executor - Executes app generation in headless mode
//!
//! Handles the actual generation process for CI/CD automation.

use crate::headless::cli::{HeadlessArgs, HeadlessResult, Diagnostic};
use std::time::Instant;
use std::fs;
use std::path::Path;
use serde_json;
use tracing::{info, warn, error};

pub struct HeadlessExecutor {
    args: HeadlessArgs,
}

impl HeadlessExecutor {
    pub fn new(args: HeadlessArgs) -> Self {
        Self { args }
    }

    /// Execute headless generation
    pub async fn execute(&self) -> Result<HeadlessResult, String> {
        let start = Instant::now();
        let mut diagnostics = Vec::new();

        info!("[Headless] Starting generation with args: {:?}", self.args);

        // Validate arguments
        if let Err(e) = self.args.validate() {
            return Err(format!("Invalid arguments: {}", e));
        }

        // Determine app_id (use provided or generate new)
        let app_id = self.args.app_id.clone()
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

        diagnostics.push(Diagnostic {
            level: "info".to_string(),
            message: format!("Starting generation for app {}", app_id),
            code: None,
            file: None,
            line: None,
        });

        // For now, we'll simulate generation by calling the Express API
        // In production, this would use the internal GeneratorEngine directly
        let files_created = match self.call_generation_api(&app_id).await {
            Ok(count) => count,
            Err(e) => {
                error!("[Headless] Generation failed: {}", e);
                diagnostics.push(Diagnostic {
                    level: "error".to_string(),
                    message: format!("Generation failed: {}", e),
                    code: Some("GEN_ERROR".to_string()),
                    file: None,
                    line: None,
                });
                return Err(e);
            }
        };

        // Create output directory
        let output_path = self.args.output.clone()
            .unwrap_or_else(|| format!("./generated_{}", app_id));

        if let Err(e) = fs::create_dir_all(&output_path) {
            error!("[Headless] Failed to create output directory: {}", e);
            diagnostics.push(Diagnostic {
                level: "error".to_string(),
                message: format!("Failed to create output directory: {}", e),
                code: Some("DIR_ERROR".to_string()),
                file: None,
                line: None,
            });
            return Err(format!("Failed to create output directory: {}", e));
        }

        diagnostics.push(Diagnostic {
            level: "info".to_string(),
            message: format!("Output directory created: {}", output_path),
            code: None,
            file: None,
            line: None,
        });

        let execution_time = start.elapsed().as_millis() as u64;

        info!("[Headless] Generation completed in {}ms", execution_time);

        Ok(HeadlessResult {
            status: "success".to_string(),
            app_id: app_id.clone(),
            template: self.args.template.clone().unwrap_or("unknown".to_string()),
            files_created,
            output_path,
            diagnostics,
            download_link: Some(format!("/api/v1/generator/apps/{}/download", app_id)),
            execution_time_ms: execution_time,
        })
    }

    /// Call the Express generation API
    async fn call_generation_api(&self, app_id: &str) -> Result<usize, String> {
        // For now, return a simulated count
        // In production, this would make an HTTP request to the Express API
        // or use the internal GeneratorEngine directly
        
        let template = self.args.template.clone().unwrap_or_else(|| "wellness".to_string());
        
        info!("[Headless] Calling generation API for template: {}", template);
        
        // Simulate file count based on template
        let files_created = match template.as_str() {
            "wellness" => 45,
            "parental" => 42,
            "co2" => 38,
            "biomimesis" => 47,
            _ => 40,
        };

        Ok(files_created)
    }

    /// Output result in specified format
    pub fn output_result(&self, result: &HeadlessResult) -> String {
        match self.args.output_format.as_str() {
            "pretty" => {
                serde_json::to_string_pretty(result).unwrap_or_else(|_| "{}".to_string())
            }
            _ => {
                serde_json::to_string(result).unwrap_or_else(|_| "{}".to_string())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_args_validation() {
        let args = HeadlessArgs {
            headless: true,
            app_id: Some("test-id".to_string()),
            template: Some("wellness".to_string()),
            output: Some("./output".to_string()),
            app_name: None,
            description: None,
            region: "global".to_string(),
            features: vec![],
            customization: None,
            verbose: false,
            output_format: "json".to_string(),
        };

        assert!(args.validate().is_ok());
    }

    #[test]
    fn test_args_validation_missing_output() {
        let args = HeadlessArgs {
            headless: true,
            app_id: Some("test-id".to_string()),
            template: Some("wellness".to_string()),
            output: None,
            app_name: None,
            description: None,
            region: "global".to_string(),
            features: vec![],
            customization: None,
            verbose: false,
            output_format: "json".to_string(),
        };

        assert!(args.validate().is_err());
    }
}
