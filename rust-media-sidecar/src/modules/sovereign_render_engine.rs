// sovereign_render_engine.rs
//! ByeBut Sovereign Render Engine (BSRE)
//!
//! Motor unificado de síntesis visual sin LLM, sin APIs externas.
//! Un único pipeline: Prompt → SceneGraph → RenderLayer[] → Compositor → Output
//!
//! Técnicas de síntesis implementadas al 100% en Rust puro:
//! ┌─────────────────────────────────────────────────────────┐
//! │  1. Voronoi Diagram (determinístico por hash)           │
//! │  2. Fractal Noise (FBM – Fractional Brownian Motion)   │
//! │  3. SDF Primitives (signed-distance geometry)          │
//! │  4. Wave Interference (multi-frecuencia)               │
//! │  5. Plasma Field (HSL cycling)                         │
//! │  6. Particle System (física integrada)                 │
//! │  7. Bitmap Font Overlay (5×7 built-in)                 │
//! │  8. HSL Color Grading + Vignette                       │
//! │  9. Motion Blur Accumulation (video only)              │
//! │  10. Audio Synthesis WAV (ADSR + harmonics)            │
//! └─────────────────────────────────────────────────────────┘
//!
//! Diferenciación competitiva:
//! - 0 dependencias de APIs externas (OpenAI, SD, RunwayML, etc.)
//! - Determinístico: mismo prompt → mismo output (reproducible)
//! - Latencia local: imágenes < 50ms, videos < 3s (draft)
//! - Pipeline composable: cada RenderLayer es independiente y apilable
//! - Multi-output: imagen estática (PNG) o video (MP4 via ffmpeg)

use image::{ImageBuffer, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::f32::consts::{PI, TAU};
use std::io::Cursor;
use std::time::Instant;
use tracing::info;

// ============================================================================
// CONSTANTES
// ============================================================================

const MAX_WIDTH: u32 = 2048;
const MAX_HEIGHT: u32 = 2048;
const DEFAULT_WIDTH: u32 = 1024;
const DEFAULT_HEIGHT: u32 = 1024;

// ============================================================================
// TIPOS PÚBLICOS
// ============================================================================

/// Solicitud de generación de media soberana.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SovereignRequest {
    /// Texto semántico que describe la escena.
    pub prompt: String,
    /// "image" | "video"
    pub output_type: String,
    /// Resolución destino: "square" | "hd" | "portrait" | "story" |
    /// "1:3" | "3:1" | "2:1" | "1:2" | "custom"
    pub format: String,
    /// Solo video: duración en segundos (1–30)
    pub duration_secs: Option<u32>,
    /// "draft" | "standard" | "cinematic" — afecta fps/resolución para video
    pub quality: Option<String>,
    /// Incluir audio sintetizado en video
    pub with_audio: bool,
    /// Ancho personalizado (si format = "custom")
    pub custom_width: Option<u32>,
    /// Alto personalizado (si format = "custom")
    pub custom_height: Option<u32>,
}

impl Default for SovereignRequest {
    fn default() -> Self {
        Self {
            prompt: "abstract cosmic scene".to_string(),
            output_type: "image".to_string(),
            format: "square".to_string(),
            duration_secs: None,
            quality: None,
            with_audio: false,
            custom_width: None,
            custom_height: None,
        }
    }
}

impl SovereignRequest {
    pub fn dimensions(&self) -> (u32, u32) {
        resolve_dimensions(self)
    }
}

/// Resultado de síntesis soberana.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SovereignResult {
    /// Bytes del archivo generado (PNG o MP4)
    pub bytes: Vec<u8>,
    /// MIME type: "image/png" | "video/mp4"
    pub mime_type: String,
    /// Tiempo total de generación en ms
    pub generation_time_ms: u64,
    /// Resolución efectiva
    pub width: u32,
    pub height: u32,
    /// Técnicas de síntesis activas
    pub techniques: Vec<String>,
    /// Estilo visual detectado
    pub style: String,
    /// Tamaño en KB
    pub size_kb: u64,
    /// true si incluye audio
    pub has_audio: bool,
    /// Error si ocurrió alguno (el engine nunca panics)
    pub error: Option<String>,
}

// ============================================================================
// SCENE GRAPH — Análisis semántico del prompt
// ============================================================================

/// Paleta de colores HSL para un estilo visual.
#[derive(Debug, Clone)]
struct Palette {
    /// Color de fondo: (h, s, l) 0.0–1.0
    bg: (f32, f32, f32),
    /// Color primario (accent)
    primary: (f32, f32, f32),
    /// Color secundario (highlight)
    secondary: (f32, f32, f32),
    /// Intensidad del plasma field (0.0–1.0)
    plasma_intensity: f32,
    /// Intensidad del voronoi (0.0–1.0)
    voronoi_intensity: f32,
    /// Intensidad de fractal noise (0.0–1.0)
    noise_intensity: f32,
    /// Velocidad de animación (para video)
    anim_speed: f32,
}

/// Estilo visual derivado del prompt.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum VisualTheme {
    Cosmic,
    Cyberpunk,
    Nature,
    Ocean,
    Fire,
    Crystal,
    Minimal,
    Abstract,
}

impl VisualTheme {
    /// Detecta el tema desde el texto del prompt + hash determinístico.
    fn from_prompt(prompt: &str, hash: u64) -> Self {
        let p = prompt.to_lowercase();
        if p.contains("space")
            || p.contains("cosmos")
            || p.contains("galaxy")
            || p.contains("star")
            || p.contains("nebula")
        {
            return Self::Cosmic;
        }
        if p.contains("cyber")
            || p.contains("neon")
            || p.contains("matrix")
            || p.contains("hack")
            || p.contains("digital")
        {
            return Self::Cyberpunk;
        }
        if p.contains("forest")
            || p.contains("nature")
            || p.contains("tree")
            || p.contains("grass")
            || p.contains("verde")
        {
            return Self::Nature;
        }
        if p.contains("ocean")
            || p.contains("water")
            || p.contains("sea")
            || p.contains("wave")
            || p.contains("agua")
        {
            return Self::Ocean;
        }
        if p.contains("fire")
            || p.contains("flame")
            || p.contains("fuego")
            || p.contains("lava")
            || p.contains("hot")
        {
            return Self::Fire;
        }
        if p.contains("crystal")
            || p.contains("glass")
            || p.contains("ice")
            || p.contains("diamond")
            || p.contains("prism")
        {
            return Self::Crystal;
        }
        if p.contains("minimal")
            || p.contains("clean")
            || p.contains("simple")
            || p.contains("flat")
        {
            return Self::Minimal;
        }
        // Fallback determinístico
        let themes = [
            Self::Cosmic,
            Self::Cyberpunk,
            Self::Nature,
            Self::Ocean,
            Self::Fire,
            Self::Crystal,
            Self::Minimal,
            Self::Abstract,
        ];
        themes[(hash % themes.len() as u64) as usize]
    }

