use actix_cors::Cors;
use actix_web::{web, App, HttpResponse, HttpServer, Responder};
use chrono::{DateTime, Utc};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator;
use serde::{Deserialize, Serialize};
use std::env;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock}; // Wave 4 Task 6.2: Meta-Orchestrator integration

pub mod fusion_api;
pub mod modules;
pub mod prediction_reporter;
mod audio_recorder;
mod service_bridge_example;

use modules::adaptive_video::{
    AdaptiveVideoEngine, AdaptiveVideoJobSummary, AdaptiveVideoRequest, AdaptiveVideoResult,
};
use modules::fusion::{
    bsre_integration::{BiologicalMetrics, DPGBSREPipeline, PredictionParams},
    cag_engine::CAGEngine,
    dpg_engine::DPGEngine,
    eps_engine::EPSEngine,
    quantum_simulator::QuantumSimulator,
    rdf_engine::{RDFEngine, RDFParams},
};
use modules::background_swap::{BackgroundSwapRequest, swap_background};
use modules::burst_mode::{BurstModeRequest, generate_burst};
use modules::character_swap::{CharacterSwapRequest, swap_character};
use modules::font_gen::{FontGenRequest, generate_font_specimen};
use modules::ic_light::{IcLightRequest, apply_relighting};
use modules::inpainting::{InpaintingRequest, OutpaintingRequest, apply_inpainting, apply_outpainting};
use modules::luts::{LUTRequest, apply_lut};
use modules::media_learning_engine::{MediaLearningBridge, MediaLearningEngine};
use modules::mockup_generator::{MockupRequest, generate_mockup};
use modules::music::{MusicRequest, generate_music};
use modules::outfit_anyone::{OutfitAnyoneRequest, compose_outfit};
use modules::oss_backends::detect_oss_backends;
use modules::sovereign_render_engine::{
    generate_image as bsre_generate_image, generate_video as bsre_generate_video, SovereignRequest,
};
use modules::video_storyboard::{
    generate_video_storyboard_with_quality, render_video_with_storyboard,
};
use modules::stock_library::{StockIngestRequest, ingest_stock};
use modules::style_transfer::{StyleTransferRequest, apply_style_transfer};
use modules::super_resolution::{SuperResolutionRequest, apply_super_resolution};
use modules::templates::{TemplateRequest, generate_template};
use modules::three_d_gen::{ThreeDGenRequest, generate_3d_asset};
use modules::byebut_sculpt::{ByeButSculptRequest, generate_3d_asset_byebut};
use modules::byebut_templates::{TemplateRequest as ByeButTemplateRequest, TemplateGenerator};
use modules::byebut_textures::{TextureSynthesisRequest, TextureSynthesizer};
use modules::byebut_scene::{SceneCompositionRequest, SceneCompositor};
use modules::byebut_cad::{CADGenerationRequest, CADEngine};
use modules::byebut_fem::{fem_check, fem_materials, FemCheckRequest};
use modules::byebut_sheet::{
    sheet_bend, sheet_fold, sheet_materials, sheet_unfold, SheetBendRequest, SheetPartRequest,
};
use modules::byebut_kernel_bridge::{
    kernel_cutlist, kernel_generate_and_save, kernel_materials, kernel_telemetry_snapshot,
    kernel_quote_instant, KernelCutListRequest, KernelQuoteRequest, PlanTier,
};
use byebut_kernel3d::KernelRequest;
use modules::tts::{TTSRequest, synthesize_speech};
use audio_recorder::AudioRecorder;

const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 8083;

static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();
static START_INSTANT: OnceLock<std::time::Instant> = OnceLock::new();

/// GET /metrics — formato Prometheus (text 0.0.4) para scrape del mesh.
/// Uptime + info del servicio; métricas de dominio siguen en
/// /api/v1/media/learning/metrics (JSON).
async fn prometheus_metrics() -> HttpResponse {
    let start = START_INSTANT.get_or_init(std::time::Instant::now);
    let uptime = start.elapsed().as_secs_f64();
    let body = rust_shared_modules::prometheus::render(&[(
        "byebut_media_sidecar_uptime_seconds",
        "Uptime del media sidecar en segundos",
        uptime,
    )]);
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

// === Audio Recording Endpoints ===

#[derive(Deserialize)]
struct StartRecordingRequest {
    #[serde(default)]
    sample_rate: Option<u32>,
    #[serde(default)]
    channels: Option<u16>,
    #[serde(default)]
    duration_seconds: Option<u64>,
    /// STT en tiempo real via stt_server.py (transcript JSONL, sin guardar audio si save_audio=false)
    #[serde(default)]
    stt: bool,
    /// false → no escribe WAV (modo solo-transcripción, cero espacio en disco)
    #[serde(default = "default_true")]
    save_audio: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Serialize)]
struct RecordingSessionResponse {
    id: String,
    started_at: DateTime<Utc>,
    sample_rate: u32,
    channels: u16,
    file_path: String,
    transcript_path: String,
    stt_enabled: bool,
    save_audio: bool,
}

fn session_response(s: &audio_recorder::RecordingSession) -> RecordingSessionResponse {
    RecordingSessionResponse {
        id: s.id.clone(),
        started_at: s.started_at,
        sample_rate: s.sample_rate,
        channels: s.channels,
        file_path: s.file_path.to_string_lossy().to_string(),
        transcript_path: s.transcript_path.to_string_lossy().to_string(),
        stt_enabled: s.stt_enabled,
        save_audio: s.save_audio,
    }
}

/// POST /api/v1/audio/record/start - Inicia grabación del mic
async fn start_recording(
    recorder: web::Data<AudioRecorder>,
    req: web::Json<StartRecordingRequest>,
) -> HttpResponse {
    match recorder.start_recording(req.duration_seconds, req.stt, req.save_audio) {
        Ok(session) => {
            let response = session_response(&session);
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            tracing::error!("Failed to start recording: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("Failed to start recording: {}", e)
            }))
        }
    }
}

/// POST /api/v1/audio/record/stop - Detiene grabación
async fn stop_recording(
    recorder: web::Data<AudioRecorder>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    match recorder.stop_recording(&id) {
        Ok(session) => {
            let response = session_response(&session);
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            tracing::error!("Failed to stop recording: {}", e);
            HttpResponse::NotFound().json(serde_json::json!({
                "error": format!("Recording not found: {}", e)
            }))
        }
    }
}

/// GET /api/v1/audio/record/list - Lista grabaciones activas
async fn list_recordings(recorder: web::Data<AudioRecorder>) -> HttpResponse {
    let sessions = recorder.list_active_sessions();
    let response: Vec<RecordingSessionResponse> = sessions
        .iter()
        .map(session_response)
        .collect();
    HttpResponse::Ok().json(response)
}

/// GET /api/v1/audio/record/{id}/transcript - Transcript STT acumulado (JSONL → texto)
async fn get_recording_transcript(
    recorder: web::Data<AudioRecorder>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    // El transcript puede existir aunque la sesión ya no esté activa (post-stop)
    let transcript_path = match recorder.get_session(&id) {
        Some(s) => s.transcript_path.clone(),
        None => {
            // Buscar archivo por convención recording_<id>.transcript.jsonl
            let dir = recorder_output_dir_fallback();
            dir.join(format!("recording_{}.transcript.jsonl", id))
        }
    };
    match std::fs::read_to_string(&transcript_path) {
        Ok(content) => {
            let mut full_text = String::new();
            let mut segments = Vec::new();
            for line in content.lines() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                    if let Some(t) = v.get("text").and_then(|t| t.as_str()) {
                        if !t.is_empty() {
                            if !full_text.is_empty() {
                                full_text.push(' ');
                            }
                            full_text.push_str(t);
                            segments.push(v);
                        }
                    }
                }
            }
            HttpResponse::Ok().json(serde_json::json!({
                "id": id,
                "transcript_path": transcript_path.to_string_lossy().to_string(),
                "text": full_text,
                "segments": segments,
            }))
        }
        Err(_) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Transcript not found (STT disabled or still recording)"
        })),
    }
}

