//! Test Executor - Sistema de Tests Reales
//!
//! CAPA 3 - EL EVALUADOR: Ejecuta tests reales del proyecto
//! Soporta múltiples frameworks: pytest (Python), cargo test (Rust), jest (JS/TS)
//! Reporta resultados detallados y se integra con el evaluador post-ejecución

use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

use std::time::Instant;

/// Framework de testing soportado
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TestFramework {
    Pytest,    // Python
    CargoTest, // Rust
    Jest,      // JavaScript/TypeScript
    Mocha,     // JavaScript
    GoTest,    // Go
    Custom,    // Custom command
}

/// Resultado de un test individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestResult {
    pub test_name: String,
    pub test_file: String,
    pub status: TestStatus,
    pub duration_ms: u64,
    pub error_message: Option<String>,
    pub output: String,
}

/// Estado del test
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TestStatus {
    Passed,
    Failed,
    Skipped,
    Error,
}

/// Configuración de ejecución de tests
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestExecutionConfig {
    pub framework: TestFramework,
    pub test_path: Option<String>, // Path específico o None para todos
    pub verbose: bool,
    pub timeout_seconds: u64,
    pub env_vars: HashMap<String, String>,
}

impl Default for TestExecutionConfig {
    fn default() -> Self {
        Self {
            framework: TestFramework::CargoTest,
            test_path: None,
            verbose: false,
            timeout_seconds: 300, // 5 minutos default
            env_vars: HashMap::new(),
        }
    }
}

/// Reporte completo de ejecución de tests
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestExecutionReport {
    pub execution_id: String,
    pub framework: TestFramework,
    pub total_tests: usize,
    pub passed: usize,
    pub failed: usize,
    pub skipped: usize,
    pub errors: usize,
    pub duration_ms: u64,
    pub test_results: Vec<TestResult>,
    pub success_rate: f64,
    pub executed_at: String,
}

/// Test Executor - Ejecuta tests reales del proyecto
pub struct TestExecutor {
    workspace_root: PathBuf,
}

impl Default for TestExecutor {
    fn default() -> Self {
        Self::new()
    }
}

impl TestExecutor {
    pub fn new() -> Self {
        let workspace_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("Could not find parent dir")
            .to_path_buf();

        Self { workspace_root }
    }

    /// Ejecutar tests según la configuración
    pub fn execute_tests(&self, config: &TestExecutionConfig) -> Result<TestExecutionReport> {
        let execution_id = format!("test-exec-{}", uuid::Uuid::new_v4());
        let start_time = Instant::now();

        let test_results = match config.framework {
            TestFramework::Pytest => self.execute_pytest(config)?,
            TestFramework::CargoTest => self.execute_cargo_test(config)?,
            TestFramework::Jest => self.execute_jest(config)?,
            TestFramework::Mocha => self.execute_mocha(config)?,
            TestFramework::GoTest => self.execute_go_test(config)?,
            TestFramework::Custom => self.execute_custom(config)?,
        };

        let duration_ms = start_time.elapsed().as_millis() as u64;
        let (passed, failed, skipped, errors) = self.count_test_results(&test_results);
        let total_tests = test_results.len();
        let success_rate = if total_tests > 0 {
            passed as f64 / total_tests as f64
        } else {
            0.0
        };

        Ok(TestExecutionReport {
            execution_id,
            framework: config.framework.clone(),
            total_tests,
            passed,
            failed,
            skipped,
            errors,
            duration_ms,
            test_results,
            success_rate,
            executed_at: chrono::Utc::now().to_rfc3339(),
        })
    }

    /// Ejecutar tests de Python con pytest
    fn execute_pytest(&self, config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        let device_agent_path = self.workspace_root.join("device-agent");

        let mut cmd = crate::hidden_command::hidden_command("python");
        cmd.arg("-m").arg("pytest").current_dir(&device_agent_path);

        if let Some(ref test_path) = config.test_path {
            cmd.arg(test_path);
        } else {
            cmd.arg("tests/");
        }

        if config.verbose {
            cmd.arg("-v");
        }

        cmd.arg("--tb=short");
        cmd.arg("--json"); // Output en JSON para parsing

        // Set environment variables
        for (key, value) in &config.env_vars {
            cmd.env(key, value);
        }

        let output = cmd.output()?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        // Parse pytest output (simplificado - en producción usar pytest-json)
        let test_results = self.parse_pytest_output(&stdout, &stderr);

        Ok(test_results)
    }

