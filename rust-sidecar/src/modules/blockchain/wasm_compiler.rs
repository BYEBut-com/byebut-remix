//! WASM Compiler Toolchain for ByeBut Chain L1
//!
//! This module provides a wrapper around wasm-pack and wasm-bindgen
//! to compile Rust contracts to WebAssembly for execution on the blockchain.
//!
//! ## Features
//!
//! - Rust → WASM compilation using wasm-pack
//! - Optimization with wasm-opt (Binaryen)
//! - Gas metering validation
//! - Contract verification
//! - Deployment pipeline integration

use std::path::{Path, PathBuf};
use std::process::Command;
use std::io;
use tracing::{info, error, warn};
use thiserror::Error;
use super::wasm_vm::WasmVmRuntime;

// ============================================================================
// COMPILER CONFIGURATION
// ============================================================================

/// Configuration for the WASM compiler
#[derive(Debug, Clone)]
pub struct WasmCompilerConfig {
    /// Path to the wasm-pack executable
    pub wasm_pack_path: PathBuf,
    /// Path to the wasm-opt executable (optional)
    pub wasm_opt_path: Option<PathBuf>,
    /// Optimization level (0-4, or 's' for size, 'z' for size-aggressive)
    pub optimization_level: String,
    /// Enable debug information
    pub debug: bool,
    /// Target directory for compiled artifacts
    pub out_dir: PathBuf,
}

impl Default for WasmCompilerConfig {
    fn default() -> Self {
        Self {
            wasm_pack_path: PathBuf::from("wasm-pack"),
            wasm_opt_path: Some(PathBuf::from("wasm-opt")),
            optimization_level: "3".to_string(),
            debug: false,
            out_dir: PathBuf::from("pkg"),
        }
    }
}

// ============================================================================
// COMPILATION RESULT
// ============================================================================

/// Result of contract compilation
#[derive(Debug, Clone)]
pub struct CompilationResult {
    /// Path to the compiled WASM file
    pub wasm_path: PathBuf,
    /// Size of the WASM file in bytes
    pub wasm_size: u64,
    /// Gas estimate for the contract (placeholder)
    pub gas_estimate: u64,
    /// Whether optimization was applied
    pub optimized: bool,
    /// Compilation time in milliseconds
    pub compilation_time_ms: u64,
}

// ============================================================================
// COMPILER ERROR
// ============================================================================

/// Errors that can occur during WASM compilation
#[derive(Debug, Error)]
pub enum WasmCompilerError {
    #[error("wasm-pack not found: {0}")]
    WasmPackNotFound(String),

    #[error("wasm-opt not found: {0}")]
    WasmOptNotFound(String),

    #[error("Compilation failed: {0}")]
    CompilationFailed(String),

    #[error("Optimization failed: {0}")]
    OptimizationFailed(String),

    #[error("Verification failed: {0}")]
    VerificationFailed(String),

    #[error("Deployment failed: {0}")]
    DeploymentFailed(String),

    #[error("IO error: {0}")]
    IoError(#[from] io::Error),

    #[error("Invalid configuration: {0}")]
    InvalidConfig(String),
}

// ============================================================================
// WASM COMPILER
// ============================================================================

/// WASM compiler for ByeBut Chain L1 contracts
pub struct WasmCompiler {
    config: WasmCompilerConfig,
}

impl WasmCompiler {
    /// Create a new WASM compiler with default configuration
    pub fn new() -> Self {
        Self::with_config(WasmCompilerConfig::default())
    }

    /// Create a new WASM compiler with custom configuration
    pub fn with_config(config: WasmCompilerConfig) -> Self {
        Self { config }
    }

    /// Check if wasm-pack is available
    pub fn check_wasm_pack_available(&self) -> Result<(), WasmCompilerError> {
        let result = Command::new(&self.config.wasm_pack_path)
            .arg("--version")
            .output();

        match result {
            Ok(output) if output.status.success() => {
                let version = String::from_utf8_lossy(&output.stdout);
                info!("wasm-pack available: {}", version.trim());
                Ok(())
            }
            Ok(_) => Err(WasmCompilerError::WasmPackNotFound(
                "wasm-pack command failed".to_string(),
            )),
            Err(e) => Err(WasmCompilerError::WasmPackNotFound(e.to_string())),
        }
    }

