# Sovereign Media Generation - Rust Architecture

> **Documento point-in-time** — la fecha del nombre/título es la del análisis. El estado volátil actual del sistema vive en `docs/STATE.md`; este archivo queda como registro histórico.

**Fecha**: 2026-11-02
**Repositorio**: rust-media-sidecar (puerto 8083)
**Arquitectura**: Modular, plugin-based, multi-engine

---

## 1. Arquitectura General

### 1.1 Principios de Diseño

1. **Sovereignty First**: Zero dependencias externas para inference (models pueden descargarse on-demand pero corren local)
2. **Modular Plugin System**: Cada engine (BSRE, Quartz, 3DGS) es un crate separado
3. **Fallback Chain**: Si un engine falla, automáticamente fallback al siguiente
4. **Storage Abstraction**: Abstracción sobre Supabase Storage / Local filesystem
5. **GPU Abstraction**: WGPU cross-platform (Vulkan, Metal, DirectX, WebGPU)
6. **Job Queue Async**: Video generation y training son operaciones asíncronas

### 1.2 Diagrama de Arquitectura

```
┌─────────────────────────────────────────────────────────────────┐
│                    Express Server (puerto 3002)                  │
│                 server/routes/neural_media.ts                     │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTP/REST
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│              rust-media-sidecar (puerto 8083)                     │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              API Layer (Actix-Web)                       │  │
│  │  - /api/v1/media/generate-image                          │  │
│  │  - /api/v1/media/generate-video                          │  │
│  │  - /api/v1/media/3dgs/render                             │  │
│  │  - /api/v1/media/jobs/:id                                │  │
│  └───────────────────────────┬──────────────────────────────┘  │
│                              │                                   │
│  ┌───────────────────────────▼──────────────────────────────┐  │
│  │              Engine Router (Trait-based)                 │  │
│  │  - Provider selector (bsre | quartz-sd15 | quartz-sdxl)  │  │
│  │  - Fallback chain (high → medium → low quality)          │  │
│  │  - Health checks per engine                              │  │
│  └───────────────────────────┬──────────────────────────────┘  │
│                              │                                   │
│         ┌────────────────────┼────────────────────┐             │
│         ▼                    ▼                    ▼             │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐      │
│  │  BSRE Engine │     │ Quartz Engine│     │  3DGS Engine │      │
│  │  (existing) │     │   (new)     │     │   (new)     │      │
│  └─────────────┘     └─────────────┘     └─────────────┘      │
│         │                    │                    │             │
│         ▼                    ▼                    ▼             │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐      │
│  │ procedural  │     │   GGUF      │     │   WGPU      │      │
│  │  math       │     │   models    │     │   shaders   │      │
│  └─────────────┘     └─────────────┘     └─────────────┘      │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Storage Layer                                │  │
│  │  - Supabase Storage client                               │  │
│  │  - Local filesystem cache (/models/, /static/media/)     │  │
│  │  - CDN URL generation                                    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Job Queue (Async)                           │  │
│  │  - Tokio task scheduler                                  │  │
│  │  - Job state persistence (Redis/SQLite)                 │  │
│  │  - Progress tracking (SSE/WebSocket)                    │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Engine Trait Definition

### 2.1 Core Trait

```rust
// src/engines/mod.rs

use async_trait::async_trait;
use std::path::PathBuf;

/// Common trait for all media generation engines
#[async_trait]
pub trait MediaEngine: Send + Sync {
    /// Engine identifier (e.g., "bsre", "quartz-sd15", "quartz-sdxl")
    fn engine_id(&self) -> &'static str;

    /// Check if engine is available (models downloaded, GPU ready, etc.)
    async fn is_available(&self) -> Result<bool, EngineError>;

    /// Health check with latency measurement
    async fn health_check(&self) -> EngineHealth;

    /// Estimated latency for generation (ms)
    fn estimated_latency_ms(&self) -> u64;

    /// Estimated VRAM usage (MB)
    fn estimated_vram_mb(&self) -> u64;
}

/// Image generation trait
#[async_trait]
pub trait ImageEngine: MediaEngine {
    /// Generate image from prompt
    async fn generate_image(
        &self,
        request: ImageGenerationRequest,
    ) -> Result<ImageGenerationResult, EngineError>;