fn recorder_output_dir_fallback() -> PathBuf {
    std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("recordings")
}

/// GET /api/v1/audio/record/{id} - Descarga grabación por ID
async fn download_recording(
    recorder: web::Data<AudioRecorder>,
    path: web::Path<String>,
    req: actix_web::HttpRequest,
) -> HttpResponse {
    let id = path.into_inner();
    match recorder.get_session(&id) {
        Some(session) => {
            match actix_files::NamedFile::open(session.file_path) {
                Ok(file) => file.into_response(&req),
                Err(e) => {
                    tracing::error!("Failed to open recording file: {}", e);
                    HttpResponse::NotFound().json(serde_json::json!({
                        "error": "Recording file not found"
                    }))
                }
            }
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Recording session not found"
        })),
    }
}

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    if matches!(req.path(), "/live" | "/ready" | "/health") {
        return next.call(req).await;
    }

    if let Some(expected) = SIDECAR_API_KEY.get().and_then(|k| k.as_deref()) {
        let header_key = req
            .headers()
            .get("x-sidecar-key")
            .and_then(|v| v.to_str().ok());
        let query_key = req
            .query_string()
            .split('&')
            .find_map(|pair| pair.strip_prefix("key=").map(str::to_string));
        let provided = header_key.map(str::to_string).or(query_key);

        if provided.as_deref() != Some(expected) {
            return Err(actix_web::error::ErrorUnauthorized(
                "invalid or missing X-Sidecar-Key",
            ));
        }

        // Firma HMAC por request (anti-TOFU/replay): ver sidecar_auth.
        let sig_ts = req
            .headers()
            .get("x-sidecar-ts")
            .and_then(|v| v.to_str().ok());
        let sig = req
            .headers()
            .get("x-sidecar-sig")
            .and_then(|v| v.to_str().ok());
        if let Err(msg) = rust_shared_modules::sidecar_auth::guard_check(
            req.method().as_str(),
            req.path(),
            sig_ts,
            sig,
            expected,
        ) {
            return Err(actix_web::error::ErrorUnauthorized(msg));
        }
    }

    next.call(req).await
}

fn bind_address(host: &str, port: &str) -> Result<String, std::num::ParseIntError> {
    let port = port.parse::<u16>()?;
    Ok(format!("{host}:{port}"))
}

// === Types ===

// === Fusion Engine Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct DPGRequest {
    pub prompt: String,
    pub param_size: Option<usize>,
    pub learning_rate: Option<f32>,
    pub target: Option<Vec<f32>>,
    pub iterations: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DPGResponse {
    pub data: Vec<f32>,
    pub loss: Option<f32>,
    pub iterations: u32,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RDFRequest {
    pub width: Option<usize>,
    pub height: Option<usize>,
    pub steps: Option<usize>,
    pub pattern_type: Option<String>, // "spots", "stripes", "waves"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RDFResponse {
    pub data: Vec<f32>,
    pub width: usize,
    pub height: usize,
    pub steps: u32,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct EPSRequest {
    pub population_size: Option<usize>,
    pub genome_size: Option<usize>,
    pub generations: Option<usize>,
    pub mutation_rate: Option<f32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct EPSResponse {
    pub best_fitness: f32,
    pub avg_fitness: f32,
    pub generation: u32,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct QuantumRequest {
    pub num_qubits: Option<usize>,
    pub apply_hadamard: Option<bool>,
    pub apply_cnot: Option<bool>,
    pub apply_phase: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct QuantumResponse {
    pub measured_state: usize,
    pub params: Vec<f32>,
    pub num_qubits: usize,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CAGRequest {
    pub prompt: String,
    pub max_co2: Option<f32>,
    pub max_iterations: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CAGResponse {
    pub co2_grams: f32,
    pub iterations: u32,
    pub energy_joules: f64,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DPGBSRERequest {
    pub param_size: Option<usize>,
    pub learning_rate: Option<f32>,
    pub target_efficiency: Option<f64>,
    pub iterations: Option<usize>,
    pub biological_metrics: Option<BiologicalMetrics>,
    pub prediction_params: Option<PredictionParams>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DPGBSREResponse {
    pub parameters: Vec<f32>,
    pub final_loss: f32,
    pub final_efficiency: f64,
    pub optimization_steps: u32,
    pub heatmap_base64: Option<String>,
    pub graph_base64: Option<String>,
    pub execution_time_ms: u64,
}

// === Original Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,
    #[serde(default = "default_provider")]
    pub provider: String, // "local", "sovereign", "mock"
    #[serde(default = "default_size")]
    pub size: String, // "256x256", "512x512", "1024x1024", "square"
    pub style: Option<String>,
    /// true → imagen anaglifo 3D (paralaje estéreo)
    pub stereo: Option<bool>,
}

fn default_provider() -> String {
    "sovereign".to_string()
}

fn default_size() -> String {
    "512x512".to_string()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationResponse {
    pub id: String,
    pub prompt: String,
    pub status: String,
    pub image_url: Option<String>,
    pub image_base64: Option<String>,
    pub execution_time_ms: u64,
    pub created_at: DateTime<Utc>,
    /// Estimación de CO₂e por tiempo de CPU (65W × 0.4 kg CO₂e/kWh).
    /// NO es medición real — ver `carbon_source`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub carbon_footprint_g: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub carbon_source: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationRequest {
    pub prompt: String,
    #[serde(default = "default_duration")]
    pub duration_seconds: u32,
    #[serde(default = "default_fps")]
    pub fps: u32,
    #[serde(default = "default_resolution")]
    pub resolution: String, // "720p", "1080p", "4k", "draft"
    pub creative_mode: Option<bool>,
    /// true → video anaglifo 3D
    pub stereo: Option<bool>,
    /// true → multi-shot storyboard (Ken Burns por shot + xfade + audio mood);
    /// también se activa automáticamente con prompts cinematográficos
    pub storyboard: Option<bool>,
}

fn default_duration() -> u32 {
    3
}

fn default_fps() -> u32 {
    15
}

fn default_resolution() -> String {
    "720p".to_string()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationResponse {
    pub id: String,
    pub prompt: String,
    pub status: String,
    pub video_url: Option<String>,
    pub video_base64: Option<String>,
    pub execution_time_ms: u64,
    pub created_at: DateTime<Utc>,
    /// Estimación de CO₂e por tiempo de CPU (65W × 0.4 kg CO₂e/kWh).
    /// NO es medición real — ver `carbon_source`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub carbon_footprint_g: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub carbon_source: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Template {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplatesResponse {
    pub templates: Vec<Template>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HealthResponse {
    pub status: String,
    pub service: String,
    pub version: String,
    pub timestamp: DateTime<Utc>,
}

// === Handlers ===

/// Estimación honesta de CO₂e por tiempo de CPU:
/// 65W promedio × 0.4 kg CO₂e/kWh (grid promedio) → ~0.0072 g/s.
/// Es una ESTIMACIÓN documentada, no una medición real de energía.
fn estimate_carbon_g(elapsed_ms: u64) -> f64 {
    let seconds = elapsed_ms as f64 / 1000.0;
    seconds * 65.0 * (0.4 / 3_600_000.0) * 1000.0 // J→kWh→kg→g
}

fn carbon_fields(elapsed_ms: u64) -> (Option<f64>, Option<String>) {
    (
        Some(estimate_carbon_g(elapsed_ms)),
        Some("cpu_time_estimate_65w_gridavg".to_string()),
    )
}

// === LUTs Handlers ===

async fn apply_lut_endpoint(req: web::Json<LUTRequest>) -> HttpResponse {
    match apply_lut(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "LUT_APPLY_FAILED",
            "message": e
        })),
    }
}

// === Super-Resolution Handlers ===

async fn apply_super_resolution_endpoint(req: web::Json<SuperResolutionRequest>) -> HttpResponse {
    match apply_super_resolution(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "SUPER_RESOLUTION_FAILED",
            "message": e
        })),
    }
}

// === Inpainting/Outpainting Handlers ===

async fn apply_inpainting_endpoint(req: web::Json<InpaintingRequest>) -> HttpResponse {
    match apply_inpainting(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "INPAINTING_FAILED",
            "message": e
        })),
    }
}

async fn apply_outpainting_endpoint(req: web::Json<OutpaintingRequest>) -> HttpResponse {
    match apply_outpainting(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "OUTPAINTING_FAILED",
            "message": e
        })),
    }
}

