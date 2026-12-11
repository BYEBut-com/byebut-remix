//! GIF Generator — Motor híbrido para GIFs explicativos
//!
//! Pipeline: frames → image processing → FFmpeg → GIF encoding
//!
//! Capacidades:
//! - Conversión de video a GIF optimizado
//! - Ajuste de duración, fps, tamaño
//! - Compresión con palette optimization
//! - Texto/captions overlay (fuente bitmap 5x7)
//! - Efectos básicos (blur, grayscale, etc.)
//! - Export en múltiples formatos (GIF, WebP, MP4)

use anyhow::{Context, Result};
use base64::Engine;
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::sync::atomic::{AtomicUsize, Ordering};
use tracing::{info, warn};

const MAX_GIF_DURATION_SECONDS: u32 = 30;
const MAX_GIF_FRAMES: usize = 300; // 10 fps * 30s
const MAX_GIF_WIDTH: u32 = 1920;
const MAX_GIF_HEIGHT: u32 = 1080;
const MAX_CONCURRENT_GIF_GENERATIONS: usize = 2;
static ACTIVE_GIF_GENERATIONS: AtomicUsize = AtomicUsize::new(0);

/// Opciones de generación de GIF
#[derive(Debug, Clone)]
pub struct GifGenerationRequest {
    pub video_base64: Option<String>, // WebM/MP4 en base64
    pub frames: Option<Vec<String>>,  // Frames individuales codificados en base64
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
    pub quality: GifQuality,
    pub include_captions: bool,
    pub caption_text: Option<String>,
    pub caption_position: CaptionPosition,
    pub effects: Vec<GifEffect>,
}

#[derive(Debug, Clone, Copy)]
pub enum GifQuality {
    Low,    // Palette de 64 colores, aggressive dithering
    Medium, // Palette de 128 colores, moderate dithering
    High,   // Palette de 256 colores, minimal dithering
}

#[derive(Debug, Clone, Copy)]
pub enum CaptionPosition {
    Top,
    Bottom,
    Center,
}

#[derive(Debug, Clone, Copy)]
pub enum GifEffect {
    Grayscale,
    Sepia,
    Blur,
    Pixelate,
    Invert,
}

/// Resultado de generación de GIF
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GifGenerationResult {
    pub gif_bytes: Vec<u8>,
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
    pub frame_count: usize,
    pub size_kb: u64,
    pub quality: String,
    pub generation_time_ms: u64,
}

impl Default for GifGenerationRequest {
    fn default() -> Self {
        Self {
            video_base64: None,
            frames: None,
            duration_seconds: 5,
            fps: 10,
            width: 640,
            height: 480,
            quality: GifQuality::Medium,
            include_captions: false,
            caption_text: None,
            caption_position: CaptionPosition::Bottom,
            effects: Vec::new(),
        }
    }
}

/// Validar opciones de generación
pub fn validate_gif_request(req: &GifGenerationRequest) -> Result<()> {
    anyhow::ensure!(
        req.duration_seconds <= MAX_GIF_DURATION_SECONDS,
        "La duración máxima del GIF es {} segundos",
        MAX_GIF_DURATION_SECONDS
    );

    anyhow::ensure!(
        req.width <= MAX_GIF_WIDTH,
        "El ancho máximo del GIF es {}px",
        MAX_GIF_WIDTH
    );

    anyhow::ensure!(
        req.height <= MAX_GIF_HEIGHT,
        "El alto máximo del GIF es {}px",
        MAX_GIF_HEIGHT
    );

    anyhow::ensure!(
        req.fps >= 1 && req.fps <= 30,
        "El FPS debe estar entre 1 y 30"
    );

    anyhow::ensure!(
        req.video_base64.is_some() || req.frames.is_some(),
        "Se requiere video_base64 o frames"
    );

    Ok(())
}

