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
    let llm_url = std::env::var("BYEBUT_LLM_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_OLLAMA_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
        })
        .or_else(|| {
            std::env::var("OLLAMA_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
        })
        .unwrap_or_else(|| "http://127.0.0.1:11434".to_string());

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
        .post(&format!("{}/api/generate", llm_url))
        .json(&request_body)
        .timeout(std::time::Duration::from_secs(180))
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

/// Síntesis de resultados de agentes del swarm a lenguaje natural.
/// Usado por el panel IDE (agentRouter) para convertir el JSON
/// estructurado de execute en una respuesta conversacional.
#[derive(Debug, Deserialize)]
pub struct SynthesizeRequest {
    #[serde(default)]
    pub agent_name: Option<String>,
    #[serde(default)]
    pub task_type: Option<String>,
    pub user_instruction: String,
    pub result: serde_json::Value,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub max_tokens: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct SynthesizeResponse {
    pub response: String,
    pub model: String,
    pub agent_name: Option<String>,
    pub synthesized: bool,
}

const SYNTHESIS_SYSTEM_PROMPT: &str = "Sos el sintetizador del IDE ByeBut. Recibis la salida \
    estructurada (JSON) de un agente de un swarm de agentes y la convertis en una respuesta \
    clara y útil para el usuario, en español rioplatense. Reglas: se conciso (maximo 150 \
    palabras), prioriza los datos concretos del resultado (numeros, rutas, estados), nunca \
    inventes datos que no esten en el JSON, si el resultado es un error explicalo simple, \
    y si el JSON es irrelevante para la instruccion dilo honestamente. No uses markdown \
    pesado, respondé en texto plano con viñetas simples si hace falta.";

pub async fn synthesize_agent_result(
    req: web::Json<SynthesizeRequest>,
) -> Result<HttpResponse, actix_web::Error> {
    let model = req
        .model
        .clone()
        .or_else(|| std::env::var("BYEBUT_SYNTHESIS_MODEL").ok())
        .unwrap_or_else(|| "byebut-mistral".to_string());
    let max_tokens = req.max_tokens.unwrap_or(400).min(1024);

    // Truncar el resultado para no explotar el contexto del modelo
    let result_str = serde_json::to_string(&req.result).unwrap_or_default();
    let result_truncated: String = result_str.chars().take(6000).collect();

    let user_prompt = format!(
        "INSTRUCCION DEL USUARIO: {}\nAGENTE: {}\nTIPO DE TAREA: {}\nRESULTADO DEL AGENTE (JSON):\n{}",
        req.user_instruction,
        req.agent_name.as_deref().unwrap_or("desconocido"),
        req.task_type.as_deref().unwrap_or("general"),
        result_truncated
    );

    match call_ollama(&model, SYNTHESIS_SYSTEM_PROMPT, &user_prompt, max_tokens).await {
        Ok(text) => {
            info!(
                target: "synthesize",
                model = %model,
                agent = ?req.agent_name,
                response_len = text.len(),
                "Agent result synthesis succeeded"
            );
            Ok(HttpResponse::Ok().json(SynthesizeResponse {
                response: text,
                model,
                agent_name: req.agent_name.clone(),
                synthesized: true,
            }))
        }
        Err(e) => {
            error!(
                target: "synthesize",
                error = %e,
                model = %model,
                "Agent result synthesis failed"
            );
            Ok(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "error": format!("Synthesis failed: {}", e),
                "synthesized": false
            })))
        }
    }
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/predictions")
            .route("/ollama-inference", web::post().to(ollama_inference))
            .route("/synthesize", web::post().to(synthesize_agent_result)),
    );
}