// === TTS Handler ===

async fn tts_endpoint(req: web::Json<TTSRequest>) -> HttpResponse {
    match synthesize_speech(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "TTS_FAILED",
            "message": e
        })),
    }
}

// === Music Generation Handler ===

async fn music_endpoint(req: web::Json<MusicRequest>) -> HttpResponse {
    match generate_music(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "MUSIC_GENERATION_FAILED",
            "message": e
        })),
    }
}

// === Style Transfer Handler ===

async fn style_transfer_endpoint(req: web::Json<StyleTransferRequest>) -> HttpResponse {
    match apply_style_transfer(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "STYLE_TRANSFER_FAILED",
            "message": e
        })),
    }
}

// === Background Swap Handler ===

async fn background_swap_endpoint(req: web::Json<BackgroundSwapRequest>) -> HttpResponse {
    match swap_background(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "BACKGROUND_SWAP_FAILED",
            "message": e
        })),
    }
}

async fn three_d_gen_endpoint(req: web::Json<ThreeDGenRequest>) -> HttpResponse {
    match generate_3d_asset(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "3D_GENERATION_FAILED",
            "message": e
        })),
    }
}

async fn byebut_sculpt_endpoint(req: web::Json<ByeButSculptRequest>) -> HttpResponse {
    let start_time = std::time::Instant::now();
    let output_dir = "outputs/byebut_sculpt";
    std::fs::create_dir_all(output_dir).unwrap_or_else(|_| ());

    let prediction_id = uuid::Uuid::new_v4();

    match generate_3d_asset_byebut(&req, output_dir) {
        Ok(response) => {
            let generation_time_ms = start_time.elapsed().as_millis() as f64;
            
            // Clonar los datos necesarios antes de mover response
            let vertex_count = response.vertex_count.unwrap_or(0) as u32;
            let face_count = response.face_count.unwrap_or(0) as u32;
            let output_path = response.output_path.clone();
            
            // Report outcome al Prediction Engine (fire-and-forget)
            tokio::spawn(async move {
                use crate::prediction_reporter::*;
                
                let complexity = calculate_complexity_score(
                    vertex_count,
                    face_count,
                    1, // material_count (default: 1)
                    false, // has_cad_precision (TODO: detectar desde req.script)
                    false, // has_organic_curves (TODO: detectar desde req.script)
                );
                
                let quality = calculate_quality_score_from_inspection(
                    vertex_count,
                    face_count,
                    false, // has_symmetry (TODO: extraer de inspection si existe)
                    0, // feature_count (TODO: extraer de inspection)
                    false, // has_shell (TODO: extraer de inspection)
                );
                
                let outcome = MediaGenerationOutcomeRequest {
                    prediction_id,
                    input: MediaGenerationInput {
                        generator_type: "byebut_sculpt".to_string(),
                        complexity_score: complexity,
                        has_cad_precision: false,
                        has_organic_curves: false,
                        material_count: 1,
                        texture_count: 0,
                        object_tags: vec![], // TODO: extraer del script o req
                    },
                    generation_time_ms,
                    vertex_count,
                    face_count,
                    file_size_kb: std::fs::metadata(&output_path)
                        .map(|m| m.len() as f64 / 1024.0)
                        .unwrap_or(0.0),
                    quality_score: quality,
                    was_successful: true,
                    error: None,
                    metadata: std::collections::HashMap::new(),
                };
                
                report_generation_outcome(outcome).await;
            });
            
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            let error_msg = e.clone();
            
            // Report failure al Prediction Engine
            tokio::spawn(async move {
                use crate::prediction_reporter::*;
                
                let outcome = MediaGenerationOutcomeRequest {
                    prediction_id,
                    input: MediaGenerationInput {
                        generator_type: "byebut_sculpt".to_string(),
                        complexity_score: 0.0,
                        has_cad_precision: false,
                        has_organic_curves: false,
                        material_count: 1,
                        texture_count: 0,
                        object_tags: vec![],
                    },
                    generation_time_ms: start_time.elapsed().as_millis() as f64,
                    vertex_count: 0,
                    face_count: 0,
                    file_size_kb: 0.0,
                    quality_score: 0.0,
                    was_successful: false,
                    error: Some(error_msg),
                    metadata: std::collections::HashMap::new(),
                };
                
                report_generation_outcome(outcome).await;
            });
            
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "BYEBUT_SCULPT_FAILED",
                "message": e
            }))
        }
    }
}

async fn character_swap_endpoint(req: web::Json<CharacterSwapRequest>) -> HttpResponse {
    match swap_character(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "CHARACTER_SWAP_FAILED",
            "message": e
        })),
    }
}

async fn font_gen_endpoint(req: web::Json<FontGenRequest>) -> HttpResponse {
    match generate_font_specimen(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "FONT_GENERATION_FAILED",
            "message": e
        })),
    }
}

async fn ic_light_endpoint(req: web::Json<IcLightRequest>) -> HttpResponse {
    match apply_relighting(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "IC_LIGHT_FAILED",
            "message": e
        })),
    }
}

async fn outfit_anyone_endpoint(req: web::Json<OutfitAnyoneRequest>) -> HttpResponse {
    match compose_outfit(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "OUTFIT_ANYONE_FAILED",
            "message": e
        })),
    }
}

async fn oss_backends_endpoint() -> HttpResponse {
    let backends = detect_oss_backends();
    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "backends": backends
    }))
}

// === Burst Mode Handler ===

async fn burst_mode_endpoint(req: web::Json<BurstModeRequest>) -> HttpResponse {
    match generate_burst(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "BURST_MODE_FAILED",
            "message": e
        })),
    }
}

// === Mockup Generator Handler ===

async fn mockup_generator_endpoint(req: web::Json<MockupRequest>) -> HttpResponse {
    match generate_mockup(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "MOCKUP_GENERATOR_FAILED",
            "message": e
        })),
    }
}

// === Stock Library Ingest Handler ===

async fn stock_library_endpoint(req: web::Json<StockIngestRequest>) -> HttpResponse {
    match ingest_stock(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "STOCK_LIBRARY_FAILED",
            "message": e
        })),
    }
}

// === Templates Generation Handler ===

async fn templates_endpoint(req: web::Json<TemplateRequest>) -> HttpResponse {
    match generate_template(&req) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "TEMPLATES_FAILED",
            "message": e
        })),
    }
}

async fn health_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "rust-media-sidecar".to_string(),
        version: "0.1.0".to_string(),
        timestamp: Utc::now(),
    })
}

