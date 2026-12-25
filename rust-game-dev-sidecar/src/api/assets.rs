//! Assets API - General asset generation endpoints
//!
//! POST /api/v1/assets/generate → delega en AssetGenerator → media-sidecar:8083 (DPG)
//! GET  /api/v1/assets/{id}     → metadata del asset generado (store en memoria)
//! GET  /api/v1/assets/formats  → formatos soportados
//!
//! El asset_data (base64) se devuelve en el POST; el GET sirve metadata.
//! Store volátil: se pierde al reiniciar el sidecar (los assets pesados viven
//! del lado de media-sidecar).

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tracing::{info, warn};

use crate::api::history::HistoryStore;
use crate::modules::asset_generator::{
    AssetGenerationRequest as GeneratorRequest, AssetGenerator, PostOp, PostprocessCellMeta,
};
use crate::services::ServiceBridge;

#[derive(Debug, Deserialize, Serialize)]
pub struct AssetGenerationRequest {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub engine: String, // "unity", "unreal", "godot"
    pub custom_width: Option<u32>,
    pub custom_height: Option<u32>,
    /// Género del juego — activa ops advisory del playbook si no hay
    /// `postprocess` explícito (docs/GAME_GENRE_PLAYBOOKS.md).
    #[serde(default)]
    pub genre: Option<String>,
    /// Ops de postproceso explícitas (mismo contrato que
    /// POST :8083/api/v1/media/postprocess).
    #[serde(default)]
    pub postprocess: Option<Vec<PostOp>>,
}

#[derive(Debug, Serialize, Clone)]
pub struct AssetGenerationResponse {
    pub success: bool,
    pub asset_id: String,
    pub asset_url: Option<String>,
    pub asset_data: Option<String>, // Base64 encoded
    pub metadata: Option<AssetMetadata>,
    pub error: Option<String>,
    /// Ops de postproceso aplicadas por el asset-forge (proveniencia).
    #[serde(default)]
    pub ops_applied: Vec<String>,
    /// Solo si el pipeline cortó en slice_grid: PNGs por celda.
    #[serde(default)]
    pub cells: Option<Vec<String>>,
    #[serde(default)]
    pub cells_meta: Option<Vec<PostprocessCellMeta>>,
    #[serde(default)]
    pub postprocess_error: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
pub struct AssetMetadata {
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub size_bytes: u64,
    pub carbon_footprint_g: f64,
    /// Proveniencia de la estimación de CO₂: "media-sidecar:<src>" si el
    /// número nació en el media-sidecar, "game-dev-estimate" si es local.
    #[serde(default)]
    pub carbon_source: String,
    pub engine: String,
    pub created_at: String,
}

#[derive(Debug, Clone)]
pub struct StoredAsset {
    pub metadata: AssetMetadata,
}

/// Store volátil de metadata de assets generados en esta sesión.
#[derive(Default)]
pub struct AssetStore {
    inner: Mutex<HashMap<String, StoredAsset>>,
}

impl AssetStore {
    pub fn insert(&self, asset_id: &str, metadata: AssetMetadata) {
        if let Ok(mut map) = self.inner.lock() {
            map.insert(asset_id.to_string(), StoredAsset { metadata });
        }
    }

    pub fn get(&self, asset_id: &str) -> Option<StoredAsset> {
        self.inner.lock().ok()?.get(asset_id).cloned()
    }
}

// --- Manifest de proveniencia ---

/// Entrada de proveniencia de un asset generado (licensing/auditoría).
#[derive(Debug, Serialize, Clone)]
pub struct AssetManifestEntry {
    pub asset_id: String,
    pub prompt: String,
    pub engine: String,
    pub output_type: String,
    pub format: String,
    pub quality: String,
    pub width: u32,
    pub height: u32,
    pub size_bytes: u64,
    pub carbon_footprint_g: f64,
    #[serde(default)]
    pub carbon_source: String,
    pub generation_time_ms: u64,
    pub created_at: String,
    pub provider: String,
    /// Ops de postproceso aplicadas (proveniencia asset-forge).
    #[serde(default)]
    pub ops_applied: Vec<String>,
}

/// Store en memoria del manifest + persistencia JSONL opcional
/// (env BYEBUT_GAME_DEV_MANIFEST_PATH, append por línea).
#[derive(Default)]
pub struct AssetManifest {
    inner: Mutex<Vec<AssetManifestEntry>>,
    path: Option<std::path::PathBuf>,
}

impl AssetManifest {
    pub fn new() -> Self {
        let path = std::env::var("BYEBUT_GAME_DEV_MANIFEST_PATH")
            .ok()
            .filter(|p| !p.trim().is_empty())
            .map(std::path::PathBuf::from);
        Self {
            inner: Mutex::new(Vec::new()),
            path,
        }
    }

