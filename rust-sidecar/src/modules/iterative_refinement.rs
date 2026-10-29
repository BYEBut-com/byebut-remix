//! Iterative Refinement Module
//! Provides test execution, failure analysis, fix generation, and re-test loops.

use crate::llm_integration::{AdvancedLLMClient, ChatMessage, GenerationParams, MessageRole};
use crate::modules::command_executor::CommandExecutor;
use actix_web::http::StatusCode;
use actix_web::{post, web, HttpResponse, Responder, ResponseError};
use once_cell::sync::OnceCell;
use serde::{Deserialize, Serialize};
use std::fmt;
use std::sync::Arc;
use tracing::{debug, info};

use serde_json::Result as JsonResult;
use std::sync::atomic::{AtomicUsize, Ordering};
static LLM_FAILURE_COUNT: AtomicUsize = AtomicUsize::new(0);

pub fn llm_failure_count() -> usize {
    LLM_FAILURE_COUNT.load(Ordering::Relaxed)
}
#[derive(Debug, Serialize, Deserialize)]
pub struct RefineRequest {
    pub code: String,
    pub test_command: String,
    pub language: String,
    #[serde(default)]
    pub max_iterations: Option<u32>,
    #[serde(default)]
    pub working_dir: Option<String>,
}

/// Enum de errores del módulo de refinamiento.
#[derive(Debug)]
pub enum RefineError {
    InvalidRequest(String),
    TestRun(String),
    LLMGeneration(String),
    Convergence(String),
    Rollback(String),
    Internal(String),
}

impl fmt::Display for RefineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RefineError::InvalidRequest(msg) => write!(f, "Invalid request: {}", msg),
            RefineError::TestRun(msg) => write!(f, "Test run error: {}", msg),
            RefineError::LLMGeneration(msg) => write!(f, "LLM generation error: {}", msg),
            RefineError::Convergence(msg) => write!(f, "Convergence check error: {}", msg),
            RefineError::Rollback(msg) => write!(f, "Rollback error: {}", msg),
            RefineError::Internal(msg) => write!(f, "Internal error: {}", msg),
        }
    }
}

