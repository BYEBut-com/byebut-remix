//! Headless CLI - Command-line interface for automated app generation
//!
//! Parses CLI arguments for headless mode operation.

use clap::Parser;
use serde::{Deserialize, Serialize};

/// Headless mode arguments for CI/CD automation
#[derive(Parser, Debug, Clone)]
#[command(name = "byebut-headless")]
#[command(about = "ByeBut Headless Mode - CI/CD automation for app generation")]
pub struct HeadlessArgs {
    /// Enable headless mode
    #[arg(long)]
    pub headless: bool,

    /// App ID to generate (UUID)
    #[arg(long)]
    pub app_id: Option<String>,

    /// Template to use (e.g., "wellness", "parental", "co2")
    #[arg(long)]
    pub template: Option<String>,

    /// Output path for generated app
    #[arg(long)]
    pub output: Option<String>,

    /// App name
    #[arg(long)]
    pub app_name: Option<String>,

    /// App description
    #[arg(long)]
    pub description: Option<String>,

    /// Region (default: "global")
    #[arg(long, default_value = "global")]
    pub region: String,

    /// Features to include (comma-separated)
    #[arg(long, value_delimiter = ',')]
    pub features: Vec<String>,

    /// Customization JSON string
    #[arg(long)]
    pub customization: Option<String>,

    /// Verbose output
    #[arg(short, long)]
    pub verbose: bool,

    /// Output format (json, pretty)
    #[arg(long, default_value = "json")]
    pub output_format: String,
}

/// Headless execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeadlessResult {
    pub status: String,
    pub app_id: String,
    pub template: String,
    pub files_created: usize,
    pub output_path: String,
    pub diagnostics: Vec<Diagnostic>,
    pub download_link: Option<String>,
    pub execution_time_ms: u64,
}

/// Diagnostic information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagnostic {
    pub level: String, // "info", "warning", "error"
    pub message: String,
    pub code: Option<String>,
    pub file: Option<String>,
    pub line: Option<u32>,
}

impl HeadlessArgs {
    /// Validate arguments
    pub fn validate(&self) -> Result<(), String> {
        if self.headless {
            if self.app_id.is_none() && self.template.is_none() {
                return Err(
                    "Either --app-id or --template is required in headless mode".to_string()
                );
            }
            if self.output.is_none() {
                return Err("--output is required in headless mode".to_string());
            }
        }
        Ok(())
    }

    /// Convert to JSON request for generation
    pub fn to_generation_request(&self) -> serde_json::Value {
        serde_json::json!({
            "app_name": self.app_name,
            "description": self.description,
            "template": self.template,
            "region": self.region,
            "features": self.features,
            "customization": self.customization.as_ref().and_then(|s| serde_json::from_str::<serde_json::Value>(s).ok())
        })
    }
}
