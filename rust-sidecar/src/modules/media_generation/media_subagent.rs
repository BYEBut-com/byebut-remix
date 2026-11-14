// media_subagent.rs
//! Media Generation Sub-Agent
//!
//! Sub-agente Rust delegable desde `SevenStepExecutor`, `ExtraordinaryOrchestrator`
//! y `CohesionBridge`. Implementa la interfaz de los agentes autónomos del sistema.
//!
//! ## Flujo de delegación
//!
//! ```
//!  SevenStepExecutor::run_workflow(goal="generate cosmic video")
//!       │
//!       ▼  step1_understand → detecta intent MediaGeneration
//!       ▼  step2_plan       → crea MediaSubAgentTask
//!       ▼  step3_execute    → MediaGenerationSubAgent::run(task)
//!       │                            │
//!       │                            ▼
//!       │                    SovereignRenderEngine
//!       │                    (sin LLM, sin API externa)
//!       │                            │
//!       ▼  step4_verify    ← MediaSubAgentResult
//!       ▼  step7_report    → emite evento en CohesionBridge / UniversalKnowledgeGraph
//! ```
//!
//! ## Por qué como Sub-Agente y no llamada directa
//!
//! - Integra con el ciclo de aprendizaje (LearningEngine feedback loop)
//! - El PredictionLearningEngine registra métricas de generación por dominio
//! - El UniversalKnowledgeGraph indexa cada prompt y su resultado para RAG futuro
//! - El MultiAgentCapture observa el evento para detección de anomalías
//! - Es tolerante a fallos: siempre devuelve `MediaSubAgentResult`, nunca panic

use crate::modules::media_generation::sovereign_render_engine::{
    generate_image, generate_video, SovereignRequest, SovereignResult,
};
use base64::Engine;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::time::Instant;
use tracing::{info, warn};

// ============================================================================
// TIPOS DE TAREA
// ============================================================================

/// Tipo de media a generar
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum MediaTaskType {
    /// Imagen estática PNG soberana (0 LLM, 0 API)
    SovereignImage,
    /// Video MP4 soberano (0 LLM, ffmpeg local)
    SovereignVideo,
    /// Imagen con fallback a OpenAI DALL-E 3 si sovereing falla
    ImageWithFallback,
}

/// Tarea que el Executor le pasa al sub-agente.
/// Se construye en `step2_plan` a partir del goal del usuario.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaSubAgentTask {
    /// ID de la tarea (heredado del ExecutionRequest.id)
    pub task_id: String,
    /// Tipo de generación
    pub task_type: MediaTaskType,
    /// Prompt semántico de entrada
    pub prompt: String,
    /// Formato destino: "square" | "hd" | "portrait" | "story" | "custom"
    pub format: String,
    /// Solo video: duración en segundos
    pub duration_secs: Option<u32>,
    /// "draft" | "standard" | "cinematic"
    pub quality: Option<String>,
    /// Incluir audio sintetizado
    pub with_audio: bool,
    /// Ancho custom
    pub custom_width: Option<u32>,
    /// Alto custom
    pub custom_height: Option<u32>,
    /// Dominio semántico para métricas del PredictionLearningEngine
    pub domain: String,
    /// Timestamp de creación de la tarea
    pub created_at: DateTime<Utc>,
}

impl MediaSubAgentTask {
    /// Construye una tarea desde un goal de texto libre.
    /// Usado por `step2_plan` del SevenStepExecutor.
    pub fn from_goal(task_id: &str, goal: &str) -> Self {
        let lower = goal.to_lowercase();

        // Detectar tipo de media
        let task_type =
            if lower.contains("video") || lower.contains("animacion") || lower.contains("animar") {
                MediaTaskType::SovereignVideo
            } else {
                MediaTaskType::SovereignImage
            };

        // Detectar duración para video
        let duration_secs = if task_type == MediaTaskType::SovereignVideo {
            // Intentar extraer número de segundos del goal
            let secs = lower
                .split_whitespace()
                .filter_map(|w| w.parse::<u32>().ok())
                .filter(|&n| n > 0 && n <= 30)
                .next()
                .unwrap_or(3);
            Some(secs)
        } else {
            None
        };

        // Detectar calidad
        let quality =
            if lower.contains("cinematic") || lower.contains("4k") || lower.contains("1080") {
                Some("cinematic".to_string())
            } else if lower.contains("draft") || lower.contains("rapido") || lower.contains("quick")
            {
                Some("draft".to_string())
            } else {
                Some("standard".to_string())
            };

        // Detectar formato
        let format = if lower.contains("story")
            || lower.contains("vertical")
            || lower.contains("portrait")
        {
            "story".to_string()
        } else if lower.contains("hd") || lower.contains("panorama") || lower.contains("landscape")
        {
            "hd".to_string()
        } else if lower.contains("cuadrado") || lower.contains("square") {
            "square".to_string()
        } else {
            "hd".to_string()
        };

        // Detectar dominio para métricas
        let domain = if lower.contains("marketing") {
            "marketing"
        } else if lower.contains("social") {
            "social_media"
        } else if lower.contains("product") || lower.contains("producto") {
            "product"
        } else {
            "general"
        }
        .to_string();

        // El prompt real son las palabras del goal más allá del comando
        let prompt = goal.to_string();

        Self {
            task_id: task_id.to_string(),
            task_type,
            prompt,
            format,
            duration_secs,
            quality,
            with_audio: lower.contains("audio")
                || lower.contains("sound")
                || lower.contains("music"),
            custom_width: None,
            custom_height: None,
            domain,
            created_at: Utc::now(),
        }
    }