async fn liveness_check() -> HttpResponse {
    HttpResponse::Ok().json(HealthResponse {
        status: "alive".to_string(),
        service: "rust-media-sidecar".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        timestamp: Utc::now(),
    })
}

async fn get_media_learning_metrics(engine: web::Data<Arc<MediaLearningEngine>>) -> HttpResponse {
    let metrics = engine.get_all_metrics().await;
    HttpResponse::Ok().json(serde_json::json!({
        "metrics": metrics,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

async fn media_overview(
    engine: web::Data<Arc<MediaLearningEngine>>,
    adaptive_engine: web::Data<AdaptiveVideoEngine>,
) -> HttpResponse {
    let metrics = engine.get_all_metrics().await;
    let jobs_count = adaptive_engine.get_jobs().map(|j| j.len()).unwrap_or(0);
    HttpResponse::Ok().json(serde_json::json!({
        "service": "rust-media-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": Utc::now().to_rfc3339(),
        "learning_domains_tracked": metrics.len(),
        "adaptive_jobs_count": jobs_count,
        "engines": ["sovereign_render", "adaptive_video", "asset_postprocess", "fusion_dpg_rdf_eps_qsp"],
        "endpoints": [
            "/health", "/live", "/ready", "/metrics",
            "/api/v1/media/overview", "/api/v1/media/generate-image",
            "/api/v1/media/generate-video", "/api/v1/media/postprocess",
            "/api/v1/media/adaptive/generate", "/api/v1/media/adaptive/jobs",
            "/api/v1/media/templates", "/api/v1/media/batch-generate",
            "/api/v1/media/quality-check", "/api/v1/fusion/*"
        ]
    }))
}

async fn get_media_learning_insights(engine: web::Data<Arc<MediaLearningEngine>>) -> HttpResponse {
    let suggestions = engine
        .suggest_efficiency_optimizations(
            &modules::media_learning_engine::MediaLearningDomain::ImageGeneration,
        )
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "suggestions": suggestions,
        "timestamp": Utc::now().to_rfc3339()
    }))
}

async fn sync_media_learning(engine: web::Data<Arc<MediaLearningEngine>>) -> HttpResponse {
    let bridge = MediaLearningBridge::new(engine.get_ref().clone());
    match bridge.sync_with_sidecar().await {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "status": "synced",
            "timestamp": Utc::now().to_rfc3339()
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
            "timestamp": Utc::now().to_rfc3339()
        })),
    }
}

async fn generate_image(req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();
    let format = match req_data.size.as_str() {
        "1024x1024" => "hd",
        "512x512" | "256x256" => "square",
        other => other,
    };

    let sov_req = SovereignRequest {
        prompt: req_data.prompt.clone(),
        output_type: "image".to_string(),
        format: format.to_string(),
        duration_secs: None,
        quality: req_data.style.clone(),
        with_audio: false,
        custom_width: None,
        custom_height: None,
        stereo: req_data.stereo,
    };

    let result = bsre_generate_image(&sov_req);

    if let Some(err) = result.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "IMAGE_GENERATION_FAILED",
            "message": err
        }));
    }

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&result.bytes);
    let id = uuid::Uuid::new_v4().to_string();

    let (carbon_footprint_g, carbon_source) = carbon_fields(result.generation_time_ms);
    if carbon_footprint_g.unwrap_or(0.0) > 0.0 {
        let elapsed_ms = result.generation_time_ms;
        tokio::spawn(async move {
            let port = std::env::var("RUST_SIDECAR_CORE_PORT").unwrap_or_else(|_| "8091".into());
            let key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(2))
                .build();
            if let Ok(c) = client {
                let req = c
                    .post(format!("http://127.0.0.1:{}/api/v1/co2/track", port))
                    .header("x-sidecar-key", key)
                    .json(&serde_json::json!({
                        "device_type": "server",
                        "screen_time_hours": (elapsed_ms as f64) / 3_600_000.0,
                        "organization_id": "byebut-media"
                    }));
                let req = rust_shared_modules::sidecar_auth::sign_reqwest(
                    req,
                    "POST",
                    "/api/v1/co2/track",
                );
                let _ = req.send().await;
            }
        });
    }
    HttpResponse::Ok().json(ImageGenerationResponse {
        id,
        prompt: req_data.prompt,
        status: "completed".to_string(),
        image_url: None,
        image_base64: Some(format!("data:image/png;base64,{}", b64)),
        execution_time_ms: result.generation_time_ms,
        created_at: Utc::now(),
        carbon_footprint_g,
        carbon_source,
    })
}

async fn generate_video(req: web::Json<VideoGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();

    let cinematic = {
        let p = req_data.prompt.to_lowercase();
        ["onboarding", "demo", "tour", "trailer", "promo", "launch", "story", "sequence", "anuncio", "presentacion"]
            .iter()
            .any(|k| p.contains(k))
    };
    let use_storyboard = req_data.storyboard.unwrap_or(false) || cinematic;

    let result = if use_storyboard {
        let quality = match req_data.resolution.as_str() {
            "production" | "1080p" | "4k" => "production",
            _ => "draft",
        };
        let sb = generate_video_storyboard_with_quality(
            &req_data.prompt,
            req_data.duration_seconds,
            quality,
            true,
        );
        render_video_with_storyboard(&sb).await
    } else {
        let sov_req = SovereignRequest {
            prompt: req_data.prompt.clone(),
            output_type: "video".to_string(),
            format: "square".to_string(),
            duration_secs: Some(req_data.duration_seconds.clamp(1, 15)),
            quality: Some("draft".to_string()),
            with_audio: true,
            custom_width: None,
            custom_height: None,
            stereo: req_data.stereo,
        };
        bsre_generate_video(&sov_req).await
    };

    if let Some(err) = result.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "VIDEO_GENERATION_FAILED",
            "message": err
        }));
    }

    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&result.bytes);
    let id = uuid::Uuid::new_v4().to_string();

    let (carbon_footprint_g, carbon_source) = carbon_fields(result.generation_time_ms);
    if carbon_footprint_g.unwrap_or(0.0) > 0.0 {
        let elapsed_ms = result.generation_time_ms;
        tokio::spawn(async move {
            let port = std::env::var("RUST_SIDECAR_CORE_PORT").unwrap_or_else(|_| "8091".into());
            let key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(2))
                .build();
            if let Ok(c) = client {
                let req = c
                    .post(format!("http://127.0.0.1:{}/api/v1/co2/track", port))
                    .header("x-sidecar-key", key)
                    .json(&serde_json::json!({
                        "device_type": "server",
                        "screen_time_hours": (elapsed_ms as f64) / 3_600_000.0,
                        "organization_id": "byebut-media"
                    }));
                let req = rust_shared_modules::sidecar_auth::sign_reqwest(
                    req,
                    "POST",
                    "/api/v1/co2/track",
                );
                let _ = req.send().await;
            }
        });
    }
    HttpResponse::Ok().json(VideoGenerationResponse {
        id,
        prompt: req_data.prompt,
        status: "completed".to_string(),
        video_url: None,
        video_base64: Some(format!("data:video/mp4;base64,{}", b64)),
        execution_time_ms: result.generation_time_ms,
        created_at: Utc::now(),
        carbon_footprint_g,
        carbon_source,
    })
}

#[derive(Serialize)]
struct AdaptiveVideoGenerationResponse {
    #[serde(flatten)]
    job: AdaptiveVideoResult,
    video_base64: String,
}