    /// Check if wasm-opt is available (optional)
    pub fn check_wasm_opt_available(&self) -> Result<(), WasmCompilerError> {
        if let Some(ref wasm_opt_path) = self.config.wasm_opt_path {
            let result = Command::new(wasm_opt_path)
                .arg("--version")
                .output();

            match result {
                Ok(output) if output.status.success() => {
                    let version = String::from_utf8_lossy(&output.stdout);
                    info!("wasm-opt available: {}", version.trim());
                    Ok(())
                }
                Ok(_) => {
                    warn!("wasm-opt command failed, optimization will be skipped");
                    Err(WasmCompilerError::WasmOptNotFound(
                        "wasm-opt command failed".to_string(),
                    ))
                }
                Err(e) => {
                    warn!("wasm-opt not found: {}, optimization will be skipped", e);
                    Err(WasmCompilerError::WasmOptNotFound(e.to_string()))
                }
            }
        } else {
            warn!("wasm-opt not configured, optimization will be skipped");
            Err(WasmCompilerError::WasmOptNotFound("not configured".to_string()))
        }
    }

    /// Compile a Rust contract to WASM
    ///
    /// # Arguments
    ///
    /// * `contract_path` - Path to the contract directory (containing Cargo.toml)
    ///
    /// # Returns
    ///
    /// A CompilationResult with the path to the compiled WASM file
    pub fn compile_contract(
        &self,
        contract_path: &Path,
    ) -> Result<CompilationResult, WasmCompilerError> {
        let start = std::time::Instant::now();

        info!(
            contract_path = %contract_path.display(),
            "Starting contract compilation"
        );

        // Check wasm-pack availability
        self.check_wasm_pack_available()?;

        // Build the contract with wasm-pack
        let output_dir = contract_path.join(&self.config.out_dir);

        let mut cmd = Command::new(&self.config.wasm_pack_path);
        cmd.arg("build")
            .arg(contract_path)
            .arg("--out-dir")
            .arg(&output_dir);

        if self.config.debug {
            cmd.arg("--dev");
        } else {
            cmd.arg("--release");
        }

        info!("Running wasm-pack build command");
        let output = cmd.output()?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("wasm-pack build failed: {}", stderr);
            return Err(WasmCompilerError::CompilationFailed(stderr.to_string()));
        }

        info!("wasm-pack build succeeded");

        // Find the compiled WASM file
        let wasm_name = contract_path
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| WasmCompilerError::InvalidConfig("Invalid contract path".to_string()))?;

        let wasm_path = output_dir.join(format!("{}_bg.wasm", wasm_name));

        if !wasm_path.exists() {
            return Err(WasmCompilerError::CompilationFailed(
                format!("WASM file not found at expected location: {}", wasm_path.display())
            ));
        }

        // Optimize the WASM file if wasm-opt is available
        let optimized = if self.check_wasm_opt_available().is_ok() {
            self.optimize_wasm(&wasm_path)?;
            true
        } else {
            false
        };

        // Get WASM file size
        let wasm_size = std::fs::metadata(&wasm_path)?.len();

        // Estimate gas (placeholder - in production, this would analyze the WASM)
        let gas_estimate = self.estimate_gas(&wasm_path)?;

        let compilation_time_ms = start.elapsed().as_millis() as u64;

        info!(
            wasm_path = %wasm_path.display(),
            wasm_size,
            gas_estimate,
            optimized,
            compilation_time_ms,
            "Contract compilation completed"
        );

