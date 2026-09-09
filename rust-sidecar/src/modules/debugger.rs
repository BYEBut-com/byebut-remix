//! Debugger Module
//! Provides error analysis, stack trace parsing, log correlation, and fix suggestions.

use actix_web::{post, web, HttpResponse, Responder};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, error};
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, MessageRole, GenerationParams};
use crate::modules::command_executor::CommandExecutor;
use once_cell::sync::OnceCell;


#[derive(Debug, Serialize, Deserialize)]
pub struct AnalyzeRequest {
    pub error_message: String,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub context: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AnalyzeResult {
    pub error_type: String,
    pub severity: String,
    pub likely_cause: String,
    pub suggested_fix: String,
    pub related_files: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StackTraceRequest {
    pub stack_trace: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StackTraceResult {
    pub frames: Vec<StackFrame>,
    pub root_cause: String,
    pub summary: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StackFrame {
    pub function: String,
    pub file: String,
    pub line: u32,
    pub module: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FixRequest {
    pub code: String,
    pub error_message: String,
    pub language: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FixResult {
    pub original_code: String,
    pub fixed_code: String,
    pub explanation: String,
    pub confidence: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RegressionRequest {
    pub test_command: String,
    pub repo_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RegressionResult {
    pub tests_passed: u32,
    pub tests_failed: u32,
    pub failed_tests: Vec<String>,
    pub success: bool,
}

/// Debugger with LLM-powered analysis
pub struct Debugger {
    llm_client: Arc<AdvancedLLMClient>,
    command_executor: CommandExecutor,
}

impl Debugger {
    pub fn new(llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self { llm_client, command_executor: CommandExecutor::new() }
    }

    /// Analyze error message
    pub async fn analyze_error(
        &self,
        error_message: &str,
        _language: Option<&str>,
        context: Option<&str>,
    ) -> Result<AnalyzeResult, String> {
        info!("Analyzing error: {}", error_message);

        let error_type = self.detect_error_type(error_message);
        let severity = self.assess_severity(error_message);

        let user_prompt = if let Some(ctx) = context {
            format!("Error:\n{}\n\nContext:\n{}\n\nAnalyze this error and provide a fix.", error_message, ctx)
        } else {
            format!("Error:\n{}\n\nAnalyze this error and provide a fix.", error_message)
        };

        let system_prompt = "You are an expert debugger. Analyze errors and provide fixes. \
        Respond with JSON containing 'likely_cause', 'suggested_fix', and 'related_files' fields.";

        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: system_prompt.to_string(),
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
            temperature: 0.3,
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await
            .map_err(|e| format!("LLM generation failed: {}", e))?;

        // Simplified parsing - in production would parse JSON response
        let likely_cause = "Analysis based on error message".to_string();
        let suggested_fix = result.content;
        let related_files = vec![];

        Ok(AnalyzeResult {
            error_type,
            severity,
            likely_cause,
            suggested_fix,
            related_files,
        })
    }

    /// Detect error type from message
    fn detect_error_type(&self, error_message: &str) -> String {
        let error_lower = error_message.to_lowercase();
        
        if error_lower.contains("null") || error_lower.contains("nil") {
            "NullReferenceError".to_string()
        } else if error_lower.contains("undefined") {
            "ReferenceError".to_string()
        } else if error_lower.contains("syntax") {
            "SyntaxError".to_string()
        } else if error_lower.contains("type") {
            "TypeError".to_string()
        } else if error_lower.contains("network") || error_lower.contains("fetch") {
            "NetworkError".to_string()
        } else if error_lower.contains("timeout") {
            "TimeoutError".to_string()
        } else {
            "GenericError".to_string()
        }
    }

    /// Assess error severity
    fn assess_severity(&self, error_message: &str) -> String {
        let error_lower = error_message.to_lowercase();
        
        if error_lower.contains("critical") || error_lower.contains("fatal") {
            "Critical".to_string()
        } else if error_lower.contains("error") {
            "High".to_string()
        } else if error_lower.contains("warning") {
            "Medium".to_string()
        } else {
            "Low".to_string()
        }
    }

    /// Parse stack trace
    pub fn parse_stack_trace(&self, stack_trace: &str) -> Result<StackTraceResult, String> {
        info!("Parsing stack trace");

        let mut frames = Vec::new();
        
        // Simple regex-based parsing for common stack trace formats
        let frame_regex = Regex::new(r"at\s+(\w+)\s+\(([^:]+):(\d+):(\d+)\)")
            .map_err(|e| format!("Failed to create regex: {}", e))?;
        
        for cap in frame_regex.captures_iter(stack_trace) {
            frames.push(StackFrame {
                function: cap.get(1).map(|m| m.as_str().to_string()).unwrap_or_default(),
                file: cap.get(2).map(|m| m.as_str().to_string()).unwrap_or_default(),
                line: cap.get(3).and_then(|m| m.as_str().parse().ok()).unwrap_or(0),
                module: "unknown".to_string(),
            });
        }

        let root_cause = if let Some(first_frame) = frames.first() {
            format!("Error in {} at {}:{}", first_frame.function, first_frame.file, first_frame.line)
        } else {
            "Unknown root cause".to_string()
        };

        let summary = format!("Stack trace contains {} frames", frames.len());

        Ok(StackTraceResult {
            frames,
            root_cause,
            summary,
        })
    }

    /// Suggest fix for code error
    pub async fn suggest_fix(
        &self,
        code: &str,
        error_message: &str,
        language: &str,
    ) -> Result<FixResult, String> {
        info!("Suggesting fix for {} error", language);

        let system_prompt = format!(
            "You are an expert {} programmer. Fix the code based on the error message. \
            Respond with JSON containing 'fixed_code', 'explanation', and 'confidence' fields.",
            language
        );

        let user_prompt = format!(
            "Code:\n{}\n\nError:\n{}\n\nFix this code.",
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
        let explanation = "Code fixed based on error analysis".to_string();
        let confidence = 0.8;

        Ok(FixResult {
            original_code: code.to_string(),
            fixed_code,
            explanation,
            confidence,
        })
    }

    /// Run regression tests (placeholder)
    pub async fn run_regression_tests(
        &self,
        test_command: &str,
        repo_path: &str,
    ) -> Result<RegressionResult, String> {
        info!("Running regression tests with command: {} in {}", test_command, repo_path);

        // Split command into program and args
        let mut parts = test_command.split_whitespace();
        let command = parts.next().ok_or_else(|| "Empty test command".to_string())?;
        let args_slice: Vec<&str> = parts.collect();
        // Convert args to Vec<String> as required by CommandExecutor
        let args_vec: Vec<String> = args_slice.iter().map(|s| s.to_string()).collect();

        // Execute using CommandExecutor with a default timeout of 60 seconds
        let exec_result = self.command_executor
            .execute(command, &args_vec, Some(60_000), Some(repo_path))
            .await
            .map_err(|e| format!("Regression test execution failed: {}", e))?;

        // Interpret execution result (since CommandExecutor does not capture stdout, we infer from exit code)
        let success = exec_result.success;
        let tests_passed = if success { 1 } else { 0 };
        let tests_failed = if success { 0 } else { 1 };
        let failed_tests = if success { vec![] } else { vec![test_command.to_string()] };

        Ok(RegressionResult {
            tests_passed,
            tests_failed,
            failed_tests,
            success,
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

#[post("/analyze")]
async fn analyze(req: web::Json<AnalyzeRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };

    let debugger = Debugger::new(llm_client);
    let language = req.language.as_deref();
    let context = req.context.as_deref();

    match debugger.analyze_error(&req.error_message, language, context).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Error analysis failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/stacktrace")]
async fn stacktrace(req: web::Json<StackTraceRequest>) -> impl Responder {
    // Obtain LLM client (currently not used)
    let _llm_client = get_llm_client();
    // Regex to capture stack frames of the form "at function (file:line:col)"
    let frame_regex = match Regex::new(r"at\s+(\w+)\s+\(([^:]+):(\d+):(\d+)\)") {
        Ok(regex) => regex,
        Err(e) => {
            error!("Failed to create regex: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }));
        }
    };
    let mut frames: Vec<StackFrame> = Vec::new();
    for cap in frame_regex.captures_iter(&req.stack_trace) {
        frames.push(StackFrame {
            function: cap.get(1).map(|m| m.as_str().to_string()).unwrap_or_default(),
            file: cap.get(2).map(|m| m.as_str().to_string()).unwrap_or_default(),
            line: cap.get(3).and_then(|m| m.as_str().parse::<u32>().ok()).unwrap_or(0),
            module: "unknown".to_string(),
        });
    }
    let root_cause = if let Some(first) = frames.first() {
        format!("Error in {} at {}:{}", first.function, first.file, first.line)
    } else {
        "Unknown root cause".to_string()
    };
    let summary = format!("Stack trace contains {} frames", frames.len());
    HttpResponse::Ok().json(StackTraceResult {
        frames,
        root_cause,
        summary,
    })
}


#[post("/fix")]
async fn fix(req: web::Json<FixRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };
    let debugger = Debugger::new(llm_client);

    match debugger.suggest_fix(&req.code, &req.error_message, &req.language).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Fix suggestion failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/regression")]
async fn regression(req: web::Json<RegressionRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };
    let debugger = Debugger::new(llm_client);




    match debugger.run_regression_tests(&req.test_command, &req.repo_path).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Regression tests failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(analyze)
        .service(stacktrace)
        .service(fix)
        .service(regression);
}