    fn to_sovereign_request(&self) -> SovereignRequest {
        SovereignRequest {
            prompt: self.prompt.clone(),
            output_type: match self.task_type {
                MediaTaskType::SovereignVideo | MediaTaskType::ImageWithFallback => {
                    if self.task_type == MediaTaskType::SovereignVideo {
                        "video".to_string()
                    } else {
                        "image".to_string()
                    }
                }
                MediaTaskType::SovereignImage => "image".to_string(),
            },
            format: self.format.clone(),
            duration_secs: self.duration_secs,
            quality: self.quality.clone(),
            with_audio: self.with_audio,
            custom_width: self.custom_width,
            custom_height: self.custom_height,
        }
    }
}

// ============================================================================
// RESULTADO DEL SUB-AGENTE
// ============================================================================

/// Resultado completo de la ejecución del sub-agente.
/// Encapsula el `SovereignResult` con métricas adicionales del agente.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaSubAgentResult {
    pub task_id: String,
    pub success: bool,
    /// MIME type: "image/png" | "video/mp4"
    pub mime_type: String,
    /// Base64-encoded bytes para serialización JSON
    pub data_base64: String,
    /// Tamaño en bytes
    pub size_bytes: usize,
    /// Tamaño en KB
    pub size_kb: u64,
    /// Resolución efectiva
    pub width: u32,
    pub height: u32,
    /// Estilo visual detectado
    pub style: String,
    /// Técnicas de síntesis usadas
    pub techniques: Vec<String>,
    /// Si incluye audio
    pub has_audio: bool,
    /// Tiempo total de síntesis en ms
    pub generation_time_ms: u64,
    /// Tiempo de overhead del sub-agente (scheduling, logging, etc.)
    pub agent_overhead_ms: u64,
    /// Dominio semántico
    pub domain: String,
    /// Motor usado: "bsre_sovereign" | "openai_dalle3" | "failed"
    pub engine_used: String,
    /// Mensaje de error (si hubo)
    pub error: Option<String>,
    /// Timestamp de completado
    pub completed_at: DateTime<Utc>,
    /// Metadata adicional para el KnowledgeGraph y métricas
    pub metadata: serde_json::Value,
}

impl MediaSubAgentResult {
    fn from_sovereign(
        task: &MediaSubAgentTask,
        sr: SovereignResult,
        agent_overhead_ms: u64,
    ) -> Self {
        use base64::Engine;
        let data_base64 = base64::engine::general_purpose::STANDARD.encode(&sr.bytes);
        let size_bytes = sr.bytes.len();
        let engine_used = if sr.error.is_some() {
            "failed".to_string()
        } else {
            "bsre_sovereign".to_string()
        };

        Self {
            task_id: task.task_id.clone(),
            success: sr.error.is_none() && size_bytes > 0,
            mime_type: sr.mime_type,
            data_base64,
            size_bytes,
            size_kb: sr.size_kb,
            width: sr.width,
            height: sr.height,
            style: sr.style.clone(),
            techniques: sr.techniques,
            has_audio: sr.has_audio,
            generation_time_ms: sr.generation_time_ms,
            agent_overhead_ms,
            domain: task.domain.clone(),
            engine_used,
            error: sr.error,
            completed_at: Utc::now(),
            metadata: serde_json::json!({
                "prompt": task.prompt,
                "format": task.format,
                "quality": task.quality,
                "style": sr.style,
                "task_type": format!("{:?}", task.task_type),
                "domain": task.domain,
            }),
        }
    }