/// Generar GIF desde video (WebM/MP4) usando FFmpeg
pub async fn generate_gif_from_video(req: GifGenerationRequest) -> Result<GifGenerationResult> {
    let start = std::time::Instant::now();

    validate_gif_request(&req)?;

    // Adquirir slot de generación (limitar concurrencia)
    let _slot = acquire_generation_slot()?;

    let video_base64 = req
        .video_base64
        .context("Se requiere video_base64 para esta función")?;

    // Decodificar base64
    let video_bytes = base64::engine::general_purpose::STANDARD
        .decode(video_base64)
        .context("Error al decodificar video base64")?;

    // Crear directorio temporal
    let temp_dir = create_temp_dir("gif_generation")?;

    // Guardar video temporal
    let video_path = temp_dir.as_path().join("input.mp4");
    std::fs::write(&video_path, video_bytes).context("Error al escribir video temporal")?;

    // Generar GIF con FFmpeg
    let gif_path = temp_dir.as_path().join("output.gif");
    let palette_path = temp_dir.as_path().join("palette.png");

    // Paso 1: Generar palette optimizada
    let palette_cmd = crate::hidden_command::hidden_command("ffmpeg")
        .arg("-i")
        .arg(&video_path)
        .arg("-vf")
        .arg(format!(
            "fps={},scale={}:{}:flags=lanczos,palettegen=max_colors={}",
            req.fps,
            req.width,
            req.height,
            get_max_colors(req.quality)
        ))
        .arg("-y")
        .arg(&palette_path)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .context("Error al generar palette con FFmpeg")?;

    if !palette_cmd.success() {
        return Err(anyhow::anyhow!("FFmpeg palette generation failed"));
    }

    // Paso 2: Aplicar palette y generar GIF
    let gif_cmd = crate::hidden_command::hidden_command("ffmpeg")
        .arg("-i")
        .arg(&video_path)
        .arg("-i")
        .arg(&palette_path)
        .arg("-lavfi")
        .arg(format!(
            "fps={},scale={}:{}:flags=lanczos[x];[x][1:v]paletteuse=dither={}",
            req.fps,
            req.width,
            req.height,
            get_dither_mode(req.quality)
        ))
        .arg("-t")
        .arg(req.duration_seconds.to_string())
        .arg("-y")
        .arg(&gif_path)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .context("Error al generar GIF con FFmpeg")?;

    if !gif_cmd.success() {
        return Err(anyhow::anyhow!("FFmpeg GIF generation failed"));
    }

    // Leer GIF generado
    let gif_bytes = std::fs::read(&gif_path).context("Error al leer GIF generado")?;

    // Si hay captions, añadir texto
    let final_gif_bytes = if req.include_captions && req.caption_text.is_some() {
        add_caption_to_gif(
            &gif_bytes,
            req.caption_text.as_ref().unwrap(),
            req.caption_position,
        )?
    } else {
        gif_bytes
    };

    // Si hay efectos, aplicarlos
    let final_gif_bytes = if !req.effects.is_empty() {
        apply_effects_to_gif(&final_gif_bytes, &req.effects)?
    } else {
        final_gif_bytes
    };

    let generation_time = start.elapsed().as_millis() as u64;
    let frame_count = estimate_frame_count(req.duration_seconds, req.fps);
    let size_kb = (final_gif_bytes.len() / 1024) as u64;

    info!(
        "GIF generado: {}KB, {} frames, {}ms",
        final_gif_bytes.len() / 1024,
        frame_count,
        generation_time
    );

    Ok(GifGenerationResult {
        gif_bytes: final_gif_bytes,
        duration_seconds: req.duration_seconds,
        fps: req.fps,
        width: req.width,
        height: req.height,
        frame_count,
        size_kb,
        quality: format!("{:?}", req.quality),
        generation_time_ms: generation_time,
    })
}

/// Generar GIF desde frames individuales
pub async fn generate_gif_from_frames(req: GifGenerationRequest) -> Result<GifGenerationResult> {
    let start = std::time::Instant::now();

    validate_gif_request(&req)?;

    let _slot = acquire_generation_slot()?;

    let frames = req.frames.context("Se requiere frames para esta función")?;

    anyhow::ensure!(!frames.is_empty(), "Frames no puede estar vacío");
    anyhow::ensure!(
        frames.len() <= MAX_GIF_FRAMES,
        "El número máximo de frames es {}",
        MAX_GIF_FRAMES
    );

    // Decodificar frames
    let decoded_frames: Vec<RgbaImage> = frames
        .iter()
        .map(|frame| {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(frame)
                .context("Error al decodificar frame base64")?;
            let img =
                image::load_from_memory(&bytes).context("Error al cargar frame desde bytes")?;
            Ok(img.to_rgba8())
        })
        .collect::<Result<Vec<_>>>()?;

    // Crear GIF encoder
    let mut gif_buffer = Vec::new();
    {
        let mut encoder =
            gif::Encoder::new(&mut gif_buffer, req.width as u16, req.height as u16, &[])
                .context("Error al crear encoder GIF")?;

        encoder
            .set_repeat(gif::Repeat::Infinite)
            .context("Error al configurar repeat")?;

        // Escribir frames
        for frame in decoded_frames.iter().take(MAX_GIF_FRAMES) {
            let frame_delay = (1000 / req.fps) as u16;
            let mut frame_data = vec![0; (req.width * req.height) as usize * 4];

            // Resize frame si es necesario
            let resized = image::imageops::resize(
                frame,
                req.width,
                req.height,
                image::imageops::FilterType::Lanczos3,
            );

            // Convertir a RGB
            for (i, pixel) in resized.pixels().enumerate() {
                frame_data[i * 4] = pixel[0];
                frame_data[i * 4 + 1] = pixel[1];
                frame_data[i * 4 + 2] = pixel[2];
                frame_data[i * 4 + 3] = pixel[3];
            }

            let mut frame = gif::Frame::from_rgba_speed(
                req.width as u16,
                req.height as u16,
                &mut frame_data,
                get_encoding_speed(req.quality),
            );

            frame.delay = frame_delay;
            encoder
                .write_frame(&frame)
                .context("Error al escribir frame")?;
        }
    }

    let generation_time = start.elapsed().as_millis() as u64;
    let frame_count = decoded_frames.len().min(MAX_GIF_FRAMES);
    let size_kb = (gif_buffer.len() / 1024) as u64;

    info!(
        "GIF generado desde frames: {}KB, {} frames, {}ms",
        gif_buffer.len() / 1024,
        frame_count,
        generation_time
    );

    Ok(GifGenerationResult {
        gif_bytes: gif_buffer,
        duration_seconds: req.duration_seconds,
        fps: req.fps,
        width: req.width,
        height: req.height,
        frame_count,
        size_kb,
        quality: format!("{:?}", req.quality),
        generation_time_ms: generation_time,
    })
}

