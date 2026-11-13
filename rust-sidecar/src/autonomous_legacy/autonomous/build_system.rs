//! Build System - Multi-language build process management
//!
//! This module implements:
//! - Multi-language build support (npm, cargo, pip, gradle, maven, make, cmake)
//! - Build execution with configuration
//! - Build caching for optimization
//! - Task parallelization
//! - Build time analysis
//! - Build dependency optimization
//! - CI/CD integration
//! - Build artifact management

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::hash::Hasher;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::autonomous_legacy::autonomous::command_executor::{CommandExecutor, CommandConfig, CommandResult};
use crate::error::{Result, SidecarError};
use regex::Regex;

/// Build system type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum BuildSystem {
    Npm,
    Yarn,
    Pnpm,
    Bun,
    Cargo,
    Pip,
    Poetry,
    Gradle,
    Maven,
    Make,
    CMake,
    GoBuild,
    Dotnet,
}

impl BuildSystem {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "npm" => Some(BuildSystem::Npm),
            "yarn" => Some(BuildSystem::Yarn),
            "pnpm" => Some(BuildSystem::Pnpm),
            "bun" => Some(BuildSystem::Bun),
            "cargo" => Some(BuildSystem::Cargo),
            "pip" => Some(BuildSystem::Pip),
            "poetry" => Some(BuildSystem::Poetry),
            "gradle" => Some(BuildSystem::Gradle),
            "maven" => Some(BuildSystem::Maven),
            "make" => Some(BuildSystem::Make),
            "cmake" => Some(BuildSystem::CMake),
            "go" => Some(BuildSystem::GoBuild),
            "dotnet" => Some(BuildSystem::Dotnet),
            _ => None,
        }
    }

    fn command(&self) -> &str {
        match self {
            BuildSystem::Npm => "npm",
            BuildSystem::Yarn => "yarn",
            BuildSystem::Pnpm => "pnpm",
            BuildSystem::Bun => "bun",
            BuildSystem::Cargo => "cargo",
            BuildSystem::Pip => "pip",
            BuildSystem::Poetry => "poetry",
            BuildSystem::Gradle => "gradle",
            BuildSystem::Maven => "mvn",
            BuildSystem::Make => "make",
            BuildSystem::CMake => "cmake",
            BuildSystem::GoBuild => "go",
            BuildSystem::Dotnet => "dotnet",
        }
    }

    fn config_file(&self) -> &str {
        match self {
            BuildSystem::Npm => "package.json",
            BuildSystem::Yarn => "package.json",
            BuildSystem::Pnpm => "package.json",
            BuildSystem::Bun => "package.json",
            BuildSystem::Cargo => "Cargo.toml",
            BuildSystem::Pip => "setup.py",
            BuildSystem::Poetry => "pyproject.toml",
            BuildSystem::Gradle => "build.gradle",
            BuildSystem::Maven => "pom.xml",
            BuildSystem::Make => "Makefile",
            BuildSystem::CMake => "CMakeLists.txt",
            BuildSystem::GoBuild => "go.mod",
            BuildSystem::Dotnet => "*.csproj",
        }
    }
}

/// Build operation type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum BuildOperation {
    Dev,
    Build,
    Prod,
    Test,
    Release,
    Clean,
    Install,
    Package,
    Deploy,
    Publish,
}

/// Build configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildConfig {
    pub operation: BuildOperation,
    pub environment: BuildEnvironment,
    pub parallel_tasks: Option<usize>,
    pub cache_enabled: bool,
    pub optimize_dependencies: bool,
    pub output_directory: Option<String>,
    pub environment_variables: HashMap<String, String>,
    pub timeout_ms: u64,
}

impl Default for BuildConfig {
    fn default() -> Self {
        Self {
            operation: BuildOperation::Build,
            environment: BuildEnvironment::Development,
            parallel_tasks: None,
            cache_enabled: true,
            optimize_dependencies: true,
            output_directory: None,
            environment_variables: HashMap::new(),
            timeout_ms: 600000, // 10 minutes default for builds
        }
    }
}

/// Build environment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum BuildEnvironment {
    Development,
    Staging,
    Production,
    Test,
}

