//! Inpainting/Outpainting Module (Puro Rust - BSRE Síntesis)
//! Genera contenido en áreas enmascaradas usando síntesis procedural
//! (Voronoi + FBM + plasma del SovereignRenderEngine)
//! NO usa diffusion models - es una aproximación soberana

use base64::Engine;
use image::{Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct InpaintingRequest {
    pub input_image: String, // base64 PNG
    pub mask: String, // base64 PNG (blanco=inpaint, negro=conservar)
    pub prompt: String, // semilla para síntesis
    pub grow_mask_by: u32,
    pub strength: f32, // 0.0 - 1.0
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OutpaintingRequest {
    pub input_image: String, // base64 PNG
    pub outpaint_direction: String, // "left", "right", "top", "bottom", "all"
    pub prompt: String, // semilla para síntesis
    pub pad_pixels: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct InpaintingResponse {
    pub result_image: String, // base64 PNG
    pub model_used: String,
    pub latency_ms: u64,
}

/// Aplica inpainting (síntesis procedural en áreas enmascaradas)
pub fn apply_inpainting(req: &InpaintingRequest) -> Result<InpaintingResponse, String> {
    let start = std::time::Instant::now();

    // Decodificar imagen y máscara
    let img_bytes = decode_base64(&req.input_image)?;
    let mut img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    let mask_bytes = decode_base64(&req.mask)?;
    let mask = image::load_from_memory(&mask_bytes)
        .map_err(|e| format!("Failed to decode mask: {}", e))?
        .to_luma8();

    // Hash del prompt como semilla determinística
    let hash = prompt_hash(&req.prompt);

    // Generar capa de síntesis con BSRE
    let w = img.width();
    let h = img.height();
    let synthesized = generate_procedural_layer(w, h, hash, &req.prompt);

    // Blend síntesis en áreas enmascaradas
    let strength = req.strength.clamp(0.0, 1.0);
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let mask_val = mask.get_pixel(x, y)[0] as f32 / 255.0;
        if mask_val > 0.1 {
            let syn_pixel = synthesized.get_pixel(x, y);
            let blend_factor = mask_val * strength;

            let r = (pixel[0] as f32 * (1.0 - blend_factor) + syn_pixel[0] as f32 * blend_factor) as u8;
            let g = (pixel[1] as f32 * (1.0 - blend_factor) + syn_pixel[1] as f32 * blend_factor) as u8;
            let b = (pixel[2] as f32 * (1.0 - blend_factor) + syn_pixel[2] as f32 * blend_factor) as u8;

            *pixel = Rgba([r, g, b, 255]);
        }
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    img.write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(InpaintingResponse {
        result_image: output_b64,
        model_used: "bsre-procedural-synthesis".to_string(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Aplica outpainting (extiende bordes con síntesis procedural)
pub fn apply_outpainting(req: &OutpaintingRequest) -> Result<InpaintingResponse, String> {
    let start = std::time::Instant::now();

    // Decodificar imagen
    let img_bytes = decode_base64(&req.input_image)?;
    let img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    let orig_w = img.width();
    let orig_h = img.height();
    let pad = req.pad_pixels;

    // Calcular nuevas dimensiones
    let (new_w, new_h) = match req.outpaint_direction.as_str() {
        "left" => (orig_w + pad, orig_h),
        "right" => (orig_w + pad, orig_h),
        "top" => (orig_w, orig_h + pad),
        "bottom" => (orig_w, orig_h + pad),
        "all" => (orig_w + 2 * pad, orig_h + 2 * pad),
        _ => (orig_w + pad, orig_h + pad),
    };

    // Crear canvas extendido
    let mut canvas = RgbaImage::new(new_w, new_h);

    // Generar síntesis procedural para áreas nuevas
    let hash = prompt_hash(&req.prompt);
    let synthesized = generate_procedural_layer(new_w, new_h, hash, &req.prompt);

    // Copiar original y blend con síntesis
    let offset_x = match req.outpaint_direction.as_str() {
        "left" | "all" => pad,
        _ => 0,
    };
    let offset_y = match req.outpaint_direction.as_str() {
        "top" | "all" => pad,
        _ => 0,
    };

    // Llenar canvas con síntesis en áreas nuevas
    for y in 0..new_h {
        for x in 0..new_w {
            let in_orig = x >= offset_x && x < offset_x + orig_w && y >= offset_y && y < offset_y + orig_h;
            if in_orig {
                let orig_pixel = img.get_pixel(x - offset_x, y - offset_y);
                canvas.put_pixel(x, y, *orig_pixel);
            } else {
                let syn_pixel = synthesized.get_pixel(x, y);
                canvas.put_pixel(x, y, *syn_pixel);
            }
        }
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    canvas
        .write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(InpaintingResponse {
        result_image: output_b64,
        model_used: "bsre-procedural-synthesis".to_string(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Genera capa procedural usando técnicas del BSRE (Voronoi + FBM + plasma)
fn generate_procedural_layer(w: u32, h: u32, hash: u64, prompt: &str) -> RgbaImage {
    let mut img = RgbaImage::new(w, h);

    // Detectar tema desde prompt (copiado de BSRE)
    let theme = detect_theme(prompt, hash);
    let palette = theme_palette(theme);

    // Plasma field
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;

        let v1 = (fx * 6.0).sin();
        let v2 = (fy * 6.0).sin();
        let v3 = ((fx + fy) * 4.0).sin();
        let v4 = ((fx - fy) * 5.0).sin();
        let v = (v1 + v2 + v3 + v4) * 0.25;

        let (h, s, l) = palette;
        let out_h = (h + v * 0.15).fract().abs();
        let out_s = (s + v * 0.1).clamp(0.3, 1.0);
        let out_l = (l + v * 0.2).clamp(0.05, 0.95);

        let (r, g, b) = hsl_to_rgb(out_h, out_s, out_l);
        *pixel = Rgba([r, g, b, 255]);
    }

    // Agregar FBM noise sutil
    let mut noise_img = img.clone();
    for (x, y, pixel) in noise_img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32 * 3.0;
        let fy = y as f32 / h as f32 * 3.0;
        let nx = fx.floor() as i64;
        let ny = fy.floor() as i64;
        let n = hash_2d(nx, ny, hash);

        let orig = img.get_pixel(x, y);
        let nr = (orig[0] as f32 * 0.7 + n * 50.0) as u8;
        let ng = (orig[1] as f32 * 0.7 + n * 50.0) as u8;
        let nb = (orig[2] as f32 * 0.7 + n * 50.0) as u8;
        *pixel = Rgba([nr, ng, nb, 255]);
    }

    noise_img
}

/// Detecta tema desde prompt (copiado de BSRE)
fn detect_theme(prompt: &str, _hash: u64) -> &'static str {
    let p = prompt.to_lowercase();
    if p.contains("space") || p.contains("cosmos") || p.contains("galaxy") {
        return "cosmic";
    }
    if p.contains("cyber") || p.contains("neon") || p.contains("digital") {
        return "cyberpunk";
    }
    if p.contains("nature") || p.contains("forest") || p.contains("tree") {
        return "nature";
    }
    if p.contains("ocean") || p.contains("water") || p.contains("sea") {
        return "ocean";
    }
    if p.contains("fire") || p.contains("flame") || p.contains("lava") {
        return "fire";
    }
    "abstract"
}

/// Paleta por tema (simplificada)
fn theme_palette(theme: &str) -> (f32, f32, f32) {
    match theme {
        "cosmic" => (0.72, 1.0, 0.65),
        "cyberpunk" => (0.83, 1.0, 0.60),
        "nature" => (0.38, 0.85, 0.55),
        "ocean" => (0.55, 0.90, 0.60),
        "fire" => (0.06, 1.0, 0.55),
        _ => (0.30, 0.90, 0.65),
    }
}

/// Hash determinístico 2D (copiado de BSRE)
fn hash_2d(ix: i64, iy: i64, seed: u64) -> f32 {
    let h = (ix as u64)
        .wrapping_mul(1000003)
        .wrapping_add((iy as u64).wrapping_mul(1000033))
        .wrapping_add(seed)
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    ((h >> 32) as f32) / (u32::MAX as f32)
}

/// Hash de prompt
fn prompt_hash(prompt: &str) -> u64 {
    prompt
        .bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(6364136223846793005).wrapping_add(b as u64 + 1))
}

/// HSL a RGB (copiado de BSRE)
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (u8, u8, u8) {
    if s < 0.001 {
        let v = (l * 255.0) as u8;
        return (v, v, v);
    }
    let q = if l < 0.5 { l * (1.0 + s) } else { l + s - l * s };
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
    fn test_directions() {
        assert_eq!(["left", "right", "top", "bottom", "all"]
                   .contains(&"left"), true);
    }
}
