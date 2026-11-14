use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use tracing::{error, info};

#[derive(Debug, Deserialize)]
pub struct OllamaInferenceRequest {
    pub prompt: String,
    pub model: String,
    #[serde(default)]
    pub max_tokens: u32,
}

#[derive(Debug, Serialize)]
pub struct OllamaInferenceResponse {
    pub text: String,
    pub model: String,
    pub tokens_used: u32,
}

pub async fn ollama_inference(
    req: web::Json<OllamaInferenceRequest>,
) -> Result<HttpResponse, actix_web::Error> {
    let model = req.model.clone();
    let prompt = req.prompt.clone();
    let max_tokens = req.max_tokens.min(2048);

    info!(
        target: "ollama_inference",
        model = %model,
        prompt_len = prompt.len(),
        max_tokens = max_tokens,
        "Ollama inference request received"
    );

    let system_prompt =
        "Eres un especialista en marketing de contenido para diferentes industrias. \
        Generás copy breve, directo y optimizado para social media. \
        Responde solo con el contenido solicitado, sin explicaciones.";

    match call_ollama(&model, system_prompt, &prompt, max_tokens).await {
        Ok(text) => {
            info!(
                target: "ollama_inference",
                model = %model,
                response_len = text.len(),
                "Ollama inference succeeded"
            );

            Ok(HttpResponse::Ok().json(OllamaInferenceResponse {
                text,
                model,
                tokens_used: max_tokens,
            }))
        }
        Err(e) => {
            error!(
                target: "ollama_inference",
                error = %e,
                model = %model,
                "Ollama inference failed"
            );

            Ok(HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("LLM inference failed: {}", e)
            })))
        }
    }
}

async fn call_ollama(
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    max_tokens: u32,
) -> Result<String, String> {
    let client = reqwest::Client::new();
    let ollama_url =
        std::env::var("OLLAMA_URL").unwrap_or_else(|_| "http://localhost:11434".to_string());

    let request_body = serde_json::json!({
        "model": model,
        "prompt": format!("{}\\n\\n{}", system_prompt, user_prompt),
        "stream": false,
        "temperature": 0.7,
        "top_p": 0.9,
        "top_k": 40,
        "num_predict": max_tokens,
    });

    let response = client
        .post(&format!("{}/api/generate", ollama_url))
        .json(&request_body)
        .timeout(std::time::Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Ollama returned status: {}", response.status()));
    }

    #[derive(Deserialize)]
    struct OllamaResponse {
        response: String,
    }

    let ollama_resp: OllamaResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    Ok(ollama_resp.response.trim().to_string())
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/predictions")
            .route("/ollama-inference", web::post().to(ollama_inference)),
    );
}