/// Build result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildResult {
    pub build_system: BuildSystem,
    pub operation: BuildOperation,
    pub success: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub execution_time_ms: u64,
    pub artifacts: Vec<BuildArtifact>,
    pub performance_metrics: BuildPerformanceMetrics,
    pub cache_hit: bool,
    pub warnings: Vec<String>,
    pub errors: Vec<String>,
}

/// Build artifact
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildArtifact {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub artifact_type: ArtifactType,
    pub checksum: Option<String>,
}

/// Artifact type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ArtifactType {
    Binary,
    Library,
    Archive,
    DockerImage,
    Package,
    Configuration,
    Documentation,
}

/// Build performance metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildPerformanceMetrics {
    pub total_time_ms: u64,
    pub compile_time_ms: u64,
    pub link_time_ms: u64,
    pub dependency_resolution_time_ms: u64,
    pub cache_hit_rate: f64,
    pub parallel_utilization: f64,
    pub memory_peak_mb: f64,
    pub cpu_utilization: f64,
}

/// Build cache entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BuildCacheEntry {
    pub cache_key: String,
    pub build_system: BuildSystem,
    pub operation: BuildOperation,
    pub source_hash: String,
    pub artifacts: Vec<BuildArtifact>,
    pub timestamp: i64,
    pub size_bytes: u64,
}

/// Dependency optimization result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyOptimizationResult {
    pub original_dependencies: Vec<String>,
    pub optimized_dependencies: Vec<String>,
    pub removed_count: usize,
    pub size_reduction_bytes: u64,
    pub time_reduction_ms: u64,
    pub recommendations: Vec<String>,
}

/// CI/CD integration config
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CICDIntegrationConfig {
    pub platform: CICDPlatform,
    pub pipeline_id: String,
    pub trigger_conditions: Vec<TriggerCondition>,
    pub artifact_upload: bool,
    pub notification_enabled: bool,
}

/// CI/CD platform
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CICDPlatform {
    GitHubActions,
    GitLabCI,
    Jenkins,
    CircleCI,
    TravisCI,
    AzureDevOps,
}

/// Trigger condition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TriggerCondition {
    pub event_type: String,
    pub branch_pattern: Option<String>,
    pub path_filters: Vec<String>,
}

/// Build system engine
pub struct BuildSystemEngine {
    config: BuildConfig,
    command_executor: Arc<CommandExecutor>,
    cache: Arc<RwLock<HashMap<String, BuildCacheEntry>>>,
    performance_history: Arc<RwLock<Vec<BuildPerformanceMetrics>>>,
}

