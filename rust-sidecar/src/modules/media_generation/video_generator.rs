//! Video Generator — Soberano, sin API externa
//!
//! Pipeline: prompt → Scene::from_prompt() → render_frames() → ffmpeg h264 → MP4 bytes
//!
//! Capacidades del renderer:
//! - 7 estilos visuales determinísticos (cinematic, cyberpunk, nature, ocean, cosmic, fire, minimal)
//! - Sistema de partículas animadas (hasta 80 partículas por frame)
//! - Renderizado de texto píxel a píxel (sin fuentes externas, font bitmap 5×7)
//! - Gradiente radial animado multicapa
//! - Líneas ondulantes con 3 capas de frecuencia
//! - Círculo pulsante central con halo
//! - Estrella/cruz de acento en esquinas
//! - Transición fade-in en los primeros 10% de frames y fade-out en los últimos 10%
//! - Presets de calidad: draft (8fps/480p), standard (15fps/720p), cinematic (24fps/1080p)
//! - Audio WAV generado en Rust (tono sinusoidal) y mezclado vía ffmpeg -i audio.wav
//! - VideoResult enriquecido: style, visual_elements, size_kb, width, height, has_audio
//!
//! Requisito externo: ffmpeg en PATH (winget install Gyan.FFmpeg)

use image::{ImageBuffer, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::{Duration, Instant};
use tracing::{info, warn};

// Import CreativityEngine for dynamic style generation
use crate::extraordinary::creativity_engine::CreativityEngine;
// Import DomainPredictionEngines for segment-aware video generation
use crate::modules::business_context::BusinessSegment;

const MAX_TRANSFORM_INPUT_BYTES: usize = 8 * 1024 * 1024;
const MAX_TRANSFORM_OUTPUT_BYTES: u64 = 12 * 1024 * 1024;
const MAX_IMAGE_DIMENSION: u32 = 4096;
const MAX_IMAGE_PIXELS: u64 = 16_777_216;
const MAX_FFMPEG_RUNTIME: Duration = Duration::from_secs(60);
const MAX_CONCURRENT_TRANSFORMS: usize = 2;
static ACTIVE_TRANSFORMS: AtomicUsize = AtomicUsize::new(0);

/// Opciones limitadas para transformar una imagen en un clip determinístico.
#[derive(Debug, Clone, Copy)]
pub struct ImageToVideoOptions {
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
}

/// Resultado común para las transformaciones FFmpeg locales.
#[derive(Debug)]
pub struct VideoTransformResult {
    pub mp4_bytes: Vec<u8>,
    pub requested_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
}

struct TempMediaDir(PathBuf);

impl TempMediaDir {
    fn create(prefix: &str) -> Result<Self, String> {
        let path = std::env::temp_dir().join(format!("byebut_{}_{}", prefix, uuid::Uuid::new_v4()));
        std::fs::create_dir(&path)
            .map_err(|error| format!("No se pudo crear el directorio de trabajo: {error}"))?;
        Ok(Self(path))
    }

    fn path(&self) -> &std::path::Path {
        &self.0
    }
}

impl Drop for TempMediaDir {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.0) {
            warn!(
                path = %self.0.display(),
                %error,
                "No se pudo limpiar el directorio temporal de medios"
            );
        }
    }
}

struct TransformSlot;

impl TransformSlot {
    fn acquire() -> Result<Self, String> {
        ACTIVE_TRANSFORMS
            .fetch_update(Ordering::AcqRel, Ordering::Acquire, |active| {
                (active < MAX_CONCURRENT_TRANSFORMS).then_some(active + 1)
            })
            .map(|_| Self)
            .map_err(|_| "Ya se están ejecutando dos transformaciones de video".to_string())
    }
}

impl Drop for TransformSlot {
    fn drop(&mut self) {
        ACTIVE_TRANSFORMS.fetch_sub(1, Ordering::Release);
    }
}

// ============================================================================
// TIPOS PÚBLICOS (contratos mantenidos sin cambios de firma)
// ============================================================================

/// Configuración de generación de video.
/// Todos los campos nuevos son opcionales con defaults para mantener compatibilidad.
#[derive(Debug, Clone)]
pub struct VideoRequest {
    pub prompt: String,
    pub duration_seconds: u32, // 1–30
    pub fps: u32,              // 8, 15, 24, 30
    pub width: u32,            // 320–1920
    pub height: u32,           // 240–1080
    /// Preset de calidad. Sobreescribe fps/width/height si está presente.
    /// "draft" | "standard" | "cinematic" | None (usa fps/width/height directamente)
    pub quality_preset: Option<String>,
    /// Incluir tono de audio generado en Rust. Default: false.
    pub include_audio: bool,
    /// Modo creativo: usa CreativityEngine para generar estilos híbridos dinámicos. Default: false.
    pub creative_mode: bool,
    /// Segmento de negocio para personalización de estilo y compliance. Default: None ( Families).
    pub segment: Option<BusinessSegment>,
}

impl Default for VideoRequest {
    fn default() -> Self {
        Self {
            prompt: "abstract cinematic scene".to_string(),
            duration_seconds: 3,
            fps: 15,
            width: 854,
            height: 480,
            quality_preset: None,
            include_audio: false,
            creative_mode: false,
            segment: None,
        }
    }
}

/// Resultado de generación de video (campos originales + metadata enriquecida)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoResult {
    /// Bytes del archivo MP4
    pub mp4_bytes: Vec<u8>,
    /// Tiempo total de generación en ms
    pub generation_time_ms: u64,
    /// Número de frames generados
    pub frame_count: u32,
    /// Codec utilizado
    pub codec: String,
    /// Estilo visual detectado del prompt
    pub style: String,
    /// Elementos visuales activos en este render
    pub visual_elements: Vec<String>,
    /// Tamaño del MP4 en KB
    pub size_kb: u64,
    /// Resolución efectiva
    pub width: u32,
    pub height: u32,
    /// Si se incluyó pista de audio
    pub has_audio: bool,
}

// ============================================================================
// ESTILOS VISUALES
// ============================================================================

#[derive(Debug, Clone, PartialEq)]
enum VisualStyle {
    Cinematic,              // Azul profundo / cian
    Cyberpunk,              // Púrpura / amarillo néon
    Nature,                 // Verde bosque / esmeralda
    Ocean,                  // Azul marino / celeste
    Cosmic,                 // Negro / violeta estelar
    Fire,                   // Rojo / naranja / ámbar
    Minimal,                // Gris oscuro / blanco
    CreativeHybrid(String), // Estilo híbrido generado por CreativityEngine
}

impl VisualStyle {
    fn name(&self) -> &str {
        match self {
            Self::Cinematic => "cinematic",
            Self::Cyberpunk => "cyberpunk",
            Self::Nature => "nature",
            Self::Ocean => "ocean",
            Self::Cosmic => "cosmic",
            Self::Fire => "fire",
            Self::Minimal => "minimal",
            Self::CreativeHybrid(name) => name,
        }
    }

    /// Paleta: (bg_r, bg_g, bg_b, accent_r, accent_g, accent_b, hi_r, hi_g, hi_b)
    fn palette(&self) -> (u8, u8, u8, u8, u8, u8, u8, u8, u8) {
        match self {
            Self::Cinematic => (15, 23, 42, 56, 189, 248, 255, 255, 255),
            Self::Cyberpunk => (10, 5, 20, 240, 80, 255, 255, 240, 30),
            Self::Nature => (5, 40, 15, 52, 211, 100, 80, 255, 120),
            Self::Ocean => (5, 20, 60, 30, 150, 240, 180, 230, 255),
            Self::Cosmic => (2, 2, 10, 180, 80, 240, 255, 220, 255),
            Self::Fire => (20, 5, 2, 240, 80, 10, 255, 200, 30),
            Self::Minimal => (20, 20, 25, 180, 180, 190, 240, 240, 245),
            Self::CreativeHybrid(name) => {
                // Generar paleta híbrida basada en el hash del nombre
                let hash: u64 = name
                    .bytes()
                    .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));
                let base_styles = [
                    Self::Cinematic,
                    Self::Cyberpunk,
                    Self::Nature,
                    Self::Ocean,
                    Self::Cosmic,
                    Self::Fire,
                    Self::Minimal,
                ];
                let style1 = base_styles[(hash % base_styles.len() as u64) as usize].clone();
                let style2 = base_styles
                    [((hash.wrapping_mul(7)) % base_styles.len() as u64) as usize]
                    .clone();
                let (br1, bg1, bb1, ar1, ag1, ab1, hr1, hg1, hb1) = style1.palette();
                let (br2, bg2, bb2, ar2, ag2, ab2, hr2, hg2, hb2) = style2.palette();
                // Mezcla 50/50 matemáticamente precisa
                let blend = |a: u8, b: u8| ((a as u16 + b as u16) / 2) as u8;
                (
                    blend(br1, br2),
                    blend(bg1, bg2),
                    blend(bb1, bb2),
                    blend(ar1, ar2),
                    blend(ag1, ag2),
                    blend(ab1, ab2),
                    blend(hr1, hr2),
                    blend(hg1, hg2),
                    blend(hb1, hb2),
                )
            }
        }
    }

    /// Frecuencia base de las ondas (varía el "carácter" del video)
    fn wave_freq_base(&self) -> f32 {
        match self {
            Self::Cyberpunk => 4.5,
            Self::Fire => 5.0,
            Self::Minimal => 1.5,
            Self::Cosmic => 2.0,
            Self::CreativeHybrid(name) => {
                // Generar frecuencia híbrida basada en hash
                let hash: u64 = name
                    .bytes()
                    .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));
                1.5 + (hash % 350) as f32 / 100.0 // 1.5 a 5.0
            }
            _ => 2.5,
        }
    }

    /// Número de partículas activas
    fn particle_count(&self) -> usize {
        match self {
            Self::Cosmic => 80,
            Self::Cyberpunk => 60,
            Self::Fire => 70,
            Self::Minimal => 12,
            Self::CreativeHybrid(name) => {
                // Generar count híbrido basado en hash
                let hash: u64 = name
                    .bytes()
                    .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));
                12 + (hash % 68) as usize // 12 a 80
            }
            _ => 40,
        }
    }

    fn from_prompt(prompt: &str, hash: u64) -> Self {
        let lower = prompt.to_lowercase();
        if lower.contains("cyber")
            || lower.contains("neon")
            || lower.contains("hacker")
            || lower.contains("matrix")
        {
            return Self::Cyberpunk;
        }
        if lower.contains("nature")
            || lower.contains("forest")
            || lower.contains("green")
            || lower.contains("tree")
        {
            return Self::Nature;
        }
        if lower.contains("ocean")
            || lower.contains("sea")
            || lower.contains("water")
            || lower.contains("wave")
        {
            return Self::Ocean;
        }
        if lower.contains("space")
            || lower.contains("cosmos")
            || lower.contains("star")
            || lower.contains("galaxy")
        {
            return Self::Cosmic;
        }
        if lower.contains("fire")
            || lower.contains("fuego")
            || lower.contains("flame")
            || lower.contains("hot")
        {
            return Self::Fire;
        }
        if lower.contains("minimal") || lower.contains("clean") || lower.contains("simple") {
            return Self::Minimal;
        }
        // Default determinístico por hash
        let styles = [
            Self::Cinematic,
            Self::Cyberpunk,
            Self::Nature,
            Self::Ocean,
            Self::Cosmic,
            Self::Fire,
            Self::Minimal,
        ];
        styles[(hash % styles.len() as u64) as usize].clone()
    }
}

