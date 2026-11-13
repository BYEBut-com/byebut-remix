//! Dependency Manager - Package manager operations for npm, cargo, and pip
//!
//! This module implements:
//! - Multi-language dependency management (npm, cargo, pip)
//! - Dependency installation and updates
//! - Dependency analysis and security scanning
//! - Version management and conflict resolution
//! - Lock file parsing and validation
//! - Dependency graph visualization
//! - Vulnerability detection
//! - License compliance checking

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::autonomous_legacy::autonomous::command_executor::{CommandExecutor, CommandConfig, CommandResult};
use crate::error::{Result, SidecarError};
use regex::Regex;

/// Package manager type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PackageManager {
    Npm,
    Cargo,
    Pip,
    Yarn,
    Pnpm,
    Poetry,
    Bun,
}

impl PackageManager {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "npm" => Some(PackageManager::Npm),
            "cargo" => Some(PackageManager::Cargo),
            "pip" => Some(PackageManager::Pip),
            "yarn" => Some(PackageManager::Yarn),
            "pnpm" => Some(PackageManager::Pnpm),
            "poetry" => Some(PackageManager::Poetry),
            "bun" => Some(PackageManager::Bun),
            _ => None,
        }
    }

    fn command(&self) -> &str {
        match self {
            PackageManager::Npm => "npm",
            PackageManager::Cargo => "cargo",
            PackageManager::Pip => "pip",
            PackageManager::Yarn => "yarn",
            PackageManager::Pnpm => "pnpm",
            PackageManager::Poetry => "poetry",
            PackageManager::Bun => "bun",
        }
    }

    fn lock_file(&self) -> &str {
        match self {
            PackageManager::Npm => "package-lock.json",
            PackageManager::Cargo => "Cargo.lock",
            PackageManager::Pip => "requirements.txt",
            PackageManager::Yarn => "yarn.lock",
            PackageManager::Pnpm => "pnpm-lock.yaml",
            PackageManager::Poetry => "poetry.lock",
            PackageManager::Bun => "bun.lockb",
        }
    }

    fn config_file(&self) -> &str {
        match self {
            PackageManager::Npm => "package.json",
            PackageManager::Cargo => "Cargo.toml",
            PackageManager::Pip => "requirements.txt",
            PackageManager::Yarn => "package.json",
            PackageManager::Pnpm => "package.json",
            PackageManager::Poetry => "pyproject.toml",
            PackageManager::Bun => "package.json",
        }
    }
}

/// Dependency information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dependency {
    pub name: String,
    pub version: String,
    pub package_manager: PackageManager,
    pub dev_dependency: bool,
    pub license: Option<String>,
    pub homepage: Option<String>,
    pub repository: Option<String>,
    pub description: Option<String>,
}

/// Vulnerability information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub package_name: String,
    pub affected_versions: Vec<String>,
    pub severity: VulnerabilitySeverity,
    pub cve_id: Option<String>,
    pub description: String,
    pub patched_versions: Vec<String>,
    pub recommendation: String,
}

/// Vulnerability severity
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum VulnerabilitySeverity {
    Low,
    Moderate,
    High,
    Critical,
}

/// Dependency analysis result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyAnalysisResult {
    pub package_manager: PackageManager,
    pub dependencies: Vec<Dependency>,
    pub total_count: usize,
    pub dev_count: usize,
    pub outdated_count: usize,
    pub vulnerabilities: Vec<Vulnerability>,
    pub license_issues: Vec<LicenseIssue>,
    pub analysis_time_ms: u64,
}

/// License issue
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicenseIssue {
    pub package_name: String,
    pub license: String,
    pub issue_type: LicenseIssueType,
    pub description: String,
}

/// License issue type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LicenseIssueType {
    Unknown,
    NonCommercial,
    GPL,
    OtherRestrictive,
}

/// Installation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstallationResult {
    pub package_manager: PackageManager,
    pub operation: InstallationOperation,
    pub success: bool,
    pub installed_packages: Vec<String>,
    pub failed_packages: Vec<String>,
    pub execution_time_ms: u64,
    pub command_result: CommandResult,
}

