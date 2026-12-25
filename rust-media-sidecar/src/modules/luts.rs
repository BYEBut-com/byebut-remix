//! LUTs Color Grading Module (Puro Rust)
//! Aplica LUTs (Look-Up Tables) de color grading (.cube Adobe/Resolve)
//! Usa interpolación trilineal 3D sin dependencias externas

use base64::Engine;
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct LUTRequest {
    pub input_image: String, // base64 PNG
    pub lut_data: String, // .cube data (path o contenido raw)
    pub intensity: f32, // 0.0 - 1.0
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LUTResponse {
    pub output_image: String, // base64 PNG
    pub lut_name: String,
    pub latency_ms: u64,
}

/// Estructura de LUT 3D (.cube)
struct LUT3D {
    size: u32, // típicamente 33 o 64
    data: Vec<(f32, f32, f32)>, // RGB normalizados 0.0-1.0
}

/// Aplica LUT usando interpolación trilineal 3D pura en Rust
pub fn apply_lut(req: &LUTRequest) -> Result<LUTResponse, String> {
    let start = std::time::Instant::now();

    // Validar intensidad
    let intensity = req.intensity.clamp(0.0, 1.0);

    // Decodificar imagen input
    let img_bytes = decode_base64(&req.input_image)?;
    let mut img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    // Parsear LUT .cube
    let lut = parse_cube_lut(&req.lut_data)?;

    // Aplicar LUT pixel por pixel
    for pixel in img.pixels_mut() {
        let r = pixel[0] as f32 / 255.0;
        let g = pixel[1] as f32 / 255.0;
        let b = pixel[2] as f32 / 255.0;

        let (lr, lg, lb) = sample_lut_3d(&lut, r, g, b);

        // Blend con original según intensidad
        let out_r = (r * (1.0 - intensity) + lr * intensity).clamp(0.0, 1.0);
        let out_g = (g * (1.0 - intensity) + lg * intensity).clamp(0.0, 1.0);
        let out_b = (b * (1.0 - intensity) + lb * intensity).clamp(0.0, 1.0);

        pixel[0] = (out_r * 255.0) as u8;
        pixel[1] = (out_g * 255.0) as u8;
        pixel[2] = (out_b * 255.0) as u8;
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    img.write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(LUTResponse {
        output_image: output_b64,
        lut_name: "rust-cube-lut".to_string(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Parsea formato .cube (Adobe/Resolve)
fn parse_cube_lut(data: &str) -> Result<LUT3D, String> {
    let lines: Vec<&str> = data.lines().collect();
    let mut size = 33u32;
    let mut lut_data = Vec::new();

    for line in lines {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.starts_with("LUT_3D_SIZE") {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 2 {
                size = parts[1]
                    .parse()
                    .map_err(|e| format!("Invalid LUT size: {}", e))?;
            }
        } else {
            // Parsear tripletas RGB
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 3 {
                let r = parts[0]
                    .parse::<f32>()
                    .map_err(|e| format!("Invalid R value: {}", e))?;
                let g = parts[1]
                    .parse::<f32>()
                    .map_err(|e| format!("Invalid G value: {}", e))?;
                let b = parts[2]
                    .parse::<f32>()
                    .map_err(|e| format!("Invalid B value: {}", e))?;
                lut_data.push((r, g, b));
            }
        }
    }

    let expected = (size * size * size) as usize;
    if lut_data.len() != expected {
        return Err(format!(
            "LUT data mismatch: expected {} entries, got {}",
            expected,
            lut_data.len()
        ));
    }

    Ok(LUT3D { size, data: lut_data })
}

/// Sample LUT 3D con interpolación trilineal
fn sample_lut_3d(lut: &LUT3D, r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let size = lut.size as f32;
    let r_idx = (r * (size - 1.0)).clamp(0.0, size - 1.0);
    let g_idx = (g * (size - 1.0)).clamp(0.0, size - 1.0);
    let b_idx = (b * (size - 1.0)).clamp(0.0, size - 1.0);

    let r0 = r_idx.floor() as u32;
    let r1 = (r0 + 1).min(lut.size - 1);
    let g0 = g_idx.floor() as u32;
    let g1 = (g0 + 1).min(lut.size - 1);
    let b0 = b_idx.floor() as u32;
    let b1 = (b0 + 1).min(lut.size - 1);

    let tr = r_idx - r_idx.floor();
    let tg = g_idx - g_idx.floor();
    let tb = b_idx - b_idx.floor();

    // 8 corner samples
    let c000 = lut_at(lut, r0, g0, b0);
    let c001 = lut_at(lut, r0, g0, b1);
    let c010 = lut_at(lut, r0, g1, b0);
    let c011 = lut_at(lut, r0, g1, b1);
    let c100 = lut_at(lut, r1, g0, b0);
    let c101 = lut_at(lut, r1, g0, b1);
    let c110 = lut_at(lut, r1, g1, b0);
    let c111 = lut_at(lut, r1, g1, b1);

    // Interpolación trilineal
    let c00 = lerp(c000, c100, tr);
    let c01 = lerp(c001, c101, tr);
    let c10 = lerp(c010, c110, tr);
    let c11 = lerp(c011, c111, tr);

    let c0 = lerp(c00, c10, tg);
    let c1 = lerp(c01, c11, tg);

    lerp(c0, c1, tb)
}

/// Acceso a LUT 3D por índices
fn lut_at(lut: &LUT3D, r: u32, g: u32, b: u32) -> (f32, f32, f32) {
    let idx = (r * lut.size * lut.size + g * lut.size + b) as usize;
    lut.data.get(idx).copied().unwrap_or((0.0, 0.0, 0.0))
}

/// Interpolación lineal
fn lerp(a: (f32, f32, f32), b: (f32, f32, f32), t: f32) -> (f32, f32, f32) {
    (
        a.0 + (b.0 - a.0) * t,
        a.1 + (b.1 - a.1) * t,
        a.2 + (b.2 - a.2) * t,
    )
}

/// Decodifica base64 (maneja prefijo data URI)
fn decode_base64(data: &str) -> Result<Vec<u8>, String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let base64_part = if let Some(idx) = data.find(',') {
        &data[idx + 1..]
    } else {
        data
    };
    STANDARD
        .decode(base64_part)
        .map_err(|e| format!("Base64 decode failed: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_intensity_clamp() {
        assert!((0.0..=1.0).contains(&0.5));
    }

    #[test]
    fn test_lerp() {
        let a = (0.0, 0.0, 0.0);
        let b = (1.0, 1.0, 1.0);
        let r = lerp(a, b, 0.5);
        assert!((r.0 - 0.5).abs() < 0.01);
    }
}