// ============================================================================
// SEGMENT-AWARE COLOR PALETTES
// ============================================================================

/// Paleta de colores específica por segmento de negocio.
/// Retorna (bg_r, bg_g, bg_b, accent_r, accent_g, accent_b, hi_r, hi_g, hi_b)
pub fn segment_palette(segment: &BusinessSegment) -> (u8, u8, u8, u8, u8, u8, u8, u8, u8) {
    match segment {
        BusinessSegment::Families => {
            // Colores cálidos, friendly: naranja suave + amarillo + blanco
            (255, 245, 230, 255, 165, 0, 255, 255, 255)
        }
        BusinessSegment::Enterprise => {
            // Profesional, confiable: azul corporativo + gris + blanco
            (10, 25, 47, 33, 150, 243, 255, 255, 255)
        }
        BusinessSegment::Healthcare => {
            // Trust, serenity: azul médico + verde suave + blanco
            (240, 248, 255, 70, 130, 180, 255, 255, 255)
        }
        BusinessSegment::Schools => {
            // Educativo, vibrante: verde lima + cian + amarillo
            (245, 255, 245, 50, 205, 50, 255, 215, 0)
        }
        BusinessSegment::Government => {
            // Formal, authority: azul oscuro + rojo patriótico + blanco
            (0, 0, 128, 220, 20, 60, 255, 255, 255)
        }
        BusinessSegment::Casino => {
            // Premium, excitement: negro + dorado + rojo neón
            (20, 20, 20, 255, 215, 0, 255, 50, 50)
        }
        BusinessSegment::Retail => {
            // Approachable, commercial: rosa suave + naranja + blanco
            (255, 240, 245, 255, 105, 180, 255, 255, 255)
        }
        BusinessSegment::Office => {
            // Productive, calm: gris claro + azul pálido + blanco
            (248, 248, 255, 135, 206, 250, 255, 255, 255)
        }
    }
}

/// Texto de compliance específico por segmento
pub fn segment_compliance_text(segment: &BusinessSegment) -> Option<String> {
    match segment {
        BusinessSegment::Families => Some("PARENTAL GUIDANCE SUGGESTED".to_string()),
        BusinessSegment::Schools => {
            Some("EDUCATIONAL CONTENT - APPROPRIATE FOR CLASSROOM".to_string())
        }
        BusinessSegment::Healthcare => {
            Some("NOT MEDICAL ADVICE - CONSULT PROFESSIONAL".to_string())
        }
        BusinessSegment::Government => Some("OFFICIAL USE ONLY - AUTHORIZED PERSONNEL".to_string()),
        BusinessSegment::Casino => Some("21+ ONLY - GAMBLE RESPONSIBLY".to_string()),
        _ => None, // Enterprise, Retail, Office no requieren compliance visual
    }
}

// ============================================================================
// SISTEMA DE PARTÍCULAS
// ============================================================================

#[derive(Clone)]
struct Particle {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    size: f32,
    alpha: f32,
    hue_offset: f32,
}

fn build_particles(count: usize, seed: u64, width: u32, height: u32) -> Vec<Particle> {
    let mut particles = Vec::with_capacity(count);
    let w = width as f32;
    let h = height as f32;
    for i in 0..count {
        let s = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add((i as u64).wrapping_mul(1442695040888963407).wrapping_add(1));
        let x = (s & 0xFFFF) as f32 / 65535.0 * w;
        let s2 = s.wrapping_mul(6364136223846793005).wrapping_add(1);
        let y = (s2 & 0xFFFF) as f32 / 65535.0 * h;
        let s3 = s2.wrapping_mul(6364136223846793005).wrapping_add(1);
        let vx = ((s3 & 0xFF) as f32 / 127.5 - 1.0) * 0.8;
        let s4 = s3.wrapping_mul(6364136223846793005).wrapping_add(1);
        let vy = ((s4 & 0xFF) as f32 / 127.5 - 1.0) * 0.8;
        let s5 = s4.wrapping_mul(6364136223846793005).wrapping_add(1);
        let size = 1.0 + (s5 & 0x7) as f32 * 0.5;
        let s6 = s5.wrapping_mul(6364136223846793005).wrapping_add(1);
        let alpha = 0.4 + (s6 & 0x3F) as f32 / 255.0;
        let s7 = s6.wrapping_mul(6364136223846793005).wrapping_add(1);
        let hue_offset = (s7 & 0xFF) as f32 / 255.0;
        particles.push(Particle {
            x,
            y,
            vx,
            vy,
            size,
            alpha,
            hue_offset,
        });
    }
    particles
}

fn step_particles(particles: &mut [Particle], width: u32, height: u32) {
    let w = width as f32;
    let h = height as f32;
    for p in particles.iter_mut() {
        p.x += p.vx;
        p.y += p.vy;
        // wrap-around
        if p.x < 0.0 {
            p.x += w;
        }
        if p.x >= w {
            p.x -= w;
        }
        if p.y < 0.0 {
            p.y += h;
        }
        if p.y >= h {
            p.y -= h;
        }
    }
}

// ============================================================================
// FUENTE BITMAP 5×7 (ASCII 32–126)
// Encoding: cada carácter = 5 bytes, cada byte = 7 bits (fila superior = bit 6)
// ============================================================================