    pub fn record(&self, entry: AssetManifestEntry) {
        if let Ok(mut v) = self.inner.lock() {
            v.push(entry.clone());
        }
        if let Some(path) = &self.path {
            append_manifest_jsonl(path, &entry);
        }
    }

    pub fn list(&self) -> Vec<AssetManifestEntry> {
        self.inner.lock().map(|v| v.clone()).unwrap_or_default()
    }

    /// Última entrada registrada para un asset_id (los ids son únicos por
    /// generación, pero por las dudas devolvemos la más reciente).
    pub fn get(&self, asset_id: &str) -> Option<AssetManifestEntry> {
        self.inner
            .lock()
            .ok()?
            .iter()
            .rev()
            .find(|e| e.asset_id == asset_id)
            .cloned()
    }
}

fn append_manifest_jsonl(path: &std::path::PathBuf, entry: &AssetManifestEntry) {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                warn!("[Manifest] No se pudo crear dir {:?}: {}", parent, e);
                return;
            }
        }
    }
    let line = match serde_json::to_string(entry) {
        Ok(l) => l,
        Err(e) => {
            warn!("[Manifest] Serialize error: {}", e);
            return;
        }
    };
    use std::io::Write;
    match std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
    {
        Ok(mut f) => {
            if let Err(e) = writeln!(f, "{}", line) {
                warn!("[Manifest] Write error {:?}: {}", path, e);
            }
        }
        Err(e) => warn!("[Manifest] Open error {:?}: {}", path, e),
    }
}