    /// Get supported resolutions
    fn supported_resolutions(&self) -> Vec<(u32, u32)>;
}

/// Video generation trait
#[async_trait]
pub trait VideoEngine: MediaEngine {
    /// Generate video from prompt (async, returns job ID)
    async fn generate_video(
        &self,
        request: VideoGenerationRequest,
    ) -> Result<JobId, EngineError>;

    /// Get job status
    async fn get_job_status(&self, job_id: JobId) -> Result<JobStatus, EngineError>;

    /// Cancel job
    async fn cancel_job(&self, job_id: JobId) -> Result<(), EngineError>;
}

/// 3D rendering trait
#[async_trait]
pub trait Render3DEngine: MediaEngine {
    /// Render 3D scene from model file
    async fn render_3d(
        &self,
        request: Render3DRequest,
    ) -> Result<Render3DResult, EngineError>;

    /// Get supported model formats
    fn supported_formats(&self) -> Vec<&'static str>;
}
```

### 2.2 Error Types

```rust
// src/engines/error.rs

use thiserror::Error;

#[derive(Error, Debug)]
pub enum EngineError {
    #[error("Engine not available: {0}")]
    NotAvailable(String),

    #[error("Model not found: {0}")]
    ModelNotFound(String),

    #[error("GPU not available: {0}")]
    GpuNotAvailable(String),

    #[error("Generation failed: {0}")]
    GenerationFailed(String),

    #[error("Storage error: {0}")]
    StorageError(#[from] StorageError),

    #[error("Job not found: {0}")]
    JobNotFound(JobId),

    #[error("Invalid request: {0}")]
    InvalidRequest(String),
}

#[derive(Error, Debug)]
pub enum StorageError {
    #[error("Upload failed: {0}")]
    UploadFailed(String),

    #[error("Download failed: {0}")]
    DownloadFailed(String),

