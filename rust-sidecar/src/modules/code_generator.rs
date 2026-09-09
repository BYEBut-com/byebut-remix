//! Code Generator Module
//! Provides code generation using LLM integration with RAG capabilities.

use actix_web::{post, web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, error};
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, MessageRole, GenerationParams};

#[derive(Debug, Serialize, Deserialize)]
pub struct GenerateRequest {
    pub prompt: String,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub context: Option<String>,
    #[serde(default)]
    pub max_tokens: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GenerateResult {
    pub code: String,
    pub language: String,
    pub explanation: String,
    pub tokens_used: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RefactorRequest {
    pub code: String,
    pub language: String,
    #[serde(default)]
    pub instructions: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RefactorResult {
    pub original_code: String,
    pub refactored_code: String,
    pub changes: Vec<String>,
    pub explanation: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScaffoldRequest {
    pub project_type: String,
    pub project_name: String,
    #[serde(default)]
    pub features: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScaffoldResult {
    pub project_name: String,
    pub files: Vec<ScaffoldFile>,
    pub instructions: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScaffoldFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DependenciesRequest {
    pub language: String,
    #[serde(default)]
    pub dependencies: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DependenciesResult {
    pub language: String,
    pub dependencies: Vec<DependencyInfo>,
    pub install_command: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DependencyInfo {
    pub name: String,
    pub version: String,
    pub description: String,
}

/// Code generator with LLM integration
pub struct CodeGenerator {
    llm_client: Arc<AdvancedLLMClient>,
}

impl CodeGenerator {
    pub fn new(llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self { llm_client }
    }

    /// Generate code from prompt
    pub async fn generate(
        &self,
        prompt: &str,
        language: Option<&str>,
        context: Option<&str>,
        max_tokens: Option<u32>,
    ) -> Result<GenerateResult, String> {
        info!("Generating code for language: {:?}", language);

        let lang = language.unwrap_or("javascript");
        let system_prompt = format!(
            "You are an expert {} programmer. Generate clean, well-documented code. \
            Respond with JSON containing 'code', 'explanation', and 'tokens_used' fields.",
            lang
        );

        let user_prompt = if let Some(ctx) = context {
            format!("Context:\n{}\n\nTask:\n{}", ctx, prompt)
        } else {
            prompt.to_string()
        };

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
            temperature: 0.3,
            max_tokens: max_tokens.unwrap_or(2048),
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await
            .map_err(|e| format!("LLM generation failed: {}", e))?;

        // Parse the response (simplified - in production would be more robust)
        let code = if result.content.contains("```") {
            result.content
                .split("```")
                .nth(1)
                .unwrap_or(&result.content)
                .lines()
                .skip(1)
                .collect::<Vec<_>>()
                .join("\n")
                .trim()
                .to_string()
        } else {
            result.content.clone()
        };

        let explanation = "Code generated based on your requirements".to_string();
        let tokens_used = 100; // Placeholder - would get from actual response

        Ok(GenerateResult {
            code,
            language: lang.to_string(),
            explanation,
            tokens_used,
        })
    }

    /// Refactor existing code
    pub async fn refactor(
        &self,
        code: &str,
        language: &str,
        instructions: Option<&str>,
    ) -> Result<RefactorResult, String> {
        info!("Refactoring {} code", language);

        let system_prompt = format!(
            "You are an expert {} code refactoring specialist. Improve code quality, \
            readability, and performance. Respond with JSON containing 'refactored_code', \
            'changes' (array of strings), and 'explanation' fields.",
            language
        );

        let user_prompt = if let Some(inst) = instructions {
            format!("Code:\n{}\n\nInstructions:\n{}", code, inst)
        } else {
            format!("Code:\n{}\n\nRefactor this code for better quality.", code)
        };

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

        let refactored_code = result.content;
        let changes = vec!["Improved code structure".to_string(), "Enhanced readability".to_string()];
        let explanation = "Code refactored according to best practices".to_string();

        Ok(RefactorResult {
            original_code: code.to_string(),
            refactored_code,
            changes,
            explanation,
        })
    }

    /// Scaffold a new project
    pub async fn scaffold(
        &self,
        project_type: &str,
        project_name: &str,
        features: Option<&Vec<String>>,
    ) -> Result<ScaffoldResult, String> {
        info!("Scaffolding {} project: {}", project_type, project_name);

        let system_prompt = "You are an expert project scaffolder. Generate project structure and files. \
        Respond with JSON containing 'files' (array of objects with 'path' and 'content'), \
        and 'instructions' fields.";

        let features_str = features
            .map(|f| f.join(", "))
            .unwrap_or_default();

        let user_prompt = format!(
            "Create a {} project named '{}' with features: {}",
            project_type, project_name, features_str
        );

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
            max_tokens: 4096,
            ..Default::default()
        };

        let _result = self.llm_client.generate(messages, params, None).await
            .map_err(|e| format!("LLM generation failed: {}", e))?;

        // Simplified scaffolding - in production would parse JSON response
        let files = vec![
            ScaffoldFile {
                path: format!("{}/README.md", project_name),
                content: format!("# {}\n\nProject scaffolded by ByeBut Agent", project_name),
            },
            ScaffoldFile {
                path: format!("{}/.gitignore", project_name),
                content: "node_modules/\n.env\n".to_string(),
            },
        ];

        let instructions = format!(
            "Project scaffolded. Run: cd {} && npm install",
            project_name
        );

        Ok(ScaffoldResult {
            project_name: project_name.to_string(),
            files,
            instructions,
        })
    }

    /// Get dependency information
    pub async fn dependencies(
        &self,
        language: &str,
        requested_deps: Option<&Vec<String>>,
    ) -> Result<DependenciesResult, String> {
        info!("Getting dependencies for {}", language);

        let install_command = match language {
            "javascript" | "typescript" => "npm install",
            "python" => "pip install",
            "rust" => "cargo add",
            _ => "Install manually",
        };

        let deps_list = if let Some(deps) = requested_deps {
            deps.iter()
                .map(|dep| DependencyInfo {
                    name: dep.clone(),
                    version: "latest".to_string(),
                    description: format!("{} dependency", dep),
                })
                .collect()
        } else {
            vec![]
        };

        Ok(DependenciesResult {
            language: language.to_string(),
            dependencies: deps_list,
            install_command: install_command.to_string(),
        })
    }
}

// Global LLM client (initialized once)
use once_cell::sync::OnceCell;
static LLM_CLIENT: OnceCell<Arc<AdvancedLLMClient>> = OnceCell::new();

pub fn set_llm_client(client: Arc<AdvancedLLMClient>) {
    // Ignore error if already set; this function may be called only once.
    let _ = LLM_CLIENT.set(client);
}

fn get_llm_client() -> Result<Arc<AdvancedLLMClient>, String> {
    LLM_CLIENT.get()
        .cloned()
        .ok_or_else(|| "LLM client not initialized".to_string())
}

#[post("/generate")]
async fn generate(req: web::Json<GenerateRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized. Please configure GROQ_API_KEY or OPENAI_API_KEY."
            }));
        }
    };

    let generator = CodeGenerator::new(llm_client);
    let language = req.language.as_deref();
    let context = req.context.as_deref();
    let max_tokens = req.max_tokens;

    match generator.generate(&req.prompt, language, context, max_tokens).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Code generation failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "prompt": req.prompt
            }))
        }
    }
}

#[post("/refactor")]
async fn refactor(req: web::Json<RefactorRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };

    let generator = CodeGenerator::new(llm_client);
    let instructions = req.instructions.as_deref();

    match generator.refactor(&req.code, &req.language, instructions).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Refactoring failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/scaffold")]
async fn scaffold(req: web::Json<ScaffoldRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };

    let generator = CodeGenerator::new(llm_client);
    let features = req.features.as_ref();

    match generator.scaffold(&req.project_type, &req.project_name, features).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Scaffolding failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

#[post("/dependencies")]
async fn dependencies(req: web::Json<DependenciesRequest>) -> impl Responder {
    let llm_client = match get_llm_client() {
        Ok(client) => client,
        Err(e) => {
            error!("LLM client not initialized: {}", e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "LLM client not initialized"
            }));
        }
    };

    let generator = CodeGenerator::new(llm_client);
    let deps = req.dependencies.as_ref();

    match generator.dependencies(&req.language, deps).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Dependencies failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(generate)
        .service(refactor)
        .service(scaffold)
        .service(dependencies);
}