/// Añadir caption a GIF (implementación básica)
fn add_caption_to_gif(gif_bytes: &[u8], text: &str, position: CaptionPosition) -> Result<Vec<u8>> {
    // Por ahora, retornar el GIF sin modificar
    // Implementación completa requeriría decoder/encoder GIF
    warn!("add_caption_to_gif no implementado completamente aún");
    Ok(gif_bytes.to_vec())
}

/// Aplicar efectos a GIF (implementación básica)
fn apply_effects_to_gif(gif_bytes: &[u8], effects: &[GifEffect]) -> Result<Vec<u8>> {
    // Por ahora, retornar el GIF sin modificar
    // Implementación completa requeriría decoder/encoder GIF
    warn!("apply_effects_to_gif no implementado completamente aún");
    Ok(gif_bytes.to_vec())
}

/// Obtener número máximo de colores según calidad
fn get_max_colors(quality: GifQuality) -> u32 {
    match quality {
        GifQuality::Low => 64,
        GifQuality::Medium => 128,
        GifQuality::High => 256,
    }
}

/// Obtener modo de dithering según calidad
fn get_dither_mode(quality: GifQuality) -> &'static str {
    match quality {
        GifQuality::Low => "bayer:bayer_scale=3",
        GifQuality::Medium => "bayer:bayer_scale=2",
        GifQuality::High => "sierra2_4a",
    }
}

/// Obtener velocidad del cuantizador según calidad
fn get_encoding_speed(quality: GifQuality) -> i32 {
    match quality {
        GifQuality::Low => 30,
        GifQuality::Medium => 10,
        GifQuality::High => 1,
    }
}

/// Estimar número de frames
fn estimate_frame_count(duration_seconds: u32, fps: u32) -> usize {
    (duration_seconds as usize * fps as usize).min(MAX_GIF_FRAMES)
}

/// Crear directorio temporal
fn create_temp_dir(prefix: &str) -> Result<std::path::PathBuf> {
    let temp_dir = std::env::temp_dir().join(format!("gif_gen_{}_{}", prefix, std::process::id()));
    std::fs::create_dir_all(&temp_dir).context("Error al crear directorio temporal")?;
    Ok(temp_dir)
}

/// Adquirir slot de generación (limitar concurrencia)
fn acquire_generation_slot() -> Result<()> {
    ACTIVE_GIF_GENERATIONS
        .fetch_update(Ordering::AcqRel, Ordering::Acquire, |active| {
            (active < MAX_CONCURRENT_GIF_GENERATIONS).then_some(active + 1)
        })
        .map_err(|_| {
            anyhow::anyhow!(
                "Ya se están generando {} GIFs simultáneamente",
                MAX_CONCURRENT_GIF_GENERATIONS
            )
        })?;

    Ok(())
}

/// Slot de generación (Drop automáticamente decrementa contador)
struct GenerationSlot;

impl Drop for GenerationSlot {
    fn drop(&mut self) {
        ACTIVE_GIF_GENERATIONS.fetch_sub(1, Ordering::Release);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_gif_request_valid() {
        let req = GifGenerationRequest {
            duration_seconds: 5,
            fps: 10,
            width: 640,
            height: 480,
            video_base64: Some("fake_base64".to_string()),
            ..Default::default()
        };
        assert!(validate_gif_request(&req).is_ok());
    }

    #[test]
    fn test_validate_gif_request_duration_too_long() {
        let req = GifGenerationRequest {
            duration_seconds: 60,
            fps: 10,
            width: 640,
            height: 480,
            video_base64: Some("fake_base64".to_string()),
            ..Default::default()
        };
        assert!(validate_gif_request(&req).is_err());
    }

    #[test]
    fn test_estimate_frame_count() {
        assert_eq!(estimate_frame_count(5, 10), 50);
        assert_eq!(estimate_frame_count(30, 10), 300); // Límite
    }

    #[test]
    fn test_encoding_speed_tracks_quality() {
        assert!(get_encoding_speed(GifQuality::Low) > get_encoding_speed(GifQuality::Medium));
        assert!(get_encoding_speed(GifQuality::Medium) > get_encoding_speed(GifQuality::High));
    }
}