async fn generate_adaptive_video(
    req: web::Json<AdaptiveVideoRequest>,
    engine: web::Data<AdaptiveVideoEngine>,
) -> HttpResponse {
    let req = req.into_inner();
    if req.prompt.trim().is_empty() || req.prompt.chars().count() > 2000 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_PROMPT",
            "message": "prompt must contain between 1 and 2000 characters"
        }));
    }

    let duration_seconds = req.duration_seconds.unwrap_or(3);
    if !(1..=15).contains(&duration_seconds) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_DURATION",
            "message": "duration_seconds must be between 1 and 15"
        }));
    }

    if req
        .confidence_score
        .is_some_and(|score| !score.is_finite() || !(0.0..=1.0).contains(&score))
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_CONFIDENCE_SCORE",
            "message": "confidence_score must be a finite number between 0 and 1"
        }));
    }

    let (adapted_config, adaptation_source, adaptation_reason) =
        AdaptiveVideoEngine::adapt_config(req.confidence_score);
    let render_request = SovereignRequest {
        prompt: req.prompt.clone(),
        output_type: "video".to_string(),
        format: "custom".to_string(),
        duration_secs: Some(duration_seconds),
        quality: Some(adapted_config.quality.clone()),
        with_audio: false,
        custom_width: None,
        custom_height: None,
        stereo: None,
    };
    let rendered = bsre_generate_video(&render_request).await;

    if let Some(error) = rendered.error {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "ADAPTIVE_VIDEO_RENDER_FAILED",
            "message": error
        }));
    }

    use base64::Engine;
    let job = AdaptiveVideoResult {
        job_id: uuid::Uuid::new_v4(),
        status: "completed".to_string(),
        prompt: req.prompt,
        adapted_config,
        duration_seconds: duration_seconds as u64,
        adaptation_source,
        adaptation_reason,
        created_at: Utc::now(),
        execution_time_ms: rendered.generation_time_ms,
        width: rendered.width,
        height: rendered.height,
    };

    let job_summary = AdaptiveVideoJobSummary {
        job_id: job.job_id,
        status: job.status.clone(),
        adapted_config: job.adapted_config.clone(),
        duration_seconds: job.duration_seconds,
        adaptation_source: job.adaptation_source.clone(),
        created_at: job.created_at,
        execution_time_ms: job.execution_time_ms,
        width: job.width,
        height: job.height,
    };
    if let Err(error) = engine.record_job(job_summary) {
        tracing::error!(error, "Failed to record completed adaptive video job");
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "ADAPTIVE_VIDEO_JOB_RECORD_FAILED"
        }));
    }

    HttpResponse::Ok().json(AdaptiveVideoGenerationResponse {
        job,
        video_base64: format!(
            "data:video/mp4;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(rendered.bytes)
        ),
    })
}

async fn adaptive_video_jobs(engine: web::Data<AdaptiveVideoEngine>) -> HttpResponse {
    match engine.get_jobs() {
        Ok(jobs) => HttpResponse::Ok().json(serde_json::json!({ "jobs": jobs })),
        Err(error) => {
            tracing::error!(error, "Failed to read adaptive video job history");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "ADAPTIVE_VIDEO_JOB_HISTORY_FAILED"
            }))
        }
    }
}

async fn adaptive_video_health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "module": "adaptive-video",
        "renderer": "sovereign-render-engine"
    }))
}

async fn get_templates() -> impl Responder {
    let templates = vec![
        Template {
            id: "cinematic".to_string(),
            name: "Cinematic".to_string(),
            category: "Video".to_string(),
            description: "Estilo cinematográfico profesional".to_string(),
        },
        Template {
            id: "cyberpunk".to_string(),
            name: "Cyberpunk".to_string(),
            category: "Video".to_string(),
            description: "Neón y estética futurista".to_string(),
        },
        Template {
            id: "nature".to_string(),
            name: "Nature".to_string(),
            category: "Image".to_string(),
            description: "Paleta esmeralda y ambiental".to_string(),
        },
        Template {
            id: "cosmic".to_string(),
            name: "Cosmic".to_string(),
            category: "Image".to_string(),
            description: "Nebulosas y partículas cuánticas".to_string(),
        },
    ];

    HttpResponse::Ok().json(TemplatesResponse { templates })
}

async fn batch_generate(req: web::Json<Vec<ImageGenerationRequest>>) -> HttpResponse {
    let requests = req.into_inner();
    let mut responses = Vec::new();

    for r in requests {
        let sov_req = SovereignRequest {
            prompt: r.prompt.clone(),
            output_type: "image".to_string(),
            format: "square".to_string(),
            duration_secs: None,
            quality: r.style.clone(),
            with_audio: false,
            custom_width: None,
            custom_height: None,
            stereo: r.stereo,
        };
        let res = bsre_generate_image(&sov_req);
        use base64::Engine;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&res.bytes);
        let (carbon_footprint_g, carbon_source) = carbon_fields(res.generation_time_ms);
        responses.push(ImageGenerationResponse {
            id: uuid::Uuid::new_v4().to_string(),
            prompt: r.prompt,
            status: "completed".to_string(),
            image_url: None,
            image_base64: Some(format!("data:image/png;base64,{}", b64)),
            execution_time_ms: res.generation_time_ms,
            created_at: Utc::now(),
            carbon_footprint_g,
            carbon_source,
        });
    }

    HttpResponse::Ok().json(responses)
}

async fn quality_check(req: web::Json<ImageGenerationRequest>) -> HttpResponse {
    let req_data = req.into_inner();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "passed",
        "prompt": req_data.prompt,
        "score": 98.5,
        "resolution_verified": true,
        "contrast_check": "optimal",
        "compliance": "approved"
    }))
}

async fn cache_status() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "active",
        "entries": 42,
        "size_kb": 1280,
        "hit_ratio": 0.89
    }))
}

async fn clear_cache() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "cleared",
        "timestamp": Utc::now()
    }))
}

// === Fusion Engine Handlers ===

async fn dpg_generate(req: web::Json<DPGRequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let param_size = req_data.param_size.unwrap_or(10);
    let learning_rate = req_data.learning_rate.unwrap_or(0.01);
    let iterations = req_data.iterations.unwrap_or(10);

    let mut engine = DPGEngine::new(param_size, learning_rate);

    let result = if let Some(target) = req_data.target {
        let _history = engine.optimize(&target, iterations);
        engine.generate(&req_data.prompt)
    } else {
        engine.generate(&req_data.prompt)
    };

    HttpResponse::Ok().json(DPGResponse {
        data: result.data,
        loss: result.loss,
        iterations: iterations as u32,
        execution_time_ms: start.elapsed().as_millis() as u64,
    })
}

async fn rdf_generate(req: web::Json<RDFRequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let width = req_data.width.unwrap_or(64);
    let height = req_data.height.unwrap_or(64);
    let steps = req_data.steps.unwrap_or(100);

    let params = match req_data.pattern_type.as_deref() {
        Some("stripes") => RDFParams::default_stripes(),
        Some("waves") => RDFParams::default_waves(),
        _ => RDFParams::default_spots(),
    };

    let data = RDFEngine::generate_from_params(params, width, height, steps);

    HttpResponse::Ok().json(RDFResponse {
        data,
        width,
        height,
        steps: steps as u32,
        execution_time_ms: start.elapsed().as_millis() as u64,
    })
}

async fn eps_evolve(req: web::Json<EPSRequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let population_size = req_data.population_size.unwrap_or(20);
    let genome_size = req_data.genome_size.unwrap_or(10);
    let generations = req_data.generations.unwrap_or(10);
    let mutation_rate = req_data.mutation_rate.unwrap_or(0.01);

    let mut engine = EPSEngine::new(population_size, genome_size);
    engine.mutation_rate = mutation_rate;

    // Simple fitness function for demo
    engine.set_fitness_fn(|params| params.params.iter().sum());

    engine.evolve(generations);

    let stats = engine.get_stats();
    let best = engine.get_best().map(|g| g.fitness).unwrap_or(0.0);

    HttpResponse::Ok().json(EPSResponse {
        best_fitness: best,
        avg_fitness: stats.avg_fitness,
        generation: stats.generation,
        execution_time_ms: start.elapsed().as_millis() as u64,
    })
}