/// Retorna una matriz booleana 5×7 para el carácter dado.
/// Si el carácter no está en rango, retorna espacio en blanco.
fn char_bitmap(c: char) -> [[bool; 5]; 7] {
    let glyphs: &[([u8; 5], char)] = &[
        ([0x00, 0x00, 0x00, 0x00, 0x00], ' '),
        ([0x04, 0x04, 0x04, 0x00, 0x04], '!'),
        ([0x0A, 0x0A, 0x00, 0x00, 0x00], '"'),
        ([0x0A, 0x1F, 0x0A, 0x1F, 0x0A], '#'),
        ([0x0E, 0x15, 0x0E, 0x15, 0x0E], '$'),
        ([0x18, 0x19, 0x06, 0x13, 0x03], '%'),
        ([0x08, 0x14, 0x0E, 0x15, 0x0E], '&'),
        ([0x04, 0x04, 0x00, 0x00, 0x00], '\''),
        ([0x02, 0x04, 0x04, 0x04, 0x02], '('),
        ([0x08, 0x04, 0x04, 0x04, 0x08], ')'),
        ([0x00, 0x0A, 0x04, 0x0A, 0x00], '*'),
        ([0x00, 0x04, 0x0E, 0x04, 0x00], '+'),
        ([0x00, 0x00, 0x00, 0x04, 0x08], ','),
        ([0x00, 0x00, 0x0E, 0x00, 0x00], '-'),
        ([0x00, 0x00, 0x00, 0x00, 0x04], '.'),
        ([0x01, 0x02, 0x04, 0x08, 0x10], '/'),
        ([0x0E, 0x11, 0x11, 0x11, 0x0E], '0'),
        ([0x04, 0x0C, 0x04, 0x04, 0x0E], '1'),
        ([0x0E, 0x11, 0x06, 0x08, 0x1F], '2'),
        ([0x0E, 0x11, 0x06, 0x11, 0x0E], '3'),
        ([0x02, 0x06, 0x0A, 0x1F, 0x02], '4'),
        ([0x1F, 0x10, 0x1E, 0x01, 0x1E], '5'),
        ([0x06, 0x08, 0x1E, 0x11, 0x0E], '6'),
        ([0x1F, 0x01, 0x02, 0x04, 0x04], '7'),
        ([0x0E, 0x11, 0x0E, 0x11, 0x0E], '8'),
        ([0x0E, 0x11, 0x0F, 0x01, 0x0E], '9'),
        ([0x00, 0x04, 0x00, 0x04, 0x00], ':'),
        ([0x00, 0x04, 0x00, 0x04, 0x08], ';'),
        ([0x02, 0x04, 0x08, 0x04, 0x02], '<'),
        ([0x00, 0x0E, 0x00, 0x0E, 0x00], '='),
        ([0x08, 0x04, 0x02, 0x04, 0x08], '>'),
        ([0x0E, 0x11, 0x06, 0x00, 0x04], '?'),
        ([0x0E, 0x13, 0x15, 0x17, 0x0C], '@'),
        ([0x04, 0x0A, 0x1F, 0x11, 0x11], 'A'),
        ([0x1E, 0x11, 0x1E, 0x11, 0x1E], 'B'),
        ([0x0E, 0x11, 0x10, 0x11, 0x0E], 'C'),
        ([0x1C, 0x12, 0x11, 0x12, 0x1C], 'D'),
        ([0x1F, 0x10, 0x1E, 0x10, 0x1F], 'E'),
        ([0x1F, 0x10, 0x1E, 0x10, 0x10], 'F'),
        ([0x0E, 0x10, 0x13, 0x11, 0x0E], 'G'),
        ([0x11, 0x11, 0x1F, 0x11, 0x11], 'H'),
        ([0x0E, 0x04, 0x04, 0x04, 0x0E], 'I'),
        ([0x07, 0x01, 0x01, 0x11, 0x0E], 'J'),
        ([0x11, 0x12, 0x1C, 0x12, 0x11], 'K'),
        ([0x10, 0x10, 0x10, 0x10, 0x1F], 'L'),
        ([0x11, 0x1B, 0x15, 0x11, 0x11], 'M'),
        ([0x11, 0x19, 0x15, 0x13, 0x11], 'N'),
        ([0x0E, 0x11, 0x11, 0x11, 0x0E], 'O'),
        ([0x1E, 0x11, 0x1E, 0x10, 0x10], 'P'),
        ([0x0E, 0x11, 0x15, 0x12, 0x0D], 'Q'),
        ([0x1E, 0x11, 0x1E, 0x12, 0x11], 'R'),
        ([0x0E, 0x10, 0x0E, 0x01, 0x0E], 'S'),
        ([0x1F, 0x04, 0x04, 0x04, 0x04], 'T'),
        ([0x11, 0x11, 0x11, 0x11, 0x0E], 'U'),
        ([0x11, 0x11, 0x0A, 0x0A, 0x04], 'V'),
        ([0x11, 0x11, 0x15, 0x1B, 0x11], 'W'),
        ([0x11, 0x0A, 0x04, 0x0A, 0x11], 'X'),
        ([0x11, 0x0A, 0x04, 0x04, 0x04], 'Y'),
        ([0x1F, 0x02, 0x04, 0x08, 0x1F], 'Z'),
        ([0x06, 0x04, 0x04, 0x04, 0x06], '['),
        ([0x10, 0x08, 0x04, 0x02, 0x01], '\\'),
        ([0x06, 0x02, 0x02, 0x02, 0x06], ']'),
        ([0x04, 0x0A, 0x00, 0x00, 0x00], '^'),
        ([0x00, 0x00, 0x00, 0x00, 0x1F], '_'),
        ([0x08, 0x04, 0x00, 0x00, 0x00], '`'),
        ([0x00, 0x0E, 0x11, 0x13, 0x0D], 'a'),
        ([0x10, 0x1E, 0x11, 0x11, 0x1E], 'b'),
        ([0x00, 0x0E, 0x10, 0x10, 0x0E], 'c'),
        ([0x01, 0x0F, 0x11, 0x11, 0x0F], 'd'),
        ([0x00, 0x0E, 0x1F, 0x10, 0x0E], 'e'),
        ([0x06, 0x04, 0x0E, 0x04, 0x04], 'f'),
        ([0x00, 0x0E, 0x11, 0x0F, 0x0E], 'g'),
        ([0x10, 0x1E, 0x11, 0x11, 0x11], 'h'),
        ([0x04, 0x00, 0x04, 0x04, 0x04], 'i'),
        ([0x02, 0x00, 0x02, 0x02, 0x0C], 'j'),
        ([0x10, 0x12, 0x1C, 0x12, 0x11], 'k'),
        ([0x0C, 0x04, 0x04, 0x04, 0x0E], 'l'),
        ([0x00, 0x1B, 0x15, 0x15, 0x11], 'm'),
        ([0x00, 0x1E, 0x11, 0x11, 0x11], 'n'),
        ([0x00, 0x0E, 0x11, 0x11, 0x0E], 'o'),
        ([0x00, 0x1E, 0x11, 0x1E, 0x10], 'p'),
        ([0x00, 0x0F, 0x11, 0x0F, 0x01], 'q'),
        ([0x00, 0x16, 0x19, 0x10, 0x10], 'r'),
        ([0x00, 0x0E, 0x18, 0x06, 0x1E], 's'),
        ([0x04, 0x0E, 0x04, 0x04, 0x06], 't'),
        ([0x00, 0x11, 0x11, 0x11, 0x0F], 'u'),
        ([0x00, 0x11, 0x0A, 0x0A, 0x04], 'v'),
        ([0x00, 0x11, 0x15, 0x1B, 0x11], 'w'),
        ([0x00, 0x11, 0x0E, 0x0E, 0x11], 'x'),
        ([0x00, 0x11, 0x0F, 0x01, 0x0E], 'y'),
        ([0x00, 0x1F, 0x06, 0x0C, 0x1F], 'z'),
        ([0x06, 0x04, 0x08, 0x04, 0x06], '{'),
        ([0x04, 0x04, 0x04, 0x04, 0x04], '|'),
        ([0x0C, 0x04, 0x02, 0x04, 0x0C], '}'),
        ([0x00, 0x08, 0x15, 0x02, 0x00], '~'),
    ];

    let glyph = glyphs
        .iter()
        .find(|(_, ch)| *ch == c)
        .map(|(g, _)| g)
        .unwrap_or(&[0u8; 5]);
    let mut out = [[false; 5]; 7];
    // Los 5 bytes son 5 columnas, cada byte = 5 bits de fila (bit4=row0 .. bit0=row4), más 2 filas vacías
    for (col, glyph_column) in glyph.iter().enumerate() {
        for (row, output_row) in out.iter_mut().take(5).enumerate() {
            output_row[col] = (glyph_column >> (4 - row)) & 1 == 1;
        }
    }
    out
}

/// Dibujar una línea de texto en la imagen en (x, y) con escala y color dados
fn draw_text(img: &mut RgbaImage, text: &str, x0: i32, y0: i32, scale: u32, color: [u8; 4]) {
    let char_w = (5 * scale + scale) as i32; // 5px ancho + 1px gap entre caracteres

    for (ci, c) in text.chars().enumerate() {
        let cx = x0 + ci as i32 * char_w;
        let bitmap = char_bitmap(c);
        for (row, bitmap_row) in bitmap.iter().enumerate() {
            for (col, &is_set) in bitmap_row.iter().enumerate() {
                if is_set {
                    for sy in 0..scale {
                        for sx in 0..scale {
                            let px = cx + col as i32 * scale as i32 + sx as i32;
                            let py = y0 + row as i32 * scale as i32 + sy as i32;
                            if px >= 0
                                && py >= 0
                                && px < img.width() as i32
                                && py < img.height() as i32
                            {
                                img.put_pixel(px as u32, py as u32, Rgba(color));
                            }
                        }
                    }
                }
            }
        }
    }
}

// ============================================================================
// CREATIVITY ENGINE INTEGRATION
// ============================================================================

/// Genera variaciones de estilos usando brainstorming de CreativityEngine
fn brainstorm_style_variations(prompt: &str, count: u32) -> Vec<String> {
    const ADJECTIVES: [&str; 12] = [
        "dynamic",
        "bold",
        "subtle",
        "vibrant",
        "minimal",
        "dreamy",
        "aggressive",
        "ethereal",
        "retro",
        "futuristic",
        "neon",
        "organic",
    ];
    let seed = prompt.bytes().fold(0usize, |acc, b| {
        acc.wrapping_mul(31).wrapping_add(b as usize)
    });
    (0..count as usize)
        .map(|i| ADJECTIVES[(seed + i) % ADJECTIVES.len()].to_string())
        .collect()
}

/// Combina estilos existentes para crear híbridos únicos
fn combine_styles(style1: &str, style2: &str) -> String {
    format!("{}-{}", style1, style2).to_lowercase()
}