    /// Ejecutar tests de Rust con cargo test
    fn execute_cargo_test(&self, config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        let rust_sidecar_path = self.workspace_root.join("rust-sidecar");

        #[cfg(windows)]
        let mut cmd = {
            let user_profile = std::env::var_os("USERPROFILE")
                .ok_or_else(|| SidecarError::internal("USERPROFILE is required on Windows"))?;
            let wrapper = PathBuf::from(user_profile)
                .join(".cargo")
                .join("bin")
                .join("cargo-serial.ps1");
            let mut command = crate::hidden_command::hidden_command("powershell.exe");
            command
                .args(["-NoProfile", "-File"])
                .arg(wrapper)
                .arg("-CargoArguments")
                .arg("test");
            command
        };

        #[cfg(not(windows))]
        let mut cmd = {
            let mut command = crate::hidden_command::hidden_command("cargo");
            command.arg("test");
            command
        };

        cmd.current_dir(&rust_sidecar_path);

        if let Some(ref test_path) = config.test_path {
            cmd.arg(test_path);
        }

        if config.verbose {
            cmd.arg("--");
            cmd.arg("--nocapture");
        }

        // Set environment variables
        for (key, value) in &config.env_vars {
            cmd.env(key, value);
        }

        let output = cmd.output()?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        // Parse cargo test output
        let test_results = self.parse_cargo_test_output(&stdout, &stderr);

        Ok(test_results)
    }

    /// Ejecutar tests de JavaScript/TypeScript con jest
    fn execute_jest(&self, config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        let project_path = match config.test_path.as_ref() {
            Some(path) if path.contains("landing-next") => self.workspace_root.join("landing-next"),
            Some(path) if path.contains("server") => self.workspace_root.join("server"),
            _ => self.workspace_root.join("landing-next"),
        };

        let mut cmd = crate::hidden_command::hidden_command("npm");
        cmd.arg("test").current_dir(&project_path);

        if let Some(ref test_path) = config.test_path {
            cmd.arg("--");
            cmd.arg(test_path);
        }

        if config.verbose {
            cmd.arg("--verbose");
        }

        // Set environment variables
        for (key, value) in &config.env_vars {
            cmd.env(key, value);
        }

        let output = cmd.output()?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        // Parse jest output
        let test_results = self.parse_jest_output(&stdout, &stderr);

        Ok(test_results)
    }

    /// Ejecutar tests con mocha
    fn execute_mocha(&self, config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        let project_path = self.workspace_root.join("server");

        let mut cmd = crate::hidden_command::hidden_command("npm");
        cmd.arg("test").current_dir(&project_path);

        if let Some(ref test_path) = config.test_path {
            cmd.arg("--");
            cmd.arg(test_path);
        }

        if config.verbose {
            cmd.arg("--reporter").arg("spec");
        }

        // Set environment variables
        for (key, value) in &config.env_vars {
            cmd.env(key, value);
        }

        let output = cmd.output()?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        // Parse mocha output
        let test_results = self.parse_mocha_output(&stdout, &stderr);

        Ok(test_results)
    }

    /// Ejecutar tests de Go
    fn execute_go_test(&self, _config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        // Go backend es opcional según AGENTS.md
        Err(SidecarError::internal(
            "Go backend is optional and not currently implemented",
        ))
    }

    /// Ejecutar comando custom
    fn execute_custom(&self, _config: &TestExecutionConfig) -> Result<Vec<TestResult>> {
        Err(SidecarError::internal(
            "Custom test commands not yet implemented",
        ))
    }