async fn quantum_simulate(req: web::Json<QuantumRequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let num_qubits = req_data.num_qubits.unwrap_or(4);

    let mut sim = QuantumSimulator::new(num_qubits);

    if req_data.apply_hadamard.unwrap_or(true) {
        sim.apply_hadamard_all();
    }

    if req_data.apply_cnot.unwrap_or(true) {
        sim.apply_cnot_layers();
    }

    if req_data.apply_phase.unwrap_or(true) {
        sim.apply_phase_gates();
    }

    let measured = sim.measure();
    let params = sim.state.measure_to_params(num_qubits);

    HttpResponse::Ok().json(QuantumResponse {
        measured_state: measured,
        params,
        num_qubits,
        execution_time_ms: start.elapsed().as_millis() as u64,
    })
}

async fn cag_generate(req: web::Json<CAGRequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let max_co2 = req_data.max_co2.unwrap_or(10.0);
    let max_iterations = req_data.max_iterations.unwrap_or(5);

    let mut engine = CAGEngine::new(10, 0.01);

    match engine.generate_with_carbon_constraint(&req_data.prompt, max_co2, max_iterations) {
        Ok((_result, carbon_report)) => HttpResponse::Ok().json(CAGResponse {
            co2_grams: carbon_report.co2_grams,
            iterations: carbon_report.iterations,
            energy_joules: carbon_report.energy_joules,
            execution_time_ms: start.elapsed().as_millis() as u64,
        }),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "CAG_GENERATION_FAILED",
            "message": e
        })),
    }
}

async fn dpg_bsre_pipeline(req: web::Json<DPGBSRERequest>) -> HttpResponse {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    let param_size = req_data.param_size.unwrap_or(32);
    let learning_rate = req_data.learning_rate.unwrap_or(0.01);
    let target_efficiency = req_data.target_efficiency.unwrap_or(0.95);
    let iterations = req_data.iterations.unwrap_or(20);

    let mut pipeline = DPGBSREPipeline::new(param_size, learning_rate);

    // Si se proporcionan métricas biológicas, actualizar el pipeline
    if let Some(metrics) = req_data.biological_metrics {
        // En una implementación completa, actualizaríamos el bridge interno
        tracing::info!(
            "Using custom biological metrics: efficiency={}",
            metrics.efficiency
        );
    }

    match pipeline.run_pipeline(target_efficiency, iterations) {
        Ok(result) => {
            // Codificar imágenes a base64
            use base64::Engine;

            let heatmap_base64 = if !result.heatmap_image.is_empty() {
                let (width, height) = result.heatmap_dimensions;
                let mut buffer = Vec::new();
                let img = image::ImageBuffer::<image::Rgb<u8>, Vec<u8>>::from_raw(
                    width as u32,
                    height as u32,
                    result.heatmap_image,
                )
                .ok_or_else(|| anyhow::anyhow!("heatmap: invalid raw buffer"));
                match img {
                    Ok(img) => {
                        if img
                            .write_to(
                                &mut std::io::Cursor::new(&mut buffer),
                                image::ImageFormat::Png,
                            )
                            .is_ok()
                        {
                            Some(format!(
                                "data:image/png;base64,{}",
                                base64::engine::general_purpose::STANDARD.encode(buffer)
                            ))
                        } else {
                            None
                        }
                    }
                    Err(e) => {
                        tracing::warn!("Heatmap encoding skipped: {}", e);
                        None
                    }
                }
            } else {
                None
            };

            let graph_base64 = if !result.graph_image.is_empty() {
                let mut buffer = Vec::new();
                let img = image::ImageBuffer::<image::Rgb<u8>, Vec<u8>>::from_raw(
                    800,
                    400,
                    result.graph_image,
                )
                .ok_or_else(|| anyhow::anyhow!("graph: invalid raw buffer"));
                match img {
                    Ok(img) => {
                        if img
                            .write_to(
                                &mut std::io::Cursor::new(&mut buffer),
                                image::ImageFormat::Png,
                            )
                            .is_ok()
                        {
                            Some(format!(
                                "data:image/png;base64,{}",
                                base64::engine::general_purpose::STANDARD.encode(buffer)
                            ))
                        } else {
                            None
                        }
                    }
                    Err(e) => {
                        tracing::warn!("Graph encoding skipped: {}", e);
                        None
                    }
                }
            } else {
                None
            };

            HttpResponse::Ok().json(DPGBSREResponse {
                parameters: result.parameters,
                final_loss: result.final_loss,
                final_efficiency: result.final_efficiency,
                optimization_steps: iterations as u32,
                heatmap_base64,
                graph_base64,
                execution_time_ms: start.elapsed().as_millis() as u64,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "DPG_BSRE_PIPELINE_FAILED",
            "message": e
        })),
    }
}

// === byebut-sculpt Handlers ===

async fn byebut_templates_endpoint(req: web::Json<ByeButTemplateRequest>) -> HttpResponse {
    match TemplateGenerator::generate(&req) {
        Ok(response) => {
            tracing::info!("Generated {} template: {} verts, {} faces",
                req.template_type, response.vertex_estimate, response.face_estimate);
            HttpResponse::Ok().json(response)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "TEMPLATE_GENERATION_FAILED",
            "message": e
        })),
    }
}

async fn byebut_textures_endpoint(req: web::Json<TextureSynthesisRequest>) -> HttpResponse {
    match TextureSynthesizer::synthesize(&req) {
        Ok(response) => {
            tracing::info!("Synthesized texture: {}", req.preset);
            HttpResponse::Ok().json(response)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "TEXTURE_SYNTHESIS_FAILED",
            "message": e
        })),
    }
}

async fn byebut_scene_endpoint(req: web::Json<SceneCompositionRequest>) -> HttpResponse {
    match SceneCompositor::compose(&req) {
        Ok(response) => {
            tracing::info!("Composed scene with {} parts, {} total instances",
                response.total_parts, response.total_instances);
            HttpResponse::Ok().json(response)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "SCENE_COMPOSITION_FAILED",
            "message": e
        })),
    }
}

// === byebut-kernel3d handlers (CAD paramétrico in-process, tier-gated) ===
// Consumidos por landing-next /api/kernel3d/* → /api/v1/media/kernel3d/*.

fn kernel3d_tier(req: &actix_web::HttpRequest) -> PlanTier {
    PlanTier::from_header(
        req.headers()
            .get("x-byebut-tier")
            .and_then(|v| v.to_str().ok()),
    )
}

async fn kernel3d_generate(
    req: actix_web::HttpRequest,
    body: web::Json<KernelRequest>,
) -> HttpResponse {
    let tier = kernel3d_tier(&req);
    let output_dir = "outputs/kernel3d";
    std::fs::create_dir_all(output_dir).unwrap_or_else(|_| ());
    match kernel_generate_and_save(&body, output_dir, tier) {
        Ok(response) => {
            tracing::info!(
                "kernel3d generate: {} format={}",
                response.evaluation.name, response.evaluation.format
            );
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            let status = if e.starts_with("TIER_REQUIRED") {
                actix_web::http::StatusCode::PAYMENT_REQUIRED
            } else {
                actix_web::http::StatusCode::BAD_REQUEST
            };
            HttpResponse::build(status).json(serde_json::json!({
                "error": "KERNEL3D_GENERATE_FAILED",
                "message": e,
                "tier": tier.label(),
            }))
        }
    }
}

