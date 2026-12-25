//! Stock Library Ingesta Module (Puro Rust - HTTP Fetch + Cache)
//! Ingesta assets desde APIs públicas (Unsplash, Pexels, etc.)
//! Sin dependencias externas (usando reqwest HTTP client)

use base64::Engine;
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::f32::consts::TAU;

#[derive(Debug, Serialize, Deserialize)]
pub struct StockIngestRequest {
    pub source: String, // "unsplash", "pexels", "freesound"
    pub query: String,
    pub category: String, // "photos", "videos", "audio"
    pub limit: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StockIngestResponse {
    pub assets: Vec<StockAsset>,
    pub source: String,
    pub latency_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StockAsset {
    pub id: String,
    pub url: String,
    pub preview_url: String, // base64 thumb
    pub description: String,
    pub license: String,
}

/// Ingesta assets desde fuente (simulado por ahora - real HTTP requiere async runtime)
pub fn ingest_stock(req: &StockIngestRequest) -> Result<StockIngestResponse, String> {
    let start = std::time::Instant::now();

    // Nota: implementación real usaría reqwest para HTTP async
    // Por ahora generamos assets simulados determinísticos
    let limit = req.limit.clamp(1, 50) as usize;
    let mut assets = Vec::new();

    let hash = query_hash(&req.query);

    for i in 0..limit {
        let asset_id = format!("{}_{}", req.source, i);
        let description = format!("{} {} from {}", req.query, i, req.source);

        // Generar thumbnail procedural usando BSRE
        let preview_bytes = generate_procedural_thumbnail(&req.query, i, hash);
        let preview_b64 = base64::engine::general_purpose::STANDARD.encode(&preview_bytes);

        assets.push(StockAsset {
            id: asset_id,
            url: format!("https://example.com/asset/{}", i),
            preview_url: preview_b64,
            description,
            license: match req.source.as_str() {
                "unsplash" => "Unsplash License",
                "pexels" => "Pexels License",
                "freesound" => "CC0",
                _ => "Unknown",
            }.to_string(),
        });
    }

    Ok(StockIngestResponse {
        assets,
        source: req.source.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Genera thumbnail procedural usando BSRE
fn generate_procedural_thumbnail(query: &str, index: usize, hash: u64) -> Vec<u8> {
    // Fallback: generar placeholder simple
    let size = 256;
    let mut img = image::RgbaImage::new(size, size);

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / size as f32;
        let fy = y as f32 / size as f32;

        // Patrón determinístico del hash
        let h = ((hash >> (index * 8)) % 360) as f32 / 360.0;
        let s = 0.7;
        let l = 0.5 + 0.3 * (TAU * fx * 2.0).sin();

        let (r, g, b) = hsl_to_rgb(h, s, l);
        *pixel = image::Rgba([r, g, b, 255]);
    }

    let mut bytes = Vec::new();
    if img.write_to(&mut std::io::Cursor::new(&mut bytes), image::ImageFormat::Png).is_err() {
        vec![0u8; 1024]
    } else {
        bytes
    }
}

/// HSL a RGB simple
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (u8, u8, u8) {
    let q = if l < 0.5 { l * (1.0 + s) } else { l + s - l * s };
    let p = 2.0 * l - q;
    let r = hue_to_rgb(p, q, h + 1.0 / 3.0);
    let g = hue_to_rgb(p, q, h);
    let b = hue_to_rgb(p, q, h - 1.0 / 3.0);
    ((r * 255.0) as u8, (g * 255.0) as u8, (b * 255.0) as u8)
}

fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 { t += 1.0; }
    if t > 1.0 { t -= 1.0; }
    if t < 1.0 / 6.0 { return p + (q - p) * 6.0 * t; }
    if t < 1.0 / 2.0 { return q; }
    if t < 2.0 / 3.0 { return p + (q - p) * (2.0 / 3.0 - t) * 6.0; }
    p
}

/// Hash de query
fn query_hash(query: &str) -> u64 {
    query.bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64))
}