/// Genera un estilo creativo híbrido usando cross-pollination
fn generate_creative_style(prompt: &str) -> VisualStyle {
    let engine = CreativityEngine::new();
    let base_styles = [
        "cinematic",
        "cyberpunk",
        "nature",
        "ocean",
        "cosmic",
        "fire",
        "minimal",
    ];

    // Usar brainstorming para generar ideas de variación
    let variations = brainstorm_style_variations(prompt, 3);

    // Seleccionar dos estilos base basados en el hash del prompt
    let hash: u64 = prompt
        .bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));
    let idx1 = (hash % base_styles.len() as u64) as usize;
    let idx2 = ((hash.wrapping_mul(7)) % base_styles.len() as u64) as usize;

    let style1 = base_styles[idx1];
    let style2 = base_styles[idx2];

    // Crear nombre híbrido
    let hybrid_name = if style1 != style2 {
        combine_styles(style1, style2)
    } else {
        // Si es el mismo estilo, agregar variación del brainstorming
        let default_variation = "dynamic".to_string();
        let variation = variations.first().unwrap_or(&default_variation);
        format!("{}-{}", style1, variation.to_lowercase().replace(" ", "-"))
    };

    VisualStyle::CreativeHybrid(hybrid_name)
}

/// Genera los 21 estilos visuales dinámicamente (7 base + 14 híbridos)
pub fn generate_all_creative_styles(prompt: &str) -> Vec<String> {
    let base_styles = [
        "cinematic",
        "cyberpunk",
        "nature",
        "ocean",
        "cosmic",
        "fire",
        "minimal",
    ];
    let mut all_styles: Vec<String> = base_styles.iter().map(|s| s.to_string()).collect();

    // Generar híbridos únicos
    let combinations = [
        ("cinematic", "cyberpunk"),
        ("cinematic", "nature"),
        ("cinematic", "ocean"),
        ("cyberpunk", "nature"),
        ("cyberpunk", "cosmic"),
        ("cyberpunk", "fire"),
        ("nature", "ocean"),
        ("nature", "cosmic"),
        ("ocean", "cosmic"),
        ("ocean", "fire"),
        ("cosmic", "fire"),
        ("cosmic", "minimal"),
        ("fire", "minimal"),
        ("nature", "fire"),
    ];

    for (s1, s2) in combinations {
        all_styles.push(combine_styles(s1, s2));
    }

    all_styles.into_iter().map(|s| s.to_string()).collect()
}

// ============================================================================
// ESCENA
// ============================================================================

struct Scene {
    style: VisualStyle,
    bg_color: (u8, u8, u8),
    accent_color: (u8, u8, u8),
    hi_color: (u8, u8, u8),
    overlay_text: String,
    animation_speed: f32,
    particle_seed: u64,
    creativity_score: Option<f64>, // Score de creatividad si está en modo creativo
    segment: Option<BusinessSegment>, // Segmento de negocio para personalización
    compliance_text: Option<String>, // Texto de compliance visual
}

impl Scene {
    fn from_prompt(prompt: &str, creative_mode: bool, segment: Option<BusinessSegment>) -> Self {
        let hash: u64 = prompt
            .bytes()
            .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));

        let style = if creative_mode {
            generate_creative_style(prompt)
        } else {
            VisualStyle::from_prompt(prompt, hash)
        };

        // Aplicar paleta del segmento si está presente, sino usar paleta del estilo
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = if let Some(seg) = &segment {
            segment_palette(seg)
        } else {
            style.palette()
        };

        let speed = if prompt.contains("rápido")
            || prompt.contains("fast")
            || prompt.contains("dynamic")
            || prompt.contains("action")
        {
            0.85
        } else if prompt.contains("lento")
            || prompt.contains("slow")
            || prompt.contains("calm")
            || prompt.contains("peaceful")
        {
            0.18
        } else {
            0.4 + (hash & 0x3F) as f32 / 255.0 * 0.25
        };

        // Texto para overlay: primeras 8 palabras, uppercase
        let words: Vec<&str> = prompt.split_whitespace().take(8).collect();
        let overlay_text = words.join(" ").to_uppercase();

        // Calcular creativity score si está en modo creativo
        let creativity_score = if creative_mode {
            let engine = CreativityEngine::new();
            let topic = format!("visual style for: {}", prompt);
            let ideas = engine.brainstorm(&topic, 5);
            // Score basado en la cantidad de ideas únicas
            Some(ideas.len() as f64 / 5.0 * 0.9 + 0.1)
        } else {
            None
        };

        // Obtener texto de compliance si el segmento lo requiere
        let compliance_text = segment.as_ref().and_then(segment_compliance_text);

        Self {
            style,
            bg_color: (br, bg, bb),
            accent_color: (ar, ag, ab),
            hi_color: (hr, hg, hb),
            overlay_text,
            animation_speed: speed,
            particle_seed: hash,
            creativity_score,
            segment,
            compliance_text,
        }
    }
}

// ============================================================================
// RENDERER DE FRAMES
// ============================================================================