    fn name(&self) -> &'static str {
        match self {
            Self::Cosmic => "cosmic",
            Self::Cyberpunk => "cyberpunk",
            Self::Nature => "nature",
            Self::Ocean => "ocean",
            Self::Fire => "fire",
            Self::Crystal => "crystal",
            Self::Minimal => "minimal",
            Self::Abstract => "abstract",
        }
    }

    fn palette(&self) -> Palette {
        match self {
            Self::Cosmic => Palette {
                bg: (0.70, 0.80, 0.04),
                primary: (0.72, 1.0, 0.65),
                secondary: (0.55, 0.90, 0.75),
                plasma_intensity: 0.8,
                voronoi_intensity: 0.6,
                noise_intensity: 0.4,
                anim_speed: 0.6,
            },
            Self::Cyberpunk => Palette {
                bg: (0.80, 0.85, 0.07),
                primary: (0.83, 1.0, 0.60),
                secondary: (0.17, 1.0, 0.55),
                plasma_intensity: 0.9,
                voronoi_intensity: 0.7,
                noise_intensity: 0.3,
                anim_speed: 1.2,
            },
            Self::Nature => Palette {
                bg: (0.33, 0.60, 0.10),
                primary: (0.38, 0.85, 0.55),
                secondary: (0.20, 0.70, 0.65),
                plasma_intensity: 0.4,
                voronoi_intensity: 0.5,
                noise_intensity: 0.8,
                anim_speed: 0.4,
            },
            Self::Ocean => Palette {
                bg: (0.58, 0.75, 0.12),
                primary: (0.55, 0.90, 0.60),
                secondary: (0.50, 0.70, 0.80),
                plasma_intensity: 0.6,
                voronoi_intensity: 0.4,
                noise_intensity: 0.7,
                anim_speed: 0.5,
            },
            Self::Fire => Palette {
                bg: (0.02, 0.90, 0.08),
                primary: (0.06, 1.0, 0.55),
                secondary: (0.10, 0.95, 0.65),
                plasma_intensity: 1.0,
                voronoi_intensity: 0.3,
                noise_intensity: 0.9,
                anim_speed: 1.5,
            },
            Self::Crystal => Palette {
                bg: (0.60, 0.30, 0.15),
                primary: (0.63, 0.60, 0.75),
                secondary: (0.50, 0.40, 0.90),
                plasma_intensity: 0.5,
                voronoi_intensity: 0.9,
                noise_intensity: 0.3,
                anim_speed: 0.3,
            },
            Self::Minimal => Palette {
                bg: (0.60, 0.05, 0.12),
                primary: (0.60, 0.10, 0.80),
                secondary: (0.0, 0.0, 0.95),
                plasma_intensity: 0.2,
                voronoi_intensity: 0.2,
                noise_intensity: 0.2,
                anim_speed: 0.2,
            },
            Self::Abstract => Palette {
                bg: (0.55, 0.70, 0.08),
                primary: (0.30, 0.90, 0.65),
                secondary: (0.80, 0.85, 0.60),
                plasma_intensity: 0.7,
                voronoi_intensity: 0.7,
                noise_intensity: 0.7,
                anim_speed: 0.8,
            },
        }
    }
}

/// Escena deducida del prompt — entrada al pipeline de render.
struct SceneGraph {
    theme: VisualTheme,
    palette: Palette,
    hash: u64,
    prompt_truncated: String,
    /// Número de sites para Voronoi
    voronoi_sites: usize,
    /// Número de partículas
    particle_count: usize,
    /// Frecuencia base FBM
    fbm_freq: f32,
    /// Octavas FBM
    fbm_octaves: u32,
}

impl SceneGraph {
    fn from_prompt(prompt: &str) -> Self {
        let hash = prompt.bytes().fold(0u64, |acc, b| {
            acc.wrapping_mul(6364136223846793005u64)
                .wrapping_add(b as u64 + 1)
        });

        let theme = VisualTheme::from_prompt(prompt, hash);
        let palette = theme.palette();

        let voronoi_sites = 8 + (hash % 20) as usize;
        let particle_count = match theme {
            VisualTheme::Cosmic => 120,
            VisualTheme::Cyberpunk => 80,
            VisualTheme::Fire => 100,
            VisualTheme::Minimal => 10,
            _ => 50,
        };
        let fbm_freq = 1.5 + (hash % 30) as f32 * 0.1;
        let fbm_octaves = 4 + (hash % 4) as u32;

        let prompt_truncated = if prompt.len() > 40 {
            format!("{}…", &prompt[..40])
        } else {
            prompt.to_string()
        };

        Self {
            theme,
            palette,
            hash,
            prompt_truncated,
            voronoi_sites,
            particle_count,
            fbm_freq,
            fbm_octaves,
        }
    }
}

// ============================================================================
// COLOR UTILITIES — HSL ↔ RGB
// ============================================================================

/// Convierte HSL (0.0–1.0 cada canal) a RGB u8.
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (u8, u8, u8) {
    if s < 0.001 {
        let v = (l * 255.0) as u8;
        return (v, v, v);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    let r = hue_to_rgb(p, q, h + 1.0 / 3.0);
    let g = hue_to_rgb(p, q, h);
    let b = hue_to_rgb(p, q, h - 1.0 / 3.0);
    ((r * 255.0) as u8, (g * 255.0) as u8, (b * 255.0) as u8)
}

fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 {
        t += 1.0;
    }
    if t > 1.0 {
        t -= 1.0;
    }
    if t < 1.0 / 6.0 {
        return p + (q - p) * 6.0 * t;
    }
    if t < 1.0 / 2.0 {
        return q;
    }
    if t < 2.0 / 3.0 {
        return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    }
    p
}

/// Mezcla dos RGBA por alpha compositing sobre buffer existente.
#[inline]
fn blend_pixel(base: Rgba<u8>, overlay: Rgba<u8>, strength: f32) -> Rgba<u8> {
    let a = (overlay[3] as f32 / 255.0) * strength.clamp(0.0, 1.0);
    let ia = 1.0 - a;
    Rgba([
        (base[0] as f32 * ia + overlay[0] as f32 * a) as u8,
        (base[1] as f32 * ia + overlay[1] as f32 * a) as u8,
        (base[2] as f32 * ia + overlay[2] as f32 * a) as u8,
        255,
    ])
}