    #[error("Cache miss: {0}")]
    CacheMiss(String),
}
```

### 2.3 Request/Response Types

```rust
// src/engines/types.rs

use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub type JobId = Uuid;

#[derive(Debug, Clone, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,
    pub negative_prompt: Option<String>,
    pub width: u32,
    pub height: u32,
    pub seed: Option<u64>,
    pub steps: Option<u32>,
    pub guidance_scale: Option<f32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImageGenerationResult {
    pub image_url: String,
    pub image_path: PathBuf,
    pub generation_time_ms: u64,
    pub engine_used: String,
    pub seed: u64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct VideoGenerationRequest {
    pub prompt: String,
    pub duration_seconds: u32,
    pub resolution: VideoResolution,
    pub fps: u32,
    pub seed: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VideoResolution {
    P480,
    P720,
    P1080,
}

#[derive(Debug, Clone, Serialize)]
pub struct JobStatus {
    pub job_id: JobId,
    pub status: JobState,
    pub progress_percent: u8,
    pub result: Option<VideoGenerationResult>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    Queued,
    Processing,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize)]
pub struct VideoGenerationResult {
    pub video_url: String,
    pub video_path: PathBuf,
    pub generation_time_ms: u64,
    pub engine_used: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Render3DRequest {
    pub model_url: String,
    pub camera: CameraConfig,
    pub resolution: (u32, u32),
}

#[derive(Debug, Clone, Deserialize)]
pub struct CameraConfig {
    pub position: [f32; 3],
    pub target: [f32; 3],
    pub up: [f32; 3],
    pub fov: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Render3DResult {
    pub image_url: String,
    pub image_path: PathBuf,
    pub render_time_ms: u64,
    pub engine_used: String,
}
```

---

## 3. Engine Implementations

### 3.1 BSRE Engine (Enhanced)

```rust
// src/engines/bsre/mod.rs

use super::{ImageEngine, MediaEngine, ImageGenerationRequest, ImageGenerationResult, EngineError, EngineHealth};
use crate::storage::StorageManager;
use rust_media_sidecar::sovereign_render_engine::BSREngine;

pub struct BSREngine {
    engine: BSREngine,
    storage: StorageManager,
}

impl BSREngine {
    pub fn new(storage: StorageManager) -> Self {
        Self {
            engine: BSREngine::new(),
            storage,
        }
    }
}

#[async_trait]
impl MediaEngine for BSREngine {
    fn engine_id(&self) -> &'static str {
        "bsre"
    }

    async fn is_available(&self) -> Result<bool, EngineError> {
        // BSRE is always available (pure CPU, no models)
        Ok(true)
    }

    async fn health_check(&self) -> EngineHealth {
        EngineHealth {
            engine_id: self.engine_id().to_string(),
            status: "healthy".to_string(),
            latency_ms: 10, // Extremely fast
            vram_mb: 0,     // CPU-only
        }
    }

    fn estimated_latency_ms(&self) -> u64 {
        50 // <50ms per image
    }

    fn estimated_vram_mb(&self) -> u64 {
        0 // CPU-only
    }
}

#[async_trait]
impl ImageEngine for BSREngine {
    async fn generate_image(
        &self,
        request: ImageGenerationRequest,
    ) -> Result<ImageGenerationResult, EngineError> {
        let start = std::time::Instant::now();

        // Generate procedural image
        let image_data = self.engine.generate(
            &request.prompt,
            request.width,
            request.height,
            request.seed.unwrap_or_else(|| rand::random()),
        )?;

        // Save to temporary file
        let temp_path = self.storage.save_temp_image(&image_data).await?;

        // Upload to Supabase Storage
        let image_url = self.storage.upload_image(&temp_path).await?;

        Ok(ImageGenerationResult {
            image_url,
            image_path: temp_path,
            generation_time_ms: start.elapsed().as_millis() as u64,
            engine_used: self.engine_id().to_string(),
            seed: request.seed.unwrap_or(0),
        })
    }

    fn supported_resolutions(&self) -> Vec<(u32, u32)> {
        vec![
            (512, 512),
            (1024, 1024),
            (1920, 1080),
        ]
    }
}
```

### 3.2 Quartz Engine (SD1.5/SDXL)

```rust
// src/engines/quartz/mod.rs

use super::{ImageEngine, VideoEngine, MediaEngine, ImageGenerationRequest, ImageGenerationResult,
            VideoGenerationRequest, JobId, JobStatus, EngineError, EngineHealth};
use crate::storage::StorageManager;
use crate::job_queue::JobQueue;

/// Quartz engine wrapper
///
/// This engine wraps the SaientAI/saient-quartz runtime.
/// Quartz is a pure Rust runtime for SD1.5/SDXL and Wan2.1 T2V.
pub struct QuartzEngine {
    storage: StorageManager,
    job_queue: JobQueue,
    model_path: PathBuf,
    model_type: QuartzModelType,
}

#[derive(Debug, Clone, Copy)]
pub enum QuartzModelType {
    SD15,
    SDXL,
    Wan21T2V,
}

impl QuartzEngine {
    pub fn new(
        storage: StorageManager,
        job_queue: JobQueue,
        model_type: QuartzModelType,
    ) -> Result<Self, EngineError> {
        let model_path = match model_type {
            QuartzModelType::SD15 => PathBuf::from("/models/sd15"),
            QuartzModelType::SDXL => PathBuf::from("/models/sdxl"),
            QuartzModelType::Wan21T2V => PathBuf::from("/models/wan21-t2v"),
        };

        // Check if model exists, download if not
        if !model_path.exists() {
            Self::download_model(model_type, &model_path).await?;
        }

        Ok(Self {
            storage,
            job_queue,
            model_path,
            model_type,
        })
    }

    async fn download_model(model_type: QuartzModelType, target_path: &Path) -> Result<(), EngineError> {
        // Download model from Hugging Face
        // This is a placeholder - actual implementation would use HF API
        tracing::info!("Downloading model {:?} to {:?}", model_type, target_path);
        Ok(())
    }
}

#[async_trait]
impl MediaEngine for QuartzEngine {
    fn engine_id(&self) -> &'static str {
        match self.model_type {
            QuartzModelType::SD15 => "quartz-sd15",
            QuartzModelType::SDXL => "quartz-sdxl",
            QuartzModelType::Wan21T2V => "quartz-wan21",
        }
    }

    async fn is_available(&self) -> Result<bool, EngineError> {
        // Check if model exists and GPU is available
        Ok(self.model_path.exists() && wgpu_gpu_available())
    }

    async fn health_check(&self) -> EngineHealth {
        let latency = if self.is_available().await.unwrap_or(false) {
            1000 // ~1s for SD1.5, ~2s for SDXL
        } else {
            0
        };

        EngineHealth {
            engine_id: self.engine_id().to_string(),
            status: if self.is_available().await.unwrap_or(false) {
                "healthy".to_string()
            } else {
                "unavailable".to_string()
            },
            latency_ms: latency,
            vram_mb: match self.model_type {
                QuartzModelType::SD15 => 4000,
                QuartzModelType::SDXL => 8000,
                QuartzModelType::Wan21T2V => 16000,
            },
        }
    }

    fn estimated_latency_ms(&self) -> u64 {
        match self.model_type {
            QuartzModelType::SD15 => 1000,
            QuartzModelType::SDXL => 2000,
            QuartzModelType::Wan21T2V => 30000, // Video is slower
        }
    }

    fn estimated_vram_mb(&self) -> u64 {
        match self.model_type {
            QuartzModelType::SD15 => 4000,
            QuartzModelType::SDXL => 8000,
            QuartzModelType::Wan21T2V => 16000,
        }
    }
}

#[async_trait]
impl ImageEngine for QuartzEngine {
    async fn generate_image(
        &self,
        request: ImageGenerationRequest,
    ) -> Result<ImageGenerationResult, EngineError> {
        let start = std::time::Instant::now();

        // Call Quartz binary via subprocess or FFI
        let image_data = self.generate_image_quartz(request.clone()).await?;

        // Save to temporary file
        let temp_path = self.storage.save_temp_image(&image_data).await?;

        // Upload to Supabase Storage
        let image_url = self.storage.upload_image(&temp_path).await?;

        Ok(ImageGenerationResult {
            image_url,
            image_path: temp_path,
            generation_time_ms: start.elapsed().as_millis() as u64,
            engine_used: self.engine_id().to_string(),
            seed: request.seed.unwrap_or(0),
        })
    }

    fn supported_resolutions(&self) -> Vec<(u32, u32)> {
        match self.model_type {
            QuartzModelType::SD15 => vec![(512, 512), (768, 768)],
            QuartzModelType::SDXL => vec![(1024, 1024), (1152, 896)],
            QuartzModelType::Wan21T2V => vec![], // Not for images
        }
    }
}

impl QuartzEngine {
    async fn generate_image_quartz(&self, request: ImageGenerationRequest) -> Result<Vec<u8>, EngineError> {
        // This would call the Quartz binary
        // Placeholder implementation
        Ok(vec![])
    }
}

#[async_trait]
impl VideoEngine for QuartzEngine {
    async fn generate_video(
        &self,
        request: VideoGenerationRequest,
    ) -> Result<JobId, EngineError> {
        if !matches!(self.model_type, QuartzModelType::Wan21T2V) {
            return Err(EngineError::InvalidRequest(
                "Video generation only supported with Wan2.1 T2V model".to_string(),
            ));
        }

        let job_id = JobId::new_v4();

        // Queue job for async processing
        self.job_queue.queue_video_generation(
            job_id,
            request,
            self.clone(),
        ).await?;

        Ok(job_id)
    }

    async fn get_job_status(&self, job_id: JobId) -> Result<JobStatus, EngineError> {
        self.job_queue.get_job_status(job_id).await
    }

    async fn cancel_job(&self, job_id: JobId) -> Result<(), EngineError> {
        self.job_queue.cancel_job(job_id).await
    }
}

fn wgpu_gpu_available() -> bool {
    // Check if WGPU can initialize a GPU
    // Placeholder implementation
    true
}
```

### 3.3 3DGS Engine

```rust
// src/engines/three_dgs/mod.rs

use super::{Render3DEngine, MediaEngine, Render3DRequest, Render3DResult, EngineError, EngineHealth};
use crate::storage::StorageManager;
use wgpu_3dgs_viewer::Viewer;

pub struct ThreeDGSEngine {
    storage: StorageManager,
    viewer: Option<Viewer>,
}

impl ThreeDGSEngine {
    pub fn new(storage: StorageManager) -> Self {
        Self {
            storage,
            viewer: None,
        }
    }

    async fn initialize_viewer(&mut self) -> Result<(), EngineError> {
        if self.viewer.is_some() {
            return Ok(());
        }

        // Initialize WGPU device and viewer
        let viewer = Viewer::new().await
            .map_err(|e| EngineError::GpuNotAvailable(e.to_string()))?;

        self.viewer = Some(viewer);
        Ok(())
    }
}

#[async_trait]
impl MediaEngine for ThreeDGSEngine {
    fn engine_id(&self) -> &'static str {
        "3dgs"
    }

    async fn is_available(&self) -> Result<bool, EngineError> {
        Ok(wgpu_gpu_available())
    }

    async fn health_check(&self) -> EngineHealth {
        EngineHealth {
            engine_id: self.engine_id().to_string(),
            status: if wgpu_gpu_available() {
                "healthy".to_string()
            } else {
                "unavailable".to_string()
            },
            latency_ms: 16, // >60 FPS = ~16ms
            vram_mb: 2000,
        }
    }

    fn estimated_latency_ms(&self) -> u64 {
        16 // >60 FPS
    }

    fn estimated_vram_mb(&self) -> u64 {
        2000
    }
}

#[async_trait]
impl Render3DEngine for ThreeDGSEngine {
    async fn render_3d(
        &self,
        request: Render3DRequest,
    ) -> Result<Render3DResult, EngineError> {
        let start = std::time::Instant::now();

        // Download model from Supabase Storage if not cached
        let model_path = self.storage.download_model(&request.model_url).await?;

        // Render frame
        let image_data = self.render_frame(&model_path, &request.camera, request.resolution).await?;

        // Save to temporary file
        let temp_path = self.storage.save_temp_image(&image_data).await?;

        // Upload to Supabase Storage
        let image_url = self.storage.upload_image(&temp_path).await?;

        Ok(Render3DResult {
            image_url,
            image_path: temp_path,
            render_time_ms: start.elapsed().as_millis() as u64,
            engine_used: self.engine_id().to_string(),
        })
    }