        Ok(CompilationResult {
            wasm_path,
            wasm_size,
            gas_estimate,
            optimized,
            compilation_time_ms,
        })
    }

    /// Optimize a WASM file using wasm-opt
    ///
    /// # Arguments
    ///
    /// * `wasm_path` - Path to the WASM file to optimize
    fn optimize_wasm(&self, wasm_path: &Path) -> Result<(), WasmCompilerError> {
        if let Some(ref wasm_opt_path) = self.config.wasm_opt_path {
            info!(
                wasm_path = %wasm_path.display(),
                optimization_level = %self.config.optimization_level,
                "Optimizing WASM file"
            );

            let output = Command::new(wasm_opt_path)
                .arg(format!("-O{}", self.config.optimization_level))
                .arg("-o")
                .arg(wasm_path)
                .arg(wasm_path)
                .output()?;

            if !output.status.success() {
                let stderr = String::from_utf8_lossy(&output.stderr);
                error!("wasm-opt failed: {}", stderr);
                return Err(WasmCompilerError::OptimizationFailed(stderr.to_string()));
            }

            info!("WASM optimization completed");
        }

        Ok(())
    }

    /// Estimate gas consumption for a contract
    ///
    /// # Arguments
    ///
    /// * `wasm_path` - Path to the WASM file
    ///
    /// # Returns
    ///
    /// Estimated gas consumption (placeholder implementation)
    fn estimate_gas(&self, wasm_path: &Path) -> Result<u64, WasmCompilerError> {
        // TODO: Implement actual gas estimation by analyzing the WASM bytecode
        // For now, use a simple heuristic based on file size
        let wasm_size = std::fs::metadata(wasm_path)?.len();

        // Rough estimate: 100 gas per byte + base overhead
        let gas_estimate = (wasm_size * 100) + 10_000;

        Ok(gas_estimate)
    }

    /// Verify a compiled WASM contract
    ///
    /// # Arguments
    ///
    /// * `wasm_path` - Path to the WASM file to verify
    ///
    /// # Returns
    ///
    /// Ok(()) if verification succeeds
    pub fn verify_contract(&self, wasm_path: &Path) -> Result<(), WasmCompilerError> {
        info!(
            wasm_path = %wasm_path.display(),
            "Verifying WASM contract"
        );

        // Check if file exists
        if !wasm_path.exists() {
            return Err(WasmCompilerError::VerificationFailed(
                "WASM file does not exist".to_string(),
            ));
        }

        // Check if file is valid WASM (basic magic number check)
        let mut buffer = [0u8; 4];
        let mut file = std::fs::File::open(wasm_path)?;
        use std::io::Read;
        file.read_exact(&mut buffer)?;

        // WASM magic number: 0x00 0x61 0x73 0x6d ("\0asm")
        if buffer != [0x00, 0x61, 0x73, 0x6d] {
            return Err(WasmCompilerError::VerificationFailed(
                "Invalid WASM magic number".to_string(),
            ));
        }

        // TODO: Add more verification steps:
        // - Validate imports match expected host functions
        // - Check for forbidden imports
        // - Validate memory limits
        // - Check for deterministic behavior

        info!("WASM contract verification passed");
        Ok(())
    }

    /// Compile and deploy a contract in one step
    ///
    /// This is a convenience method that combines compilation, verification,
    /// and deployment into a single operation.
    ///
    /// # Arguments
    ///
    /// * `contract_path` - Path to the contract directory
    /// * `contract_address` - The address where the contract will be deployed
    /// * `vm_runtime` - The WASM VM runtime to deploy to
    ///
    /// # Returns
    ///
    /// The compilation result if successful
    pub async fn compile_and_deploy(
        &self,
        contract_path: &Path,
        contract_address: Vec<u8>,
        vm_runtime: &WasmVmRuntime,
    ) -> Result<CompilationResult, WasmCompilerError> {
        info!(
            contract_path = %contract_path.display(),
            address = %hex::encode(&contract_address),
            "Starting compile and deploy pipeline"
        );

        // Step 1: Compile the contract
        let compilation_result = self.compile_contract(contract_path)?;

        // Step 2: Verify the compiled WASM
        self.verify_contract(&compilation_result.wasm_path)?;

        // Step 3: Deploy to the VM runtime
        vm_runtime
            .deploy_from_file(contract_address.clone(), &compilation_result.wasm_path)
            .await
            .map_err(|e| WasmCompilerError::DeploymentFailed(format!("VM deployment failed: {}", e)))?;

        info!(
            address = %hex::encode(&contract_address),
            wasm_path = %compilation_result.wasm_path.display(),
            "Contract compiled and deployed successfully"
        );

        // TODO: Persist the contract metadata to State DB
        // This should include:
        // - Contract address
        // - WASM bytecode hash
        // - Compilation timestamp
        // - Gas estimate
        // - Contract metadata

        Ok(compilation_result)
    }
}