impl ResponseError for RefineError {
    fn status_code(&self) -> StatusCode {
        match self {
            RefineError::InvalidRequest(_) => StatusCode::BAD_REQUEST,
            RefineError::TestRun(_) => StatusCode::INTERNAL_SERVER_ERROR,
            RefineError::LLMGeneration(_) => StatusCode::BAD_GATEWAY,
            RefineError::Convergence(_) => StatusCode::INTERNAL_SERVER_ERROR,
            RefineError::Rollback(_) => StatusCode::INTERNAL_SERVER_ERROR,
            RefineError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn error_response(&self) -> HttpResponse {
        let body = serde_json::json!({
            "error": self.to_string(),
            "code": format!("{:?}", self),
        });
        HttpResponse::build(self.status_code()).json(body)
    }
}

/// Valida los campos de RefineRequest.
fn validate_refine_request(req: &RefineRequest) -> Result<(), RefineError> {
    if req.code.trim().is_empty() {
        return Err(RefineError::InvalidRequest("code cannot be empty".into()));
    }
    if req.test_command.trim().is_empty() {
        return Err(RefineError::InvalidRequest(
            "test_command cannot be empty".into(),
        ));
    }
    if req.language.trim().is_empty() {
        return Err(RefineError::InvalidRequest(
            "language cannot be empty".into(),
        ));
    }
    let allowed = ["rust", "python", "javascript", "typescript", "go", "java"];
    if !allowed.contains(&req.language.as_str()) {
        return Err(RefineError::InvalidRequest(format!(
            "unsupported language '{}', allowed: {:?}",
            req.language, allowed
        )));
    }
    let max_iter = req.max_iterations.unwrap_or(5);
    if max_iter == 0 || max_iter > 20 {
        return Err(RefineError::InvalidRequest(
            "max_iterations must be between 1 and 20".into(),
        ));
    }
    Ok(())
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RefineResult {
    pub success: bool,
    pub iterations: u32,
    pub final_code: String,
    pub test_results: Vec<TestResult>,
    pub fixes_applied: Vec<String>,
    pub converged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestResult {
    pub iteration: u32,
    pub passed: bool,
    pub exit_code: i32,
    pub output: String,
    pub error: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ConvergenceRequest {
    pub results: Vec<TestResult>,
    pub threshold: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ConvergenceResult {
    pub converged: bool,
    pub confidence: f64,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RollbackRequest {
    pub repo_path: String,
    pub commit_hash: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RollbackResult {
    pub success: bool,
    pub commit_hash: String,
}

#[derive(Debug)]
pub struct FixResult {
    pub original_code: String,
    pub fixed_code: String,
    pub explanation: String,
    pub confidence: f64,
}

/// Iterative refinement with test-fix-retest loop
pub struct IterativeRefinement {
    llm_client: Arc<AdvancedLLMClient>,
    command_executor: CommandExecutor,
}

impl IterativeRefinement {
    pub fn new(llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self {
            llm_client,
            command_executor: CommandExecutor::new(),
        }
    }

    /// Run iterative refinement loop
    pub async fn refine(
        &self,
        code: &str,
        test_command: &str,
        language: &str,
        max_iterations: u32,
        working_dir: Option<&str>,
    ) -> Result<RefineResult, RefineError> {
        info!("Starting iterative refinement for {} code", language);
        debug!("Initial code size: {} bytes", code.len());

        let mut current_code = code.to_string();
        let mut test_results = Vec::new();
        let mut fixes_applied = Vec::new();
        let mut converged = false;

        for iteration in 0..max_iterations {
            info!("Iteration {}", iteration + 1);

            let test_result = self
                .run_test(&current_code, test_command, working_dir, iteration + 1)
                .await?;
            debug!(
                "Iteration {} completed, test passed: {}",
                iteration + 1,
                test_result.passed
            );
            test_results.push(test_result.clone());

            // Check if test passed
            if test_result.passed {
                info!("Test passed on iteration {}", iteration + 1);
                converged = true;
                break;
            }

            // Analyze failure and generate fix
            let fix = self
                .generate_fix(&current_code, &test_result.error, language)
                .await?;
            fixes_applied.push(fix.explanation.clone());
            current_code = fix.fixed_code;

            // Check convergence
            if iteration > 0 {
                let conv_result = self.check_convergence(&test_results, None).await?;
                if conv_result.converged {
                    info!("Convergence detected at iteration {}", iteration + 1);
                    converged = true;
                    break;
                }
            }
        }

        Ok(RefineResult {
            success: converged,
            iterations: test_results.len() as u32,
            final_code: current_code,
            test_results,
            fixes_applied,
            converged,
        })
    }

    /// Ejecuta el comando de pruebas con validaciones y timeout.
    async fn run_test(
        &self,
        _code: &str,
        test_command: &str,
        working_dir: Option<&str>,
        iteration: u32,
    ) -> Result<TestResult, RefineError> {
        info!("Running test for iteration {}", iteration);

        // Split command into program and args
        let parts: Vec<&str> = test_command.split_whitespace().collect();
        if parts.is_empty() {
            return Err(RefineError::TestRun("Test command is empty".into()));
        }
        let command = parts[0];
        // Convert args to Vec<String>
        let args: Vec<String> = parts[1..].iter().map(|s| s.to_string()).collect();

        // Ejecutar usando CommandExecutor con timeout (30s por defecto)
        let exec_result = self
            .command_executor
            .execute(command, &args, Some(30_000), working_dir.map(|d| d as &str))
            .await
            .map_err(|e| RefineError::TestRun(format!("Failed to run test command: {}", e)))?;

        let passed = exec_result.exit_code == 0;
        Ok(TestResult {
            iteration,
            passed,
            exit_code: exec_result.exit_code,
            output: exec_result.stdout,
            error: exec_result.stderr,
        })
    }

    /// Genera una corrección a partir del error de prueba usando el LLM.
    async fn generate_fix(
        &self,
        code: &str,
        error_message: &str,
        language: &str,
    ) -> Result<FixResult, RefineError> {
        info!("Generating fix for {} error", language);

        let system_prompt = format!(
            "You are an expert {} programmer. Fix the code based on the test failure. \
            Respond with JSON containing 'fixed_code', 'explanation', and 'confidence' fields.",
            language
        );

        let user_prompt = format!(
            "Code:\n{}\n\nTest Error:\n{}\n\nFix this code to pass the test.",
            code, error_message
        );

        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: system_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = GenerationParams {
            temperature: 0.2,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self
            .llm_client
            .generate(messages, params, None)
            .await
            .map_err(|e| {
                LLM_FAILURE_COUNT.fetch_add(1, Ordering::Relaxed);
                RefineError::LLMGeneration(format!("LLM generation failed: {}", e))
            })?;

        // El LLM responde con JSON. Intentamos deserializarlo.
        #[derive(Debug, Serialize, Deserialize)]
        struct FixResponse {
            fixed_code: String,
            explanation: String,
            confidence: f64,
        }
        let fix_res: JsonResult<FixResponse> = serde_json::from_str(&result.content);
        let fix = match fix_res {
            Ok(r) => r,
            Err(e) => {
                LLM_FAILURE_COUNT.fetch_add(1, Ordering::Relaxed);
                return Err(RefineError::LLMGeneration(format!(
                    "Failed to parse LLM response: {}. Raw: {}",
                    e, result.content
                )));
            }
        };
        Ok(FixResult {
            original_code: code.to_string(),
            fixed_code: fix.fixed_code,
            explanation: fix.explanation,
            confidence: fix.confidence,
        })
    }

    /// Verifica si los resultados están convergiendo.
    pub async fn check_convergence(
        &self,
        results: &[TestResult],
        threshold: Option<f64>,
    ) -> Result<ConvergenceResult, RefineError> {
        info!("Checking convergence");

        if results.len() < 2 {
            return Ok(ConvergenceResult {
                converged: false,
                confidence: 0.0,
                reason: "Not enough iterations to determine convergence".to_string(),
            });
        }

        let threshold_val = threshold.unwrap_or(0.9);
        if !(0.0..=1.0).contains(&threshold_val) {
            return Err(RefineError::Convergence(
                "threshold must be between 0.0 and 1.0".into(),
            ));
        }
        // Simple convergence check: si el último test pasó
        let last_result = results.last().unwrap();
        let converged = last_result.passed;
        let confidence = if converged { 1.0 } else { 0.5 };
        let reason = if converged {
            "Test passed".to_string()
        } else {
            "Test still failing".to_string()
        };

        Ok(ConvergenceResult {
            converged,
            confidence,
            reason,
        })
    }

    /// Rollback to previous commit (placeholder)
    pub async fn rollback(
        &self,
        repo_path: &str,
        commit_hash: &str,
    ) -> Result<RollbackResult, RefineError> {
        info!(
            "Rolling back to commit: {} in repo {}",
            commit_hash, repo_path
        );

        // Use git command to checkout the specific commit
        // Use git command to checkout the specific commit
        // Verificar que git esté disponible
        let which_res = self
            .command_executor
            .execute("where", &["git".to_string()], None, None)
            .await;
        if which_res.is_err() {
            return Err(RefineError::Rollback(
                "'git' command not found in PATH".into(),
            ));
        }
        // Verificar que el directorio exista
        if !std::path::Path::new(repo_path).is_dir() {
            return Err(RefineError::Rollback(format!(
                "repo_path '{}' no es un directorio válido",
                repo_path
            )));
        }

        let args: Vec<String> = vec!["checkout".to_string(), commit_hash.to_string()];
        let exec_result = self
            .command_executor
            .execute("git", &args, None, Some(repo_path))
            .await
            .map_err(|e| RefineError::Rollback(format!("Git rollback failed: {}", e)))?;

        if exec_result.exit_code != 0 {
            return Err(RefineError::Rollback(format!(
                "Git rollback failed with exit code {}: {}",
                exec_result.exit_code, exec_result.stderr
            )));
        }

        Ok(RollbackResult {
            success: true,
            commit_hash: commit_hash.to_string(),
        })
    }
}

// Global LLM client (initialized once)
static LLM_CLIENT: OnceCell<Arc<AdvancedLLMClient>> = OnceCell::new();

pub fn set_llm_client(client: Arc<AdvancedLLMClient>) {
    let _ = LLM_CLIENT.set(client);
}

fn get_llm_client() -> Result<Arc<AdvancedLLMClient>, RefineError> {
    LLM_CLIENT
        .get()
        .cloned()
        .ok_or_else(|| RefineError::Internal("LLM client not initialized".to_string()))
}

#[post("/refine")]
async fn refine(req: web::Json<RefineRequest>) -> Result<impl Responder, RefineError> {
    // Validar request
    validate_refine_request(&req)?;

    let llm_client = get_llm_client()?;
    let refinement = IterativeRefinement::new(llm_client);
    let max_iterations = req.max_iterations.unwrap_or(5);
    let working_dir = req.working_dir.as_deref();

    let result = refinement
        .refine(
            &req.code,
            &req.test_command,
            &req.language,
            max_iterations,
            working_dir,
        )
        .await?;

    Ok(HttpResponse::Ok().json(result))
}

#[post("/convergence")]
async fn convergence(req: web::Json<ConvergenceRequest>) -> Result<impl Responder, RefineError> {
    let llm_client = get_llm_client()?;
    let refinement = IterativeRefinement::new(llm_client);
    let threshold = req.threshold;

    let result = refinement.check_convergence(&req.results, threshold).await;

    match result {
        Ok(res) => Ok(HttpResponse::Ok().json(res)),
        Err(e) => {
            info!("Convergence check failed: {}", e);
            Err(e)
        }
    }
}

#[post("/rollback")]
async fn rollback(req: web::Json<RollbackRequest>) -> Result<impl Responder, RefineError> {
    let llm_client = get_llm_client()?;
    let refinement = IterativeRefinement::new(llm_client);

    let result = refinement
        .rollback(&req.repo_path, &req.commit_hash)
        .await?;

    Ok(HttpResponse::Ok().json(result))
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(refine)
        .service(convergence)
        .service(rollback)
        .service(metrics);
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{body::to_bytes, http::StatusCode, test as actix_test, App};

    fn request() -> RefineRequest {
        RefineRequest {
            code: "fn main() {}".into(),
            test_command: "cargo --version".into(),
            language: "rust".into(),
            max_iterations: Some(2),
            working_dir: None,
        }
    }

    fn refinement() -> IterativeRefinement {
        IterativeRefinement::new(Arc::new(AdvancedLLMClient::new(Default::default())))
    }

    #[test]
    fn validate_refine_request_accepts_valid_request() {
        assert!(validate_refine_request(&request()).is_ok());
    }

    #[test]
    fn validate_refine_request_rejects_empty_fields() {
        let mut req = request();
        req.code.clear();
        assert!(matches!(
            validate_refine_request(&req),
            Err(RefineError::InvalidRequest(_))
        ));

        let mut req = request();
        req.test_command.clear();
        assert!(matches!(
            validate_refine_request(&req),
            Err(RefineError::InvalidRequest(_))
        ));

        let mut req = request();
        req.language.clear();
        assert!(matches!(
            validate_refine_request(&req),
            Err(RefineError::InvalidRequest(_))
        ));
    }

    #[test]
    fn validate_refine_request_rejects_unsupported_language_and_iteration_limits() {
        let mut req = request();
        req.language = "kotlin".into();
        assert!(matches!(
            validate_refine_request(&req),
            Err(RefineError::InvalidRequest(_))
        ));

        for max_iterations in [Some(0), Some(21)] {
            let mut req = request();
            req.max_iterations = max_iterations;
            assert!(matches!(
                validate_refine_request(&req),
                Err(RefineError::InvalidRequest(_))
            ));
        }
    }

    #[actix_web::test]
    async fn run_test_returns_passed_for_zero_exit_code() {
        let result = refinement()
            .run_test("", "cargo --version", None, 1)
            .await
            .expect("cargo --version should execute");

        assert!(result.passed);
        assert_eq!(result.exit_code, 0);
    }

    #[actix_web::test]
    async fn run_test_returns_failed_for_nonzero_exit_code() {
        let result = refinement()
            .run_test(
                "",
                "cargo metadata --manifest-path missing-Cargo.toml",
                None,
                1,
            )
            .await
            .expect("a non-zero command is still a test result");

        assert!(!result.passed);
        assert_ne!(result.exit_code, 0);
    }

    #[actix_web::test]
    async fn run_test_returns_test_run_for_unknown_command() {
        let result = refinement()
            .run_test("", "command-that-does-not-exist", None, 1)
            .await;

        assert!(matches!(result, Err(RefineError::TestRun(_))));
    }

    #[actix_web::test]
    async fn refine_stops_when_test_passes() {
        let req = request();
        let result = refinement()
            .refine(
                &req.code,
                &req.test_command,
                &req.language,
                req.max_iterations.unwrap(),
                req.working_dir.as_deref(),
            )
            .await
            .expect("passing test should converge");

        assert!(result.success);
        assert!(result.converged);
        assert_eq!(result.iterations, 1);
    }

    #[actix_web::test]
    async fn metrics_endpoint_returns_llm_failure_count() {
        let app = actix_test::init_service(App::new().configure(config)).await;
        let response = actix_test::call_service(
            &app,
            actix_test::TestRequest::get().uri("/metrics").to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = to_bytes(response.into_body()).await.expect("metrics body");
        let payload: serde_json::Value = serde_json::from_slice(&body).expect("metrics JSON");
        assert!(payload["LLM_FAILURE_COUNT"].is_number());
    }
}

#[derive(Debug, Serialize)]
struct MetricsResponse {
    #[serde(rename = "LLM_FAILURE_COUNT")]
    llm_failure_count: usize,
}

#[actix_web::get("/metrics")]
async fn metrics() -> impl Responder {
    HttpResponse::Ok().json(MetricsResponse {
        llm_failure_count: llm_failure_count(),
    })
}