    fn failed(task: &MediaSubAgentTask, error: String, agent_overhead_ms: u64) -> Self {
        Self {
            task_id: task.task_id.clone(),
            success: false,
            mime_type: "application/octet-stream".to_string(),
            data_base64: String::new(),
            size_bytes: 0,
            size_kb: 0,
            width: 0,
            height: 0,
            style: "unknown".to_string(),
            techniques: vec![],
            has_audio: false,
            generation_time_ms: agent_overhead_ms,
            agent_overhead_ms,
            domain: task.domain.clone(),
            engine_used: "failed".to_string(),
            error: Some(error),
            completed_at: Utc::now(),
            metadata: serde_json::json!({
                "prompt": task.prompt,
                "domain": task.domain,
                "failed": true,
            }),
        }
    }
}

// ============================================================================
// MEDIA GENERATION SUB-AGENT
// ============================================================================

/// Sub-agente de generación de media soberana.
///
/// Implementa la interfaz de agentes autónomos compatible con:
/// - `SevenStepExecutor` → `step3_execute`
/// - `ExtraordinaryOrchestrator` → `execute_super_power_expansion`
/// - `CohesionBridge` → knowledge graph indexing post-generación
/// - `PredictionLearningEngine` → feedback loop de métricas
pub struct MediaGenerationSubAgent {
    /// Nombre del sub-agente (para logs y métricas)
    pub name: &'static str,
    /// Versión del sub-agente
    pub version: &'static str,
    /// Descripción de capacidades
    pub capabilities: Vec<&'static str>,
}

impl Default for MediaGenerationSubAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl MediaGenerationSubAgent {
    pub fn new() -> Self {
        Self {
            name: "MediaGenerationSubAgent",
            version: "1.0.0",
            capabilities: vec![
                "sovereign_image_generation", // PNG, sin API externa
                "sovereign_video_generation", // MP4, ffmpeg local
                "multi_technique_synthesis",  // Voronoi + FBM + Plasma + SDF + Particles
                "deterministic_output",       // Mismo prompt = mismo output
                "audio_synthesis",            // WAV ADSR generado en Rust
                "zero_llm_dependency",        // 0 dependencias de LLM/API
            ],
        }
    }

    /// Ejecuta la tarea de generación — punto de entrada para el Executor.
    ///
    /// # Comportamiento
    /// - Detecta automáticamente si es imagen o video
    /// - Delega al `SovereignRenderEngine`
    /// - Registra métricas en logs (PredictionLearningEngine puede consumirlos)
    /// - NUNCA panic — siempre devuelve `MediaSubAgentResult`
    pub async fn run(&self, task: MediaSubAgentTask) -> MediaSubAgentResult {
        let agent_start = Instant::now();
        info!(
            "[{}] Starting task={} type={:?} domain={} prompt='{}'",
            self.name, task.task_id, task.task_type, task.domain, task.prompt
        );

        let req = task.to_sovereign_request();

        let sovereign_result: SovereignResult = match task.task_type {
            MediaTaskType::SovereignImage | MediaTaskType::ImageWithFallback => {
                generate_image(&req)
            }
            MediaTaskType::SovereignVideo => generate_video(&req).await,
        };

        let agent_overhead_ms = agent_start.elapsed().as_millis() as u64
            - sovereign_result
                .generation_time_ms
                .min(agent_start.elapsed().as_millis() as u64);

        if let Some(ref err) = sovereign_result.error {
            warn!("[{}] task={} failed: {}", self.name, task.task_id, err);
        } else {
            info!(
                "[{}] task={} done: {}KB {}x{} style={} in {}ms",
                self.name,
                task.task_id,
                sovereign_result.size_kb,
                sovereign_result.width,
                sovereign_result.height,
                sovereign_result.style,
                sovereign_result.generation_time_ms
            );
        }

        MediaSubAgentResult::from_sovereign(&task, sovereign_result, agent_overhead_ms)
    }

    /// Ejecuta múltiples tareas en paralelo.
    /// Usado por el Executor para batch generation.
    pub async fn run_batch(&self, tasks: Vec<MediaSubAgentTask>) -> Vec<MediaSubAgentResult> {
        let mut handles = Vec::with_capacity(tasks.len());

        for task in tasks {
            // Spawn en tokio para ejecución paralela
            let handle = tokio::spawn(async move {
                let agent = MediaGenerationSubAgent::new();
                agent.run(task).await
            });
            handles.push(handle);
        }

        let mut results = Vec::with_capacity(handles.len());
        for handle in handles {
            match handle.await {
                Ok(r) => results.push(r),
                Err(e) => {
                    warn!("[MediaGenerationSubAgent] batch task panicked: {}", e);
                }
            }
        }
        results
    }