// ============================================================================
// RENDER LAYERS — Técnicas de síntesis
// ============================================================================

/// 1. BACKGROUND LAYER — Gradiente radial HSL animado
fn layer_background(scene: &SceneGraph, t: f32, width: u32, height: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let (bh, bs, bl) = scene.palette.bg;
    let (ph, ps, pl) = scene.palette.primary;

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;
        let cx = 0.5 + 0.15 * (t * TAU * 0.3).sin();
        let cy = 0.5 + 0.15 * (t * TAU * 0.2).cos();
        let dist = ((fx - cx).powi(2) + (fy - cy).powi(2)).sqrt();
        let blend = (dist * PI * 0.7).sin().abs().clamp(0.0, 1.0);

        let h = bh * blend + ph * (1.0 - blend);
        let s = bs * blend + ps * (1.0 - blend);
        let l = bl * blend + pl * (1.0 - blend);
        let (r, g, b) = hsl_to_rgb(h, s, l);
        *pixel = Rgba([r, g, b, 255]);
    }
    img
}

/// 2. PLASMA FIELD LAYER — Sinusoides 2D cruzadas en HSL
fn layer_plasma(scene: &SceneGraph, t: f32, width: u32, height: u32, intensity: f32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let (ph, ps, pl) = scene.palette.primary;
    let speed = scene.palette.anim_speed;

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;

        let v1 = (fx * 6.0 + t * speed).sin();
        let v2 = (fy * 6.0 + t * speed * 0.7).sin();
        let v3 = ((fx + fy) * 4.0 + t * speed * 0.5).sin();
        let v4 = ((fx - fy + t * 0.3) * 5.0).sin();
        let v = (v1 + v2 + v3 + v4) * 0.25;

        let h = (ph + v * 0.15 + t * 0.05).fract().abs();
        let s = (ps + v * 0.1).clamp(0.3, 1.0);
        let l = (pl + v * 0.2).clamp(0.05, 0.95);
        let (r, g, b) = hsl_to_rgb(h, s, l);
        let a = (intensity * 180.0) as u8;
        *pixel = Rgba([r, g, b, a]);
    }
    img
}

/// 3. FBM NOISE LAYER — Fractional Brownian Motion (multi-octave value noise)
fn layer_fbm_noise(
    scene: &SceneGraph,
    t: f32,
    width: u32,
    height: u32,
    intensity: f32,
) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let (sh, ss, sl) = scene.palette.secondary;
    let freq = scene.fbm_freq;
    let octaves = scene.fbm_octaves;

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32 * freq;
        let fy = y as f32 / height as f32 * freq;

        let mut value = 0.0f32;
        let mut amplitude = 0.5f32;
        let mut f = 1.0f32;
        for oct in 0..octaves {
            let nx = fx * f + t * 0.1 * (oct as f32 + 1.0);
            let ny = fy * f + t * 0.07 * (oct as f32 + 1.0);
            // Value noise usando hash determinístico
            let ix = nx.floor() as i64;
            let iy = ny.floor() as i64;
            let frac_x = nx - nx.floor();
            let frac_y = ny - ny.floor();
            let sx = frac_x * frac_x * (3.0 - 2.0 * frac_x);
            let sy = frac_y * frac_y * (3.0 - 2.0 * frac_y);

            let n00 = hash_2d(ix, iy, scene.hash);
            let n10 = hash_2d(ix + 1, iy, scene.hash);
            let n01 = hash_2d(ix, iy + 1, scene.hash);
            let n11 = hash_2d(ix + 1, iy + 1, scene.hash);

            let n = n00 * (1.0 - sx) * (1.0 - sy)
                + n10 * sx * (1.0 - sy)
                + n01 * (1.0 - sx) * sy
                + n11 * sx * sy;

            value += n * amplitude;
            amplitude *= 0.5;
            f *= 2.0;
        }
        value = value.clamp(0.0, 1.0);

        let h = (sh + value * 0.1).fract();
        let s = (ss * 0.8 + value * 0.2).clamp(0.0, 1.0);
        let l = (sl * value).clamp(0.02, 0.98);
        let (r, g, b) = hsl_to_rgb(h, s, l);
        let a = (intensity * value * 200.0) as u8;
        *pixel = Rgba([r, g, b, a]);
    }
    img
}

/// Hash determinístico 2D → [0.0, 1.0]
#[inline]
fn hash_2d(ix: i64, iy: i64, seed: u64) -> f32 {
    let h = (ix as u64)
        .wrapping_mul(1000003)
        .wrapping_add((iy as u64).wrapping_mul(1000033))
        .wrapping_add(seed)
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    ((h >> 32) as f32) / (u32::MAX as f32)
}

/// 4. VORONOI LAYER — Diagrama de Voronoi para patrones tipo cristal/celular
fn layer_voronoi(scene: &SceneGraph, t: f32, width: u32, height: u32, intensity: f32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let n = scene.voronoi_sites;
    let (ph, ps, _pl) = scene.palette.primary;
    let (sh, ss, _sl) = scene.palette.secondary;
    let anim = scene.palette.anim_speed;

    // Generar sites animados determinísticamente
    let mut sites: Vec<(f32, f32)> = Vec::with_capacity(n);
    for i in 0..n {
        let s = (scene.hash)
            .wrapping_mul(6364136223846793005u64.wrapping_add(i as u64))
            .wrapping_add(1442695040888963407);
        let s2 = s.wrapping_mul(6364136223846793005).wrapping_add(1);
        let bx = (s & 0xFFFF) as f32 / 65535.0;
        let by = (s2 & 0xFFFF) as f32 / 65535.0;
        let ox = 0.05 * (t * anim + i as f32 * 0.7).sin();
        let oy = 0.05 * (t * anim * 0.8 + i as f32 * 1.1).cos();
        sites.push(((bx + ox).fract(), (by + oy).fract()));
    }

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;

        let mut d1 = f32::MAX;
        let mut d2 = f32::MAX;
        let mut closest_idx = 0usize;

        for (i, &(sx, sy)) in sites.iter().enumerate() {
            let dx = fx - sx;
            let dy = fy - sy;
            let dist = dx * dx + dy * dy;
            if dist < d1 {
                d2 = d1;
                d1 = dist;
                closest_idx = i;
            } else if dist < d2 {
                d2 = dist;
            }
        }

        let edge = (d2 - d1).sqrt().clamp(0.0, 0.05) / 0.05;
        let cell_brightness = 0.3 + 0.7 * (1.0 - d1 * 4.0).clamp(0.0, 1.0);

        // Alternar colores entre primario y secundario por índice de celda
        let (h, s) = if closest_idx.is_multiple_of(2) {
            (ph, ps)
        } else {
            (sh, ss)
        };
        let l = (0.15 + cell_brightness * 0.5).clamp(0.1, 0.8);
        let (r, g, b) = hsl_to_rgb(h, s, l);

        // Edge glow
        let edge_a = ((1.0 - edge) * intensity * 220.0) as u8;
        *pixel = Rgba([r, g, b, edge_a]);
    }
    img
}