    fn supported_formats(&self) -> Vec<&'static str> {
        vec!["ply", "spz"]
    }
}

impl ThreeDGSEngine {
    async fn render_frame(
        &self,
        model_path: &Path,
        camera: &CameraConfig,
        resolution: (u32, u32),
    ) -> Result<Vec<u8>, EngineError> {
        // This would use wgpu-3dgs-viewer to render a frame
        // Placeholder implementation
        Ok(vec![])
    }
}
```

---

## 4. Engine Router

```rust
// src/engines/router.rs

use super::{
    MediaEngine, ImageEngine, VideoEngine, Render3DEngine,
    ImageGenerationRequest, ImageGenerationResult,
    VideoGenerationRequest, JobId,
    Render3DRequest, Render3DResult,
    EngineError, EngineHealth,
};
use std::sync::Arc;

pub struct EngineRouter {
    bsre: Arc<BSREngine>,
    quartz_sd15: Arc<QuartzEngine>,
    quartz_sdxl: Arc<QuartzEngine>,
    three_dgs: Arc<ThreeDGSEngine>,
}

impl EngineRouter {
    pub fn new(
        bsre: Arc<BSREngine>,
        quartz_sd15: Arc<QuartzEngine>,
        quartz_sdxl: Arc<QuartzEngine>,
        three_dgs: Arc<ThreeDGSEngine>,
    ) -> Self {
        Self {
            bsre,
            quartz_sd15,
            quartz_sdxl,
            three_dgs,
        }
    }