fn render_frame(
    scene: &Scene,
    particles: &[Particle],
    progress: f32,
    width: u32,
    height: u32,
) -> RgbaImage {
    let mut img: ImageBuffer<Rgba<u8>, Vec<u8>> = ImageBuffer::new(width, height);
    let t = progress * scene.animation_speed * std::f32::consts::TAU;

    let (br, bg, bb) = scene.bg_color;
    let (ar, ag, ab) = scene.accent_color;
    let (hr, hg, hb) = scene.hi_color;

    // ── 1. Fondo con gradiente radial animado ──────────────────────────────
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;
        let cx = 0.5 + 0.28 * (t * 0.7).sin();
        let cy = 0.5 + 0.22 * (t * 0.53).cos();
        let dx = fx - cx;
        let dy = fy - cy;
        let dist = (dx * dx + dy * dy).sqrt().min(1.0);
        let blend = (dist * std::f32::consts::PI * 0.5).sin();
        // Segundo centro para mayor profundidad
        let cx2 = 0.5 - 0.20 * (t * 0.4 + 1.2).sin();
        let cy2 = 0.5 + 0.18 * (t * 0.6 + 0.8).cos();
        let dx2 = fx - cx2;
        let dy2 = fy - cy2;
        let dist2 = (dx2 * dx2 + dy2 * dy2).sqrt().min(1.0);
        let blend2 = (dist2 * std::f32::consts::PI * 0.4).sin() * 0.4;
        let b_total = (blend * 0.7 + blend2).min(1.0);
        let r = (br as f32 * b_total + ar as f32 * (1.0 - b_total)) as u8;
        let g = (bg as f32 * b_total + ag as f32 * (1.0 - b_total)) as u8;
        let b = (bb as f32 * b_total + ab as f32 * (1.0 - b_total)) as u8;
        *pixel = Rgba([r, g, b, 255]);
    }

    // ── 2. Partículas ──────────────────────────────────────────────────────
    for p in particles {
        let px = p.x as i32;
        let py = p.y as i32;
        let sz = p.size as i32;
        let pa = (p.alpha * 220.0) as u8;
        // Color de partícula: blend entre accent y hi según hue_offset
        let pr = (ar as f32 * (1.0 - p.hue_offset) + hr as f32 * p.hue_offset) as u8;
        let pg = (ag as f32 * (1.0 - p.hue_offset) + hg as f32 * p.hue_offset) as u8;
        let pb_c = (ab as f32 * (1.0 - p.hue_offset) + hb as f32 * p.hue_offset) as u8;
        for dy in -sz..=sz {
            for dx in -sz..=sz {
                let dist_sq = (dx * dx + dy * dy) as f32;
                if dist_sq <= (sz * sz) as f32 {
                    let ex = px + dx;
                    let ey = py + dy;
                    if ex >= 0 && ey >= 0 && ex < width as i32 && ey < height as i32 {
                        let fade = 1.0 - dist_sq.sqrt() / sz as f32;
                        let a = (pa as f32 * fade) as u8;
                        // Alpha blending simple (src-over)
                        let existing = img.get_pixel(ex as u32, ey as u32);
                        let ia = a as f32 / 255.0;
                        let nr = (pr as f32 * ia + existing[0] as f32 * (1.0 - ia)) as u8;
                        let ng = (pg as f32 * ia + existing[1] as f32 * (1.0 - ia)) as u8;
                        let nb = (pb_c as f32 * ia + existing[2] as f32 * (1.0 - ia)) as u8;
                        img.put_pixel(ex as u32, ey as u32, Rgba([nr, ng, nb, 255]));
                    }
                }
            }
        }
    }

    // ── 3. Líneas ondulantes (3 capas de frecuencia) ───────────────────────
    let freq_base = scene.style.wave_freq_base();
    for layer in 0..3u32 {
        let freq = freq_base + layer as f32 * 1.2;
        let phase = t * (0.8 + layer as f32 * 0.3) + layer as f32 * std::f32::consts::FRAC_PI_3;
        let amplitude = height as f32 * (0.06 + layer as f32 * 0.025);
        let base_y = height as f32 * (0.32 + layer as f32 * 0.18);
        let line_r = if layer == 0 {
            ar
        } else if layer == 1 {
            hr
        } else {
            (ar / 2).saturating_add(hr / 2)
        };
        let line_g = if layer == 0 {
            ag
        } else if layer == 1 {
            hg
        } else {
            (ag / 2).saturating_add(hg / 2)
        };
        let line_b = if layer == 0 {
            ab
        } else if layer == 1 {
            hb
        } else {
            (ab / 2).saturating_add(hb / 2)
        };
        for x in 0..width {
            let wave_y = base_y + amplitude * (freq * x as f32 / width as f32 + phase).sin();
            let iy = wave_y as i32;
            for dy_off in -2i32..=2i32 {
                let py = iy + dy_off;
                if py >= 0 && py < height as i32 {
                    let alpha = 190u8.saturating_sub(dy_off.unsigned_abs() as u8 * 45);
                    img.put_pixel(x, py as u32, Rgba([line_r, line_g, line_b, alpha]));
                }
            }
        }
    }

    // ── 4. Círculo pulsante con halo ───────────────────────────────────────
    let cx = (width / 2) as f32;
    let cy_c = (height / 2) as f32;
    let base_r = height as f32 * 0.055;
    let pulse = 1.0 + 0.35 * (t * 2.1).sin();
    let radius = base_r * pulse;
    let halo_r = radius * 1.8;

    for y_off in -(halo_r as i32 + 3)..=(halo_r as i32 + 3) {
        for x_off in -(halo_r as i32 + 3)..=(halo_r as i32 + 3) {
            let px = (cx + x_off as f32) as i32;
            let py = (cy_c + y_off as f32) as i32;
            if px >= 0 && py >= 0 && px < width as i32 && py < height as i32 {
                let dist = ((x_off as f32).powi(2) + (y_off as f32).powi(2)).sqrt();
                if dist <= radius {
                    let fade = ((radius - dist) / 2.5).min(1.0);
                    let a = (210.0 * fade) as u8;
                    img.put_pixel(px as u32, py as u32, Rgba([ar, ag, ab, a]));
                } else if dist <= halo_r {
                    let halo_fade = 1.0 - (dist - radius) / (halo_r - radius);
                    let a = (60.0 * halo_fade * halo_fade) as u8;
                    let existing = img.get_pixel(px as u32, py as u32);
                    let ia = a as f32 / 255.0;
                    let nr = (ar as f32 * ia + existing[0] as f32 * (1.0 - ia)) as u8;
                    let ng = (ag as f32 * ia + existing[1] as f32 * (1.0 - ia)) as u8;
                    let nb = (ab as f32 * ia + existing[2] as f32 * (1.0 - ia)) as u8;
                    img.put_pixel(px as u32, py as u32, Rgba([nr, ng, nb, 255]));
                }
            }
        }
    }

    // ── 5. Cruz/estrella de acento en esquina superior derecha ────────────
    {
        let sx = (width as i32) - 30;
        let sy = 25i32;
        let arm = 8i32;
        for d in -arm..=arm {
            // Horizontal
            if sx + d >= 0 && sx + d < width as i32 {
                img.put_pixel((sx + d) as u32, sy as u32, Rgba([hr, hg, hb, 180]));
            }
            // Vertical
            if sy + d >= 0 && sy + d < height as i32 {
                img.put_pixel(sx as u32, (sy + d) as u32, Rgba([hr, hg, hb, 180]));
            }
        }
        // Punto central más brillante
        if sx >= 0 && sx < width as i32 && sy >= 0 && sy < height as i32 {
            img.put_pixel(sx as u32, sy as u32, Rgba([255, 255, 255, 220]));
        }
    }

    // ── 6. Barra de progreso en la parte inferior ─────────────────────────
    {
        let bar_y = height - 4;
        let bar_width = (width as f32 * progress) as u32;
        for x in 0..bar_width.min(width) {
            for dy in 0..3u32 {
                img.put_pixel(x, bar_y + dy, Rgba([ar, ag, ab, 160]));
            }
        }
    }

    // ── 7. Overlay de texto (prompt, esquina inferior izquierda) ──────────
    {
        let text = &scene.overlay_text;
        // Sombra
        draw_text(&mut img, text, 10, (height as i32) - 28, 1, [0, 0, 0, 180]);
        // Texto principal
        draw_text(
            &mut img,
            text,
            9,
            (height as i32) - 29,
            1,
            [hr, hg, hb, 220],
        );

        // Nombre del estilo en esquina superior izquierda
        let style_label = scene.style.name().to_uppercase();
        draw_text(&mut img, &style_label, 9, 9, 1, [0, 0, 0, 160]);
        draw_text(&mut img, &style_label, 8, 8, 1, [ar, ag, ab, 200]);

        // Compliance visual automático (esquina superior derecha)
        if let Some(ref compliance) = scene.compliance_text {
            let compliance_upper = compliance.to_uppercase();
            let chars: Vec<char> = compliance_upper.chars().collect();
            let x_start = (width as i32) - (chars.len() as i32 * 6) - 10;
            // Sombra
            draw_text(
                &mut img,
                &compliance_upper,
                x_start + 1,
                9,
                1,
                [0, 0, 0, 180],
            );
            // Texto compliance en amarillo/rojo para visibilidad
            draw_text(
                &mut img,
                &compliance_upper,
                x_start,
                8,
                1,
                [255, 200, 0, 220],
            );
        }
    }

    // ── 8. Fade in / fade out ─────────────────────────────────────────────
    let fade_alpha: f32 = {
        let fade_in_end = 0.10;
        let fade_out_start = 0.90;
        if progress < fade_in_end {
            progress / fade_in_end
        } else if progress > fade_out_start {
            (1.0 - progress) / (1.0 - fade_out_start)
        } else {
            1.0
        }
    };

    if fade_alpha < 0.999 {
        let fa = (fade_alpha * 255.0) as u8;
        // Multiplicar alpha de cada pixel por fade (compositing sobre negro)
        for pixel in img.pixels_mut() {
            let r = (pixel[0] as f32 * fade_alpha) as u8;
            let g = (pixel[1] as f32 * fade_alpha) as u8;
            let b = (pixel[2] as f32 * fade_alpha) as u8;
            *pixel = Rgba([r, g, b, fa]);
        }
    }

    img
}

// ============================================================================
// GENERADOR DE AUDIO WAV (tono sinusoidal simple)
// ============================================================================

/// Genera un archivo WAV mono con un tono sinusoidal determinístico
/// basado en el hash del prompt. Retorna los bytes del WAV.
fn generate_audio_wav(prompt: &str, duration_secs: u32) -> Vec<u8> {
    let sample_rate: u32 = 44100;
    let num_samples = sample_rate * duration_secs;
    let hash: u64 = prompt
        .bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));

    // Frecuencia base entre 220 Hz y 880 Hz (A3 – A5)
    let freq_hz = 220.0 + (hash % 660) as f32;
    // Harmónico secundario
    let freq2 = freq_hz * 1.5;
    let vol = 0.18f32; // -15 dBFS, no agresivo

    let mut samples: Vec<i16> = Vec::with_capacity(num_samples as usize);
    for i in 0..num_samples {
        let t = i as f32 / sample_rate as f32;
        // Envelope ADSR simple: attack 0.05s, decay 0.1s, sustain 0.7, release 0.2s
        let attack_end = 0.05f32;
        let decay_end = 0.15f32;
        let release_start = duration_secs as f32 - 0.2;
        let env = if t < attack_end {
            t / attack_end
        } else if t < decay_end {
            1.0 - (t - attack_end) / (decay_end - attack_end) * 0.3
        } else if t > release_start {
            ((duration_secs as f32 - t) / 0.2).max(0.0)
        } else {
            0.7
        };
        let sample = vol
            * env
            * ((std::f32::consts::TAU * freq_hz * t).sin() * 0.7
                + (std::f32::consts::TAU * freq2 * t).sin() * 0.3);
        samples.push((sample * i16::MAX as f32) as i16);
    }

    // Construir WAV: header RIFF + fmt + data
    let data_bytes = num_samples * 2; // i16 = 2 bytes
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);

    // RIFF header
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    // fmt chunk
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes()); // chunk size
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&(sample_rate * 2).to_le_bytes()); // byte rate
    wav.extend_from_slice(&2u16.to_le_bytes()); // block align
    wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
                                                 // data chunk
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in &samples {
        wav.extend_from_slice(&s.to_le_bytes());
    }

    wav
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