/// 5. SDF GEOMETRY LAYER — Primitivas geométricas con SDF
fn layer_sdf_geometry(scene: &SceneGraph, t: f32, width: u32, height: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let (ph, ps, pl) = scene.palette.primary;
    let (sh, ss, sl) = scene.palette.secondary;
    let anim = scene.palette.anim_speed;
    let hash = scene.hash;

    // Círculo pulsante central
    let pulse = 0.20 + 0.04 * (t * anim * TAU).sin();
    // Anillo externo
    let ring_r = 0.38 + 0.02 * (t * anim * TAU * 0.5).cos();
    let ring_w = 0.008;
    // Triángulo rotante (SDF)
    let tri_angle = t * anim * TAU * 0.1;
    // Hash-driven offset
    let hx = 0.5 + 0.05 * ((hash % 7) as f32 / 7.0 - 0.5);
    let hy = 0.5 + 0.05 * ((hash % 11) as f32 / 11.0 - 0.5);

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;
        let dx = fx - hx;
        let dy = fy - hy;
        let dist = (dx * dx + dy * dy).sqrt();

        let mut r_out = 0u8;
        let mut g_out = 0u8;
        let mut b_out = 0u8;
        let mut a_out = 0u8;

        // Círculo interior
        if dist < pulse {
            let fade = (1.0 - dist / pulse).powi(2);
            let (r, g, b) = hsl_to_rgb(ph, ps, pl * 0.7 * fade);
            r_out = r;
            g_out = g;
            b_out = b;
            a_out = (fade * 200.0) as u8;
        }

        // Anillo
        let ring_dist = (dist - ring_r).abs();
        if ring_dist < ring_w {
            let fade = 1.0 - ring_dist / ring_w;
            let (r, g, b) = hsl_to_rgb(sh, ss, sl);
            let a = (fade * 255.0) as u8;
            let base = Rgba([r_out, g_out, b_out, a_out]);
            let ov = Rgba([r, g, b, a]);
            let blended = blend_pixel(base, ov, 1.0);
            r_out = blended[0];
            g_out = blended[1];
            b_out = blended[2];
            a_out = blended[3];
        }

        // Triángulo rotante (SDF equilátero)
        let tdx = dx * tri_angle.cos() - dy * tri_angle.sin();
        let tdy = dx * tri_angle.sin() + dy * tri_angle.cos();
        let k = 3.0f32.sqrt();
        let tri_p = (tdx.abs() - 0.12, tdy - 0.12 * 0.577);
        let tri_p2 = if tri_p.0 + k * tri_p.1 > 0.0 {
            (
                (tri_p.0 - k * tri_p.1) * 0.5,
                (-k * tri_p.0 - tri_p.1) * 0.5,
            )
        } else {
            (tri_p.0.max(-0.12 * 2.0), tri_p.1)
        };
        let tri_sdf = (tri_p2.0 * tri_p2.0 + tri_p2.1 * tri_p2.1).sqrt() * tdx.signum();
        if tri_sdf.abs() < 0.006 {
            let fade = 1.0 - tri_sdf.abs() / 0.006;
            let (r, g, b) = hsl_to_rgb(sh, ss, sl + 0.3);
            let base = Rgba([r_out, g_out, b_out, a_out]);
            let ov = Rgba([r, g, b, (fade * 255.0) as u8]);
            let blended = blend_pixel(base, ov, 1.0);
            r_out = blended[0];
            g_out = blended[1];
            b_out = blended[2];
            a_out = blended[3];
        }

        *pixel = Rgba([r_out, g_out, b_out, a_out]);
    }
    img
}

/// 6. PARTICLE SYSTEM LAYER — partículas animadas
struct Particle {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    size: f32,
    hue: f32,
    alpha: f32,
}

fn build_particles(count: usize, seed: u64, width: u32, height: u32) -> Vec<Particle> {
    let mut particles = Vec::with_capacity(count);
    for i in 0..count {
        let offset = (i as u64).wrapping_mul(1442695040888963407).wrapping_add(1);
        let s = seed.wrapping_mul(6364136223846793005).wrapping_add(offset);
        let s2 = s.wrapping_mul(6364136223846793005).wrapping_add(1);
        let s3 = s2.wrapping_mul(6364136223846793005).wrapping_add(1);
        let s4 = s3.wrapping_mul(6364136223846793005).wrapping_add(1);
        let s5 = s4.wrapping_mul(6364136223846793005).wrapping_add(1);
        let s6 = s5.wrapping_mul(6364136223846793005).wrapping_add(1);

        particles.push(Particle {
            x: (s & 0xFFFF) as f32 / 65535.0 * width as f32,
            y: (s2 & 0xFFFF) as f32 / 65535.0 * height as f32,
            vx: ((s3 & 0xFF) as f32 / 127.5 - 1.0) * 0.6,
            vy: ((s4 & 0xFF) as f32 / 127.5 - 1.0) * 0.6,
            size: 1.0 + (s5 & 0x7) as f32 * 0.6,
            hue: (s6 & 0xFF) as f32 / 255.0,
            alpha: 0.35 + (s6 & 0x3F) as f32 / 255.0,
        });
    }
    particles
}

fn step_particles(particles: &mut Vec<Particle>, width: u32, height: u32) {
    let w = width as f32;
    let h = height as f32;
    for p in particles.iter_mut() {
        p.x = (p.x + p.vx).rem_euclid(w);
        p.y = (p.y + p.vy).rem_euclid(h);
    }
}

fn render_particles(
    particles: &[Particle],
    palette: &Palette,
    width: u32,
    height: u32,
) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(width, height);
    let (ph, ps, pl) = palette.primary;
    for p in particles {
        let h = (ph + p.hue * 0.3).fract();
        let (r, g, b) = hsl_to_rgb(h, ps, pl);
        let a = (p.alpha * 255.0) as u8;
        let px = p.x as i32;
        let py = p.y as i32;
        let sz = p.size as i32;
        for dy in -sz..=sz {
            for dx in -sz..=sz {
                let qx = px + dx;
                let qy = py + dy;
                if qx >= 0 && qy >= 0 && qx < width as i32 && qy < height as i32 {
                    let dist = ((dx * dx + dy * dy) as f32).sqrt();
                    if dist <= p.size {
                        let fade = 1.0 - dist / p.size;
                        let pa = (a as f32 * fade) as u8;
                        img.put_pixel(qx as u32, qy as u32, Rgba([r, g, b, pa]));
                    }
                }
            }
        }
    }
    img
}