    /// Get health status of all engines
    pub async fn health_all(&self) -> Vec<EngineHealth> {
        let mut health = vec![];

        health.push(self.bsre.health_check().await);
        health.push(self.quartz_sd15.health_check().await);
        health.push(self.quartz_sdxl.health_check().await);
        health.push(self.three_dgs.health_check().await);

        health
    }

    /// Generate image with automatic provider selection
    pub async fn generate_image(
        &self,
        request: ImageGenerationRequest,
        provider: Option<String>,
    ) -> Result<ImageGenerationResult, EngineError> {
        match provider.as_deref() {
            Some("bsre") => self.bsre.generate_image(request).await,
            Some("quartz-sd15") => self.quartz_sd15.generate_image(request).await,
            Some("quartz-sdxl") => self.quartz_sdxl.generate_image(request).await,
            None => self.generate_image_auto(request).await,
            Some(other) => Err(EngineError::InvalidRequest(format!(
                "Unknown provider: {}", other
            ))),
        }
    }

    /// Auto-select best available provider
    async fn generate_image_auto(
        &self,
        request: ImageGenerationRequest,
    ) -> Result<ImageGenerationResult, EngineError> {
        // Try highest quality first, fallback to lower
        if self.quartz_sdxl.is_available().await? {
            self.quartz_sdxl.generate_image(request).await
        } else if self.quartz_sd15.is_available().await? {
            self.quartz_sd15.generate_image(request).await
        } else {
            self.bsre.generate_image(request).await
        }
    }