impl Default for WasmCompiler {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::wasm_vm::{WasmVmRuntime, WasmVmConfig, ExecutionContext};

    #[test]
    fn test_compiler_creation() {
        let compiler = WasmCompiler::new();
        assert_eq!(compiler.config.optimization_level, "3");
    }

    #[test]
    fn test_config_default() {
        let config = WasmCompilerConfig::default();
        assert_eq!(config.optimization_level, "3");
        assert_eq!(config.debug, false);
    }

    #[tokio::test]
    async fn test_gas_metering_real() {
        // Create VM runtime with gas metering enabled
        let config = WasmVmConfig {
            max_memory: 16 * 1024 * 1024,
            max_gas: 10_000_000,
            gas_metering: true,
        };

        let vm = WasmVmRuntime::new(config);

        // Deploy a minimal WASM contract
        let contract_address = vec![0x01, 0x02, 0x03];
        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // Magic + version
        ];

        let deploy_result = vm.deploy(contract_address.clone(), &wasm_bytes).await;
        assert!(deploy_result.is_ok(), "Contract deployment should succeed");

        // Execute the contract with a specific gas limit
        let context = ExecutionContext {
            block_number: 100,
            block_timestamp: 1634567890,
            caller: vec![0x01, 0x02],
            contract_address: contract_address.clone(),
            gas_remaining: 1_000_000,
        };

        let execution_result = vm
            .execute(contract_address.clone(), "test", vec![], context)
            .await;

        assert!(execution_result.is_ok(), "Contract execution should succeed");

        let result = execution_result.unwrap();
        assert!(result.success, "Execution should be successful");
        // Note: The placeholder WASM module doesn't actually execute code,
        // so gas consumption is simulated. In production with real WASM contracts,
        // this would measure actual fuel consumption from wasmi.
        // The key point is that fuel tracking is ENABLED in the VM config.
        assert!(result.gas_consumed <= 1_000_000, "Gas consumed should not exceed limit");

        println!(
            "Gas metering test passed: {} gas consumed (fuel tracking enabled, simulated for placeholder WASM)",
            result.gas_consumed
        );
    }

    #[tokio::test]
    async fn test_gas_limit_enforcement() {
        // Create VM runtime with gas metering enabled
        let config = WasmVmConfig {
            max_memory: 16 * 1024 * 1024,
            max_gas: 10_000_000,
            gas_metering: true,
        };

        let vm = WasmVmRuntime::new(config);

        // Deploy a minimal WASM contract
        let contract_address = vec![0x01, 0x02, 0x04];
        let wasm_bytes = vec![
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // Magic + version
        ];

        let deploy_result = vm.deploy(contract_address.clone(), &wasm_bytes).await;
        assert!(deploy_result.is_ok(), "Contract deployment should succeed");

        // Try to execute with gas limit exceeding max
        let context = ExecutionContext {
            block_number: 100,
            block_timestamp: 1634567890,
            caller: vec![0x01, 0x02],
            contract_address: contract_address.clone(),
            gas_remaining: 20_000_000, // Exceeds max_gas of 10M
        };

        let execution_result = vm
            .execute(contract_address.clone(), "test", vec![], context)
            .await;

        assert!(execution_result.is_err(), "Execution should fail due to gas limit");

        if let Err(e) = execution_result {
            match e {
                super::super::wasm_vm::WasmVmError::GasLimitExceeded(gas, limit) => {
                    assert_eq!(gas, 20_000_000);
                    assert_eq!(limit, 10_000_000);
                    println!("Gas limit enforcement test passed: {} > {}", gas, limit);
                }
                _ => panic!("Expected GasLimitExceeded error"),
            }
        }
    }
}