pub async fn generate_asset(
    req: web::Json<AssetGenerationRequest>,
    store: web::Data<Arc<AssetStore>>,
    manifest: web::Data<Arc<AssetManifest>>,
    history: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    info!(
        "[AssetsAPI] Generate request: engine='{}', format='{}', prompt='{}'",
        req.engine, req.format, req.prompt
    );

    let generator = AssetGenerator::new(ServiceBridge::new());
    let generator_request = GeneratorRequest {
        prompt: req.prompt.clone(),
        output_type: req.output_type.clone(),
        format: req.format.clone(),
        quality: req.quality.clone(),
        custom_width: req.custom_width,
        custom_height: req.custom_height,
        genre: req.genre.clone(),
        postprocess: req.postprocess.clone(),
    };

    match generator.generate(generator_request).await {
        Ok(resp) => {
            let size_bytes = resp
                .asset_data
                .as_ref()
                .map(|d| (d.len() as f64 * 0.75) as u64) // base64 → bytes aprox
                .unwrap_or(0);
            let metadata = AssetMetadata {
                width: resp.width,
                height: resp.height,
                format: req.format.clone(),
                size_bytes,
                carbon_footprint_g: resp.carbon_footprint_g,
                carbon_source: resp.carbon_source.clone(),
                engine: req.engine.clone(),
                created_at: chrono::Utc::now().to_rfc3339(),
            };
            store.insert(&resp.asset_id, metadata.clone());

            if resp.success {
                if resp.carbon_footprint_g > 0.0 {
                    let elapsed_ms = resp.generation_time_ms;
                    tokio::spawn(async move {
                        let port = std::env::var("RUST_SIDECAR_CORE_PORT")
                            .unwrap_or_else(|_| "8091".into());
                        let key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
                        if let Ok(c) = reqwest::Client::builder()
                            .timeout(std::time::Duration::from_secs(2))
                            .build()
                        {
                            let req = c
                                .post(format!("http://127.0.0.1:{}/api/v1/co2/track", port))
                                .header("x-sidecar-key", key)
                                .json(&serde_json::json!({
                                    "device_type": "server",
                                    "screen_time_hours": (elapsed_ms as f64) / 3_600_000.0,
                                    "organization_id": "byebut-game-dev"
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
                // Proveniencia: prompt + params + métricas de generación.
                manifest.record(AssetManifestEntry {
                    asset_id: resp.asset_id.clone(),
                    prompt: req.prompt.clone(),
                    engine: req.engine.clone(),
                    output_type: req.output_type.clone(),
                    format: req.format.clone(),
                    quality: req.quality.clone(),
                    width: resp.width,
                    height: resp.height,
                    size_bytes,
                    carbon_footprint_g: resp.carbon_footprint_g,
                    carbon_source: resp.carbon_source.clone(),
                    generation_time_ms: resp.generation_time_ms,
                    created_at: metadata.created_at.clone(),
                    provider: "media-sidecar:8083".to_string(),
                    ops_applied: resp.ops_applied.clone(),
                });
            }

            // Historial: NO se guarda asset_data (~1MB) — solo metadata.
            let request_json = serde_json::to_value(&*req).unwrap_or_default();
            history.record(
                "asset",
                &truncate(&req.prompt, 160),
                request_json,
                size_bytes,
                resp.success,
                None,
                Some(resp.asset_id.clone()),
            );

            HttpResponse::Ok().json(AssetGenerationResponse {
                success: resp.success,
                asset_id: resp.asset_id,
                asset_url: None,
                asset_data: resp.asset_data,
                metadata: Some(metadata),
                error: if resp.success {
                    None
                } else {
                    Some("media-sidecar generation failed".to_string())
                },
                ops_applied: resp.ops_applied,
                cells: resp.cells,
                cells_meta: resp.cells_meta,
                postprocess_error: resp.postprocess_error,
            })
        }
        Err(e) => {
            let msg = e.to_string();
            warn!("[AssetsAPI] Generation error: {}", msg);
            let request_json = serde_json::to_value(&*req).unwrap_or_default();
            history.record(
                "asset",
                &truncate(&req.prompt, 160),
                request_json,
                0,
                false,
                None,
                None,
            );
            HttpResponse::InternalServerError().json(AssetGenerationResponse {
                success: false,
                asset_id: uuid::Uuid::new_v4().to_string(),
                asset_url: None,
                asset_data: None,
                metadata: None,
                error: Some(msg),
                ops_applied: Vec::new(),
                cells: None,
                cells_meta: None,
                postprocess_error: None,
            })
        }
    }
}

pub async fn get_asset(
    asset_id: web::Path<String>,
    store: web::Data<Arc<AssetStore>>,
) -> impl Responder {
    let asset_id = asset_id.into_inner();
    match store.get(&asset_id) {
        Some(stored) => HttpResponse::Ok().json(serde_json::json!({
            "asset_id": asset_id,
            "metadata": stored.metadata,
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "ASSET_NOT_FOUND",
            "asset_id": asset_id,
            "message": "Asset not found in this sidecar session (store is in-memory)."
        })),
    }
}

// --- Manifest endpoints ---

pub async fn get_manifest(manifest: web::Data<Arc<AssetManifest>>) -> impl Responder {
    let assets = manifest.list();
    let total = assets.len();
    HttpResponse::Ok().json(serde_json::json!({
        "assets": assets,
        "total": total,
    }))
}

pub async fn get_asset_manifest(
    asset_id: web::Path<String>,
    manifest: web::Data<Arc<AssetManifest>>,
) -> impl Responder {
    let asset_id = asset_id.into_inner();
    match manifest.get(&asset_id) {
        Some(entry) => HttpResponse::Ok().json(entry),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "MANIFEST_ENTRY_NOT_FOUND",
            "asset_id": asset_id,
        })),
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

pub fn configure_assets_routes(cfg: &mut web::ServiceConfig) {
    // OJO: "/manifest" y "/{asset_id}/manifest" van ANTES de "/{asset_id}"
    // (un solo segmento matchearía asset_id="manifest").
    cfg.route("/generate", web::post().to(generate_asset))
        .route("/manifest", web::get().to(get_manifest))
        .route("/{asset_id}/manifest", web::get().to(get_asset_manifest))
        .route("/{asset_id}", web::get().to(get_asset))
        .route("/formats", web::get().to(supported_formats));
}

async fn supported_formats() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "formats": ["square", "hd", "portrait", "story", "custom"],
        "output_types": ["image", "video"],
        "qualities": ["draft", "standard", "cinematic"]
    }))
}
