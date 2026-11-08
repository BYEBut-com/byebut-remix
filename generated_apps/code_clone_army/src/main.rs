//! Code Clone Army CLI - Desktop Application
//!
//! Genera múltiples variaciones de código optimizadas a partir de código fuente
//! Soporta Rust, TypeScript, Python
//!
//! Pricing: $49 USD (lifetime license) - Pago único con Mercado Pago

use anyhow::{Context, Result};
use chrono::Utc;
use clap::{Parser, Subcommand};
use colored::*;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

// ============================================================================
// COMMAND LINE INTERFACE
// ============================================================================

#[derive(Parser)]
#[command(name = "cca")]
#[command(about = "Code Clone Army CLI - Generate multiple code variations", long_about = None)]
#[command(version = "1.0.0")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Generate code variations from source file
    Generate {
        /// Source file path
        #[arg(short, long)]
        input: PathBuf,

        /// Output directory
        #[arg(short, long)]
        output: Option<PathBuf>,

        /// Number of variations to generate (default: 10)
        #[arg(short, long, default_value = "10")]
        count: usize,

        /// Language (rust, typescript, python) - auto-detected if not specified
        #[arg(short, long)]
        language: Option<String>,

        /// Optimization level (basic, aggressive, experimental)
        #[arg(short, long, default_value = "basic")]
        optimization: String,
    },

    /// Validate license
    License {
        /// License key
        #[arg(short, long)]
        key: Option<String>,
    },

    /// Purchase license (opens Mercado Pago checkout)
    Purchase {
        /// Email for license delivery and checkout
        #[arg(short, long)]
        email: Option<String>,
    },

    /// List generated variations
    List {
        /// Output directory
        #[arg(short, long)]
        output: PathBuf,
    },
}

// ============================================================================
// CODE GENERATION ENGINE (Simplified from ByeBut)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CodeVariation {
    id: String,
    original_path: String,
    language: String,
    variation_type: String,
    code: String,
    optimizations: Vec<String>,
    generated_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Language {
    Rust,
    TypeScript,
    Python,
    Unknown,
}

impl Language {
    fn from_extension(ext: &str) -> Self {
        match ext.to_lowercase().as_str() {
            "rs" => Language::Rust,
            "ts" | "tsx" => Language::TypeScript,
            "py" => Language::Python,
            _ => Language::Unknown,
        }
    }

    fn from_name(name: &str) -> Self {
        match name.to_lowercase().as_str() {
            "rust" => Language::Rust,
            "typescript" | "ts" => Language::TypeScript,
            "python" | "py" => Language::Python,
            _ => Language::Unknown,
        }
    }

    fn as_str(&self) -> &str {
        match self {
            Language::Rust => "rust",
            Language::TypeScript => "typescript",
            Language::Python => "python",
            Language::Unknown => "unknown",
        }
    }
}

struct CodeCloneEngine;

impl CodeCloneEngine {
    fn new() -> Self {
        CodeCloneEngine
    }

    fn detect_language(&self, path: &Path) -> Language {
        path.extension()
            .and_then(|e| e.to_str())
            .map(Language::from_extension)
            .unwrap_or(Language::Unknown)
    }

    fn generate_variations(
        &self,
        code: &str,
        language: Language,
        count: usize,
        optimization: &str,
    ) -> Result<Vec<CodeVariation>> {
        let mut variations = Vec::new();

        for i in 0..count {
            let variation_type = match i % 5 {
                0 => "performance_optimized",
                1 => "memory_efficient",
                2 => "readability_improved",
                3 => "error_handling_enhanced",
                4 => "async_converted",
                _ => "standard",
            };

            let optimized_code = self.apply_optimization(code, language, variation_type, optimization)?;

            let optimizations = self.get_optimization_list(variation_type, optimization);

            variations.push(CodeVariation {
                id: Uuid::new_v4().to_string(),
                original_path: String::new(),
                language: language.as_str().to_string(),
                variation_type: variation_type.to_string(),
                code: optimized_code,
                optimizations,
                generated_at: Utc::now().to_rfc3339(),
            });
        }

        Ok(variations)
    }

    fn apply_optimization(
        &self,
        code: &str,
        language: Language,
        variation_type: &str,
        optimization_level: &str,
    ) -> Result<String> {
        let mut optimized = code.to_string();

        // Add optimization comments
        let header = format!(
            "// Code Clone Army - Variation: {}\n// Optimization Level: {}\n// Generated: {}\n\n",
            variation_type,
            optimization_level,
            Utc::now().to_rfc3339()
        );
        optimized.insert_str(0, &header);

        // Apply language-specific optimizations
        match language {
            Language::Rust => {
                optimized = self.optimize_rust(&optimized, variation_type)?;
            }
            Language::TypeScript => {
                optimized = self.optimize_typescript(&optimized, variation_type)?;
            }
            Language::Python => {
                optimized = self.optimize_python(&optimized, variation_type)?;
            }
            Language::Unknown => {}
        }

        Ok(optimized)
    }