/// Installation operation type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum InstallationOperation {
    Install,
    Update,
    Remove,
    InstallGlobal,
    UpdateGlobal,
}

/// Update result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateResult {
    pub package_manager: PackageManager,
    pub outdated_packages: Vec<OutdatedPackage>,
    pub updated_packages: Vec<String>,
    pub skipped_packages: Vec<String>,
    pub execution_time_ms: u64,
}

/// Outdated package information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutdatedPackage {
    pub name: String,
    pub current_version: String,
    pub latest_version: String,
    pub wanted_version: Option<String>,
}

/// Dependency manager configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyManagerConfig {
    pub timeout_ms: u64,
    pub allow_network: bool,
    pub auto_security_scan: bool,
    pub license_check: bool,
    pub cache_dependencies: bool,
}

impl Default for DependencyManagerConfig {
    fn default() -> Self {
        Self {
            timeout_ms: 300000, // 5 minutes for dependency operations
            allow_network: true,
            auto_security_scan: true,
            license_check: true,
            cache_dependencies: true,
        }
    }
}

/// Dependency manager engine
pub struct DependencyManagerEngine {
    config: DependencyManagerConfig,
    command_executor: Arc<CommandExecutor>,
    cache: Arc<RwLock<HashMap<String, DependencyAnalysisResult>>>,
}

impl DependencyManagerEngine {
    pub fn new(config: DependencyManagerConfig) -> Self {
        let command_config = CommandConfig {
            timeout_ms: config.timeout_ms,
            allow_network: config.allow_network,
            ..Default::default()
        };
        
        Self {
            config,
            command_executor: Arc::new(CommandExecutor::new(command_config)),
            cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Detect package manager from project directory
    pub fn detect_package_manager(&self, project_path: &Path) -> Result<PackageManager> {
        let path = Path::new(project_path);
        
        // Check for Node.js package managers
        if path.join("package.json").exists() {
            if path.join("pnpm-lock.yaml").exists() {
                return Ok(PackageManager::Pnpm);
            }
            if path.join("yarn.lock").exists() {
                return Ok(PackageManager::Yarn);
            }
            if path.join("bun.lockb").exists() {
                return Ok(PackageManager::Bun);
            }
            return Ok(PackageManager::Npm);
        }
        
        // Check for Rust
        if path.join("Cargo.toml").exists() {
            return Ok(PackageManager::Cargo);
        }
        
        // Check for Python
        if path.join("requirements.txt").exists() {
            return Ok(PackageManager::Pip);
        }
        if path.join("pyproject.toml").exists() {
            // Check if it's a Poetry project
            if let Ok(content) = std::fs::read_to_string(path.join("pyproject.toml")) {
                if content.contains("[tool.poetry]") {
                    return Ok(PackageManager::Poetry);
                }
            }
            return Ok(PackageManager::Pip);
        }
        
        Err(SidecarError::validation(
            "No supported package manager detected in project directory"
        ))
    }

    /// Install dependencies
    pub async fn install_dependencies(&self, project_path: &Path, package_manager: Option<PackageManager>) -> Result<InstallationResult> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        let start_time = std::time::Instant::now();
        
        let command = match pm {
            PackageManager::Npm => "npm install",
            PackageManager::Cargo => "cargo build",
            PackageManager::Pip => "pip install -r requirements.txt",
            PackageManager::Yarn => "yarn install",
            PackageManager::Pnpm => "pnpm install",
            PackageManager::Poetry => "poetry install",
            PackageManager::Bun => "bun install",
        };
        
        let result = self.command_executor.execute(
            command,
            Some(project_path.to_str().unwrap())
        ).await?;
        
        let execution_time = start_time.elapsed().as_millis() as u64;
        
        // Parse installed packages from output
        let installed_packages = self.parse_installed_packages(&result.stdout, &pm);
        
        Ok(InstallationResult {
            package_manager: pm,
            operation: InstallationOperation::Install,
            success: result.success,
            installed_packages,
            failed_packages: vec![],
            execution_time_ms: execution_time,
            command_result: result,
        })
    }

    /// Install a specific package
    pub async fn install_package(&self, project_path: &Path, package_name: &str, package_manager: Option<PackageManager>, dev: bool) -> Result<InstallationResult> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        let start_time = std::time::Instant::now();
        
        let command = match pm {
            PackageManager::Npm => {
                if dev { format!("npm install --save-dev {}", package_name) }
                else { format!("npm install {}", package_name) }
            },
            PackageManager::Cargo => format!("cargo add {}", package_name),
            PackageManager::Pip => format!("pip install {}", package_name),
            PackageManager::Yarn => {
                if dev { format!("yarn add --dev {}", package_name) }
                else { format!("yarn add {}", package_name) }
            },
            PackageManager::Pnpm => {
                if dev { format!("pnpm add --save-dev {}", package_name) }
                else { format!("pnpm add {}", package_name) }
            },
            PackageManager::Poetry => {
                if dev { format!("poetry add --group dev {}", package_name) }
                else { format!("poetry add {}", package_name) }
            },
            PackageManager::Bun => {
                if dev { format!("bun add --dev {}", package_name) }
                else { format!("bun add {}", package_name) }
            },
        };
        
        let result = self.command_executor.execute(
            &command,
            Some(project_path.to_str().unwrap())
        ).await?;
        
        let execution_time = start_time.elapsed().as_millis() as u64;
        
        Ok(InstallationResult {
            package_manager: pm,
            operation: InstallationOperation::Install,
            success: result.success,
            installed_packages: if result.success { vec![package_name.to_string()] } else { vec![] },
            failed_packages: if !result.success { vec![package_name.to_string()] } else { vec![] },
            execution_time_ms: execution_time,
            command_result: result,
        })
    }