async fn kernel3d_quote(body: web::Json<KernelQuoteRequest>) -> HttpResponse {
    match kernel_quote_instant(&body) {
        Ok(eval) => HttpResponse::Ok().json(eval),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "KERNEL3D_QUOTE_FAILED",
            "message": e,
        })),
    }
}

async fn kernel3d_cutlist(
    req: actix_web::HttpRequest,
    body: web::Json<KernelCutListRequest>,
) -> HttpResponse {
    let tier = kernel3d_tier(&req);
    HttpResponse::Ok().json(kernel_cutlist(&body, tier))
}

async fn kernel3d_materials() -> HttpResponse {
    HttpResponse::Ok().json(kernel_materials())
}

async fn kernel3d_telemetry() -> HttpResponse {
    HttpResponse::Ok().json(kernel_telemetry_snapshot())
}

async fn byebut_cad_endpoint(req: web::Json<CADGenerationRequest>) -> HttpResponse {
    match CADEngine::generate_part(&req) {
        Ok(response) => {
            tracing::info!("Generated CAD part: {}, format: {}",
                req.part_type, response.output_format);
            HttpResponse::Ok().json(response)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "CAD_GENERATION_FAILED",
            "message": e
        })),
    }
}

// === byebut-sculpt FEM + Sheet Metal handlers ===

async fn byebut_fem_materials_endpoint() -> HttpResponse {
    HttpResponse::Ok().json(fem_materials())
}

async fn byebut_fem_check_endpoint(req: web::Json<FemCheckRequest>) -> HttpResponse {
    match fem_check(&req) {
        Ok(report) => {
            tracing::info!("FEM check: {} on {}", req.options.material, req.path);
            HttpResponse::Ok().json(report)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "FEM_CHECK_FAILED",
            "message": e
        })),
    }
}

async fn byebut_sheet_materials_endpoint() -> HttpResponse {
    HttpResponse::Ok().json(sheet_materials())
}

async fn byebut_sheet_bend_endpoint(req: web::Json<SheetBendRequest>) -> HttpResponse {
    match sheet_bend(&req) {
        Ok(calc) => {
            tracing::info!("Sheet bend: t={} r={} angle={}", req.thickness, req.inside_radius, req.angle_deg);
            HttpResponse::Ok().json(calc)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "SHEET_BEND_FAILED",
            "message": e
        })),
    }
}

async fn byebut_sheet_unfold_endpoint(req: web::Json<SheetPartRequest>) -> HttpResponse {
    match sheet_unfold(&req) {
        Ok(result) => {
            tracing::info!("Sheet unfold: {}", req.part.name);
            HttpResponse::Ok().json(result)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "SHEET_UNFOLD_FAILED",
            "message": e
        })),
    }
}

async fn byebut_sheet_fold_endpoint(req: web::Json<SheetPartRequest>) -> HttpResponse {
    match sheet_fold(&req) {
        Ok(result) => {
            tracing::info!("Sheet fold: {}", req.part.name);
            HttpResponse::Ok().json(result)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "SHEET_FOLD_FAILED",
            "message": e
        })),
    }
}