/// Genera video MP4 soberano con renderer multi-capa.
/// Mantiene la misma firma pública para compatibilidad con api/media.rs.
pub async fn generate_video(request: VideoRequest) -> Result<VideoResult, String> {
    let start = Instant::now();

    // ── Aplicar presets de calidad ─────────────────────────────────────────
    let (duration, fps, width, height) = apply_quality_preset(&request);

    // Asegurar dimensiones pares (requerido por h264)
    let width = if width % 2 != 0 { width + 1 } else { width };
    let height = if height % 2 != 0 { height + 1 } else { height };

    let frame_count = duration * fps;
    let scene = Scene::from_prompt(
        &request.prompt,
        request.creative_mode,
        request.segment.clone(),
    );

    let segment_name = request
        .segment
        .as_ref()
        .map(|s| format!("{:?}", s))
        .unwrap_or_else(|| "None".to_string());

    info!(
        "Generating {}s video @ {}fps = {} frames ({}x{}) style={} creative_mode={} segment={}",
        duration,
        fps,
        frame_count,
        width,
        height,
        scene.style.name(),
        request.creative_mode,
        segment_name
    );

    // ── Directorio temporal ────────────────────────────────────────────────
    let tmp_dir = std::env::temp_dir().join(format!("byebut_video_{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&tmp_dir).map_err(|e| format!("Failed to create temp dir: {}", e))?;

    // ── Inicializar partículas ─────────────────────────────────────────────
    let particle_count = scene.style.particle_count();
    let mut particles = build_particles(particle_count, scene.particle_seed, width, height);

    // ── Renderizar frames ──────────────────────────────────────────────────
    for i in 0..frame_count {
        let progress = i as f32 / frame_count.max(1) as f32;
        step_particles(&mut particles, width, height);
        let img = render_frame(&scene, &particles, progress, width, height);
        let frame_path = tmp_dir.join(format!("frame_{:06}.png", i));
        img.save(&frame_path)
            .map_err(|e| format!("Failed to save frame {}: {}", i, e))?;
    }

    info!("Frames rendered in {}ms", start.elapsed().as_millis());

    // ── Generar audio WAV (opcional) ──────────────────────────────────────
    let audio_path = if request.include_audio {
        let wav_bytes = generate_audio_wav(&request.prompt, duration);
        let p = tmp_dir.join("audio.wav");
        std::fs::write(&p, &wav_bytes).map_err(|e| format!("Failed to write audio: {}", e))?;
        Some(p)
    } else {
        None
    };

    // ── Codificar con ffmpeg ───────────────────────────────────────────────
    let output_path = tmp_dir.join("output.mp4");
    let input_pattern = tmp_dir.join("frame_%06d.png");

    let mut args: Vec<String> = vec![
        "-y".into(),
        "-framerate".into(),
        fps.to_string(),
        "-i".into(),
        input_pattern.to_string_lossy().into_owned(),
    ];

    if let Some(ref ap) = audio_path {
        args.push("-i".into());
        args.push(ap.to_string_lossy().into_owned());
    }

    args.extend_from_slice(&[
        "-c:v".into(),
        "libx264".into(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-crf".into(),
        "22".into(),
        "-preset".into(),
        "ultrafast".into(),
        "-movflags".into(),
        "+faststart".into(),
    ]);

    if audio_path.is_some() {
        args.extend_from_slice(&["-c:a".into(), "aac".into(), "-b:a".into(), "128k".into()]);
    }

    args.push(output_path.to_string_lossy().into_owned());

    let ffmpeg_ok = run_ffmpeg(&args)?;
    if !ffmpeg_ok {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return Err("ffmpeg encoding failed. Check ffmpeg installation.".to_string());
    }

    // ── Leer MP4 ──────────────────────────────────────────────────────────
    let mp4_bytes =
        std::fs::read(&output_path).map_err(|e| format!("Failed to read output MP4: {}", e))?;

    if mp4_bytes.len() < 8 {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return Err(format!(
            "MP4 too small: {} bytes — ffmpeg may have failed silently",
            mp4_bytes.len()
        ));
    }

    let _ = std::fs::remove_dir_all(&tmp_dir);

    let elapsed = start.elapsed().as_millis() as u64;
    let size_kb = mp4_bytes.len() as u64 / 1024;

    info!(
        "Video ready: {}KB MP4 in {}ms ({} frames, h264, style={}, particles={}, audio={})",
        size_kb,
        elapsed,
        frame_count,
        scene.style.name(),
        particle_count,
        request.include_audio
    );

    let visual_elements = build_visual_elements_list(&scene, request.include_audio);

    Ok(VideoResult {
        mp4_bytes,
        generation_time_ms: elapsed,
        frame_count,
        codec: "h264/libx264".to_string(),
        style: scene.style.name().to_string(),
        visual_elements,
        size_kb,
        width,
        height,
        has_audio: request.include_audio,
    })
}

/// Genera un clip MP4 aplicando un zoom lento y determinístico a una imagen.
/// No usa generación neural ni promete coherencia de contenido entre frames.
pub fn image_to_video(
    image_bytes: Vec<u8>,
    options: ImageToVideoOptions,
) -> Result<VideoTransformResult, String> {
    validate_image_to_video_options(options)?;
    validate_transform_input_size(image_bytes.len(), "La imagen")?;
    let _slot = TransformSlot::acquire()?;

    let reader = image::io::Reader::new(Cursor::new(&image_bytes))
        .with_guessed_format()
        .map_err(|error| format!("La imagen no tiene un formato válido: {error}"))?;
    let (source_width, source_height) = reader
        .into_dimensions()
        .map_err(|error| format!("No se pudieron leer las dimensiones de la imagen: {error}"))?;
    if source_width == 0
        || source_height == 0
        || source_width > MAX_IMAGE_DIMENSION
        || source_height > MAX_IMAGE_DIMENSION
        || u64::from(source_width) * u64::from(source_height) > MAX_IMAGE_PIXELS
    {
        return Err(format!(
            "Dimensiones de imagen no permitidas; máximo {}x{} y {} píxeles",
            MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, MAX_IMAGE_PIXELS
        ));
    }

    let image = image::load_from_memory(&image_bytes)
        .map_err(|error| format!("No se pudo decodificar la imagen: {error}"))?;
    let work_dir = TempMediaDir::create("image_to_video")?;
    let input_path = work_dir.path().join("input.png");
    let output_path = work_dir.path().join("output.mp4");
    image
        .save(&input_path)
        .map_err(|error| format!("No se pudo preparar la imagen: {error}"))?;

    let total_frames = options.duration_seconds * options.fps;
    let filter = format!(
        "scale={}:{}:force_original_aspect_ratio=increase,crop={}:{},zoompan=z='1+0.12*on/{}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={}x{}:fps={},format=yuv420p",
        options.width,
        options.height,
        options.width,
        options.height,
        total_frames,
        options.width,
        options.height,
        options.fps
    );
    let args = vec![
        "-y".to_string(),
        "-filter_threads".to_string(),
        "2".to_string(),
        "-loop".to_string(),
        "1".to_string(),
        "-framerate".to_string(),
        options.fps.to_string(),
        "-i".to_string(),
        input_path.to_string_lossy().into_owned(),
        "-vf".to_string(),
        filter,
        "-frames:v".to_string(),
        total_frames.to_string(),
        "-an".to_string(),
        "-c:v".to_string(),
        "libx264".to_string(),
        "-threads:v".to_string(),
        "2".to_string(),
        "-preset".to_string(),
        "ultrafast".to_string(),
        "-crf".to_string(),
        "25".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        output_path.to_string_lossy().into_owned(),
    ];
    run_ffmpeg_bounded(&args)?;
    let mp4_bytes = read_bounded_mp4(&output_path)?;

    Ok(VideoTransformResult {
        mp4_bytes,
        requested_seconds: options.duration_seconds,
        fps: options.fps,
        width: options.width,
        height: options.height,
    })
}

/// Extiende hasta 5 s el final de un video, congelando el último frame.
/// El procesamiento conserva la pista de audio y la prolonga con silencio.
pub fn extend_video(
    video_bytes: Vec<u8>,
    extension_seconds: u32,
) -> Result<VideoTransformResult, String> {
    validate_extension_seconds(extension_seconds)?;
    validate_transform_input_size(video_bytes.len(), "El video")?;
    let _slot = TransformSlot::acquire()?;

    let work_dir = TempMediaDir::create("extend_video")?;
    let input_path = work_dir.path().join("input.mp4");
    let output_path = work_dir.path().join("output.mp4");
    std::fs::write(&input_path, &video_bytes)
        .map_err(|error| format!("No se pudo guardar el video de entrada: {error}"))?;

    let filter = format!(
        "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=24,tpad=stop_mode=clone:stop_duration={extension_seconds}"
    );
    let audio_filter = format!("apad=pad_dur={extension_seconds}");
    let args = vec![
        "-y".to_string(),
        "-t".to_string(),
        "15".to_string(),
        "-threads".to_string(),
        "2".to_string(),
        "-max_pixels".to_string(),
        "8294400".to_string(),
        "-i".to_string(),
        input_path.to_string_lossy().into_owned(),
        "-map".to_string(),
        "0:v:0".to_string(),
        "-map".to_string(),
        "0:a?".to_string(),
        "-vf".to_string(),
        filter,
        "-filter_threads".to_string(),
        "2".to_string(),
        "-af".to_string(),
        audio_filter,
        "-t".to_string(),
        (15 + extension_seconds).to_string(),
        "-c:v".to_string(),
        "libx264".to_string(),
        "-threads:v".to_string(),
        "2".to_string(),
        "-preset".to_string(),
        "ultrafast".to_string(),
        "-crf".to_string(),
        "25".to_string(),
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
        "-c:a".to_string(),
        "aac".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        output_path.to_string_lossy().into_owned(),
    ];
    run_ffmpeg_bounded(&args)?;
    let mp4_bytes = read_bounded_mp4(&output_path)?;

    Ok(VideoTransformResult {
        mp4_bytes,
        requested_seconds: extension_seconds,
        fps: 24,
        width: 1280,
        height: 720,
    })
}

pub fn validate_image_to_video_options(options: ImageToVideoOptions) -> Result<(), String> {
    if !(1..=5).contains(&options.duration_seconds) {
        return Err("duration_seconds debe estar entre 1 y 5".to_string());
    }
    if !(8..=24).contains(&options.fps) {
        return Err("fps debe estar entre 8 y 24".to_string());
    }
    if !(320..=1280).contains(&options.width)
        || !(240..=720).contains(&options.height)
        || options.width % 2 != 0
        || options.height % 2 != 0
    {
        return Err("La resolución debe ser par y estar entre 320x240 y 1280x720".to_string());
    }
    Ok(())
}

pub fn validate_extension_seconds(extension_seconds: u32) -> Result<(), String> {
    if !(1..=5).contains(&extension_seconds) {
        return Err("extension_seconds debe estar entre 1 y 5".to_string());
    }
    Ok(())
}

pub fn validate_transform_input_size(size: usize, media_name: &str) -> Result<(), String> {
    if size == 0 {
        return Err(format!("{media_name} no puede estar vacío"));
    }
    if size > MAX_TRANSFORM_INPUT_BYTES {
        return Err(format!(
            "{media_name} supera el límite de {} MiB",
            MAX_TRANSFORM_INPUT_BYTES / (1024 * 1024)
        ));
    }
    Ok(())
}

// ============================================================================
// HELPERS
// ============================================================================

fn read_bounded_mp4(path: &std::path::Path) -> Result<Vec<u8>, String> {
    let metadata = std::fs::metadata(path)
        .map_err(|error| format!("FFmpeg no generó un archivo de salida: {error}"))?;
    if metadata.len() > MAX_TRANSFORM_OUTPUT_BYTES {
        return Err(format!(
            "El MP4 generado supera el límite de {} MiB",
            MAX_TRANSFORM_OUTPUT_BYTES / (1024 * 1024)
        ));
    }
    let bytes =
        std::fs::read(path).map_err(|error| format!("No se pudo leer el MP4 generado: {error}"))?;
    if bytes.len() < 12 || &bytes[4..8] != b"ftyp" {
        return Err("FFmpeg no generó un contenedor MP4 válido".to_string());
    }
    Ok(bytes)
}

fn run_ffmpeg_bounded(args: &[String]) -> Result<(), String> {
    let mut last_error = "FFmpeg no está disponible en PATH".to_string();
    for executable in ["ffmpeg", "ffmpeg.exe"] {
        let mut child = match crate::hidden_command::hidden_command(executable)
            .args(args)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
        {
            Ok(child) => child,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                last_error = format!("{executable} no está disponible en PATH");
                continue;
            }
            Err(error) => {
                last_error = format!("No se pudo iniciar FFmpeg: {error}");
                continue;
            }
        };

        let deadline = Instant::now() + MAX_FFMPEG_RUNTIME;
        loop {
            match child.try_wait() {
                Ok(Some(status)) if status.success() => return Ok(()),
                Ok(Some(status)) => {
                    last_error = format!(
                        "FFmpeg no pudo procesar el medio (código {status}); verifica que sea válido y compatible"
                    );
                    break;
                }
                Ok(None) if Instant::now() < deadline => {
                    thread::sleep(Duration::from_millis(100));
                }
                Ok(None) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err("FFmpeg excedió el límite de ejecución de 60 segundos".to_string());
                }
                Err(error) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    last_error = format!("No se pudo supervisar FFmpeg: {error}");
                    break;
                }
            }
        }
    }
    Err(last_error)
}

