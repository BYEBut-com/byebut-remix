//! Iterative Refinement Module
//! Provides test execution, failure analysis, fix generation, and re-test loops.

use actix_web::{post, web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::info;
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, MessageRole, GenerationParams};
use crate::modules::command_executor::CommandExecutor;
use once_cell::sync::OnceCell;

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
        Self { llm_client, command_executor: CommandExecutor::new() }
    }

    /// Run iterative refinement loop
    pub async fn refine(
        &self,
        code: &str,
        test_command: &str,
        language: &str,
        max_iterations: u32,
        working_dir: Option<&str>,
    ) -> Result<RefineResult, String> {
        info!("Starting iterative refinement for {} code", language);

        let mut current_code = code.to_string();
        let mut test_results = Vec::new();
        let mut fixes_applied = Vec::new();
        let mut converged = false;

        for iteration in 0..max_iterations {
            info!("Iteration {}", iteration + 1);

            // Run test (placeholder - would integrate with command_executor)
            let test_result = self.run_test(&current_code, test_command, working_dir, iteration + 1).await?;
            test_results.push(test_result.clone());

            // Check if test passed
            if test_result.passed {
                info!("Test passed on iteration {}", iteration + 1);
                converged = true;
                break;
            }

            // Analyze failure and generate fix
            let fix = self.generate_fix(&current_code, &test_result.error, language).await?;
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

    /// Run test (placeholder - would integrate with command_executor)
    async fn run_test(
        &self,
        _code: &str,
        test_command: &str,
        working_dir: Option<&str>,
        iteration: u32,
    ) -> Result<TestResult, String> {
        info!("Running test for iteration {}", iteration);

        // Split command into program and args
        let parts: Vec<&str> = test_command.split_whitespace().collect();
        if parts.is_empty() {
            return Err("Test command is empty".to_string());
        }
        let command = parts[0];
        // Convert args to Vec<String>
        let args: Vec<String> = parts[1..].iter().map(|s| s.to_string()).collect();

        // Execute using CommandExecutor
        let exec_result = self.command_executor
            .execute(
                command,
                &args,
                None, // use default timeout
                working_dir.map(|d| d as &str),
            )
            .await
            .map_err(|e| format!("Failed to run test command: {}", e))?;

        let passed = exec_result.exit_code == 0;
        Ok(TestResult {
            iteration,
            passed,
            exit_code: exec_result.exit_code,
            output: exec_result.stdout,
            error: exec_result.stderr,
        })
    }

    /// Generate fix for failing test
    async fn generate_fix(
        &self,
        code: &str,
        error_message: &str,
        language: &str,
    ) -> Result<FixResult, String> {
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

        let result = self.llm_client.generate(messages, params, None).await
            .map_err(|e| format!("LLM generation failed: {}", e))?;

        let fixed_code = result.content;
        let explanation = "Code fixed based on test failure".to_string();
        let confidence = 0.8;

        Ok(FixResult {
            original_code: code.to_string(),
            fixed_code,
            explanation,
            confidence,
        })
    }

    /// Check if results are converging
    pub async fn check_convergence(
        &self,
        results: &[TestResult],
        threshold: Option<f64>,
    ) -> Result<ConvergenceResult, String> {
        info!("Checking convergence");

        if results.len() < 2 {
            return Ok(ConvergenceResult {
                converged: false,
                confidence: 0.0,
                reason: "Not enough iterations to determine convergence".to_string(),
            });
        }

        let _threshold_val = threshold.unwrap_or(0.9);
        
        // Simple convergence check: if last iteration passed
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
    ) -> Result<RollbackResult, String> {
        info!("Rolling back to commit: {} in repo {}", commit_hash, repo_path);

        // Use git command to checkout the specific commit
        // Use git command to checkout the specific commit
        let args: Vec<String> = vec!["checkout".to_string(), commit_hash.to_string()];
        let exec_result = self.command_executor
            .execute(
                "git",
                &args,
                None,
                Some(repo_path),
            )
            .await
            .map_err(|e| format!("Git rollback failed: {}", e))?;

        if exec_result.exit_code != 0 {
            return Err(format!("Git rollback failed with exit code {}: {}", exec_result.exit_code, exec_result.stderr));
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

fn get_llm_client() -> Result<Arc<AdvancedLLMClient>, String> {
    LLM_CLIENT.get()
        .cloned()
        .ok_or_else(|| "LLM client not initialized".to_string())
}

#[post("/refine")]
async fn refine(req: web::Json<RefineRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            info!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };
    let refinement = IterativeRefinement::new(llm_client);
    let max_iterations = req.max_iterations.unwrap_or(5);
    let working_dir = req.working_dir.as_deref();

    let result = refinement
        .refine(&req.code, &req.test_command, &req.language, max_iterations, working_dir)
        .await;

    match result {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            info!("Refinement failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/convergence")]
async fn convergence(req: web::Json<ConvergenceRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            info!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };
    let refinement = IterativeRefinement::new(llm_client);
    let threshold = req.threshold;

    let result = refinement
        .check_convergence(&req.results, threshold)
        .await;

    match result {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            info!("Convergence check failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/rollback")]
async fn rollback(req: web::Json<RollbackRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            info!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };
    let refinement = IterativeRefinement::new(llm_client);

    let result = refinement
        .rollback(&req.repo_path, &req.commit_hash)
        .await;

    match result {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            info!("Rollback failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(refine)
        .service(convergence)
        .service(rollback);
}