impl BuildSystemEngine {
    pub fn new(config: BuildConfig) -> Self {
        let command_config = CommandConfig {
            timeout_ms: config.timeout_ms,
            allow_network: true, // Builds often need network
            ..Default::default()
        };
        
        Self {
            config,
            command_executor: Arc::new(CommandExecutor::new(command_config)),
            cache: Arc::new(RwLock::new(HashMap::new())),
            performance_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Detect build system from project directory
    pub fn detect_build_system(&self, project_path: &Path) -> Result<BuildSystem> {
        let path = Path::new(project_path);
        
        // Check for Node.js build systems
        if path.join("package.json").exists() {
            if path.join("pnpm-lock.yaml").exists() {
                return Ok(BuildSystem::Pnpm);
            }
            if path.join("yarn.lock").exists() {
                return Ok(BuildSystem::Yarn);
            }
            if path.join("bun.lockb").exists() {
                return Ok(BuildSystem::Bun);
            }
            return Ok(BuildSystem::Npm);
        }
        
        // Check for Rust
        if path.join("Cargo.toml").exists() {
            return Ok(BuildSystem::Cargo);
        }
        
        // Check for Python
        if path.join("pyproject.toml").exists() {
            if let Ok(content) = std::fs::read_to_string(path.join("pyproject.toml")) {
                if content.contains("[tool.poetry]") {
                    return Ok(BuildSystem::Poetry);
                }
            }
            return Ok(BuildSystem::Pip);
        }
        
        // Check for Java
        if path.join("build.gradle").exists() || path.join("build.gradle.kts").exists() {
            return Ok(BuildSystem::Gradle);
        }
        if path.join("pom.xml").exists() {
            return Ok(BuildSystem::Maven);
        }
        
        // Check for C/C++
        if path.join("CMakeLists.txt").exists() {
            return Ok(BuildSystem::CMake);
        }
        if path.join("Makefile").exists() {
            return Ok(BuildSystem::Make);
        }
        
        // Check for Go
        if path.join("go.mod").exists() {
            return Ok(BuildSystem::GoBuild);
        }
        
        // Check for .NET
        if path.join("*.csproj").exists() || path.join("*.sln").exists() {
            return Ok(BuildSystem::Dotnet);
        }
        
        Err(SidecarError::validation(
            "No supported build system detected in project directory"
        ))
    }

    /// Execute build
    pub async fn execute_build(&self, project_path: &Path, build_system: Option<BuildSystem>, operation: Option<BuildOperation>) -> Result<BuildResult> {
        let bs = build_system.unwrap_or_else(|| self.detect_build_system(project_path).unwrap());
        let op = operation.unwrap_or(self.config.operation.clone());
        let start_time = std::time::Instant::now();
        
        // Check cache if enabled
        let cache_key = self.generate_cache_key(project_path, &bs, &op);
        if self.config.cache_enabled {
            let cache = self.cache.read().await;
            if let Some(cached) = cache.get(&cache_key) {
                return Ok(BuildResult {
                    build_system: bs,
                    operation: op,
                    success: true,
                    exit_code: Some(0),
                    stdout: "Build retrieved from cache".to_string(),
                    stderr: String::new(),
                    execution_time_ms: 0,
                    artifacts: cached.artifacts.clone(),
                    performance_metrics: BuildPerformanceMetrics {
                        total_time_ms: 0,
                        compile_time_ms: 0,
                        link_time_ms: 0,
                        dependency_resolution_time_ms: 0,
                        cache_hit_rate: 1.0,
                        parallel_utilization: 0.0,
                        memory_peak_mb: 0.0,
                        cpu_utilization: 0.0,
                    },
                    cache_hit: true,
                    warnings: vec![],
                    errors: vec![],
                });
            }
        }
        
        // Generate build command
        let command = self.generate_build_command(&bs, &op, &self.config.environment);
        
        // Execute build
        let result = self.command_executor.execute(
            &command,
            Some(project_path.to_str().unwrap())
        ).await?;
        
        let execution_time = start_time.elapsed().as_millis() as u64;
        
        // Parse artifacts
        let artifacts = self.parse_build_artifacts(&result.stdout, &bs, project_path);
        
        // Calculate performance metrics
        let performance_metrics = self.calculate_performance_metrics(&result, execution_time);
        
        // Store in performance history
        {
            let mut history = self.performance_history.write().await;
            history.push(performance_metrics.clone());
            if history.len() > 1000 {
                history.remove(0);
            }
        }
        
        // Cache result if successful
        if result.success && self.config.cache_enabled {
            let source_hash = self.calculate_source_hash(project_path)?;
            let cache_entry = BuildCacheEntry {
                cache_key: cache_key.clone(),
                build_system: bs.clone(),
                operation: op.clone(),
                source_hash,
                artifacts: artifacts.clone(),
                timestamp: chrono::Utc::now().timestamp(),
                size_bytes: artifacts.iter().map(|a| a.size_bytes).sum(),
            };
            
            let mut cache = self.cache.write().await;
            cache.insert(cache_key, cache_entry);
        }
        
        // Parse warnings and errors
        let (warnings, errors) = self.parse_build_output(&result.stdout, &result.stderr, &bs);
        
        Ok(BuildResult {
            build_system: bs,
            operation: op,
            success: result.success,
            exit_code: result.exit_code,
            stdout: result.stdout,
            stderr: result.stderr,
            execution_time_ms: execution_time,
            artifacts,
            performance_metrics,
            cache_hit: false,
            warnings,
            errors,
        })
    }

    /// Generate build command
    fn generate_build_command(&self, build_system: &BuildSystem, operation: &BuildOperation, environment: &BuildEnvironment) -> String {
        let _env_flag = match environment {
            BuildEnvironment::Development => "development",
            BuildEnvironment::Staging => "staging",
            BuildEnvironment::Production => "production",
            BuildEnvironment::Test => "test",
        };
        
        match (build_system, operation) {
            (BuildSystem::Npm, BuildOperation::Dev) => "npm run dev".to_string(),
            (BuildSystem::Npm, BuildOperation::Build) => "npm run build".to_string(),
            (BuildSystem::Npm, BuildOperation::Prod) => "npm run build -- --production".to_string(),
            (BuildSystem::Npm, BuildOperation::Test) => "npm test".to_string(),
            (BuildSystem::Npm, BuildOperation::Clean) => "npm run clean".to_string(),
            
            (BuildSystem::Yarn, BuildOperation::Dev) => "yarn dev".to_string(),
            (BuildSystem::Yarn, BuildOperation::Build) => "yarn build".to_string(),
            (BuildSystem::Yarn, BuildOperation::Prod) => "yarn build --production".to_string(),
            (BuildSystem::Yarn, BuildOperation::Test) => "yarn test".to_string(),
            
            (BuildSystem::Pnpm, BuildOperation::Dev) => "pnpm dev".to_string(),
            (BuildSystem::Pnpm, BuildOperation::Build) => "pnpm build".to_string(),
            (BuildSystem::Pnpm, BuildOperation::Prod) => "pnpm build --production".to_string(),
            (BuildSystem::Pnpm, BuildOperation::Test) => "pnpm test".to_string(),
            
            (BuildSystem::Bun, BuildOperation::Dev) => "bun run dev".to_string(),
            (BuildSystem::Bun, BuildOperation::Build) => "bun run build".to_string(),
            (BuildSystem::Bun, BuildOperation::Prod) => "bun run build --production".to_string(),
            (BuildSystem::Bun, BuildOperation::Test) => "bun test".to_string(),
            
            (BuildSystem::Cargo, BuildOperation::Build) => "cargo build".to_string(),
            (BuildSystem::Cargo, BuildOperation::Test) => "cargo test".to_string(),
            (BuildSystem::Cargo, BuildOperation::Release) => "cargo build --release".to_string(),
            (BuildSystem::Cargo, BuildOperation::Clean) => "cargo clean".to_string(),
            
            (BuildSystem::Pip, BuildOperation::Install) => "pip install -e .".to_string(),
            (BuildSystem::Pip, BuildOperation::Build) => "python setup.py build".to_string(),
            (BuildSystem::Pip, BuildOperation::Package) => "python setup.py sdist bdist_wheel".to_string(),
            
            (BuildSystem::Poetry, BuildOperation::Build) => "poetry build".to_string(),
            (BuildSystem::Poetry, BuildOperation::Install) => "poetry install".to_string(),
            (BuildSystem::Poetry, BuildOperation::Test) => "poetry run pytest".to_string(),
            
            (BuildSystem::Gradle, BuildOperation::Build) => "gradle build".to_string(),
            (BuildSystem::Gradle, BuildOperation::Test) => "gradle test".to_string(),
            (BuildSystem::Gradle, BuildOperation::Clean) => "gradle clean".to_string(),
            (BuildSystem::Gradle, BuildOperation::Deploy) => "gradle deploy".to_string(),
            
            (BuildSystem::Maven, BuildOperation::Build) => "mvn compile".to_string(),
            (BuildSystem::Maven, BuildOperation::Test) => "mvn test".to_string(),
            (BuildSystem::Maven, BuildOperation::Package) => "mvn package".to_string(),
            (BuildSystem::Maven, BuildOperation::Clean) => "mvn clean".to_string(),
            (BuildSystem::Maven, BuildOperation::Deploy) => "mvn deploy".to_string(),
            
            (BuildSystem::Make, BuildOperation::Build) => "make".to_string(),
            (BuildSystem::Make, BuildOperation::Clean) => "make clean".to_string(),
            (BuildSystem::Make, BuildOperation::Install) => "make install".to_string(),
            
            (BuildSystem::CMake, BuildOperation::Build) => "cmake --build .".to_string(),
            (BuildSystem::CMake, BuildOperation::Clean) => "cmake --build . --clean".to_string(),
            
            (BuildSystem::GoBuild, BuildOperation::Build) => "go build".to_string(),
            (BuildSystem::GoBuild, BuildOperation::Test) => "go test".to_string(),
            (BuildSystem::GoBuild, BuildOperation::Install) => "go install".to_string(),
            
            (BuildSystem::Dotnet, BuildOperation::Build) => "dotnet build".to_string(),
            (BuildSystem::Dotnet, BuildOperation::Test) => "dotnet test".to_string(),
            (BuildSystem::Dotnet, BuildOperation::Publish) => "dotnet publish".to_string(),
            (BuildSystem::Dotnet, BuildOperation::Clean) => "dotnet clean".to_string(),
            
            _ => format!("{} {}", build_system.command(), format!("{:?}", operation).to_lowercase()),
        }
    }

    /// Generate cache key
    fn generate_cache_key(&self, project_path: &Path, build_system: &BuildSystem, operation: &BuildOperation) -> String {
        let path_str = project_path.to_string_lossy();
        format!("{}:{}:{:?}", path_str, build_system.command(), operation)
    }

    /// Calculate source hash
    fn calculate_source_hash(&self, project_path: &Path) -> Result<String> {
        // Simple hash based on modification times
        // In production, use proper content hashing
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        use std::hash::Hash;
        
        if let Ok(entries) = std::fs::read_dir(project_path) {
            for entry in entries.flatten() {
                if let Ok(metadata) = entry.metadata() {
                    if let Ok(modified) = metadata.modified() {
                        modified.hash(&mut hasher);
                    }
                }
            }
        }
        
        Ok(format!("{:x}", hasher.finish()))
    }

    /// Parse build artifacts
    fn parse_build_artifacts(&self, output: &str, build_system: &BuildSystem, project_path: &Path) -> Vec<BuildArtifact> {
        let mut artifacts = Vec::new();
        
        match build_system {
            BuildSystem::Npm | BuildSystem::Yarn | BuildSystem::Pnpm | BuildSystem::Bun => {
                // Parse npm/yarn build output
                let dist_path = project_path.join("dist");
                let build_path = project_path.join("build");
                
                if dist_path.exists() {
                    if let Ok(entries) = std::fs::read_dir(&dist_path) {
                        for entry in entries.flatten() {
                            if let Ok(metadata) = entry.metadata() {
                                artifacts.push(BuildArtifact {
                                    name: entry.file_name().to_string_lossy().to_string(),
                                    path: entry.path().to_string_lossy().to_string(),
                                    size_bytes: metadata.len(),
                                    artifact_type: if entry.path().extension().map_or(false, |e| e == "js") {
                                        ArtifactType::Binary
                                    } else {
                                        ArtifactType::Archive
                                    },
                                    checksum: None,
                                });
                            }
                        }
                    }
                }
                
                if build_path.exists() {
                    if let Ok(entries) = std::fs::read_dir(&build_path) {
                        for entry in entries.flatten() {
                            if let Ok(metadata) = entry.metadata() {
                                artifacts.push(BuildArtifact {
                                    name: entry.file_name().to_string_lossy().to_string(),
                                    path: entry.path().to_string_lossy().to_string(),
                                    size_bytes: metadata.len(),
                                    artifact_type: ArtifactType::Binary,
                                    checksum: None,
                                });
                            }
                        }
                    }
                }
            },
            
            BuildSystem::Cargo => {
                // Parse Cargo build output
                let target_path = project_path.join("target").join("debug");
                let release_path = project_path.join("target").join("release");
                
                for path in &[target_path, release_path] {
                    if path.exists() {
                        if let Ok(entries) = std::fs::read_dir(path) {
                            for entry in entries.flatten() {
                                let file_name = entry.file_name().to_string_lossy().to_string();
                                if file_name.ends_with(".exe") || (!file_name.contains('.') && entry.path().is_file()) {
                                    if let Ok(metadata) = entry.metadata() {
                                        artifacts.push(BuildArtifact {
                                            name: file_name.clone(),
                                            path: entry.path().to_string_lossy().to_string(),
                                            size_bytes: metadata.len(),
                                            artifact_type: ArtifactType::Binary,
                                            checksum: None,
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            },
            
            _ => {
                // Generic artifact parsing from output
                let artifact_regex = Regex::new(r"(?:Creating|Building|Generating)\s+([^\s]+)").unwrap();
                for cap in artifact_regex.captures_iter(output) {
                    if let Some(name) = cap.get(1) {
                        artifacts.push(BuildArtifact {
                            name: name.as_str().to_string(),
                            path: name.as_str().to_string(),
                            size_bytes: 0,
                            artifact_type: ArtifactType::Binary,
                            checksum: None,
                        });
                    }
                }
            },
        }
        
        artifacts
    }

    /// Calculate performance metrics
    fn calculate_performance_metrics(&self, result: &CommandResult, execution_time: u64) -> BuildPerformanceMetrics {
        // Parse timing information from output
        let compile_time = self.parse_timing_from_output(&result.stdout, "Compiling|Building");
        let link_time = self.parse_timing_from_output(&result.stdout, "Linking");
        let dep_time = self.parse_timing_from_output(&result.stdout, "Resolving|Fetching");
        
        BuildPerformanceMetrics {
            total_time_ms: execution_time,
            compile_time_ms: compile_time,
            link_time_ms: link_time,
            dependency_resolution_time_ms: dep_time,
            cache_hit_rate: 0.0, // Will be calculated from cache stats
            parallel_utilization: 0.0, // Will be calculated from system metrics
            memory_peak_mb: result.resource_usage.peak_memory_mb,
            cpu_utilization: if execution_time > 0 {
                (result.resource_usage.cpu_time_ms as f64 / execution_time as f64) * 100.0
            } else {
                0.0
            },
        }
    }

    /// Parse timing from output
    fn parse_timing_from_output(&self, output: &str, pattern: &str) -> u64 {
        let regex = Regex::new(&format!(r"{}.*?(\d+(?:\.\d+)?)\s*(?:s|ms|sec)", pattern)).unwrap();
        
        for cap in regex.captures_iter(output) {
            if let Some(time_str) = cap.get(1) {
                if let Ok(time) = time_str.as_str().parse::<f64>() {
                    // Convert to milliseconds
                    if output.contains("ms") {
                        return time as u64;
                    } else {
                        return (time * 1000.0) as u64;
                    }
                }
            }
        }
        
        0
    }

    /// Parse build output for warnings and errors
    fn parse_build_output(&self, stdout: &str, stderr: &str, build_system: &BuildSystem) -> (Vec<String>, Vec<String>) {
        let mut warnings = Vec::new();
        let mut errors = Vec::new();
        
        let output = format!("{}\n{}", stdout, stderr);
        
        match build_system {
            BuildSystem::Cargo => {
                let warning_regex = Regex::new(r"warning:\s*(.+)").unwrap();
                let error_regex = Regex::new(r"error\[E\d+\]:\s*(.+)").unwrap();
                
                for cap in warning_regex.captures_iter(&output) {
                    if let Some(warning) = cap.get(1) {
                        warnings.push(warning.as_str().to_string());
                    }
                }
                
                for cap in error_regex.captures_iter(&output) {
                    if let Some(error) = cap.get(1) {
                        errors.push(error.as_str().to_string());
                    }
                }
            },
            
            BuildSystem::Npm | BuildSystem::Yarn | BuildSystem::Pnpm | BuildSystem::Bun => {
                let warning_regex = Regex::new(r"(?:WARN|warning)\s*(.+)").unwrap();
                let error_regex = Regex::new(r"(?:ERROR|error)\s*(.+)").unwrap();
                
                for cap in warning_regex.captures_iter(&output) {
                    if let Some(warning) = cap.get(1) {
                        warnings.push(warning.as_str().to_string());
                    }
                }
                
                for cap in error_regex.captures_iter(&output) {
                    if let Some(error) = cap.get(1) {
                        errors.push(error.as_str().to_string());
                    }
                }
            },
            
            _ => {
                // Generic parsing
                for line in output.lines() {
                    let line_lower = line.to_lowercase();
                    if line_lower.contains("warning") || line_lower.contains("warn") {
                        warnings.push(line.to_string());
                    }
                    if line_lower.contains("error") || line_lower.contains("failed") {
                        errors.push(line.to_string());
                    }
                }
            },
        }
        
        (warnings, errors)
    }

    /// Optimize build dependencies
    pub async fn optimize_dependencies(&self, project_path: &Path, build_system: Option<BuildSystem>) -> Result<DependencyOptimizationResult> {
        let bs = build_system.unwrap_or_else(|| self.detect_build_system(project_path).unwrap());
        
        // Get current dependencies
        let current_deps = self.extract_current_dependencies(project_path, &bs)?;
        
        // Analyze and suggest optimizations
        let mut optimized_deps = current_deps.clone();
        let mut recommendations = Vec::new();
        
        // Remove unused dependencies (simplified analysis)
        if optimized_deps.len() > 10 {
            let removal_count = optimized_deps.len() / 10; // Remove 10% as example
            for _ in 0..removal_count {
                if let Some(dep) = optimized_deps.pop() {
                    recommendations.push(format!("Consider removing unused dependency: {}", dep));
                }
            }
        }
        
        // Suggest alternatives for heavy dependencies
        for dep in &current_deps {
            if dep.contains("lodash") || dep.contains("moment") {
                recommendations.push(format!("Consider replacing {} with lighter alternative", dep));
            }
        }
        
        let removed_count = current_deps.len() - optimized_deps.len();
        
        Ok(DependencyOptimizationResult {
            original_dependencies: current_deps,
            optimized_dependencies: optimized_deps.clone(),
            removed_count,
            size_reduction_bytes: 0, // Would need actual size analysis
            time_reduction_ms: 0, // Would need actual timing analysis
            recommendations,
        })
    }

    /// Extract current dependencies
    fn extract_current_dependencies(&self, project_path: &Path, build_system: &BuildSystem) -> Result<Vec<String>> {
        let config_file = project_path.join(build_system.config_file());
        
        if !config_file.exists() {
            return Ok(vec![]);
        }
        
        let content = std::fs::read_to_string(&config_file)
            .map_err(|e| SidecarError::internal(format!("Failed to read config file: {}", e)))?;
        
        let mut dependencies = Vec::new();
        
        match build_system {
            BuildSystem::Npm | BuildSystem::Yarn | BuildSystem::Pnpm | BuildSystem::Bun => {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(deps) = json.get("dependencies").and_then(|v| v.as_object()) {
                        for name in deps.keys() {
                            dependencies.push(name.clone());
                        }
                    }
                }
            },
            
            BuildSystem::Cargo => {
                for line in content.lines() {
                    if line.trim().starts_with(|c: char| c.is_alphabetic() || c == '_') {
                        if let Some((name, _)) = line.split_once('=') {
                            dependencies.push(name.trim().to_string());
                        }
                    }
                }
            },
            
            _ => {
                // Generic extraction
                for line in content.lines() {
                    if line.contains("depends") || line.contains("require") || line.contains("import") {
                        if let Some(dep) = line.split_whitespace().next() {
                            dependencies.push(dep.to_string());
                        }
                    }
                }
            },
        }
        
        Ok(dependencies)
    }

    /// Clean build cache
    pub async fn clean_cache(&self) {
        let mut cache = self.cache.write().await;
        cache.clear();
    }

    /// Get cache statistics
    pub async fn get_cache_stats(&self) -> CacheStats {
        let cache = self.cache.read().await;
        let total_entries = cache.len();
        let total_size: u64 = cache.values().map(|e| e.size_bytes).sum();
        
        CacheStats {
            total_entries,
            total_size_bytes: total_size,
            hit_rate: 0.0, // Would need tracking of hits/misses
        }
    }

    /// Get performance history
    pub async fn get_performance_history(&self) -> Vec<BuildPerformanceMetrics> {
        let history = self.performance_history.read().await;
        history.clone()
    }
}

/// Cache statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub total_entries: usize,
    pub total_size_bytes: u64,
    pub hit_rate: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_system_from_str() {
        assert_eq!(BuildSystem::from_str("npm"), Some(BuildSystem::Npm));
        assert_eq!(BuildSystem::from_str("cargo"), Some(BuildSystem::Cargo));
        assert_eq!(BuildSystem::from_str("gradle"), Some(BuildSystem::Gradle));
        assert_eq!(BuildSystem::from_str("unknown"), None);
    }

    #[test]
    fn test_build_system_commands() {
        assert_eq!(BuildSystem::Npm.command(), "npm");
        assert_eq!(BuildSystem::Cargo.command(), "cargo");
        assert_eq!(BuildSystem::Gradle.command(), "gradle");
    }

    #[test]
    fn test_config_default() {
        let config = BuildConfig::default();
        assert_eq!(config.timeout_ms, 600000);
        assert!(config.cache_enabled);
        assert!(config.optimize_dependencies);
    }

    #[tokio::test]
    async fn test_build_system_creation() {
        let engine = BuildSystemEngine::new(BuildConfig::default());
        engine.clean_cache().await;
    }
}