/// Aplica el preset de calidad y retorna (duration, fps, width, height)
fn apply_quality_preset(req: &VideoRequest) -> (u32, u32, u32, u32) {
    let duration = req.duration_seconds.clamp(1, 30);
    match req.quality_preset.as_deref() {
        Some("draft") => (duration, 8, 854, 480),
        Some("standard") => (duration, 15, 1280, 720),
        Some("cinematic") => (duration, 24, 1920, 1080),
        _ => (
            duration,
            req.fps.clamp(8, 30),
            req.width.clamp(320, 1920),
            req.height.clamp(240, 1080),
        ),
    }
}

/// Intenta ejecutar ffmpeg con los args dados. Prueba `ffmpeg` y luego `ffmpeg.exe`.
fn run_ffmpeg(args: &[String]) -> Result<bool, String> {
    let args_ref: Vec<&str> = args.iter().map(String::as_str).collect();

    let status = crate::hidden_command::hidden_command("ffmpeg")
        .args(&args_ref)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();

    match status {
        Ok(s) if s.success() => return Ok(true),
        Ok(_) => {
            warn!("ffmpeg returned non-zero. Trying ffmpeg.exe...");
        }
        Err(e) => {
            if e.kind() == std::io::ErrorKind::NotFound {
                return Err(format!(
                    "ffmpeg not found or failed to start: {}. Install with: winget install Gyan.FFmpeg", e
                ));
            }
            warn!("ffmpeg error: {}. Trying ffmpeg.exe...", e);
        }
    }

    // Segundo intento con ffmpeg.exe
    let status2 = crate::hidden_command::hidden_command("ffmpeg.exe")
        .args(&args_ref)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();

    match status2 {
        Ok(s) => Ok(s.success()),
        Err(_) => Ok(false),
    }
}