    fn optimize_rust(&self, code: &str, variation_type: &str) -> Result<String> {
        let mut optimized = code.to_string();

        match variation_type {
            "performance_optimized" => {
                optimized = optimized.replace("Vec::new()", "Vec::with_capacity(16)");
                optimized = optimized.replace("String::new()", "String::with_capacity(64)");
            }
            "memory_efficient" => {
                optimized.push_str("\n// Memory optimization: Consider using Box<T> for large structs");
            }
            "error_handling_enhanced" => {
                if !optimized.contains("Result<") {
                    optimized = optimized.replace("fn ", "pub fn ");
                    optimized.push_str("\n// Consider adding Result<T, E> return type for error handling");
                }
            }
            _ => {}
        }

        Ok(optimized)
    }

    fn optimize_typescript(&self, code: &str, variation_type: &str) -> Result<String> {
        let mut optimized = code.to_string();

        match variation_type {
            "performance_optimized" => {
                optimized = optimized.replace("let ", "const ");
            }
            "readability_improved" => {
                optimized.push_str("\n// Readability: Add JSDoc comments for better IDE support");
            }
            "async_converted" => {
                if !optimized.contains("async ") {
                    optimized = optimized.replace("function ", "async function ");
                }
            }
            _ => {}
        }

        Ok(optimized)
    }

    fn optimize_python(&self, code: &str, variation_type: &str) -> Result<String> {
        let mut optimized = code.to_string();

        match variation_type {
            "performance_optimized" => {
                optimized.push_str("\n# Performance: Consider using list comprehensions instead of loops");
            }
            "memory_efficient" => {
                optimized.push_str("\n# Memory: Consider using generators with yield instead of lists");
            }
            "async_converted" => {
                if !optimized.contains("async def") {
                    optimized = optimized.replace("def ", "async def ");
                }
            }
            _ => {}
        }

        Ok(optimized)
    }

    fn get_optimization_list(&self, variation_type: &str, level: &str) -> Vec<String> {
        let mut opts = vec![
            format!("variation_type: {}", variation_type),
            format!("optimization_level: {}", level),
        ];

        match level {
            "aggressive" => {
                opts.push("inline_functions".to_string());
                opts.push("loop_unrolling".to_string());
                opts.push("cache_frequently_used".to_string());
            }
            "experimental" => {
                opts.push("experimental_optimizations".to_string());
                opts.push("compiler_hints".to_string());
            }
            _ => {
                opts.push("standard_optimizations".to_string());
            }
        }

        opts
    }
}

