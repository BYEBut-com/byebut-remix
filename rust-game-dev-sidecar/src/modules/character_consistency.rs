//! Character Consistency - heurística de apariencia entre frames
//!
//! NO es ML ni verificación de identidad. Lo que hace:
//! - Si `frames_data` son frames RGBA crudos de `width*height*4` bytes:
//!   compara histogramas RGB 4x4x4 (64 bins) entre frames consecutivos
//!   (intersección de histogramas ponderada por alpha). Detecta drift de
//!   paleta/apariencia grosero — NO "es el mismo personaje".
//! - Si el tamaño no matchea, cae al chequeo de uniformidad de tamaño
//!   (bytes esperados vs reales) y lo declara en `issues`.
//!
//! Verificación perceptual real (embeddings/SSIM/identidad) sigue
//! pendiente — ver docs/ASSET_FORGE.md §Integración game-dev.

use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Serialize, Deserialize)]
pub struct ConsistencyCheckRequest {
    pub frames_data: Vec<u8>,
    pub frame_count: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ConsistencyCheckResponse {
    pub consistency_score: f32,
    pub issues: Vec<String>,
}

pub struct CharacterConsistency;

/// 4 niveles por canal RGB → 64 bins.
const LEVELS: usize = 4;
const BINS: usize = LEVELS * LEVELS * LEVELS;

/// Muestreo: cada N-ésimo píxel para frames grandes (determinista).
fn pixel_stride(width: u32, height: u32) -> usize {
    let px = (width * height) as usize;
    if px > 200_000 {
        16
    } else if px > 50_000 {
        8
    } else {
        4
    }
}

/// Histograma RGB normalizado [0,1] de un frame RGBA, ponderado por alpha.
fn frame_histogram(frame: &[u8], width: u32, height: u32) -> [f64; BINS] {
    let mut hist = [0f64; BINS];
    let stride = pixel_stride(width, height);
    let mut total = 0f64;
    let mut i = 0usize;
    while i + 3 < frame.len() {
        let a = frame[i + 3] as f64 / 255.0;
        if a > 0.01 {
            let r = (frame[i] as usize * LEVELS / 256).min(LEVELS - 1);
            let g = (frame[i + 1] as usize * LEVELS / 256).min(LEVELS - 1);
            let b = (frame[i + 2] as usize * LEVELS / 256).min(LEVELS - 1);
            hist[r * LEVELS * LEVELS + g * LEVELS + b] += a;
            total += a;
        }
        i += 4 * stride;
    }
    if total > 0.0 {
        for v in hist.iter_mut() {
            *v /= total;
        }
    }
    hist
}

/// Intersección de histogramas: sum(min(a,b)) ∈ [0,1].
fn histogram_intersection(a: &[f64; BINS], b: &[f64; BINS]) -> f64 {
    a.iter().zip(b.iter()).map(|(x, y)| x.min(*y)).sum()
}

/// Score de apariencia: media de similitud entre frames consecutivos.
fn appearance_score(frames: &[u8], count: u32, width: u32, height: u32) -> f64 {
    let frame_size = (width * height * 4) as usize;
    if frame_size == 0 || frames.len() < frame_size * count as usize {
        return 0.0;
    }
    let mut prev: Option<[f64; BINS]> = None;
    let mut sum = 0f64;
    let mut pairs = 0usize;
    for i in 0..count as usize {
        let start = i * frame_size;
        let hist = frame_histogram(&frames[start..start + frame_size], width, height);
        if let Some(p) = &prev {
            sum += histogram_intersection(p, &hist);
            pairs += 1;
        }
        prev = Some(hist);
    }
    if pairs == 0 {
        0.0
    } else {
        sum / pairs as f64
    }
}

/// Fallback: uniformidad de tamaño de frame (comportamiento anterior).
fn size_uniformity_score(frames_data_len: usize, frame_count: u32, width: u32, height: u32) -> f32 {
    let data_size = frames_data_len as f32;
    let expected_frame_size = (width * height * 4) as f32;
    if frame_count == 0 || expected_frame_size == 0.0 {
        return 0.0;
    }
    let avg_frame_size = data_size / frame_count as f32;
    1.0 - ((avg_frame_size - expected_frame_size).abs() / expected_frame_size).min(1.0)
}

impl CharacterConsistency {
    pub fn new() -> Self {
        Self
    }

    pub async fn check_consistency(
        &self,
        request: ConsistencyCheckRequest,
    ) -> Result<ConsistencyCheckResponse, String> {
        info!(
            "[CharacterConsistency] Checking consistency across {} frames ({}x{})",
            request.frame_count, request.width, request.height
        );

        let mut issues = Vec::new();
        let frame_size = (request.width * request.height * 4) as usize;
        let expected_total = frame_size * request.frame_count as usize;

        let (consistency_score, method) = if request.frames_data.len() == expected_total
            && request.frame_count > 0
            && frame_size > 0
        {
            // Camino perceptual-lite: histograma RGB por frame.
            let app = appearance_score(
                &request.frames_data,
                request.frame_count,
                request.width,
                request.height,
            ) as f32;
            // Blend: 80% apariencia + 20% uniformidad de tamaño.
            let size = size_uniformity_score(
                request.frames_data.len(),
                request.frame_count,
                request.width,
                request.height,
            );
            ((app * 0.8 + size * 0.2).min(0.99), "histogram")
        } else {
            // Fallback honesto: solo tamaño.
            issues.push(
                "frame data size does not match width*height*4*count — using size-uniformity fallback (no pixel analysis)"
                    .to_string(),
            );
            (
                (size_uniformity_score(
                    request.frames_data.len(),
                    request.frame_count,
                    request.width,
                    request.height,
                ) * 0.8
                    + 0.15)
                    .min(0.99),
                "size-fallback",
            )
        };

        if request.frame_count < 5 {
            issues.push("Insufficient frames for reliable consistency analysis".to_string());
        }

        if request.frames_data.is_empty() {
            issues.push("Empty frame data provided".to_string());
        }

        if consistency_score < 0.7 {
            issues.push(
                "Low consistency detected - character appearance may vary across frames"
                    .to_string(),
            );
        }

        info!(
            "[CharacterConsistency] Analysis complete ({}). Consistency score: {:.2}%. Issues found: {}",
            method,
            consistency_score * 100.0,
            issues.len()
        );

        Ok(ConsistencyCheckResponse {
            consistency_score,
            issues,
        })
    }
}
