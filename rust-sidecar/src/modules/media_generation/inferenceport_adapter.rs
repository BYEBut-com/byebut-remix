//! InferencePort AI Video Adapter — video IA real (Wan, Kling, Seedance, Vidu, Hailuo)
//!
//! Wrapper del Generation API de InferencePort (`https://api.inferenceport.ai/gen`).
//! Plan Free: 3 videos/día, 10 imágenes/día — requiere API key (`ipa_live_...`)
//! creada en https://console.inferenceport.ai (signup gratis).
//!
//! Flujo async (recomendado para renders de minutos):
//!   POST /gen/videos               → crea job {id}
//!   GET  /gen/videos/{id}          → poll hasta completed/failed
//!   GET  /gen/videos/{id}/content  → MP4 bytes
//!
//! Alternativa sync: POST /gen/videos/generations {prompt,duration,response_format:"b64_json"}
//! (se usa como fallback si el job async no está disponible).

use reqwest::Client;
use serde_json::json;
use std::time::{Duration, Instant};
use tracing::info;

/// Modelos disponibles en el plan Free (verificado 2026-11-13 contra /gen/models):
/// wan-fast, wan2.7-t2v, kling-2.1-standard|pro|master, hailuo-02,
/// vidu-q1|q3|2.0|q3-turbo, seedance-2.5-480p|720p, pixverse-v5,
/// happyhorse-1.0-t2v|1.1, minimax-h3-512p-lora-finetune|768p, flux-3
pub const DEFAULT_MODEL: &str = "wan-fast";

const DEFAULT_BASE_URL: &str = "https://api.inferenceport.ai";
const POLL_INTERVAL: Duration = Duration::from_secs(5);
const JOB_TIMEOUT: Duration = Duration::from_secs(600); // 10 min máx por video

pub struct InferencePortVideoAdapter {
    client: Client,
    api_key: String,
    base_url: String,
}

pub struct InferencePortVideoResult {
    pub mp4_bytes: Vec<u8>,
    pub generation_time_ms: u64,
    pub model: String,
    pub job_id: Option<String>,
}

#[derive(Debug)]
pub enum AdapterError {
    MissingApiKey,
    Http(String),
    JobFailed(String),
    Timeout,
    InvalidVideo(String),
}

impl std::fmt::Display for AdapterError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::MissingApiKey => write!(f, "INFERENCEPORT_API_KEY no configurada"),
            Self::Http(e) => write!(f, "HTTP error: {}", e),
            Self::JobFailed(e) => write!(f, "job failed: {}", e),
            Self::Timeout => write!(f, "timeout esperando el video"),
            Self::InvalidVideo(e) => write!(f, "video inválido: {}", e),
        }
    }
}

impl InferencePortVideoAdapter {
    /// api_key: explícita o desde env INFERENCEPORT_API_KEY
    pub fn new(api_key: Option<String>) -> Result<Self, AdapterError> {
        let key = api_key
            .or_else(|| std::env::var("INFERENCEPORT_API_KEY").ok())
            .filter(|k| !k.trim().is_empty())
            .ok_or(AdapterError::MissingApiKey)?;

        let client = Client::builder()
            .timeout(Duration::from_secs(120))
            .user_agent("ByeBut-Sidecar/1.0 (inferenceport-video)")
            .build()
            .map_err(|e| AdapterError::Http(e.to_string()))?;

        Ok(Self {
            client,
            api_key: key,
            base_url: std::env::var("INFERENCEPORT_BASE_URL")
                .unwrap_or_else(|_| DEFAULT_BASE_URL.to_string())
                .trim_end_matches('/')
                .to_string(),
        })
    }

    fn auth(&self) -> String {
        format!("Bearer {}", self.api_key)
    }

    /// Genera video vía job async: create → poll → download.
    /// Devuelve bytes MP4 validados por magic bytes `ftyp`.
    pub async fn generate(
        &self,
        prompt: &str,
        model: &str,
        seconds: u32,
        width: u32,
        height: u32,
    ) -> Result<InferencePortVideoResult, AdapterError> {
        let start = Instant::now();

        // ── 1. Crear job ──────────────────────────────────────────────
        let size = format!("{}x{}", width, height);
        let body = json!({
            "model": model,
            "prompt": prompt,
            "size": size,
            "seconds": seconds,
        });

        info!(
            "InferencePort video job: model={} size={} seconds={}",
            model, size, seconds
        );

        let resp = self
            .client
            .post(format!("{}/gen/videos", self.base_url))
            .header("Authorization", self.auth())
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| AdapterError::Http(e.to_string()))?;

