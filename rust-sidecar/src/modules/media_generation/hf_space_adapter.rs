//! Hugging Face Spaces Video Adapter — video IA real GRATIS
//!
//! Llama al Gradio API público de Spaces de Hugging Face (`/gradio_api/call/*`).
//! Anónimo usa la cuota ZeroGPU por IP (se agota con pocos videos/día).
//! Con `HF_TOKEN` (env) usa la cuota de tu cuenta gratuita — mucho mayor.
//!
//! Verificado en vivo 2026-11-13:
//! - `Lightricks/ltx-video-distilled` → MP4 h264 real en ~20s-4min
//! - La cuota anónima es POR IP global (DeepRat fork también falla al agotarse)
//!
//! Flujo Gradio 4/5:
//!   POST {space}/gradio_api/call/{api_name}  {"data":[...]}  → {"event_id": "..."}
//!   GET  {space}/gradio_api/call/{api_name}/{event_id}       → SSE stream
//!   GET  {url}                                                 → bytes MP4
//!
//! Spaces LTX-Video compatibles (misma firma /text_to_video):
//!   1. lightricks-ltx-video-distilled        (oficial, el más probado)
//!   2. deeprat-ltx-video-zerogpu-optimized   (fork "optimized")

use reqwest::Client;
use serde_json::json;
use std::time::{Duration, Instant};
use tracing::{info, warn};

/// Spaces con API `/text_to_video` compatible con LTX-Video distilled.
/// Se prueban en orden; si uno falla se pasa al siguiente.
const LTX_SPACES: &[(&str, &str)] = &[
    (
        "https://lightricks-ltx-video-distilled.hf.space",
        "text_to_video",
    ),
    (
        "https://deeprat-ltx-video-zerogpu-optimized.hf.space",
        "text_to_video",
    ),
];

/// Fallback de OTRO modelo si los LTX fallan (firma distinta).
const COGVIDEOX_SPACE: &str = "https://zai-org-cogvideoX-2b-space.hf.space";

/// Director-lite: detecta intención de cámara en el prompt y agrega
/// dirección de plano cinematográfico. Heurística determinista.
pub fn director_enhance(prompt: &str) -> String {
    let p = prompt.to_lowercase();
    let shot = if p.contains("aéreo") || p.contains("aereo") || p.contains("drone") || p.contains("vista aérea") {
        "aerial establishing shot, smooth drone movement"
    } else if p.contains("zoom in") || p.contains("acerc") {
        "slow cinematic zoom in"
    } else if p.contains("zoom out") || p.contains("alej") {
        "slow cinematic zoom out"
    } else if p.contains("paneo") || p.contains("pan ") || p.contains("girando") {
        "smooth horizontal pan"
    } else if p.contains("primer plano") || p.contains("close-up") || p.contains("primerísimo") {
        "close-up shot, shallow depth of field"
    } else if p.contains("timelapse") || p.contains("time-lapse") {
        "timelapse, accelerated motion"
    } else if p.contains("orbit") || p.contains("360") || p.contains("circular") {
        "orbiting camera around subject"
    } else if p.contains("tracking") || p.contains("siguiendo") || p.contains("persiguiendo") {
        "tracking shot following subject"
    } else if p.contains("handheld") || p.contains("cámara en mano") || p.contains("camara en mano") {
        "handheld camera, natural movement"
    } else {
        "cinematic lighting, film grain, 24fps"
    };
    format!("{}, {}", prompt, shot)
}

const JOB_TIMEOUT: Duration = Duration::from_secs(900); // ZeroGPU puede tardar ~15 min

#[derive(Debug)]
pub enum HfVideoError {
    Http(String),
    QueueError(String),
    Timeout,
    NoVideoUrl,
    InvalidVideo(String),
    AllSpacesFailed(String),
}