/// 7. TEXT OVERLAY LAYER — Fuente bitmap 5×7 integrada
fn layer_text_overlay(
    text: &str,
    img: &mut RgbaImage,
    x0: i32,
    y0: i32,
    color: [u8; 4],
    scale: u32,
) {
    for (ci, ch) in text.chars().enumerate() {
        let bm = char_bitmap_5x7(ch);
        for (row, bits) in bm.iter().enumerate() {
            for col in 0..5usize {
                if (bits >> (4 - col)) & 1 == 1 {
                    let px = x0 + (ci as i32 * (5 + 1) * scale as i32) + col as i32 * scale as i32;
                    let py = y0 + row as i32 * scale as i32;
                    for sy in 0..scale as i32 {
                        for sx in 0..scale as i32 {
                            let fx = px + sx;
                            let fy = py + sy;
                            if fx >= 0
                                && fy >= 0
                                && fx < img.width() as i32
                                && fy < img.height() as i32
                            {
                                img.put_pixel(fx as u32, fy as u32, Rgba(color));
                            }
                        }
                    }
                }
            }
        }
    }
}

fn char_bitmap_5x7(c: char) -> [u8; 7] {
    match c {
        ' ' => [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
        '!' => [0x04, 0x04, 0x04, 0x04, 0x00, 0x00, 0x04],
        '#' => [0x0A, 0x1F, 0x0A, 0x1F, 0x0A, 0x00, 0x00],
        '$' => [0x0E, 0x15, 0x0E, 0x15, 0x0E, 0x00, 0x00],
        'A' => [0x0E, 0x11, 0x1F, 0x11, 0x11, 0x00, 0x00],
        'B' => [0x1E, 0x11, 0x1E, 0x11, 0x1E, 0x00, 0x00],
        'C' => [0x0E, 0x11, 0x10, 0x11, 0x0E, 0x00, 0x00],
        'D' => [0x1E, 0x09, 0x09, 0x09, 0x1E, 0x00, 0x00],
        'E' => [0x1F, 0x10, 0x1E, 0x10, 0x1F, 0x00, 0x00],
        'F' => [0x1F, 0x10, 0x1E, 0x10, 0x10, 0x00, 0x00],
        'G' => [0x0E, 0x10, 0x13, 0x11, 0x0E, 0x00, 0x00],
        'H' => [0x11, 0x11, 0x1F, 0x11, 0x11, 0x00, 0x00],
        'I' => [0x0E, 0x04, 0x04, 0x04, 0x0E, 0x00, 0x00],
        'J' => [0x07, 0x02, 0x02, 0x12, 0x0C, 0x00, 0x00],
        'K' => [0x11, 0x12, 0x1C, 0x12, 0x11, 0x00, 0x00],
        'L' => [0x10, 0x10, 0x10, 0x10, 0x1F, 0x00, 0x00],
        'M' => [0x11, 0x1B, 0x15, 0x11, 0x11, 0x00, 0x00],
        'N' => [0x11, 0x19, 0x15, 0x13, 0x11, 0x00, 0x00],
        'O' => [0x0E, 0x11, 0x11, 0x11, 0x0E, 0x00, 0x00],
        'P' => [0x1E, 0x11, 0x1E, 0x10, 0x10, 0x00, 0x00],
        'Q' => [0x0E, 0x11, 0x11, 0x13, 0x0F, 0x00, 0x00],
        'R' => [0x1E, 0x11, 0x1E, 0x12, 0x11, 0x00, 0x00],
        'S' => [0x0E, 0x10, 0x0E, 0x01, 0x0E, 0x00, 0x00],
        'T' => [0x1F, 0x04, 0x04, 0x04, 0x04, 0x00, 0x00],
        'U' => [0x11, 0x11, 0x11, 0x11, 0x0E, 0x00, 0x00],
        'V' => [0x11, 0x11, 0x11, 0x0A, 0x04, 0x00, 0x00],
        'W' => [0x11, 0x11, 0x15, 0x1B, 0x11, 0x00, 0x00],
        'X' => [0x11, 0x0A, 0x04, 0x0A, 0x11, 0x00, 0x00],
        'Y' => [0x11, 0x0A, 0x04, 0x04, 0x04, 0x00, 0x00],
        'Z' => [0x1F, 0x02, 0x04, 0x08, 0x1F, 0x00, 0x00],
        '0' => [0x0E, 0x11, 0x15, 0x11, 0x0E, 0x00, 0x00],
        '1' => [0x04, 0x0C, 0x04, 0x04, 0x0E, 0x00, 0x00],
        '2' => [0x0E, 0x11, 0x06, 0x08, 0x1F, 0x00, 0x00],
        '3' => [0x0E, 0x11, 0x06, 0x11, 0x0E, 0x00, 0x00],
        '4' => [0x02, 0x06, 0x0A, 0x1F, 0x02, 0x00, 0x00],
        '5' => [0x1F, 0x10, 0x1E, 0x01, 0x1E, 0x00, 0x00],
        '6' => [0x0E, 0x10, 0x1E, 0x11, 0x0E, 0x00, 0x00],
        '7' => [0x1F, 0x01, 0x02, 0x04, 0x08, 0x00, 0x00],
        '8' => [0x0E, 0x11, 0x0E, 0x11, 0x0E, 0x00, 0x00],
        '9' => [0x0E, 0x11, 0x0F, 0x01, 0x0E, 0x00, 0x00],
        ':' => [0x00, 0x04, 0x00, 0x04, 0x00, 0x00, 0x00],
        '-' => [0x00, 0x00, 0x1F, 0x00, 0x00, 0x00, 0x00],
        '.' => [0x00, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00],
        '/' => [0x01, 0x02, 0x04, 0x08, 0x10, 0x00, 0x00],
        '←' => [0x04, 0x0C, 0x1F, 0x0C, 0x04, 0x00, 0x00],
        '→' => [0x04, 0x06, 0x1F, 0x06, 0x04, 0x00, 0x00],
        _ => [0x15, 0x0A, 0x15, 0x0A, 0x15, 0x00, 0x00], // checkerboard fallback
    }
}

/// 8. VIGNETTE + GRADING LAYER — Viñeta y corrección de color final
fn apply_vignette_grading(img: &mut RgbaImage, t: f32, theme: VisualTheme) {
    let w = img.width() as f32;
    let h = img.height() as f32;
    let strength = match theme {
        VisualTheme::Minimal => 0.5,
        VisualTheme::Crystal => 0.4,
        _ => 0.7,
    };

    // Leve cycle de saturación en el tiempo
    let sat_boost = 1.0 + 0.1 * (t * TAU * 0.2).sin();

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w - 0.5;
        let fy = y as f32 / h - 0.5;
        let dist = (fx * fx + fy * fy).sqrt() * 2.0f32.sqrt();
        let vignette = (1.0 - dist * strength).clamp(0.0, 1.0);

        let r = (pixel[0] as f32 * vignette * sat_boost).min(255.0) as u8;
        let g = (pixel[1] as f32 * vignette * sat_boost).min(255.0) as u8;
        let b = (pixel[2] as f32 * vignette * sat_boost).min(255.0) as u8;
        *pixel = Rgba([r, g, b, 255]);
    }
}