        let status = resp.status();
        let text = resp.text().await.map_err(|e| AdapterError::Http(e.to_string()))?;
        if !status.is_success() {
            return Err(AdapterError::Http(format!("create job {}: {}", status, &text[..text.len().min(300)])));
        }

        let job: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| AdapterError::Http(format!("bad json: {}", e)))?;

        // El id puede venir como "id", "video_id" o dentro de "data"
        let job_id = job
            .get("id")
            .or_else(|| job.get("video_id"))
            .or_else(|| job.pointer("/data/id"))
            .or_else(|| job.pointer("/data/0/id"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let Some(job_id) = job_id else {
            // Algunos deployments devuelven el video directo o un status raro
            return Err(AdapterError::Http(format!(
                "job create response sin id: {}",
                &text[..text.len().min(300)]
            )));
        };

        info!("InferencePort job creado: {}", job_id);

        // ── 2. Poll hasta completar ───────────────────────────────────
        let deadline = Instant::now() + JOB_TIMEOUT;
        loop {
            if Instant::now() > deadline {
                return Err(AdapterError::Timeout);
            }
            tokio::time::sleep(POLL_INTERVAL).await;

            let st = self
                .client
                .get(format!("{}/gen/videos/{}", self.base_url, job_id))
                .header("Authorization", self.auth())
                .send()
                .await;

            let Ok(st_resp) = st else { continue };
            if !st_resp.status().is_success() {
                continue;
            }
            let Ok(body) = st_resp.text().await else { continue };
            let Ok(status_json) = serde_json::from_str::<serde_json::Value>(&body) else {
                continue;
            };

            let state = status_json
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase();

            if state.contains("fail") || state.contains("error") {
                let msg = status_json
                    .get("error")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&state)
                    .to_string();
                return Err(AdapterError::JobFailed(msg));
            }
            if state.contains("complet") || state.contains("success") || state.contains("succeeded") {
                break;
            }
            // "pending"/"processing"/"queued" → seguir esperando
        }

        // ── 3. Descargar MP4 ──────────────────────────────────────────
        let content = self
            .client
            .get(format!("{}/gen/videos/{}/content", self.base_url, job_id))
            .header("Authorization", self.auth())
            .send()
            .await
            .map_err(|e| AdapterError::Http(e.to_string()))?;

        if !content.status().is_success() {
            return Err(AdapterError::Http(format!(
                "download content: {}",
                content.status()
            )));
        }

        let bytes = content
            .bytes()
            .await
            .map_err(|e| AdapterError::Http(e.to_string()))?;

        // ── 4. Validar magic bytes MP4 (....ftyp) ─────────────────────
        let is_mp4 = bytes.len() > 8
            && &bytes[4..8] == b"ftyp"
            || (bytes.len() > 12 && bytes.windows(4).any(|w| w == b"ftyp"));
        if !is_mp4 {
            return Err(AdapterError::InvalidVideo(format!(
                "respuesta no es MP4 ({} bytes, head: {:02X?})",
                bytes.len(),
                &bytes[..bytes.len().min(16)]
            )));
        }

        let elapsed = start.elapsed().as_millis() as u64;
        info!(
            "InferencePort video listo: {} bytes MP4 en {}ms (job {})",
            bytes.len(),
            elapsed,
            job_id
        );

        Ok(InferencePortVideoResult {
            mp4_bytes: bytes.to_vec(),
            generation_time_ms: elapsed,
            model: model.to_string(),
            job_id: Some(job_id),
        })
    }

    /// Fallback sync: POST /gen/videos/generations → b64_json o url.
    /// Menos robusto (timeout del cliente) pero más simple.
    #[allow(dead_code)]
    pub async fn generate_sync(
        &self,
        prompt: &str,
        seconds: u32,
    ) -> Result<Vec<u8>, AdapterError> {
        use base64::Engine;
        let body = json!({
            "prompt": prompt,
            "duration": seconds,
            "response_format": "b64_json",
        });
        let resp = self
            .client
            .post(format!("{}/gen/videos/generations", self.base_url))
            .header("Authorization", self.auth())
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| AdapterError::Http(e.to_string()))?;

        let status = resp.status();
        let text = resp.text().await.map_err(|e| AdapterError::Http(e.to_string()))?;
        if !status.is_success() {
            return Err(AdapterError::Http(format!("sync {}: {}", status, &text[..text.len().min(300)])));
        }
        let v: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| AdapterError::Http(format!("bad json: {}", e)))?;
        let b64 = v
            .pointer("/data/0/b64_json")
            .and_then(|x| x.as_str())
            .ok_or_else(|| AdapterError::Http("sin data[0].b64_json".into()))?;
        base64::engine::general_purpose::STANDARD
            .decode(b64)
            .map_err(|e| AdapterError::Http(format!("b64: {}", e)))
    }
}
