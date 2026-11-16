//! Palette Scorer — consistencia de estilo por histograma de color dominante.
//!
//! Señal REAL y determinista (a diferencia de la heurística de frames):
//! decodifica dos imágenes (PNG/JPG/WebP vía crate `image`), las redimensiona
//! a 8x8, histogramar RGB en cubos 4x4x4 (64 bins), normaliza y calcula
//! similitud coseno entre histogramas.
//!
//! Veredictos:
//! - score >= 0.75 → "consistent"
//! - score >= 0.50 → "similar"
//! - resto        → "drift"

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::imageops::FilterType;
use serde::Serialize;
use thiserror::Error;

pub const HISTOGRAM_BINS: usize = 64; // 4x4x4
const RESIZE_DIM: u32 = 8;

#[derive(Debug, Error)]
pub enum PaletteError {
    #[error("invalid base64 image data: {0}")]
    Base64(String),
    #[error("image decode failed: {0}")]
    Decode(String),
}

#[derive(Debug, Clone, Serialize)]
pub struct PaletteScore {
    pub score: f64,
    pub verdict: &'static str,
    pub bins_a: Vec<f64>,
    pub bins_b: Vec<f64>,
}

/// Compara dos imágenes enviadas como base64 (con o sin prefijo data:).
pub fn score_pair(image_a_base64: &str, image_b_base64: &str) -> Result<PaletteScore, PaletteError> {
    let hist_a = histogram_from_base64(image_a_base64)?;
    let hist_b = histogram_from_base64(image_b_base64)?;
    let score = cosine_similarity(&hist_a, &hist_b);
    Ok(PaletteScore {
        score,
        verdict: verdict_for(score),
        bins_a: hist_a.to_vec(),
        bins_b: hist_b.to_vec(),
    })
}

/// Decodifica base64 → imagen → histograma normalizado de 64 bins.
pub fn histogram_from_base64(b64: &str) -> Result<[f64; HISTOGRAM_BINS], PaletteError> {
    let cleaned = strip_data_url(b64.trim());
    let bytes = B64
        .decode(cleaned)
        .map_err(|e| PaletteError::Base64(e.to_string()))?;
    let img = image::load_from_memory(&bytes)
        .map_err(|e| PaletteError::Decode(e.to_string()))?;
    Ok(histogram(&img))
}

/// Histograma RGB en cubos 4x4x4 sobre una versión 8x8 de la imagen.
fn histogram(img: &image::DynamicImage) -> [f64; HISTOGRAM_BINS] {
    let small = img
        .resize_exact(RESIZE_DIM, RESIZE_DIM, FilterType::Triangle)
        .to_rgb8();
    let mut counts = [0u64; HISTOGRAM_BINS];
    for px in small.pixels() {
        counts[color_bin(px[0], px[1], px[2])] += 1;
    }
    let total = (RESIZE_DIM * RESIZE_DIM) as f64;
    let mut hist = [0.0f64; HISTOGRAM_BINS];
    for (i, c) in counts.iter().enumerate() {
        hist[i] = *c as f64 / total;
    }
    hist
}

/// Índice de cubo: R mayor peso, luego G, luego B (cada canal 0..3).
fn color_bin(r: u8, g: u8, b: u8) -> usize {
    ((r / 64) as usize) * 16 + ((g / 64) as usize) * 4 + (b / 64) as usize
}

fn cosine_similarity(a: &[f64; HISTOGRAM_BINS], b: &[f64; HISTOGRAM_BINS]) -> f64 {
    let mut dot = 0.0;
    let mut norm_a = 0.0;
    let mut norm_b = 0.0;
    for i in 0..HISTOGRAM_BINS {
        dot += a[i] * b[i];
        norm_a += a[i] * a[i];
        norm_b += b[i] * b[i];
    }
    let denom = norm_a.sqrt() * norm_b.sqrt();
    if denom == 0.0 {
        0.0
    } else {
        (dot / denom).clamp(0.0, 1.0)
    }
}

fn verdict_for(score: f64) -> &'static str {
    if score >= 0.75 {
        "consistent"
    } else if score >= 0.5 {
        "similar"
    } else {
        "drift"
    }
}

/// Quita el prefijo "data:<mime>;base64," si viene como data URL.
fn strip_data_url(b64: &str) -> &str {
    if let Some(idx) = b64.find("base64,") {
        &b64[idx + 7..]
    } else {
        b64
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::engine::general_purpose::STANDARD as B64_ENC;
    use image::{DynamicImage, ImageBuffer, Rgb};

    fn solid_png(r: u8, g: u8, b: u8) -> String {
        let img: ImageBuffer<Rgb<u8>, Vec<u8>> = ImageBuffer::from_pixel(16, 16, Rgb([r, g, b]));
        let dyn_img = DynamicImage::ImageRgb8(img);
        let mut buf = std::io::Cursor::new(Vec::new());
        dyn_img
            .write_to(&mut buf, image::ImageFormat::Png)
            .expect("png encode");
        B64_ENC.encode(buf.into_inner())
    }

    #[test]
    fn identical_solid_colors_score_one() {
        let a = solid_png(200, 30, 30);
        let b = solid_png(210, 40, 35); // casi igual → mismo cubo dominante
        let s = score_pair(&a, &b).unwrap();
        assert!(s.score > 0.99, "score was {}", s.score);
        assert_eq!(s.verdict, "consistent");
        assert_eq!(s.bins_a.len(), HISTOGRAM_BINS);
    }

    #[test]
    fn different_solid_colors_drift() {
        let a = solid_png(255, 0, 0); // rojo puro
        let b = solid_png(0, 0, 255); // azul puro
        let s = score_pair(&a, &b).unwrap();
        assert!(s.score < 0.5, "score was {}", s.score);
        assert_eq!(s.verdict, "drift");
    }

    #[test]
    fn histogram_bins_sum_to_one() {
        let a = solid_png(10, 200, 90);
        let hist = histogram_from_base64(&a).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let sum: f64 = hist.iter().sum();
        assert!((sum - 1.0).abs() < 1e-9, "sum was {}", sum);
        // Un color sólido → exactamente un bin con masa 1.0
        let max = hist.iter().cloned().fold(0.0f64, f64::max);
        assert_eq!(max, 1.0);
    }

    #[test]
    fn data_url_prefix_accepted() {
        let raw = solid_png(50, 50, 50);
        let with_prefix = format!("data:image/png;base64,{}", raw);
        assert!(histogram_from_base64(&with_prefix).is_ok());
    }

    #[test]
    fn invalid_base64_errors() {
        assert!(histogram_from_base64("!!!not-base64!!!").is_err());
    }
}