impl std::fmt::Display for HfVideoError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Http(e) => write!(f, "HTTP: {}", e),
            Self::QueueError(e) => write!(f, "space error: {}", e),
            Self::Timeout => write!(f, "timeout esperando el video (cola ZeroGPU)"),
            Self::NoVideoUrl => write!(f, "la respuesta no contiene URL de video"),
            Self::InvalidVideo(e) => write!(f, "video inválido: {}", e),
            Self::AllSpacesFailed(e) => write!(f, "todos los spaces fallaron: {}", e),
        }
    }
}

pub struct HfSpaceVideoResult {
    pub mp4_bytes: Vec<u8>,
    pub generation_time_ms: u64,
    pub space: String,
    pub model: String,
}

pub struct HfSpaceVideoAdapter {
    client: Client,
    token: Option<String>,
}

impl HfSpaceVideoAdapter {
    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(JOB_TIMEOUT + Duration::from_secs(60))
            .user_agent("ByeBut-Sidecar/1.0 (hf-space-video)")
            .build()
            .expect("reqwest client");
        // HF_TOKEN / HF_API_TOKEN: cuenta gratuita → cuota ZeroGPU propia
        let token = std::env::var("HF_TOKEN")
            .ok()
            .or_else(|| std::env::var("HF_API_TOKEN").ok())
            .filter(|t| !t.trim().is_empty());
        Self { client, token }
    }

    fn auth_header(&self, req: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        match &self.token {
            Some(t) => req.header("Authorization", format!("Bearer {}", t)),
            None => req,
        }
    }

    /// Genera video LTX-Video text-to-video probando cada Space en orden.
    /// duration_seconds → duration_ui (segundos de clip, float).
    pub async fn generate_ltx(
        &self,
        prompt: &str,
        duration_seconds: u32,
        width: u32,
        height: u32,
    ) -> Result<HfSpaceVideoResult, HfVideoError> {
        let prompt = &director_enhance(prompt);
        let mut last_err = String::new();
        for (space, api_name) in LTX_SPACES {
            match self
                .generate_on_space(space, api_name, prompt, duration_seconds, width, height)
                .await
            {
                Ok(r) => return Ok(r),
                Err(e) => {
                    warn!("Space {} falló: {} — probando siguiente", space, e);
                    last_err = format!("{}: {}", space, e);
                }
            }
        }
        // Fallback final: CogVideoX-2B (modelo distinto, firma /generate simple)
        match self.generate_cogvideox(prompt, duration_seconds).await
        {
            Ok(r) => Ok(r),
            Err(e) => Err(HfVideoError::AllSpacesFailed(format!(
                "{} | cogvideox: {}",
                last_err, e
            ))),
        }
    }

    /// CogVideoX-2B: /generate(prompt, num_inference_steps, guidance_scale)
    async fn generate_cogvideox(
        &self,
        prompt: &str,
        _duration_seconds: u32,
    ) -> Result<HfSpaceVideoResult, HfVideoError> {
        let start = Instant::now();
        let space = COGVIDEOX_SPACE;
        let data = json!({
            "data": [prompt, 50, 7.0]
        });
        let create_url = format!("{}/gradio_api/call/generate", space);
        let resp = self
            .auth_header(
                self.client
                    .post(&create_url)
                    .header("Content-Type", "application/json")
                    .json(&data),
            )
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        let create_status = resp.status();
        if !create_status.is_success() {
            let t = resp.text().await.unwrap_or_default();
            return Err(HfVideoError::Http(format!(
                "cogvideox create {}: {}",
                create_status,
                &t[..t.len().min(150)]
            )));
        }
        let created: serde_json::Value = resp.json().await.map_err(|e| HfVideoError::Http(e.to_string()))?;
        let event_id = created
            .get("event_id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| HfVideoError::Http("cogvideox sin event_id".into()))?
            .to_string();
        info!("CogVideoX-2B job: {}", event_id);

        let stream_url = format!("{}/{}", create_url, event_id);
        let body = self
            .auth_header(self.client.get(&stream_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?
            .text()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        let video_url = extract_video_url(&body).ok_or(HfVideoError::NoVideoUrl)?;
        let dl_url = if video_url.starts_with("http") {
            video_url
        } else {
            format!("{}{}", space, video_url)
        };
        let bytes = self
            .auth_header(self.client.get(&dl_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?
            .bytes()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        let is_mp4 = bytes.len() > 12 && bytes.windows(4).any(|w| w == b"ftyp");
        if !is_mp4 {
            return Err(HfVideoError::InvalidVideo(format!("{} bytes", bytes.len())));
        }
        let elapsed = start.elapsed().as_millis() as u64;
        Ok(HfSpaceVideoResult {
            mp4_bytes: bytes.to_vec(),
            generation_time_ms: elapsed,
            space: space.to_string(),
            model: "cogvideox-2b".to_string(),
        })
    }

    /// Sube una imagen al Space y devuelve el path servidor
    /// (ej "/tmp/gradio/<hash>/key.jpg") usable como input_image_filepath.
    pub async fn upload_file(
        &self,
        space: &str,
        bytes: &[u8],
        filename: &str,
    ) -> Result<String, HfVideoError> {
        let url = format!("{}/gradio_api/upload", space);
        let part = reqwest::multipart::Part::bytes(bytes.to_vec())
            .file_name(filename.to_string())
            .mime_str("image/jpeg")
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        let form = reqwest::multipart::Form::new().part("files", part);

        let resp = self
            .auth_header(self.client.post(&url).multipart(form))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        let up_status = resp.status();
        if !up_status.is_success() {
            let t = resp.text().await.unwrap_or_default();
            return Err(HfVideoError::Http(format!(
                "upload {}: {}",
                up_status,
                &t[..t.len().min(200)]
            )));
        }
        let v: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| HfVideoError::Http(format!("upload json: {}", e)))?;
        v.get(0)
            .and_then(|x| x.as_str())
            .map(|s| s.to_string())
            .ok_or_else(|| HfVideoError::Http("upload sin path".into()))
    }

    /// Image-to-video: anima una imagen manteniendo sujeto/escena.
    /// Si image_bytes es None → error (el caller genera el keyframe antes).
    pub async fn generate_ltx_i2v(
        &self,
        prompt: &str,
        image_bytes: &[u8],
        duration_seconds: u32,
        width: u32,
        height: u32,
    ) -> Result<HfSpaceVideoResult, HfVideoError> {
        let mut last_err = String::new();
        for (space, api_name) in LTX_SPACES {
            // i2v usa endpoint /image_to_video con el path subido
            let i2v_api = api_name.replace("text_to_video", "image_to_video");
            match self
                .generate_i2v_on_space(
                    space,
                    &i2v_api,
                    prompt,
                    image_bytes,
                    duration_seconds,
                    width,
                    height,
                )
                .await
            {
                Ok(r) => return Ok(r),
                Err(e) => {
                    warn!("Space {} i2v falló: {} — siguiente", space, e);
                    last_err = format!("{}: {}", space, e);
                }
            }
        }
        Err(HfVideoError::AllSpacesFailed(last_err))
    }

    async fn generate_i2v_on_space(
        &self,
        space: &str,
        api_name: &str,
        prompt: &str,
        image_bytes: &[u8],
        duration_seconds: u32,
        width: u32,
        height: u32,
    ) -> Result<HfSpaceVideoResult, HfVideoError> {
        let start = Instant::now();

        // 1. Subir imagen
        let img_path = self
            .upload_file(space, image_bytes, "keyframe.jpg")
            .await?;
        info!("HF Space i2v: imagen subida a {}", img_path);

        // 2. Job image_to_video — misma firma, mode="image-to-video",
        //    input_image_filepath = path servidor
        let data = json!({
            "data": [
                prompt,
                "worst quality, blurry, jittery, distorted",
                img_path,
                "",
                height as f64,
                width as f64,
                "image-to-video",
                duration_seconds.max(1) as f64,
                9,
                42,
                true,
                1.0,
                true
            ]
        });

        let create_url = format!("{}/gradio_api/call/{}", space, api_name);
        let resp = self
            .auth_header(
                self.client
                    .post(&create_url)
                    .header("Content-Type", "application/json")
                    .json(&data),
            )
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        let create_status = resp.status();
        if !create_status.is_success() {
            let t = resp.text().await.unwrap_or_default();
            return Err(HfVideoError::Http(format!(
                "create i2v {}: {}",
                create_status,
                &t[..t.len().min(200)]
            )));
        }
        let created: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| HfVideoError::Http(format!("bad json: {}", e)))?;
        let event_id = created
            .get("event_id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| HfVideoError::Http("sin event_id".into()))?
            .to_string();

        info!("HF Space i2v job creado en {}: {}", space, event_id);

        // 3. Stream + download (mismo flujo)
        let stream_url = format!("{}/{}", create_url, event_id);
        let sse = self
            .auth_header(self.client.get(&stream_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        if !sse.status().is_success() {
            return Err(HfVideoError::Http(format!("stream {}", sse.status())));
        }
        let body = sse
            .text()
            .await
            .map_err(|e| HfVideoError::Http(format!("stream read: {}", e)))?;
        let video_url = extract_video_url(&body).ok_or(HfVideoError::NoVideoUrl)?;

        let dl_url = if video_url.starts_with("http") {
            video_url
        } else {
            format!("{}{}", space, video_url)
        };
        let dl = self
            .auth_header(self.client.get(&dl_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;
        if !dl.status().is_success() {
            return Err(HfVideoError::Http(format!("download {}", dl.status())));
        }
        let bytes = dl
            .bytes()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        let is_mp4 = bytes.len() > 12
            && (bytes.windows(4).any(|w| w == b"ftyp") || &bytes[4..8] == b"ftyp");
        if !is_mp4 {
            return Err(HfVideoError::InvalidVideo(format!(
                "no es MP4 ({} bytes)",
                bytes.len()
            )));
        }

        let elapsed = start.elapsed().as_millis() as u64;
        info!("LTX i2v listo en {}: {} bytes en {}ms", space, bytes.len(), elapsed);

        Ok(HfSpaceVideoResult {
            mp4_bytes: bytes.to_vec(),
            generation_time_ms: elapsed,
            space: space.to_string(),
            model: "ltx-video-i2v".to_string(),
        })
    }

    async fn generate_on_space(
        &self,
        space: &str,
        api_name: &str,
        prompt: &str,
        duration_seconds: u32,
        width: u32,
        height: u32,
    ) -> Result<HfSpaceVideoResult, HfVideoError> {
        let start = Instant::now();

        // Firma /text_to_video (13 params, todos con default):
        // prompt, negative_prompt, input_image, input_video, height, width,
        // mode, duration_ui, ui_frames_to_use, seed_ui, randomize_seed,
        // ui_guidance_scale, improve_texture_flag
        let data = json!({
            "data": [
                prompt,
                "worst quality, blurry, jittery, distorted",
                "",
                "",
                height as f64,
                width as f64,
                "text-to-video",
                duration_seconds.max(1) as f64,
                9,
                42,
                true,
                1.0,
                true
            ]
        });

        // ── 1. Crear job ──────────────────────────────────────────────
        let create_url = format!("{}/gradio_api/call/{}", space, api_name);
        let resp = self
            .auth_header(
                self.client
                    .post(&create_url)
                    .header("Content-Type", "application/json")
                    .json(&data),
            )
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        let create_status = resp.status();
        if !create_status.is_success() {
            let t = resp.text().await.unwrap_or_default();
            return Err(HfVideoError::Http(format!(
                "create call {}: {}",
                create_status,
                &t[..t.len().min(200)]
            )));
        }

        let created: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| HfVideoError::Http(format!("bad json: {}", e)))?;

        let event_id = created
            .get("event_id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| HfVideoError::Http("sin event_id".into()))?
            .to_string();

        info!("HF Space job creado en {}: {}", space, event_id);

        // ── 2. Esperar stream SSE hasta "event: complete" ─────────────
        let stream_url = format!("{}/{}", create_url, event_id);
        let sse = self
            .auth_header(self.client.get(&stream_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        if !sse.status().is_success() {
            return Err(HfVideoError::Http(format!("stream {}", sse.status())));
        }

        let body = sse
            .text()
            .await
            .map_err(|e| HfVideoError::Http(format!("stream read: {}", e)))?;

        let video_url = extract_video_url(&body).ok_or(HfVideoError::NoVideoUrl)?;

        // ── 3. Descargar MP4 ──────────────────────────────────────────
        let dl_url = if video_url.starts_with("http") {
            video_url
        } else {
            format!("{}{}", space, video_url)
        };

        let dl = self
            .auth_header(self.client.get(&dl_url))
            .send()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        if !dl.status().is_success() {
            return Err(HfVideoError::Http(format!("download {}", dl.status())));
        }
        let bytes = dl
            .bytes()
            .await
            .map_err(|e| HfVideoError::Http(e.to_string()))?;

        // ── 4. Validar magic bytes MP4 ────────────────────────────────
        let is_mp4 = bytes.len() > 12
            && (bytes.windows(4).any(|w| w == b"ftyp") || &bytes[4..8] == b"ftyp");
        if !is_mp4 {
            return Err(HfVideoError::InvalidVideo(format!(
                "no es MP4 ({} bytes, head {:02X?})",
                bytes.len(),
                &bytes[..bytes.len().min(16)]
            )));
        }

        let elapsed = start.elapsed().as_millis() as u64;
        info!(
            "LTX-Video listo en {}: {} bytes MP4 en {}ms",
            space,
            bytes.len(),
            elapsed
        );

        Ok(HfSpaceVideoResult {
            mp4_bytes: bytes.to_vec(),
            generation_time_ms: elapsed,
            space: space.to_string(),
            model: "ltx-video".to_string(),
        })
    }
}

/// Extrae la primera URL de archivo de video del body SSE.
/// El "data:" de "event: complete" contiene un array JSON con FileData
/// ({"video": {"url": "..."}} en LTX, o FileData directo en otros Spaces).
fn extract_video_url(sse_body: &str) -> Option<String> {
    // Solo mirar datos después de "event: complete"
    let mut in_complete = false;
    for line in sse_body.lines() {
        let l = line.trim();
        if l == "event: complete" {
            in_complete = true;
            continue;
        }
        if l.starts_with("event:") {
            in_complete = false;
        }
        if in_complete && l.starts_with("data:") {
            let payload = l[5..].trim();
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(payload) {
                if let Some(url) = find_file_url(&v) {
                    return Some(url);
                }
            }
        }
    }
    // Fallback: buscar en todo el body por si el formato varía
    for line in sse_body.lines() {
        if let Some(idx) = line.find("data:") {
            let payload = line[idx + 5..].trim();
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(payload) {
                if let Some(url) = find_file_url(&v) {
                    return Some(url);
                }
            }
        }
    }
    None
}

/// Busca recursivamente el primer "url" que parezca archivo de video
/// (contiene "gradio_api/file=" o termina en .mp4/.webm).
fn find_file_url(v: &serde_json::Value) -> Option<String> {
    match v {
        serde_json::Value::String(s) => {
            if (s.contains("gradio_api/file=") || s.ends_with(".mp4") || s.ends_with(".webm"))
                && s.starts_with("http")
            {
                Some(s.clone())
            } else {
                None
            }
        }
        serde_json::Value::Object(map) => {
            // Preferir claves "url"/"video"/"path" en ese orden implícito
            for key in ["url", "video", "path", "value"] {
                if let Some(val) = map.get(key) {
                    if let Some(u) = find_file_url(val) {
                        return Some(u);
                    }
                }
            }
            map.values().find_map(find_file_url)
        }
        serde_json::Value::Array(arr) => arr.iter().find_map(find_file_url),
        _ => None,
    }
}