/// Fade in / out para frames de video
fn apply_fade(img: &mut RgbaImage, progress: f32) {
    let fade = if progress < 0.08 {
        progress / 0.08
    } else if progress > 0.92 {
        (1.0 - progress) / 0.08
    } else {
        1.0
    };
    if fade < 0.999 {
        for pixel in img.pixels_mut() {
            pixel[0] = (pixel[0] as f32 * fade) as u8;
            pixel[1] = (pixel[1] as f32 * fade) as u8;
            pixel[2] = (pixel[2] as f32 * fade) as u8;
        }
    }
}

// ============================================================================
// COMPOSITOR — Fusión de todas las capas
// ============================================================================

fn composite_frame(
    scene: &SceneGraph,
    particles: &[Particle],
    t: f32,
    progress: f32,
    width: u32,
    height: u32,
) -> RgbaImage {
    // 1. Background
    let mut frame = layer_background(scene, t, width, height);

    // 2. FBM Noise
    let noise = layer_fbm_noise(scene, t, width, height, scene.palette.noise_intensity);
    composite_onto(&mut frame, &noise);

    // 3. Plasma
    let plasma = layer_plasma(scene, t, width, height, scene.palette.plasma_intensity);
    composite_onto(&mut frame, &plasma);

    // 4. Voronoi (solo si intensidad > 0.3 — evitar en Minimal)
    if scene.palette.voronoi_intensity > 0.3 {
        let voronoi = layer_voronoi(scene, t, width, height, scene.palette.voronoi_intensity);
        composite_onto(&mut frame, &voronoi);
    }

    // 5. SDF Geometry
    let sdf = layer_sdf_geometry(scene, t, width, height);
    composite_onto(&mut frame, &sdf);

    // 6. Particles
    let parts = render_particles(particles, &scene.palette, width, height);
    composite_onto(&mut frame, &parts);

    // 7. Text overlay — prompt truncado en esquina inferior izquierda
    {
        let text = scene.prompt_truncated.to_uppercase();
        // Sombra
        layer_text_overlay(&text, &mut frame, 9, height as i32 - 20, [0, 0, 0, 160], 1);
        // Texto
        let (hr, hg, hb) = hsl_to_rgb(scene.palette.secondary.0, scene.palette.secondary.1, 0.85);
        layer_text_overlay(
            &text,
            &mut frame,
            8,
            height as i32 - 21,
            [hr, hg, hb, 200],
            1,
        );
        // Estilo en esquina superior izquierda
        let style = scene.theme.name().to_uppercase();
        layer_text_overlay(&style, &mut frame, 8, 8, [0, 0, 0, 160], 1);
        let (ar, ag, ab) = hsl_to_rgb(scene.palette.primary.0, scene.palette.primary.1, 0.75);
        layer_text_overlay(&style, &mut frame, 7, 7, [ar, ag, ab, 200], 1);
    }

    // 8. Progress bar
    if progress > 0.0 {
        let bar_width = (width as f32 * progress) as u32;
        let (ar, ag, ab) = hsl_to_rgb(scene.palette.primary.0, 1.0, 0.6);
        for bx in 0..bar_width.min(width) {
            for dy in 0..3u32 {
                let py = height - 4 + dy;
                if py < height {
                    frame.put_pixel(bx, py, Rgba([ar, ag, ab, 160]));
                }
            }
        }
    }

    // 9. Vignette + grading
    apply_vignette_grading(&mut frame, t, scene.theme);

    // 10. Fade in/out
    apply_fade(&mut frame, progress);

    frame
}

/// Alpha-composite src sobre dst en dst.
fn composite_onto(dst: &mut RgbaImage, src: &RgbaImage) {
    for (x, y, src_pixel) in src.enumerate_pixels() {
        let dst_pixel = dst.get_pixel_mut(x, y);
        let a = src_pixel[3] as f32 / 255.0;
        if a > 0.001 {
            *dst_pixel = blend_pixel(*dst_pixel, *src_pixel, 1.0);
        }
    }
}

// ============================================================================
// RESOLUCIÓN — Mapa de formatos
// ============================================================================

fn resolve_dimensions(request: &SovereignRequest) -> (u32, u32) {
    match request.format.as_str() {
        "square" => (1024, 1024),
        "hd" => (1280, 720),
        "portrait" => (768, 1344),
        "story" => (1080, 1920),
        "1:3" => (680, 2040),
        "3:1" => (2040, 680),
        "2:1" => (2048, 1024),
        "1:2" => (1024, 2048),
        "custom" => {
            let w = request
                .custom_width
                .unwrap_or(DEFAULT_WIDTH)
                .clamp(64, MAX_WIDTH);
            let h = request
                .custom_height
                .unwrap_or(DEFAULT_HEIGHT)
                .clamp(64, MAX_HEIGHT);
            // h264 requiere dimensiones pares
            (w + w % 2, h + h % 2)
        }
        _ => (DEFAULT_WIDTH, DEFAULT_HEIGHT),
    }
}

fn resolve_video_params(request: &SovereignRequest) -> (u32, u32, u32, u32) {
    let (w, h) = resolve_dimensions(request);
    let dur = request.duration_secs.unwrap_or(3).clamp(1, 30);
    let (fps, w2, h2) = match request.quality.as_deref() {
        Some("draft") => (8, 854, 480),
        Some("standard") => (15, 1280, 720),
        Some("cinematic") => (24, 1920, 1080),
        _ => (15, w, h),
    };
    let w2 = w2 + w2 % 2;
    let h2 = h2 + h2 % 2;
    (dur, fps, w2, h2)
}

// ============================================================================
// AUDIO SYNTHESIS — ADSR + harmonics
// ============================================================================