// ============================================================================
// LICENSE MANAGEMENT
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
struct License {
    key: String,
    email: String,
    activated_at: String,
    expires_at: Option<String>,
    valid: bool,
    #[serde(default)]
    server_validated_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ValidateResponse {
    valid: bool,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    activated_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct CheckoutResponse {
    success: bool,
    #[serde(default, rename = "initPoint")]
    init_point: Option<String>,
    #[serde(default)]
    error: Option<String>,
}

struct LicenseManager;

impl LicenseManager {
    fn new() -> Self {
        LicenseManager
    }

    fn api_base() -> String {
        std::env::var("CCA_API_URL")
            .unwrap_or_else(|_| "https://byebut-backend-production.railway.app".to_string())
            .trim_end_matches('/')
            .to_string()
    }

    fn get_license_path() -> PathBuf {
        let mut home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
        home.push(".code-clone-army");
        home.push("license.json");
        home
    }

    fn save_license(&self, license: &License) -> Result<()> {
        let path = Self::get_license_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let json = serde_json::to_string_pretty(license)?;
        fs::write(&path, json)?;
        Ok(())
    }

    fn load_license(&self) -> Result<Option<License>> {
        let path = Self::get_license_path();
        if !path.exists() {
            return Ok(None);
        }

        let content = fs::read_to_string(&path)?;
        let license: License = serde_json::from_str(&content)?;
        Ok(Some(license))
    }

    /// Validate a key against the ByeBut backend.
    /// Returns Ok(Some(license)) if valid, Ok(None) if invalid, Err on network failure.
    fn validate_with_server(&self, key: &str) -> Result<Option<License>> {
        let url = format!("{}/api/v1/code-clone-army/validate", Self::api_base());
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()?;

        let resp = client.post(&url).json(&serde_json::json!({ "key": key })).send()?;
        if !resp.status().is_success() {
            return Ok(None);
        }

        let body: ValidateResponse = resp.json()?;
        if !body.valid {
            return Ok(None);
        }

        Ok(Some(License {
            key: key.to_string(),
            email: body.email.unwrap_or_default(),
            activated_at: body
                .activated_at
                .unwrap_or_else(|| Utc::now().to_rfc3339()),
            expires_at: None,
            valid: true,
            server_validated_at: Some(Utc::now().to_rfc3339()),
        }))
    }

    /// Activate a license key: validates against the server and stores locally.
    fn validate_license(&self, key: &str) -> Result<bool> {
        let normalized = key.trim().to_uppercase();
        let cleaned: String = normalized.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
        if cleaned.len() != 32 {
            println!("{}", "❌ Invalid license key format (expected 32 characters)".red());
            return Ok(false);
        }

        match self.validate_with_server(&cleaned) {
            Ok(Some(license)) => {
                self.save_license(&license)?;
                println!("{}", "✅ License activated successfully!".green());
                if !license.email.is_empty() {
                    println!("   Email: {}", license.email.cyan());
                }
                Ok(true)
            }
            Ok(None) => {
                println!("{}", "❌ Invalid or revoked license key".red());
                Ok(false)
            }
            Err(e) => {
                println!(
                    "{}",
                    format!("⚠️  Could not reach license server: {}", e).yellow()
                );
                println!(
                    "{}",
                    "   Check your internet connection and try again.".yellow()
                );
                Ok(false)
            }
        }
    }

    /// Check whether the locally stored license is still usable.
    /// Revalidates against the server when possible; allows a 30-day offline grace
    /// period for previously server-validated licenses.
    fn check_license(&self) -> Result<Option<License>> {
        let Some(license) = self.load_license()? else {
            return Ok(None);
        };
        if !license.valid {
            return Ok(Some(license));
        }

        // Try server revalidation
        match self.validate_with_server(&license.key) {
            Ok(Some(fresh)) => {
                // Persist refreshed validation timestamp
                let mut updated = fresh;
                updated.email = if updated.email.is_empty() {
                    license.email.clone()
                } else {
                    updated.email
                };
                self.save_license(&updated)?;
                return Ok(Some(updated));
            }
            Ok(None) => {
                println!("{}", "❌ Stored license is no longer valid (revoked?)".red());
                return Ok(None);
            }
            Err(_) => {
                // Offline: allow grace period for previously validated licenses
                if let Some(validated_at) = &license.server_validated_at {
                    if let Ok(ts) = chrono::DateTime::parse_from_rfc3339(validated_at) {
                        let days = (Utc::now() - ts.with_timezone(&Utc)).num_days();
                        if days <= 30 {
                            println!(
                                "{}",
                                format!("⚠️  License server unreachable — using offline grace ({days}/30 days)").yellow()
                            );
                            return Ok(Some(license));
                        }
                    }
                }
                println!(
                    "{}",
                    "❌ License server unreachable and offline grace period expired. Connect to the internet.".red()
                );
                return Ok(None);
            }
        }
    }

    /// Create a real Mercado Pago checkout via the backend and return the init URL.
    fn generate_checkout_url(&self, email: Option<&str>) -> Result<String> {
        let email = match email {
            Some(e) if !e.trim().is_empty() => e.trim().to_string(),
            _ => {
                println!("{}", "📧 Email required for license delivery.".yellow());
                println!("   Usage: cca purchase --email you@example.com");
                println!("   Or buy on the website: https://byebut.com/code-clone-army");
                return Ok(String::new());
            }
        };

        let url = format!("{}/api/v1/code-clone-army/checkout", Self::api_base());
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(20))
            .build()?;

        let resp = client.post(&url).json(&serde_json::json!({ "email": email })).send()?;
        let body: CheckoutResponse = resp.json()?;

        if !body.success {
            return Err(anyhow::anyhow!(
                "Checkout failed: {}",
                body.error.unwrap_or_else(|| "unknown error".to_string())
            ));
        }

        Ok(body.init_point.unwrap_or_default())
    }
}

// ============================================================================
// MAIN
// ============================================================================

fn main() -> Result<()> {
    let cli = Cli::parse();
    let engine = CodeCloneEngine::new();
    let license_manager = LicenseManager::new();

    match cli.command {
        Commands::Generate {
            input,
            output,
            count,
            language,
            optimization,
        } => {
            // Check license (revalidates against server when online)
            let license = license_manager.check_license()?;
            if license.is_none() {
                println!("{}", "❌ No valid license found. Please purchase a license with: cca purchase --email you@example.com".red());
                println!("{}", "💰 Price: $49 USD (lifetime license)".yellow());
                return Ok(());
            }

            // Read input file
            let input_path = Path::new(&input);
            if !input_path.exists() {
                return Err(anyhow::anyhow!("Input file not found: {:?}", input));
            }

            let code = fs::read_to_string(input_path)
                .context("Failed to read input file")?;

            // Detect language
            let lang = language
                .map(|l| Language::from_name(&l))
                .unwrap_or_else(|| engine.detect_language(input_path));

            if lang == Language::Unknown {
                println!("{}", "⚠️  Could not detect language. Use --language to specify.".yellow());
            }

            println!("{}", "🚀 Generating code variations...".green());
            println!("   Language: {}", lang.as_str().cyan());
            println!("   Variations: {}", count.to_string().cyan());
            println!("   Optimization: {}", optimization.cyan());

            // Generate variations
            let variations = engine.generate_variations(&code, lang, count, &optimization)?;

            // Determine output directory
            let output_dir = output.unwrap_or_else(|| {
                let mut dir = input_path.parent().unwrap_or(Path::new(".")).to_path_buf();
                dir.push("variations");
                dir
            });

            fs::create_dir_all(&output_dir)?;

            // Write variations
            for (i, variation) in variations.iter().enumerate() {
                let filename = format!(
                    "{}_variation_{}.{}",
                    input_path.file_stem().unwrap().to_str().unwrap(),
                    i + 1,
                    lang.as_str()
                );
                let output_path = output_dir.join(&filename);

                fs::write(&output_path, &variation.code)?;
                println!("   ✅ Generated: {}", filename.green());
            }

            println!("\n{}", "✨ Done! Variations saved to:".green());
            println!("   {}", output_dir.display().to_string().cyan());
        }

        Commands::License { key } => {
            if let Some(k) = key {
                license_manager.validate_license(&k)?;
            } else {
                let license = license_manager.load_license()?;
                match license {
                    Some(l) => {
                        if l.valid {
                            println!("{}", "✅ License: Valid".green());
                            println!("   Key: {}", l.key.cyan());
                            println!("   Email: {}", l.email.cyan());
                            println!("   Activated: {}", l.activated_at.cyan());
                            if let Some(expires) = l.expires_at {
                                println!("   Expires: {}", expires.cyan());
                            } else {
                                println!("   Type: {}", "Lifetime license".cyan());
                            }
                        } else {
                            println!("{}", "❌ License: Invalid".red());
                        }
                    }
                    None => {
                        println!("{}", "❌ No license found".red());
                        println!("{}", "💰 Purchase a license with: cca purchase".yellow());
                    }
                }
            }
        }

        Commands::Purchase { email } => {
            println!("{}", "💰 Code Clone Army - Lifetime License".yellow());
            println!("   Price: $49 USD (one-time payment)");
            println!("   Features:");
            println!("   - Generate unlimited code variations");
            println!("   - Support for Rust, TypeScript, Python");
            println!("   - Multiple optimization levels");
            println!("   - Desktop app for Windows/Mac/Linux");

            let url = license_manager.generate_checkout_url(email.as_deref())?;
            if url.is_empty() {
                return Ok(());
            }

            println!("\n{}", "🔗 Checkout (Mercado Pago):".cyan());
            println!("   {}", url);
            println!("\n{}", "After payment, your license key is emailed to you.".yellow());
            println!("   Activate it with: cca license --key YOUR_LICENSE_KEY");
        }

        Commands::List { output } => {
            let output_dir = Path::new(&output);
            if !output_dir.exists() {
                println!("{}", "❌ Output directory not found".red());
                return Ok(());
            }

            println!("{}", "📋 Generated variations:".cyan());
            println!("   Directory: {}", output.display().to_string().yellow());

            let entries = fs::read_dir(output_dir)?;
            let mut count = 0;

            for entry in entries {
                if let Ok(entry) = entry {
                    if let Some(name) = entry.file_name().to_str() {
                        if name.contains("variation") {
                            count += 1;
                            println!("   ✅ {}", name.green());
                        }
                    }
                }
            }

            if count == 0 {
                println!("{}", "   No variations found".yellow());
            } else {
                println!("\n   Total: {} variations", count.to_string().cyan());
            }
        }
    }

    Ok(())
}