    /// Generate video
    pub async fn generate_video(
        &self,
        request: VideoGenerationRequest,
        provider: Option<String>,
    ) -> Result<JobId, EngineError> {
        match provider.as_deref() {
            Some("quartz-wan") => self.quartz_wan.generate_video(request).await,
            Some("bsre") => self.bsre.generate_video(request).await,
            None => self.generate_video_auto(request).await,
            Some(other) => Err(EngineError::InvalidRequest(format!(
                "Unknown provider: {}", other
            ))),
        }
    }

    async fn generate_video_auto(
        &self,
        request: VideoGenerationRequest,
    ) -> Result<JobId, EngineError> {
        // Try Quartz Wan first, fallback to BSRE
        if self.quartz_wan.is_available().await? {
            self.quartz_wan.generate_video(request).await
        } else {
            self.bsre.generate_video(request).await
        }
    }

    /// Render 3D scene
    pub async fn render_3d(
        &self,
        request: Render3DRequest,
    ) -> Result<Render3DResult, EngineError> {
        self.three_dgs.render_3d(request).await
    }
}
```

---

## 5. Storage Layer

```rust
// src/storage/mod.rs

use supabase_rs::SupabaseClient;
use std::path::PathBuf;

pub struct StorageManager {
    supabase: SupabaseClient,
    local_cache: PathBuf,
    models_dir: PathBuf,
}

impl StorageManager {
    pub fn new(supabase_url: String, supabase_key: String) -> Result<Self, StorageError> {
        let supabase = SupabaseClient::new(supabase_url, supabase_key)?;
        let local_cache = PathBuf::from("/tmp/rust-media-sidecar/cache");
        let models_dir = PathBuf::from("/models");

        // Create directories if they don't exist
        std::fs::create_dir_all(&local_cache)?;
        std::fs::create_dir_all(&models_dir)?;

        Ok(Self {
            supabase,
            local_cache,
            models_dir,
        })
    }

    /// Save image data to temporary local file
    pub async fn save_temp_image(&self, data: &[u8]) -> Result<PathBuf, StorageError> {
        let filename = format!("{}.png", uuid::Uuid::new_v4());
        let path = self.local_cache.join(&filename);
        tokio::fs::write(&path, data).await?;
        Ok(path)
    }

    /// Upload image to Supabase Storage
    pub async fn upload_image(&self, local_path: &Path) -> Result<String, StorageError> {
        let filename = local_path.file_name()
            .ok_or_else(|| StorageError::UploadFailed("Invalid filename".to_string()))?;

        let bucket = "media";
        let path = format!("images/{}", filename.to_string_lossy());

        let data = tokio::fs::read(local_path).await?;

        self.supabase.storage()
            .upload(bucket, &path, data)
            .await?;

        // Generate public URL
        let public_url = self.supabase.storage()
            .get_public_url(bucket, &path)
            .await?;

        Ok(public_url)
    }

    /// Download model from Supabase Storage
    pub async fn download_model(&self, url: &str) -> Result<PathBuf, StorageError> {
        // Parse URL to get bucket and path
        // Download to local cache
        // Return local path
        todo!("Implement model download")
    }
}
```

---

## 6. Job Queue

```rust
// src/job_queue/mod.rs

use super::{VideoGenerationRequest, JobId, JobStatus, EngineError};
use crate::engines::quartz::QuartzEngine;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