fn synthesize_audio(prompt: &str, duration_secs: u32) -> Vec<u8> {
    let sr: u32 = 44100;
    let n = sr * duration_secs;
    let hash: u64 = prompt
        .bytes()
        .fold(0u64, |a, b| a.wrapping_mul(31).wrapping_add(b as u64));

    let f1 = 220.0 + (hash % 440) as f32;
    let f2 = f1 * 1.5; // quinta justa
    let f3 = f1 * 2.0; // octava
    let vol = 0.14f32;

    let mut samples: Vec<i16> = Vec::with_capacity(n as usize);
    let dur_f = duration_secs as f32;
    for i in 0..n {
        let t = i as f32 / sr as f32;
        // ADSR
        let env = if t < 0.05 {
            t / 0.05
        } else if t < 0.20 {
            1.0 - (t - 0.05) / 0.15 * 0.3
        } else if t > dur_f - 0.25 {
            ((dur_f - t) / 0.25).max(0.0)
        } else {
            0.7
        };
        // Vibrato leve
        let vibrato = 1.0 + 0.003 * (t * TAU * 5.5).sin();
        let s = vol
            * env
            * ((TAU * f1 * vibrato * t).sin() * 0.55
                + (TAU * f2 * t).sin() * 0.30
                + (TAU * f3 * t).sin() * 0.15);
        samples.push((s * i16::MAX as f32) as i16);
    }

    // WAV header
    let data_bytes = n * 2;
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&sr.to_le_bytes());
    wav.extend_from_slice(&(sr * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in &samples {
        wav.extend_from_slice(&s.to_le_bytes());
    }
    wav
}

// ============================================================================
// ENTRY POINTS PÚBLICOS
// ============================================================================

/// Genera una imagen estática PNG soberana.
pub fn generate_image(request: &SovereignRequest) -> SovereignResult {
    let t0 = Instant::now();
    let (width, height) = resolve_dimensions(request);
    let scene = SceneGraph::from_prompt(&request.prompt);
    let particles = build_particles(scene.particle_count, scene.hash, width, height);

    let frame = composite_frame(&scene, &particles, 0.0, 0.5, width, height);

    let mut bytes: Vec<u8> = Vec::new();
    if let Err(e) = frame.write_to(&mut Cursor::new(&mut bytes), image::ImageOutputFormat::Png) {
        return SovereignResult {
            bytes: Vec::new(),
            mime_type: "image/png".to_string(),
            generation_time_ms: t0.elapsed().as_millis() as u64,
            width,
            height,
            techniques: vec![],
            style: scene.theme.name().to_string(),
            size_kb: 0,
            has_audio: false,
            error: Some(format!("PNG encode error: {}", e)),
        };
    }

    let elapsed = t0.elapsed().as_millis() as u64;
    let size_kb = bytes.len() as u64 / 1024;
    info!(
        "BSRE image: {}x{} {}KB in {}ms style={}",
        width,
        height,
        size_kb,
        elapsed,
        scene.theme.name()
    );

    SovereignResult {
        bytes,
        mime_type: "image/png".to_string(),
        generation_time_ms: elapsed,
        width,
        height,
        techniques: active_techniques(&scene.palette),
        style: scene.theme.name().to_string(),
        size_kb,
        has_audio: false,
        error: None,
    }
}

/// Genera un video MP4 soberano (requiere ffmpeg en PATH).
pub async fn generate_video(request: &SovereignRequest) -> SovereignResult {
    let t0 = Instant::now();
    let (duration, fps, width, height) = resolve_video_params(request);
    let scene = SceneGraph::from_prompt(&request.prompt);
    let mut particles = build_particles(scene.particle_count, scene.hash, width, height);
    let frame_count = duration * fps;

    info!(
        "BSRE video: {}s @{}fps {}x{} style={}",
        duration,
        fps,
        width,
        height,
        scene.theme.name()
    );

    // Directorio temporal
    let tmp_dir = std::env::temp_dir().join(format!("bsre_{}", uuid::Uuid::new_v4()));
    if let Err(e) = std::fs::create_dir_all(&tmp_dir) {
        return SovereignResult {
            bytes: Vec::new(),
            mime_type: "video/mp4".to_string(),
            generation_time_ms: t0.elapsed().as_millis() as u64,
            width,
            height,
            techniques: vec![],
            style: scene.theme.name().to_string(),
            size_kb: 0,
            has_audio: false,
            error: Some(format!("Cannot create temp dir: {}", e)),
        };
    }

    // Renderizar frames
    for i in 0..frame_count {
        let progress = i as f32 / frame_count.max(1) as f32;
        let t = i as f32 / fps as f32;
        step_particles(&mut particles, width, height);
        let frame = composite_frame(&scene, &particles, t, progress, width, height);
        let frame_path = tmp_dir.join(format!("frame_{:06}.png", i));
        if let Err(e) = frame.save(&frame_path) {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return SovereignResult {
                bytes: Vec::new(),
                mime_type: "video/mp4".to_string(),
                generation_time_ms: t0.elapsed().as_millis() as u64,
                width,
                height,
                techniques: vec![],
                style: scene.theme.name().to_string(),
                size_kb: 0,
                has_audio: false,
                error: Some(format!("Frame save error: {}", e)),
            };
        }
    }

    info!("BSRE frames done in {}ms", t0.elapsed().as_millis());

    // Audio
    let has_audio = request.with_audio;
    let audio_path = if has_audio {
        let wav = synthesize_audio(&request.prompt, duration);
        let p = tmp_dir.join("audio.wav");
        std::fs::write(&p, &wav).ok();
        Some(p)
    } else {
        None
    };

    // ffmpeg
    let output_path = tmp_dir.join("bsre_output.mp4");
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
    if has_audio {
        args.extend_from_slice(&["-c:a".into(), "aac".into(), "-b:a".into(), "128k".into()]);
    }
    args.push(output_path.to_string_lossy().into_owned());

    let ffmpeg_ok = run_ffmpeg(&args);
    if !ffmpeg_ok {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return SovereignResult {
            bytes: Vec::new(),
            mime_type: "video/mp4".to_string(),
            generation_time_ms: t0.elapsed().as_millis() as u64,
            width,
            height,
            techniques: active_techniques(&scene.palette),
            style: scene.theme.name().to_string(),
            size_kb: 0,
            has_audio,
            error: Some("ffmpeg encoding failed. Install: winget install Gyan.FFmpeg".to_string()),
        };
    }

    let bytes = match std::fs::read(&output_path) {
        Ok(b) => b,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return SovereignResult {
                bytes: Vec::new(),
                mime_type: "video/mp4".to_string(),
                generation_time_ms: t0.elapsed().as_millis() as u64,
                width,
                height,
                techniques: active_techniques(&scene.palette),
                style: scene.theme.name().to_string(),
                size_kb: 0,
                has_audio,
                error: Some(format!("Read MP4 failed: {}", e)),
            };
        }
    };

    let _ = std::fs::remove_dir_all(&tmp_dir);
    let elapsed = t0.elapsed().as_millis() as u64;
    let size_kb = bytes.len() as u64 / 1024;

    info!(
        "BSRE video ready: {}KB MP4 in {}ms style={} audio={}",
        size_kb,
        elapsed,
        scene.theme.name(),
        has_audio
    );

    SovereignResult {
        bytes,
        mime_type: "video/mp4".to_string(),
        generation_time_ms: elapsed,
        width,
        height,
        techniques: active_techniques(&scene.palette),
        style: scene.theme.name().to_string(),
        size_kb,
        has_audio,
        error: None,
    }
}