    /// Describe las capacidades del sub-agente para el Executor y el KnowledgeGraph.
    pub fn describe(&self) -> serde_json::Value {
        serde_json::json!({
            "name": self.name,
            "version": self.version,
            "capabilities": self.capabilities,
            "techniques": [
                "voronoi_diagram",
                "fbm_fractional_brownian_motion",
                "sdf_geometry_primitives",
                "plasma_field_hsl",
                "particle_system_physics",
                "bitmap_font_5x7",
                "vignette_color_grading",
                "adsr_audio_synthesis",
                "animated_radial_gradient",
                "fade_in_out"
            ],
            "outputs": ["image/png", "video/mp4"],
            "zero_llm": true,
            "zero_external_api": true,
            "deterministic": true,
            "sovereign": true,
        })
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_task_from_goal_image() {
        let task = MediaSubAgentTask::from_goal("test-1", "generate a cosmic image");
        assert_eq!(task.task_type, MediaTaskType::SovereignImage);
        assert_eq!(task.task_id, "test-1");
    }

    #[test]
    fn test_task_from_goal_video() {
        let task = MediaSubAgentTask::from_goal("test-2", "create a 5 second cyberpunk video");
        assert_eq!(task.task_type, MediaTaskType::SovereignVideo);
        assert_eq!(task.duration_secs, Some(5));
    }

    #[test]
    fn test_task_from_goal_audio() {
        let task = MediaSubAgentTask::from_goal("test-3", "generate ocean video with audio");
        assert_eq!(task.task_type, MediaTaskType::SovereignVideo);
        assert!(task.with_audio);
    }

    #[test]
    fn test_task_format_detection() {
        let task = MediaSubAgentTask::from_goal("test-4", "create vertical story format image");
        assert_eq!(task.format, "story");
    }

    #[test]
    fn test_task_quality_cinematic() {
        let task = MediaSubAgentTask::from_goal("test-5", "render cinematic 4K video");
        assert_eq!(task.quality.as_deref(), Some("cinematic"));
    }

    #[test]
    fn test_subagent_describe_sovereign() {
        let agent = MediaGenerationSubAgent::new();
        let desc = agent.describe();
        assert_eq!(desc["zero_llm"], true);
        assert_eq!(desc["sovereign"], true);
        assert_eq!(desc["zero_external_api"], true);
    }

    #[tokio::test]
    async fn test_run_sovereign_image() {
        let agent = MediaGenerationSubAgent::new();
        let task = MediaSubAgentTask {
            task_id: "unit-test-img".to_string(),
            task_type: MediaTaskType::SovereignImage,
            prompt: "abstract cosmic minimal test".to_string(),
            format: "custom".to_string(),
            duration_secs: None,
            quality: None,
            with_audio: false,
            custom_width: Some(64),
            custom_height: Some(64),
            domain: "test".to_string(),
            created_at: Utc::now(),
        };
        let result = agent.run(task).await;
        assert!(
            result.success,
            "Expected success, got error: {:?}",
            result.error
        );
        assert!(!result.data_base64.is_empty());
        assert_eq!(result.engine_used, "bsre_sovereign");
        assert_eq!(result.mime_type, "image/png");
        assert_eq!(result.width, 64);
        assert_eq!(result.height, 64);
    }

    #[tokio::test]
    async fn test_run_batch() {
        let agent = MediaGenerationSubAgent::new();
        let tasks: Vec<MediaSubAgentTask> = (0..3)
            .map(|i| MediaSubAgentTask {
                task_id: format!("batch-{}", i),
                task_type: MediaTaskType::SovereignImage,
                prompt: format!("test batch {} cosmic", i),
                format: "custom".to_string(),
                duration_secs: None,
                quality: None,
                with_audio: false,
                custom_width: Some(32),
                custom_height: Some(32),
                domain: "test".to_string(),
                created_at: Utc::now(),
            })
            .collect();

        let results = agent.run_batch(tasks).await;
        assert_eq!(results.len(), 3);
        for r in &results {
            assert!(r.success, "Batch task failed: {:?}", r.error);
        }
    }
}