pub struct JobQueue {
    jobs: Arc<RwLock<HashMap<JobId, JobState>>>,
}

#[derive(Clone)]
struct JobState {
    request: VideoGenerationRequest,
    status: JobStateEnum,
    progress: u8,
    result: Option<String>,
    error: Option<String>,
}

#[derive(Clone)]
enum JobStateEnum {
    Queued,
    Processing,
    Completed,
    Failed,
    Cancelled,
}

impl JobQueue {
    pub fn new() -> Self {
        Self {
            jobs: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn queue_video_generation(
        &self,
        job_id: JobId,
        request: VideoGenerationRequest,
        engine: QuartzEngine,
    ) -> Result<(), EngineError> {
        let state = JobState {
            request,
            status: JobStateEnum::Queued,
            progress: 0,
            result: None,
            error: None,
        };

        self.jobs.write().await.insert(job_id, state);

        // Spawn background task
        let jobs = Arc::clone(&self.jobs);
        tokio::spawn(async move {
            // Process job
            // Update progress
            // Set result or error
        });

        Ok(())
    }

    pub async fn get_job_status(&self, job_id: JobId) -> Result<JobStatus, EngineError> {
        let jobs = self.jobs.read().await;
        let state = jobs.get(&job_id)
            .ok_or_else(|| EngineError::JobNotFound(job_id))?;

        Ok(JobStatus {
            job_id,
            status: state.status.clone().into(),
            progress_percent: state.progress,
            result: state.result.clone(),
            error: state.error.clone(),
        })
    }

    pub async fn cancel_job(&self, job_id: JobId) -> Result<(), EngineError> {
        let mut jobs = self.jobs.write().await;
        if let Some(state) = jobs.get_mut(&job_id) {
            state.status = JobStateEnum::Cancelled;
            Ok(())
        } else {
            Err(EngineError::JobNotFound(job_id))
        }
    }
}
```

---

## 7. API Layer (Actix-Web)

```rust
// src/api/media.rs

use actix_web::{web, HttpResponse, Responder};
use super::engines::router::EngineRouter;
use super::engines::types::*;
use std::sync::Arc;

pub async fn generate_image(
    req: web::Json<ImageGenerationRequest>,
    router: web::Data<Arc<EngineRouter>>,
) -> impl Responder {
    let provider = req.provider.clone();

    match router.generate_image(req.into_inner(), provider).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

pub async fn generate_video(
    req: web::Json<VideoGenerationRequest>,
    router: web::Data<Arc<EngineRouter>>,
) -> impl Responder {
    let provider = req.provider.clone();

    match router.generate_video(req.into_inner(), provider).await {
        Ok(job_id) => HttpResponse::Ok().json(serde_json::json!({
            "job_id": job_id,
            "status": "processing",
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

pub async fn get_job_status(
    path: web::Path<JobId>,
    router: web::Data<Arc<EngineRouter>>,
) -> impl Responder {
    let job_id = path.into_inner();

    match router.get_job_status(job_id).await {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(e) => HttpResponse::NotFound().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

pub async fn render_3d(
    req: web::Json<Render3DRequest>,
    router: web::Data<Arc<EngineRouter>>,
) -> impl Responder {
    match router.render_3d(req.into_inner()).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e.to_string(),
        })),
    }
}

pub async fn health_all(
    router: web::Data<Arc<EngineRouter>>,
) -> impl Responder {
    let health = router.health_all().await;
    HttpResponse::Ok().json(serde_json::json!({
        "engines": health,
    }))
}
```

---

## 8. Cargo.toml Dependencies

```toml
[package]
name = "rust-media-sidecar"
version = "0.1.0"
edition = "2021"

[dependencies]
# Web framework
actix-web = "4.4"
actix-cors = "0.6"
tokio = { version = "1.35", features = ["full"] }

# Async
async-trait = "0.1"

# Serialization
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"

# Error handling
thiserror = "1.0"
anyhow = "1.0"

# UUID
uuid = { version = "1.6", features = ["v4", "serde"] }

# Logging
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }

# Storage
supabase-rs = "0.1"

# GPU / Rendering
wgpu = "0.19"
wgpu-3dgs-viewer = "0.1"
oxigaf-render = { version = "0.1", optional = true }

# ML (for future INR integration)
candle-core = { version = "0.3", optional = true }
candle-nn = { version = "0.3", optional = true }

# Quartz (Rust runtime for SD1.5/SDXL)
# This would be a local crate or submodule
quartz-runtime = { path = "../quartz-runtime" }

[features]
default = []
differentiable-rendering = ["oxigaf-render"]
inr = ["candle-core", "candle-nn"]
```

---

## 9. Integration with Express Server

```typescript
// server/routes/neural_media.ts

import express from 'express';
import axios from 'axios';

const router = express.Router();
const MEDIA_SIDECAR_URL = process.env.RUST_MEDIA_SIDECAR_URL || 'http://127.0.0.1:8083';

// Generate image
router.post('/generate-image', async (req, res) => {
  try {
    const response = await axios.post(`${MEDIA_SIDECAR_URL}/api/v1/media/generate-image`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Generate video
router.post('/generate-video', async (req, res) => {
  try {
    const response = await axios.post(`${MEDIA_SIDECAR_URL}/api/v1/media/generate-video`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get job status
router.get('/jobs/:id', async (req, res) => {
  try {
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/jobs/${req.params.id}`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Render 3D
router.post('/3dgs/render', async (req, res) => {
  try {
    const response = await axios.post(`${MEDIA_SIDECAR_URL}/api/v1/media/3dgs/render`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Health check
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/health`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
```

---

## 10. Deployment Considerations

### 10.1 System Requirements

**Minimum (BSRE only)**:

- CPU: 4 cores
- RAM: 8 GB
- Storage: 20 GB
- GPU: Not required

**Recommended (Quartz SD1.5)**:

- CPU: 8 cores
- RAM: 16 GB
- Storage: 50 GB
- GPU: NVIDIA RTX 3060 (6 GB VRAM) or equivalent

**High-End (Quartz SDXL + 3DGS)**:

- CPU: 16 cores
- RAM: 32 GB
- Storage: 100 GB
- GPU: NVIDIA RTX 4080 (16 GB VRAM) or equivalent

### 10.2 Model Storage

Models should be stored in:

- Local filesystem: `/models/` (fast access)
- Supabase Storage: Backup and CDN distribution
- Optional: Object storage (S3-compatible) for scaling

### 10.3 GPU Backend Selection

Priority order:

1. **CUDA** (NVIDIA GPUs) - Best performance
2. **Vulkan** (Cross-platform) - Good performance, broad support
3. **Metal** (Apple Silicon) - Native macOS support
4. **CPU** (Fallback) - Slowest, but always available

---

## 11. Testing Strategy

### 11.1 Unit Tests

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_bsre_engine_health() {
        let storage = StorageManager::new("url", "key").unwrap();
        let engine = BSREngine::new(storage);
        let health = engine.health_check().await;
        assert_eq!(health.status, "healthy");
    }

    #[tokio::test]
    async fn test_router_fallback() {
        // Test that router falls back from SDXL → SD15 → BSRE
    }
}
```

### 11.2 Integration Tests

```rust
#[tokio::test]
async fn test_end_to_end_image_generation() {
    // Generate image via API
    // Verify image is uploaded to Supabase
    // Verify URL is accessible
}
```

---

## 12. Next Steps

1. **Create quartz-runtime crate**: Clone/integrate SaientAI/saient-quartz
2. **Implement StorageManager**: Connect to Supabase Storage
3. **Implement JobQueue**: Tokio-based async job processing
4. **Implement BSRE enhancements**: Add marching_cubes, triplane features
5. **Integrate wgpu-3dgs-viewer**: Add as dependency
6. **Write API handlers**: Actix-web endpoints
7. **Test with real models**: Download SD1.5/SDXL and test generation
8. **Performance benchmarking**: Measure latency, VRAM usage, quality

---

**Estado**: Arquitectura v1.0 - Definición completada
**Siguiente paso**: Implementar POC 1 (3DGS Viewer Integration)

---

## Auditoría de frescura — 2026-12-03 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-11-06
> - Commits del repo en la ventana de auditoría: 403
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-03T21-32-02Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-12-04 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-02
> - Último commit del archivo: 2026-12-03
> - Commits del repo en la ventana de auditoría: 431
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-04T00-08-09Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