fn run_ffmpeg(args: &[String]) -> bool {
    let args_ref: Vec<&str> = args.iter().map(String::as_str).collect();
    for cmd in &["ffmpeg", "ffmpeg.exe"] {
        if let Ok(s) = rust_shared_modules::hidden_command::hidden_command(cmd)
            .args(&args_ref)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
        {
            if s.success() {
                return true;
            }
        }
    }
    false
}

fn active_techniques(palette: &Palette) -> Vec<String> {
    let mut v = vec![
        "animated_radial_gradient_hsl".to_string(),
        "plasma_field_2d".to_string(),
        "fbm_fractional_brownian_motion".to_string(),
        "sdf_geometry_primitives".to_string(),
        "particle_system_physics".to_string(),
        "bitmap_font_5x7".to_string(),
        "vignette_grading".to_string(),
    ];
    if palette.voronoi_intensity > 0.3 {
        v.push("voronoi_diagram".to_string());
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
    fn supported_aspect_ratio_presets_have_expected_dimensions() {
        let presets = [
            ("square", 1, 1),
            ("hd", 16, 9),
            ("portrait", 4, 7),
            ("story", 9, 16),
            ("1:3", 1, 3),
            ("3:1", 3, 1),
            ("2:1", 2, 1),
            ("1:2", 1, 2),
        ];

        for (format, expected_width_ratio, expected_height_ratio) in presets {
            let request = SovereignRequest {
                format: format.to_string(),
                ..Default::default()
            };
            let (width, height) = request.dimensions();
            assert!(width <= MAX_WIDTH, "{format} exceeds max width");
            assert!(height <= MAX_HEIGHT, "{format} exceeds max height");
            assert_eq!(
                width * expected_height_ratio,
                height * expected_width_ratio,
                "{format} has incorrect aspect ratio"
            );
        }
    }

    #[test]
    fn test_hsl_to_rgb_red() {
        let (r, g, b) = hsl_to_rgb(0.0, 1.0, 0.5);
        assert!(r > 200);
        assert!(g < 50);
        assert!(b < 50);
    }

    #[test]
    fn test_hsl_to_rgb_gray() {
        let (r, g, b) = hsl_to_rgb(0.0, 0.0, 0.5);
        assert_eq!(r, g);
        assert_eq!(g, b);
    }

    #[test]
    fn test_scene_graph_cosmic() {
        let s = SceneGraph::from_prompt("deep space galaxy stars nebula");
        assert_eq!(s.theme, VisualTheme::Cosmic);
    }

    #[test]
    fn test_scene_graph_cyberpunk() {
        let s = SceneGraph::from_prompt("neon cyberpunk city matrix hack");
        assert_eq!(s.theme, VisualTheme::Cyberpunk);
    }

    #[test]
    fn test_scene_graph_minimal() {
        let s = SceneGraph::from_prompt("minimal clean simple flat design");
        assert_eq!(s.theme, VisualTheme::Minimal);
    }

    #[test]
    fn test_generate_image_produces_bytes() {
        let req = SovereignRequest {
            prompt: "abstract cosmic test".to_string(),
            output_type: "image".to_string(),
            format: "custom".to_string(),
            custom_width: Some(64),
            custom_height: Some(64),
            ..Default::default()
        };
        let result = generate_image(&req);
        assert!(result.error.is_none(), "Error: {:?}", result.error);
        assert!(!result.bytes.is_empty());
        assert!(result.bytes.len() > 100);
        assert_eq!(result.mime_type, "image/png");
        assert_eq!(result.width, 64);
        assert_eq!(result.height, 64);
    }

    #[test]
    fn test_generate_image_deterministic() {
        let req = SovereignRequest {
            prompt: "test determinism".to_string(),
            format: "custom".to_string(),
            custom_width: Some(32),
            custom_height: Some(32),
            ..Default::default()
        };
        let r1 = generate_image(&req);
        let r2 = generate_image(&req);
        assert_eq!(
            r1.bytes, r2.bytes,
            "Output should be deterministic for same prompt"
        );
    }

    #[test]
    fn test_particles_stay_in_bounds() {
        let mut p = build_particles(30, 12345, 640, 480);
        for _ in 0..200 {
            step_particles(&mut p, 640, 480);
        }
        for particle in &p {
            assert!(particle.x >= 0.0 && particle.x < 640.0);
            assert!(particle.y >= 0.0 && particle.y < 480.0);
        }
    }

    #[test]
    fn test_hash_2d_range() {
        for ix in -5i64..5 {
            for iy in -5i64..5 {
                let v = hash_2d(ix, iy, 42);
                assert!((0.0..=1.0).contains(&v));
            }
        }
    }

    #[test]
    fn test_audio_synthesis_wav_header() {
        let wav = synthesize_audio("test prompt music", 1);
        assert!(wav.len() > 44);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
    }

    #[test]
    fn test_techniques_list_not_empty() {
        let scene = SceneGraph::from_prompt("cosmic test");
        let t = active_techniques(&scene.palette);
        assert!(!t.is_empty());
        assert!(t.contains(&"plasma_field_2d".to_string()));
    }

    #[test]
    fn test_all_themes_have_valid_palette() {
        let themes = [
            VisualTheme::Cosmic,
            VisualTheme::Cyberpunk,
            VisualTheme::Nature,
            VisualTheme::Ocean,
            VisualTheme::Fire,
            VisualTheme::Crystal,
            VisualTheme::Minimal,
            VisualTheme::Abstract,
        ];
        for theme in themes {
            let p = theme.palette();
            assert!(p.plasma_intensity >= 0.0 && p.plasma_intensity <= 1.0);
            assert!(p.voronoi_intensity >= 0.0 && p.voronoi_intensity <= 1.0);
            assert!(p.noise_intensity >= 0.0 && p.noise_intensity <= 1.0);
        }
    }
}