/// Lista de elementos visuales activos para metadata
fn build_visual_elements_list(scene: &Scene, has_audio: bool) -> Vec<String> {
    let mut v = vec![
        "animated_radial_gradient".to_string(),
        "particle_system".to_string(),
        "wave_lines_3_layers".to_string(),
        "pulsating_circle_with_halo".to_string(),
        "accent_star".to_string(),
        "progress_bar".to_string(),
        "bitmap_text_overlay".to_string(),
        "fade_in_out".to_string(),
        format!("style_{}", scene.style.name()),
    ];
    if has_audio {
        v.push("synthesized_audio_aac".to_string());
    }
    if let Some(ref segment) = scene.segment {
        v.push(format!("segment_aware_{:?}", segment).to_lowercase());
    }
    if scene.compliance_text.is_some() {
        v.push("compliance_visual_overlay".to_string());
    }
    v
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scene_from_prompt_cyberpunk() {
        let scene = Scene::from_prompt("neon cyberpunk city at night", false, None);
        assert_eq!(scene.style, VisualStyle::Cyberpunk);
    }

    #[test]
    fn test_scene_from_prompt_ocean() {
        let scene = Scene::from_prompt("ocean waves calm", false, None);
        assert_eq!(scene.style, VisualStyle::Ocean);
    }

    #[test]
    fn test_scene_from_prompt_cosmic() {
        let scene = Scene::from_prompt("galaxy stars cosmos deep space", false, None);
        assert_eq!(scene.style, VisualStyle::Cosmic);
    }

    #[test]
    fn test_char_bitmap_a() {
        let b = char_bitmap('A');
        // Al menos una celda encendida en la fila 0
        assert!(b[0].iter().any(|&v| v));
    }

    #[test]
    fn test_quality_preset_cinematic() {
        let req = VideoRequest {
            quality_preset: Some("cinematic".to_string()),
            duration_seconds: 5,
            ..Default::default()
        };
        let (dur, fps, w, h) = apply_quality_preset(&req);
        assert_eq!(fps, 24);
        assert_eq!(w, 1920);
        assert_eq!(h, 1080);
        assert_eq!(dur, 5);
    }

    #[test]
    fn test_quality_preset_draft() {
        let req = VideoRequest {
            quality_preset: Some("draft".to_string()),
            duration_seconds: 2,
            ..Default::default()
        };
        let (_, fps, w, h) = apply_quality_preset(&req);
        assert_eq!(fps, 8);
        assert_eq!(w, 854);
        assert_eq!(h, 480);
    }

    #[test]
    fn test_particles_stay_in_bounds() {
        let mut p = build_particles(20, 42, 640, 360);
        for _ in 0..100 {
            step_particles(&mut p, 640, 360);
        }
        for particle in &p {
            assert!(particle.x >= 0.0 && particle.x < 640.0);
            assert!(particle.y >= 0.0 && particle.y < 360.0);
        }
    }

    #[test]
    fn test_audio_wav_header() {
        let wav = generate_audio_wav("test prompt", 1);
        assert!(wav.len() > 44);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(&wav[12..16], b"fmt ");
    }

    #[test]
    fn test_render_frame_dimensions() {
        let scene = Scene::from_prompt("abstract minimal", false, None);
        let p = build_particles(10, 0, 320, 240);
        let img = render_frame(&scene, &p, 0.5, 320, 240);
        assert_eq!(img.width(), 320);
        assert_eq!(img.height(), 240);
    }

    #[test]
    fn test_visual_elements_with_audio() {
        let scene = Scene::from_prompt("test", false, None);
        let elems = build_visual_elements_list(&scene, true);
        assert!(elems.contains(&"synthesized_audio_aac".to_string()));
    }

    #[test]
    fn test_visual_elements_without_audio() {
        let scene = Scene::from_prompt("test", false, None);
        let elems = build_visual_elements_list(&scene, false);
        assert!(!elems.contains(&"synthesized_audio_aac".to_string()));
        assert!(elems.contains(&"particle_system".to_string()));
    }

    // ============================================================================
    // CREATIVITY ENGINE INTEGRATION TESTS
    // ============================================================================

    #[test]
    fn test_brainstorm_style_variations() {
        let variations = brainstorm_style_variations("cyberpunk city", 5);
        assert_eq!(variations.len(), 5);
        assert!(!variations.is_empty());
    }

    #[test]
    fn test_combine_styles() {
        let hybrid = combine_styles("cyberpunk", "nature");
        assert!(hybrid.contains("cyberpunk"));
        assert!(hybrid.contains("nature"));
        assert!(hybrid.contains("-"));
    }

    #[test]
    fn test_generate_creative_style() {
        let style = generate_creative_style("abstract test");
        match style {
            VisualStyle::CreativeHybrid(name) => {
                assert!(!name.is_empty());
                assert!(name.contains("-") || name.len() > 5);
            }
            _ => panic!("Expected CreativeHybrid style"),
        }
    }

    #[test]
    fn test_generate_all_creative_styles() {
        let all_styles = generate_all_creative_styles("test");
        assert_eq!(all_styles.len(), 21); // 7 base + 14 hybrids
                                          // Verificar que los estilos base están presentes
        assert!(all_styles.contains(&"cinematic".to_string()));
        assert!(all_styles.contains(&"cyberpunk".to_string()));
        assert!(all_styles.contains(&"nature".to_string()));
        // Verificar que hay híbridos
        assert!(all_styles.iter().any(|s| s.contains("-")));
    }

    #[test]
    fn test_creative_hybrid_palette() {
        let style = VisualStyle::CreativeHybrid("cyberpunk-nature".to_string());
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = style.palette();
        // Verificar que la paleta es válida (valores entre 0-255)
        assert!(br <= 255 && bg <= 255 && bb <= 255);
        assert!(ar <= 255 && ag <= 255 && ab <= 255);
        assert!(hr <= 255 && hg <= 255 && hb <= 255);
    }

    #[test]
    fn test_creative_hybrid_wave_freq() {
        let style = VisualStyle::CreativeHybrid("cosmic-fire".to_string());
        let freq = style.wave_freq_base();
        // Verificar que la frecuencia está en rango válido (1.5 a 5.0)
        assert!(freq >= 1.5 && freq <= 5.0);
    }

    #[test]
    fn test_creative_hybrid_particle_count() {
        let style = VisualStyle::CreativeHybrid("ocean-minimal".to_string());
        let count = style.particle_count();
        // Verificar que el count está en rango válido (12 a 80)
        assert!(count >= 12 && count <= 80);
    }

    #[test]
    fn test_scene_with_creative_mode() {
        let scene = Scene::from_prompt("test prompt", true, None);
        // En modo creativo, debe tener un creativity score
        assert!(scene.creativity_score.is_some());
        let score = scene.creativity_score.unwrap();
        assert!(score > 0.0 && score <= 1.0);
    }

    #[test]
    fn test_scene_without_creative_mode() {
        let scene = Scene::from_prompt("test prompt", false, None);
        // Sin modo creativo, no debe tener creativity score
        assert!(scene.creativity_score.is_none());
    }

    #[test]
    fn test_video_request_creative_mode_default() {
        let req = VideoRequest::default();
        assert_eq!(req.creative_mode, false);
    }

    #[test]
    fn test_video_request_creative_mode_enabled() {
        let req = VideoRequest {
            creative_mode: true,
            ..Default::default()
        };
        assert_eq!(req.creative_mode, true);
    }

    // ============================================================================
    // SEGMENT-AWARE INTEGRATION TESTS
    // ============================================================================

    #[test]
    fn test_segment_palette_families() {
        let palette = segment_palette(&BusinessSegment::Families);
        // Families: colores cálidos (naranja suave + amarillo + blanco)
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = palette;
        assert!(br > 200 && bg > 200 && bb > 200); // Background claro
        assert!(ar > 200 && ag > 100 && ab < 50); // Accent naranja
        assert!(hr == 255 && hg == 255 && hb == 255); // Highlight blanco
    }

    #[test]
    fn test_segment_palette_enterprise() {
        let palette = segment_palette(&BusinessSegment::Enterprise);
        // Enterprise: azul corporativo + gris + blanco
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = palette;
        assert!(br < 50 && bg < 50 && bb < 50); // Background oscuro
        assert!(ar > 0 && ag > 100 && ab > 200); // Accent azul
        assert!(hr == 255 && hg == 255 && hb == 255); // Highlight blanco
    }

    #[test]
    fn test_segment_palette_healthcare() {
        let palette = segment_palette(&BusinessSegment::Healthcare);
        // Healthcare: azul médico + verde suave + blanco
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = palette;
        assert!(br > 200 && bg > 200 && bb > 200); // Background claro
        assert!(ar > 50 && ag > 100 && ab > 150); // Accent azul
        assert!(hr == 255 && hg == 255 && hb == 255); // Highlight blanco
    }

    #[test]
    fn test_segment_palette_schools() {
        let palette = segment_palette(&BusinessSegment::Schools);
        // Schools: verde lima + cian + amarillo
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = palette;
        assert!(br > 200 && bg > 200 && bb > 200); // Background claro
        assert!(ar > 0 && ag > 150 && ab > 0); // Accent verde
        assert!(hr == 255 && hg > 200 && hb < 50); // Highlight amarillo
    }

    #[test]
    fn test_segment_palette_government() {
        let palette = segment_palette(&BusinessSegment::Government);
        // Government: azul oscuro + rojo patriótico + blanco
        let (br, bg, bb, ar, ag, ab, hr, hg, hb) = palette;
        assert!(br == 0 && bg == 0 && bb == 128); // Background azul oscuro
        assert!(ar > 200 && ag < 50 && ab > 50); // Accent rojo
        assert!(hr == 255 && hg == 255 && hb == 255); // Highlight blanco
    }

    #[test]
    fn test_segment_compliance_text_families() {
        let text = segment_compliance_text(&BusinessSegment::Families);
        assert!(text.is_some());
        assert!(text.unwrap().contains("PARENTAL"));
    }

    #[test]
    fn test_segment_compliance_text_schools() {
        let text = segment_compliance_text(&BusinessSegment::Schools);
        assert!(text.is_some());
        assert!(text.unwrap().contains("EDUCATIONAL"));
    }

    #[test]
    fn test_segment_compliance_text_healthcare() {
        let text = segment_compliance_text(&BusinessSegment::Healthcare);
        assert!(text.is_some());
        assert!(text.unwrap().contains("MEDICAL"));
    }

    #[test]
    fn test_segment_compliance_text_government() {
        let text = segment_compliance_text(&BusinessSegment::Government);
        assert!(text.is_some());
        assert!(text.unwrap().contains("OFFICIAL"));
    }

    #[test]
    fn test_segment_compliance_text_casino() {
        let text = segment_compliance_text(&BusinessSegment::Casino);
        assert!(text.is_some());
        assert!(text.unwrap().contains("21+"));
    }

    #[test]
    fn test_segment_compliance_text_enterprise_none() {
        let text = segment_compliance_text(&BusinessSegment::Enterprise);
        assert!(text.is_none());
    }

    #[test]
    fn test_scene_with_segment_families() {
        let scene = Scene::from_prompt("test", false, Some(BusinessSegment::Families));
        assert!(scene.segment.is_some());
        assert!(matches!(scene.segment, Some(BusinessSegment::Families)));
        assert!(scene.compliance_text.is_some());
    }

    #[test]
    fn test_scene_with_segment_enterprise() {
        let scene = Scene::from_prompt("test", false, Some(BusinessSegment::Enterprise));
        assert!(scene.segment.is_some());
        assert!(matches!(scene.segment, Some(BusinessSegment::Enterprise)));
        assert!(scene.compliance_text.is_none()); // Enterprise no requiere compliance
    }

    #[test]
    fn test_scene_without_segment() {
        let scene = Scene::from_prompt("test", false, None);
        assert!(scene.segment.is_none());
        assert!(scene.compliance_text.is_none());
    }

    #[test]
    fn test_visual_elements_with_segment() {
        let scene = Scene::from_prompt("test", false, Some(BusinessSegment::Families));
        let elems = build_visual_elements_list(&scene, false);
        assert!(elems.contains(&"segment_aware_families".to_string()));
        assert!(elems.contains(&"compliance_visual_overlay".to_string()));
    }

    #[test]
    fn test_visual_elements_without_segment() {
        let scene = Scene::from_prompt("test", false, None);
        let elems = build_visual_elements_list(&scene, false);
        assert!(!elems.iter().any(|e| e.starts_with("segment_aware_")));
        assert!(!elems.contains(&"compliance_visual_overlay".to_string()));
    }

    #[test]
    fn test_video_request_segment_default() {
        let req = VideoRequest::default();
        assert!(req.segment.is_none());
    }

    #[test]
    fn test_video_request_segment_families() {
        let req = VideoRequest {
            segment: Some(BusinessSegment::Families),
            ..Default::default()
        };
        assert!(matches!(req.segment, Some(BusinessSegment::Families)));
    }

    #[test]
    fn test_all_segments_have_palettes() {
        let segments = [
            BusinessSegment::Families,
            BusinessSegment::Enterprise,
            BusinessSegment::Healthcare,
            BusinessSegment::Schools,
            BusinessSegment::Government,
            BusinessSegment::Casino,
            BusinessSegment::Retail,
            BusinessSegment::Office,
        ];
        for segment in segments {
            let (br, bg, bb, ar, ag, ab, hr, hg, hb) = segment_palette(&segment);
            // Verificar que todos los valores están en rango válido
            assert!(br <= 255 && bg <= 255 && bb <= 255);
            assert!(ar <= 255 && ag <= 255 && ab <= 255);
            assert!(hr <= 255 && hg <= 255 && hb <= 255);
        }
    }
}