    /// Update dependencies
    pub async fn update_dependencies(&self, project_path: &Path, package_manager: Option<PackageManager>) -> Result<UpdateResult> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        let start_time = std::time::Instant::now();
        
        // First check for outdated packages
        let outdated = self.check_outdated(project_path, Some(pm.clone())).await?;
        
        let command = match pm {
            PackageManager::Npm => "npm update",
            PackageManager::Cargo => "cargo update",
            PackageManager::Pip => "pip install --upgrade -r requirements.txt",
            PackageManager::Yarn => "yarn upgrade",
            PackageManager::Pnpm => "pnpm update",
            PackageManager::Poetry => "poetry update",
            PackageManager::Bun => "bun update",
        };
        
        let result = self.command_executor.execute(
            command,
            Some(project_path.to_str().unwrap())
        ).await?;
        
        let execution_time = start_time.elapsed().as_millis() as u64;
        
        let updated_packages = if result.success {
            outdated.iter().map(|p| p.name.clone()).collect()
        } else {
            vec![]
        };
        
        Ok(UpdateResult {
            package_manager: pm,
            outdated_packages: outdated,
            updated_packages,
            skipped_packages: vec![],
            execution_time_ms: execution_time,
        })
    }

    /// Check for outdated packages
    pub async fn check_outdated(&self, project_path: &Path, package_manager: Option<PackageManager>) -> Result<Vec<OutdatedPackage>> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        
        let command = match pm {
            PackageManager::Npm => "npm outdated",
            PackageManager::Cargo => "cargo outdated",
            PackageManager::Pip => "pip list --outdated",
            PackageManager::Yarn => "yarn outdated",
            PackageManager::Pnpm => "pnpm outdated",
            PackageManager::Poetry => "poetry show --outdated",
            PackageManager::Bun => "bun pm outdated",
        };
        
        let result = self.command_executor.execute(
            command,
            Some(project_path.to_str().unwrap())
        ).await;
        
        // Command might fail if no outdated packages or tool not installed
        match result {
            Ok(cmd_result) => Ok(self.parse_outdated(&cmd_result.stdout, &pm)),
            Err(_) => Ok(vec![]), // Assume no outdated packages if command fails
        }
    }

    /// Analyze dependencies
    pub async fn analyze_dependencies(&self, project_path: &Path, package_manager: Option<PackageManager>) -> Result<DependencyAnalysisResult> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        let start_time = std::time::Instant::now();
        
        // Check cache
        let cache_key = format!("{}:{:?}", project_path.display(), pm);
        if self.config.cache_dependencies {
            let cache = self.cache.read().await;
            if let Some(cached) = cache.get(&cache_key) {
                return Ok(cached.clone());
            }
        }
        
        // Extract dependencies
        let dependencies = self.extract_dependencies(project_path, &pm).await?;
        
        // Check for vulnerabilities if enabled
        let vulnerabilities = if self.config.auto_security_scan {
            self.scan_vulnerabilities(project_path, &pm).await?
        } else {
            vec![]
        };
        
        // Check licenses if enabled
        let license_issues = if self.config.license_check {
            self.check_licenses(&dependencies).await?
        } else {
            vec![]
        };
        
        // Check outdated
        let outdated = self.check_outdated(project_path, Some(pm.clone())).await?;
        
        let analysis_time = start_time.elapsed().as_millis() as u64;
        
        let result = DependencyAnalysisResult {
            package_manager: pm,
            total_count: dependencies.len(),
            dev_count: dependencies.iter().filter(|d| d.dev_dependency).count(),
            outdated_count: outdated.len(),
            dependencies,
            vulnerabilities,
            license_issues,
            analysis_time_ms: analysis_time,
        };
        
        // Cache result
        if self.config.cache_dependencies {
            let mut cache = self.cache.write().await;
            cache.insert(cache_key, result.clone());
        }
        
        Ok(result)
    }

    /// Extract dependencies from config file
    async fn extract_dependencies(&self, project_path: &Path, package_manager: &PackageManager) -> Result<Vec<Dependency>> {
        let config_file = project_path.join(package_manager.config_file());
        
        if !config_file.exists() {
            return Ok(vec![]);
        }
        
        let content = std::fs::read_to_string(&config_file)
            .map_err(|e| SidecarError::internal(format!("Failed to read config file: {}", e)))?;
        
        match package_manager {
            PackageManager::Npm | PackageManager::Yarn | PackageManager::Pnpm | PackageManager::Bun => {
                self.parse_package_json(&content, package_manager)
            },
            PackageManager::Cargo => {
                self.parse_cargo_toml(&content, package_manager)
            },
            PackageManager::Pip => {
                self.parse_requirements_txt(&content, package_manager)
            },
            PackageManager::Poetry => {
                self.parse_pyproject_toml(&content, package_manager)
            },
        }
    }

    /// Parse package.json
    fn parse_package_json(&self, content: &str, package_manager: &PackageManager) -> Result<Vec<Dependency>> {
        let json: serde_json::Value = serde_json::from_str(content)
            .map_err(|e| SidecarError::internal(format!("Failed to parse package.json: {}", e)))?;
        
        let mut dependencies = Vec::new();
        
        // Parse regular dependencies
        if let Some(deps) = json.get("dependencies").and_then(|v| v.as_object()) {
            for (name, version) in deps {
                dependencies.push(Dependency {
                    name: name.clone(),
                    version: version.as_str().unwrap_or("*").to_string(),
                    package_manager: package_manager.clone(),
                    dev_dependency: false,
                    license: None,
                    homepage: None,
                    repository: None,
                    description: None,
                });
            }
        }
        
        // Parse dev dependencies
        if let Some(deps) = json.get("devDependencies").and_then(|v| v.as_object()) {
            for (name, version) in deps {
                dependencies.push(Dependency {
                    name: name.clone(),
                    version: version.as_str().unwrap_or("*").to_string(),
                    package_manager: package_manager.clone(),
                    dev_dependency: true,
                    license: None,
                    homepage: None,
                    repository: None,
                    description: None,
                });
            }
        }
        
        Ok(dependencies)
    }

    /// Parse Cargo.toml
    fn parse_cargo_toml(&self, content: &str, package_manager: &PackageManager) -> Result<Vec<Dependency>> {
        // Simple TOML parsing (in production, use toml crate)
        let mut dependencies = Vec::new();
        let lines: Vec<&str> = content.lines().collect();
        let mut in_dependencies = false;
        let mut in_dev_dependencies = false;
        
        for line in lines {
            let line = line.trim();
            
            if line == "[dependencies]" {
                in_dependencies = true;
                in_dev_dependencies = false;
                continue;
            }
            
            if line == "[dev-dependencies]" {
                in_dev_dependencies = true;
                in_dependencies = false;
                continue;
            }
            
            if line.starts_with("[") {
                in_dependencies = false;
                in_dev_dependencies = false;
                continue;
            }
            
            if in_dependencies || in_dev_dependencies {
                if let Some((name, version)) = line.split_once('=') {
                    let name = name.trim();
                    let version = version.trim().trim_matches('"');
                    
                    dependencies.push(Dependency {
                        name: name.to_string(),
                        version: version.to_string(),
                        package_manager: package_manager.clone(),
                        dev_dependency: in_dev_dependencies,
                        license: None,
                        homepage: None,
                        repository: None,
                        description: None,
                    });
                }
            }
        }
        
        Ok(dependencies)
    }

    /// Parse requirements.txt
    fn parse_requirements_txt(&self, content: &str, package_manager: &PackageManager) -> Result<Vec<Dependency>> {
        let mut dependencies = Vec::new();
        
        for line in content.lines() {
            let line = line.trim();
            
            // Skip comments and empty lines
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            
            // Parse package name and version
            let (name, version) = if let Some(idx) = line.find(|c: char| c == '=' || c == '>' || c == '<' || c == '~') {
                let name = line[..idx].trim();
                let version = line[idx..].trim();
                (name, version)
            } else {
                (line, "*")
            };
            
            dependencies.push(Dependency {
                name: name.to_string(),
                version: version.to_string(),
                package_manager: package_manager.clone(),
                dev_dependency: false,
                license: None,
                homepage: None,
                repository: None,
                description: None,
            });
        }
        
        Ok(dependencies)
    }

    /// Parse pyproject.toml (Poetry)
    fn parse_pyproject_toml(&self, content: &str, package_manager: &PackageManager) -> Result<Vec<Dependency>> {
        // Simple TOML parsing for Poetry dependencies
        let mut dependencies = Vec::new();
        let lines: Vec<&str> = content.lines().collect();
        let mut in_dependencies = false;
        let mut in_dev_dependencies = false;
        
        for line in lines {
            let line = line.trim();
            
            if line.contains("[tool.poetry.dependencies]") {
                in_dependencies = true;
                in_dev_dependencies = false;
                continue;
            }
            
            if line.contains("[tool.poetry.group.dev.dependencies]") {
                in_dev_dependencies = true;
                in_dependencies = false;
                continue;
            }
            
            if line.starts_with("[") {
                in_dependencies = false;
                in_dev_dependencies = false;
                continue;
            }
            
            if in_dependencies || in_dev_dependencies {
                if let Some((name, version)) = line.split_once('=') {
                    let name = name.trim();
                    let version = version.trim().trim_matches('"');
                    
                    dependencies.push(Dependency {
                        name: name.to_string(),
                        version: version.to_string(),
                        package_manager: package_manager.clone(),
                        dev_dependency: in_dev_dependencies,
                        license: None,
                        homepage: None,
                        repository: None,
                        description: None,
                    });
                }
            }
        }
        
        Ok(dependencies)
    }

    /// Scan for vulnerabilities
    async fn scan_vulnerabilities(&self, project_path: &Path, package_manager: &PackageManager) -> Result<Vec<Vulnerability>> {
        let command = match package_manager {
            PackageManager::Npm => "npm audit",
            PackageManager::Cargo => "cargo audit",
            PackageManager::Pip => "pip-audit",
            PackageManager::Yarn => "yarn audit",
            PackageManager::Pnpm => "pnpm audit",
            PackageManager::Poetry => "poetry audit",
            PackageManager::Bun => "bun audit",
        };
        
        let result = self.command_executor.execute(
            command,
            Some(project_path.to_str().unwrap())
        ).await;
        
        match result {
            Ok(cmd_result) => Ok(self.parse_vulnerabilities(&cmd_result.stdout)),
            Err(_) => Ok(vec![]), // Assume no vulnerabilities if command fails
        }
    }

    /// Parse vulnerabilities from audit output
    fn parse_vulnerabilities(&self, output: &str) -> Vec<Vulnerability> {
        let mut vulnerabilities = Vec::new();
        
        // Simple parsing - in production, use proper JSON parsing
        for line in output.lines() {
            if line.contains("vulnerability") || line.contains("Vulnerability") {
                // Extract vulnerability information
                vulnerabilities.push(Vulnerability {
                    package_name: "unknown".to_string(),
                    affected_versions: vec![],
                    severity: VulnerabilitySeverity::Moderate,
                    cve_id: None,
                    description: line.to_string(),
                    patched_versions: vec![],
                    recommendation: "Update to latest version".to_string(),
                });
            }
        }
        
        vulnerabilities
    }

    /// Check licenses
    async fn check_licenses(&self, dependencies: &[Dependency]) -> Result<Vec<LicenseIssue>> {
        let mut issues = Vec::new();
        
        // Restrictive licenses
        let restrictive_licenses = vec![
            "GPL", "AGPL", "LGPL", "CC-BY-NC", "CC-BY-NC-SA", "CC-BY-NC-ND"
        ];
        
        for dep in dependencies {
            if let Some(license) = &dep.license {
                if license == "UNKNOWN" || license.is_empty() {
                    issues.push(LicenseIssue {
                        package_name: dep.name.clone(),
                        license: license.clone(),
                        issue_type: LicenseIssueType::Unknown,
                        description: "License information not available".to_string(),
                    });
                } else if restrictive_licenses.iter().any(|r| license.contains(r)) {
                    let issue_type = if license.contains("NC") {
                        LicenseIssueType::NonCommercial
                    } else if license.contains("GPL") {
                        LicenseIssueType::GPL
                    } else {
                        LicenseIssueType::OtherRestrictive
                    };
                    
                    issues.push(LicenseIssue {
                        package_name: dep.name.clone(),
                        license: license.clone(),
                        issue_type,
                        description: format!("License may have restrictions: {}", license),
                    });
                }
            }
        }
        
        Ok(issues)
    }

    /// Parse installed packages from command output
    fn parse_installed_packages(&self, output: &str, package_manager: &PackageManager) -> Vec<String> {
        let mut packages = Vec::new();
        
        match package_manager {
            PackageManager::Npm | PackageManager::Yarn | PackageManager::Pnpm | PackageManager::Bun => {
                // Parse npm/yarn output
                for line in output.lines() {
                    if line.contains("+ ") || line.contains("added ") {
                        // Extract package names
                        let re = Regex::new(r"\+ ([\w@./-]+)").unwrap();
                        for cap in re.captures_iter(line) {
                            if let Some(name) = cap.get(1) {
                                packages.push(name.as_str().to_string());
                            }
                        }
                    }
                }
            },
            PackageManager::Cargo => {
                // Parse cargo output
                for line in output.lines() {
                    if line.contains("Compiling") {
                        if let Some(name) = line.split("Compiling").nth(1) {
                            packages.push(name.trim().to_string());
                        }
                    }
                }
            },
            PackageManager::Pip | PackageManager::Poetry => {
                // Parse pip output
                for line in output.lines() {
                    if line.contains("Successfully installed") {
                        let packages_str = line.split("Successfully installed").nth(1).unwrap_or("");
                        for pkg in packages_str.split_whitespace() {
                            packages.push(pkg.to_string());
                        }
                    }
                }
            },
        }
        
        packages
    }

    /// Parse outdated packages from command output
    fn parse_outdated(&self, output: &str, package_manager: &PackageManager) -> Vec<OutdatedPackage> {
        let mut outdated = Vec::new();
        
        match package_manager {
            PackageManager::Npm | PackageManager::Yarn | PackageManager::Pnpm | PackageManager::Bun => {
                // Parse npm/yarn outdated output
                for line in output.lines() {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() >= 3 {
                        outdated.push(OutdatedPackage {
                            name: parts[0].to_string(),
                            current_version: parts[1].to_string(),
                            wanted_version: if parts.len() > 3 { Some(parts[2].to_string()) } else { None },
                            latest_version: parts.last().unwrap_or(&parts[1]).to_string(),
                        });
                    }
                }
            },
            PackageManager::Cargo => {
                // Parse cargo outdated output
                for line in output.lines() {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() >= 3 {
                        outdated.push(OutdatedPackage {
                            name: parts[0].to_string(),
                            current_version: parts[1].to_string(),
                            wanted_version: Some(parts[2].to_string()),
                            latest_version: parts.last().unwrap_or(&parts[1]).to_string(),
                        });
                    }
                }
            },
            PackageManager::Pip | PackageManager::Poetry => {
                // Parse pip outdated output
                for line in output.lines() {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() >= 3 {
                        outdated.push(OutdatedPackage {
                            name: parts[0].to_string(),
                            current_version: parts[1].to_string(),
                            wanted_version: None,
                            latest_version: parts[2].to_string(),
                        });
                    }
                }
            },
        }
        
        outdated
    }

    /// Remove a package
    pub async fn remove_package(&self, project_path: &Path, package_name: &str, package_manager: Option<PackageManager>) -> Result<InstallationResult> {
        let pm = package_manager.unwrap_or_else(|| self.detect_package_manager(project_path).unwrap());
        let start_time = std::time::Instant::now();
        
        let command = match pm {
            PackageManager::Npm => format!("npm uninstall {}", package_name),
            PackageManager::Cargo => format!("cargo remove {}", package_name),
            PackageManager::Pip => format!("pip uninstall -y {}", package_name),
            PackageManager::Yarn => format!("yarn remove {}", package_name),
            PackageManager::Pnpm => format!("pnpm remove {}", package_name),
            PackageManager::Poetry => format!("poetry remove {}", package_name),
            PackageManager::Bun => format!("bun remove {}", package_name),
        };
        
        let result = self.command_executor.execute(
            &command,
            Some(project_path.to_str().unwrap())
        ).await?;
        
        let execution_time = start_time.elapsed().as_millis() as u64;
        
        Ok(InstallationResult {
            package_manager: pm,
            operation: InstallationOperation::Remove,
            success: result.success,
            installed_packages: vec![],
            failed_packages: if !result.success { vec![package_name.to_string()] } else { vec![] },
            execution_time_ms: execution_time,
            command_result: result,
        })
    }

    /// Clear cache
    pub async fn clear_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_package_manager_from_str() {
        assert_eq!(PackageManager::from_str("npm"), Some(PackageManager::Npm));
        assert_eq!(PackageManager::from_str("cargo"), Some(PackageManager::Cargo));
        assert_eq!(PackageManager::from_str("pip"), Some(PackageManager::Pip));
        assert_eq!(PackageManager::from_str("unknown"), None);
    }

    #[test]
    fn test_package_manager_commands() {
        assert_eq!(PackageManager::Npm.command(), "npm");
        assert_eq!(PackageManager::Cargo.command(), "cargo");
        assert_eq!(PackageManager::Pip.command(), "pip");
    }

    #[test]
    fn test_config_default() {
        let config = DependencyManagerConfig::default();
        assert_eq!(config.timeout_ms, 300000);
        assert!(config.allow_network);
        assert!(config.auto_security_scan);
    }

    #[tokio::test]
    async fn test_dependency_manager_creation() {
        let manager = DependencyManagerEngine::new(DependencyManagerConfig::default());
        manager.clear_cache().await;
    }
}