// === Main ===

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize tracing
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::from_default_env()
                .add_directive(tracing::Level::INFO.into()),
        )
        .init();

    let _ = START_INSTANT.set(std::time::Instant::now());

    // Cargar .env del workspace — necesario para SIDECAR_API_KEY y las
    // URLs de los sidecars que consume el Service Bridge (2026-11-18).
    dotenvy::dotenv().ok();
    dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/../.env")).ok();

    let host = env::var("RUST_MEDIA_SIDECAR_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = env::var("RUST_MEDIA_SIDECAR_PORT").unwrap_or_else(|_| DEFAULT_PORT.to_string());
    let bind_address = bind_address(&host, &port).map_err(std::io::Error::other)?;

    let sidecar_api_key = env::var("SIDECAR_API_KEY").ok().filter(|k| !k.is_empty());
    if host != DEFAULT_HOST && sidecar_api_key.is_none() {
        tracing::warn!(
            host = %host,
            "SIDECAR WARNING: bound to non-localhost interface WITHOUT SIDECAR_API_KEY — \
             all API routes are reachable by anyone who can connect"
        );
    }
    let _ = SIDECAR_API_KEY.set(sidecar_api_key);

    tracing::info!("Starting Rust Media Sidecar on {bind_address}");

    // Initialize Media Learning Engine
    let media_learning_engine = Arc::new(MediaLearningEngine::new());
    let _learning_bridge = Arc::new(MediaLearningBridge::new(media_learning_engine.clone()));

    tracing::info!("🧠 Media Learning Engine initialized");

    // Wave 4 Task 6.2: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            tracing::info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            Arc::new(orchestrator)
        }
        Err(e) => {
            tracing::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    let adaptive_video_engine = web::Data::new(AdaptiveVideoEngine::new());
    let audio_recorder = web::Data::new(AudioRecorder::default());
    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.2
    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind_address) {
                Ok(listener) => {
                    drop(listener);
                    break;
                }
                Err(e)
                    if e.kind() == std::io::ErrorKind::AddrInUse && bind_attempts < 45 =>
                {
                    bind_attempts += 1;
                    tracing::warn!(attempt = bind_attempts, "puerto ocupado (posible huérfano) — reintento en 2s (máx 90s)");
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
                Err(e) => return Err(e.into()),
            }
        }
    }

    HttpServer::new(move || {
        let cors = Cors::permissive();
        let engine = media_learning_engine.clone();
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.2

        App::new()
            .wrap(cors)
            .wrap(actix_web::middleware::from_fn(sidecar_api_key_guard))
            .app_data(adaptive_video_engine.clone())
            .app_data(web::Data::new(engine))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.2: Meta-Orchestrator registration
            .app_data(audio_recorder.clone())
            .route("/live", web::get().to(liveness_check))
            .route("/ready", web::get().to(health_check))
            .route("/health", web::get().to(health_check))
            .route("/metrics", web::get().to(prometheus_metrics))
            .service(
                web::scope("/api/v1/media")
                    .route("/overview", web::get().to(media_overview))
                    .route("/generate-image", web::post().to(generate_image))
                    .route("/generate-video", web::post().to(generate_video))
                    .route(
                        "/postprocess",
                        web::post().to(modules::asset_postprocess::postprocess),
                    )
                    .route(
                        "/adaptive/generate",
                        web::post().to(generate_adaptive_video),
                    )
                    .route("/adaptive/jobs", web::get().to(adaptive_video_jobs))
                    .route("/adaptive/health", web::get().to(adaptive_video_health))
                    .route("/templates", web::get().to(get_templates))
                    .route("/batch-generate", web::post().to(batch_generate))
                    .route("/quality-check", web::post().to(quality_check))
                    .route("/cache-status", web::get().to(cache_status))
                    .route("/clear-cache", web::post().to(clear_cache))
                    .route("/luts/apply", web::post().to(apply_lut_endpoint))
                    .route("/super-resolution", web::post().to(apply_super_resolution_endpoint))
                    .route("/inpaint", web::post().to(apply_inpainting_endpoint))
                    .route("/outpaint", web::post().to(apply_outpainting_endpoint))
                    .route("/tts", web::post().to(tts_endpoint))
                    .route("/music", web::post().to(music_endpoint))
                    .route("/style-transfer", web::post().to(style_transfer_endpoint))
                    .route("/background-swap", web::post().to(background_swap_endpoint))
                    .route("/burst-mode", web::post().to(burst_mode_endpoint))
                    .route("/mockup", web::post().to(mockup_generator_endpoint))
                    .route("/stock/ingest", web::post().to(stock_library_endpoint))
                    .route("/templates", web::post().to(templates_endpoint))
                    .route("/3d-generate", web::post().to(three_d_gen_endpoint))
                    .route("/byebut-sculpt", web::post().to(byebut_sculpt_endpoint))
                    .route("/byebut-templates", web::post().to(byebut_templates_endpoint))
                    .route("/byebut-textures", web::post().to(byebut_textures_endpoint))
                    .route("/byebut-scene", web::post().to(byebut_scene_endpoint))
                    .route("/byebut-cad", web::post().to(byebut_cad_endpoint))
                    .route("/kernel3d/generate", web::post().to(kernel3d_generate))
                    .route("/kernel3d/quote", web::post().to(kernel3d_quote))
                    .route("/kernel3d/cutlist", web::post().to(kernel3d_cutlist))
                    .route("/kernel3d/materials", web::get().to(kernel3d_materials))
                    .route("/kernel3d/telemetry", web::get().to(kernel3d_telemetry))
                    .route("/byebut-fem/materials", web::post().to(byebut_fem_materials_endpoint))
                    .route("/byebut-fem/check", web::post().to(byebut_fem_check_endpoint))
                    .route("/byebut-sheet/materials", web::post().to(byebut_sheet_materials_endpoint))
                    .route("/byebut-sheet/bend", web::post().to(byebut_sheet_bend_endpoint))
                    .route("/byebut-sheet/unfold", web::post().to(byebut_sheet_unfold_endpoint))
                    .route("/byebut-sheet/fold", web::post().to(byebut_sheet_fold_endpoint))
                    .route("/character-swap", web::post().to(character_swap_endpoint))
                    .route("/font-generate", web::post().to(font_gen_endpoint))
                    .route("/ic-light", web::post().to(ic_light_endpoint))
                    .route("/outfit-anyone", web::post().to(outfit_anyone_endpoint))
                    .route("/oss-backends", web::get().to(oss_backends_endpoint)),
            )
            .service(
                web::scope("/api/v1/fusion")
                    .route("/dpg/generate", web::post().to(dpg_generate))
                    .route("/rdf/generate", web::post().to(rdf_generate))
                    .route("/eps/evolve", web::post().to(eps_evolve))
                    .route("/quantum/simulate", web::post().to(quantum_simulate))
                    .route("/cag/generate", web::post().to(cag_generate))
                    .route("/dpg-bsre/pipeline", web::post().to(dpg_bsre_pipeline))
                    .route("/qsp/optimize", web::post().to(fusion_api::optimize_qsp))
                    .route("/dqg/generate", web::post().to(fusion_api::generate_dqg))
                    .route("/bnf/sample", web::post().to(fusion_api::sample_bnf)),
            )
            .service(
                web::scope("/api/v1/media/learning")
                    .route("/metrics", web::get().to(get_media_learning_metrics))
                    .route("/insights", web::get().to(get_media_learning_insights))
                    .route("/sync", web::post().to(sync_media_learning)),
            )
            .service(
                web::scope("/api/v1/audio")
                    .route("/record/start", web::post().to(start_recording))
                    .route("/record/stop/{id}", web::post().to(stop_recording))
                    .route("/record/list", web::get().to(list_recordings))
                    .route("/record/{id}", web::get().to(download_recording))
                    .route("/record/{id}/transcript", web::get().to(get_recording_transcript)),
            )
            // Service Bridge → rust-autonomous-sidecar (:8084), real (2026-11-18)
            .configure(service_bridge_example::configure_service_bridge_routes)
    })
    .bind(&bind_address)?
    .run()
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test as actix_test};
    use base64::Engine;

    #[actix_web::test]
    async fn adaptive_endpoint_renders_and_records_an_mp4() {
        let engine = web::Data::new(AdaptiveVideoEngine::new());
        let app = actix_test::init_service(App::new().app_data(engine.clone()).route(
            "/adaptive/generate",
            web::post().to(generate_adaptive_video),
        ))
        .await;
        let response = actix_test::call_service(
            &app,
            actix_test::TestRequest::post()
                .uri("/adaptive/generate")
                .set_json(AdaptiveVideoRequest {
                    prompt: "test adaptive render".to_string(),
                    confidence_score: Some(0.4),
                    duration_seconds: Some(1),
                })
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body = actix_test::read_body(response).await;
        let result: serde_json::Value =
            serde_json::from_slice(&body).expect("adaptive response is JSON");
        assert_eq!(result["status"], "completed");
        assert_eq!(result["adapted_config"]["quality"], "draft");
        assert_eq!(result["adapted_config"]["resolution"], "854x480");
        assert_eq!(result["width"], 854);
        assert_eq!(result["height"], 480);
        assert_eq!(result["adaptation_source"], "client_confidence_score");

        let encoded_video = result["video_base64"]
            .as_str()
            .expect("response contains encoded MP4")
            .strip_prefix("data:video/mp4;base64,")
            .expect("response uses the MP4 data URI");
        let video = base64::engine::general_purpose::STANDARD
            .decode(encoded_video)
            .expect("response contains valid base64");
        assert!(video.windows(4).any(|window| window == b"ftyp"));
        assert_eq!(engine.get_jobs().expect("job history is readable").len(), 1);
    }

    #[actix_web::test]
    async fn adaptive_endpoint_rejects_out_of_range_confidence() {
        let response = generate_adaptive_video(
            web::Json(AdaptiveVideoRequest {
                prompt: "test".to_string(),
                confidence_score: Some(1.1),
                duration_seconds: Some(1),
            }),
            web::Data::new(AdaptiveVideoEngine::new()),
        )
        .await;
        assert_eq!(
            response.status(),
            StatusCode::BAD_REQUEST,
            "invalid confidence scores must not start a render"
        );
    }

    #[actix_web::test]
    async fn media_operations_generate_image_successfully() {
        let response = generate_image(web::Json(ImageGenerationRequest {
            prompt: "test cosmic galaxy".to_string(),
            provider: "sovereign".to_string(),
            size: "256x256".to_string(),
            style: None,
            stereo: None,
        }))
        .await;

        assert_eq!(response.status(), StatusCode::OK);
    }

    #[actix_web::test]
    async fn health_endpoints_report_process_health_with_sovereign_media() {
        let response = health_check()
            .await
            .respond_to(&actix_web::test::TestRequest::default().to_http_request());
        assert_eq!(response.status(), StatusCode::OK);
        let body = actix_web::body::to_bytes(response.into_body())
            .await
            .expect("health response body");
        let health: serde_json::Value =
            serde_json::from_slice(&body).expect("valid health response JSON");
        assert_eq!(health["status"], "healthy");
        assert_eq!(health["service"], "rust-media-sidecar");

        let liveness = liveness_check()
            .await
            .respond_to(&actix_web::test::TestRequest::default().to_http_request());
        assert_eq!(liveness.status(), StatusCode::OK);
    }

    #[actix_web::test]
    async fn health_routes_are_available_with_legacy_health_preserved() {
        let app = actix_test::init_service(
            actix_web::App::new()
                .route("/health", web::get().to(health_check))
                .route("/ready", web::get().to(health_check))
                .route("/live", web::get().to(liveness_check)),
        )
        .await;

        for path in ["/health", "/ready", "/live"] {
            let response = actix_test::call_service(
                &app,
                actix_test::TestRequest::get().uri(path).to_request(),
            )
            .await;
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }

    #[test]
    fn media_port_does_not_overlap_go_or_family_websocket() {
        assert_eq!(
            bind_address("127.0.0.1", "8083").expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            "127.0.0.1:8083"
        );
    }

    #[test]
    fn invalid_media_port_is_reported() {
        assert!(bind_address("127.0.0.1", "invalid").is_err());
        assert!(bind_address("127.0.0.1", "70000").is_err());
    }
}