    /// Parse pytest output
    fn parse_pytest_output(&self, stdout: &str, stderr: &str) -> Vec<TestResult> {
        let mut results = Vec::new();

        // Parsing simplificado de pytest output
        // En producción: usar pytest-json para output estructurado
        for line in stdout.lines() {
            if line.contains("PASSED") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "device-agent/tests/".to_string(),
                    status: TestStatus::Passed,
                    duration_ms: 0,
                    error_message: None,
                    output: line.to_string(),
                });
            } else if line.contains("FAILED") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "device-agent/tests/".to_string(),
                    status: TestStatus::Failed,
                    duration_ms: 0,
                    error_message: Some("Test failed".to_string()),
                    output: line.to_string(),
                });
            } else if line.contains("SKIPPED") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "device-agent/tests/".to_string(),
                    status: TestStatus::Skipped,
                    duration_ms: 0,
                    error_message: None,
                    output: line.to_string(),
                });
            }
        }

        // Agregar errores de stderr
        if !stderr.is_empty() {
            results.push(TestResult {
                test_name: "pytest_errors".to_string(),
                test_file: "device-agent/".to_string(),
                status: TestStatus::Error,
                duration_ms: 0,
                error_message: Some(stderr.to_string()),
                output: stderr.to_string(),
            });
        }

        results
    }

    /// Parse cargo test output
    fn parse_cargo_test_output(&self, stdout: &str, stderr: &str) -> Vec<TestResult> {
        let mut results = Vec::new();

        // Parsing de cargo test output
        let mut current_test = String::new();
        let mut test_passed = false;

        for line in stdout.lines() {
            if line.starts_with("test ") {
                // Finalizar test anterior si existe
                if !current_test.is_empty() {
                    results.push(TestResult {
                        test_name: current_test.clone(),
                        test_file: "rust-sidecar/".to_string(),
                        status: if test_passed {
                            TestStatus::Passed
                        } else {
                            TestStatus::Failed
                        },
                        duration_ms: 0,
                        error_message: if !test_passed {
                            Some("Test failed".to_string())
                        } else {
                            None
                        },
                        output: line.to_string(),
                    });
                }

                // Iniciar nuevo test
                current_test = line
                    .trim_start_matches("test ")
                    .trim_end_matches(" ...")
                    .to_string();
                test_passed = false;
            } else if line.contains("ok") && current_test.contains(line) {
                test_passed = true;
            }
        }

        // Agregar último test
        if !current_test.is_empty() {
            results.push(TestResult {
                test_name: current_test,
                test_file: "rust-sidecar/".to_string(),
                status: if test_passed {
                    TestStatus::Passed
                } else {
                    TestStatus::Failed
                },
                duration_ms: 0,
                error_message: if !test_passed {
                    Some("Test failed".to_string())
                } else {
                    None
                },
                output: String::new(),
            });
        }

        // Agregar errores de stderr
        if !stderr.is_empty() && stderr.contains("error") {
            results.push(TestResult {
                test_name: "cargo_test_errors".to_string(),
                test_file: "rust-sidecar/".to_string(),
                status: TestStatus::Error,
                duration_ms: 0,
                error_message: Some(stderr.to_string()),
                output: stderr.to_string(),
            });
        }

        results
    }

    /// Parse jest output
    fn parse_jest_output(&self, stdout: &str, _stderr: &str) -> Vec<TestResult> {
        let mut results = Vec::new();

        // Parsing simplificado de jest output
        for line in stdout.lines() {
            if line.contains("✓") || line.contains("PASS") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "landing-next/".to_string(),
                    status: TestStatus::Passed,
                    duration_ms: 0,
                    error_message: None,
                    output: line.to_string(),
                });
            } else if line.contains("✗") || line.contains("FAIL") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "landing-next/".to_string(),
                    status: TestStatus::Failed,
                    duration_ms: 0,
                    error_message: Some("Test failed".to_string()),
                    output: line.to_string(),
                });
            }
        }

        results
    }

    /// Parse mocha output
    fn parse_mocha_output(&self, stdout: &str, _stderr: &str) -> Vec<TestResult> {
        let mut results = Vec::new();

        // Parsing simplificado de mocha output
        for line in stdout.lines() {
            if line.contains("✓") || line.contains("passing") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "server/".to_string(),
                    status: TestStatus::Passed,
                    duration_ms: 0,
                    error_message: None,
                    output: line.to_string(),
                });
            } else if line.contains("✗") || line.contains("failing") {
                results.push(TestResult {
                    test_name: self.extract_test_name(line),
                    test_file: "server/".to_string(),
                    status: TestStatus::Failed,
                    duration_ms: 0,
                    error_message: Some("Test failed".to_string()),
                    output: line.to_string(),
                });
            }
        }

        results
    }

    /// Extraer nombre del test de una línea de output
    fn extract_test_name(&self, line: &str) -> String {
        // Eliminar caracteres especiales y extraer el nombre
        line.chars()
            .filter(|c| c.is_alphanumeric() || c.is_whitespace() || *c == '_' || *c == '-')
            .collect::<String>()
            .trim()
            .to_string()
    }

    /// Contar resultados de tests
    fn count_test_results(&self, results: &[TestResult]) -> (usize, usize, usize, usize) {
        let passed = results
            .iter()
            .filter(|r| r.status == TestStatus::Passed)
            .count();
        let failed = results
            .iter()
            .filter(|r| r.status == TestStatus::Failed)
            .count();
        let skipped = results
            .iter()
            .filter(|r| r.status == TestStatus::Skipped)
            .count();
        let errors = results
            .iter()
            .filter(|r| r.status == TestStatus::Error)
            .count();

        (passed, failed, skipped, errors)
    }

    /// Verificar si los tests pasaron según criterios
    pub fn tests_passed(&self, report: &TestExecutionReport, min_success_rate: f64) -> bool {
        report.success_rate >= min_success_rate && report.errors == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_executor_initialization() {
        let executor = TestExecutor::new();
        assert!(executor
            .workspace_root
            .join("rust-sidecar")
            .join("Cargo.toml")
            .exists());
    }

    #[test]
    fn test_execution_config_default() {
        let config = TestExecutionConfig::default();
        assert_eq!(config.framework, TestFramework::CargoTest);
        assert_eq!(config.timeout_seconds, 300);
        assert!(config.test_path.is_none());
    }

    #[test]
    fn test_extract_test_name() {
        let executor = TestExecutor::new();
        let line = "✓ test_state_gap_detector should detect gaps";
        let name = executor.extract_test_name(line);
        assert!(name.contains("test_state_gap_detector"));
    }

    #[test]
    fn test_count_test_results() {
        let executor = TestExecutor::new();
        let results = vec![
            TestResult {
                test_name: "test1".to_string(),
                test_file: "test.rs".to_string(),
                status: TestStatus::Passed,
                duration_ms: 100,
                error_message: None,
                output: String::new(),
            },
            TestResult {
                test_name: "test2".to_string(),
                test_file: "test.rs".to_string(),
                status: TestStatus::Failed,
                duration_ms: 100,
                error_message: Some("error".to_string()),
                output: String::new(),
            },
        ];

        let (passed, failed, skipped, errors) = executor.count_test_results(&results);
        assert_eq!(passed, 1);
        assert_eq!(failed, 1);
        assert_eq!(skipped, 0);
        assert_eq!(errors, 0);
    }
}
