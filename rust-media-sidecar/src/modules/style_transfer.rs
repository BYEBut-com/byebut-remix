//! Style Transfer Module (Puro Rust - BSRE Color Grading + FBM)
//! Transfiere estilo visual usando paletas HSL + procedural noise del BSRE
//! Sin dependencias externas (no neural style transfer, no VGG19, no torch)

use base64::Engine;
use image::RgbaImage;
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct StyleTransferRequest {
    pub content_image: String, // base64 PNG
    pub style_preset: String, // "cyberpunk", "vintage", "neon", "grayscale", "sepia", "warm", "cool"
    pub strength: f32, // 0.0 - 1.0
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StyleTransferResponse {
    pub output_image: String, // base64 PNG
    pub style_used: String,
    pub latency_ms: u64,
}

/// Aplica style transfer usando paletas HSL + FBM del BSRE
pub fn apply_style_transfer(req: &StyleTransferRequest) -> Result<StyleTransferResponse, String> {
    let start = std::time::Instant::now();

    let strength = req.strength.clamp(0.0, 1.0);

    // Decodificar imagen
    let img_bytes = decode_base64(&req.content_image)?;
    let mut img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    // Obtener paleta del estilo
    let palette = style_palette(&req.style_preset);

    // Aplicar style transfer pixel por pixel
    let hash = image_hash(&img);
    let w = img.width() as f32;
    let h = img.height() as f32;
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let r = pixel[0] as f32 / 255.0;
        let g = pixel[1] as f32 / 255.0;
        let b = pixel[2] as f32 / 255.0;

        // Convertir a HSL
        let (h, s, l) = rgb_to_hsl(r, g, b);

        // Aplicar paleta de estilo
        let (style_h, style_s, style_l) = palette;

        // Blend de estilo
        let out_h = (h * (1.0 - strength) + style_h * strength).fract();
        let out_s = (s * (1.0 - strength) + style_s * strength).clamp(0.0, 1.0);
        let out_l = (l * (1.0 - strength) + style_l * strength).clamp(0.0, 1.0);

        // Agregar FBM sutil según hash
        let fx = x as f32 / w * 3.0;
        let fy = y as f32 / h * 3.0;
        let noise = fbm_2d(fx, fy, hash);

        let final_l = (out_l + noise * 0.05 * strength).clamp(0.0, 1.0);

        let (out_r, out_g, out_b) = hsl_to_rgb(out_h, out_s, final_l);

        pixel[0] = (out_r * 255.0) as u8;
        pixel[1] = (out_g * 255.0) as u8;
        pixel[2] = (out_b * 255.0) as u8;
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    img.write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(StyleTransferResponse {
        output_image: output_b64,
        style_used: req.style_preset.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Paleta por estilo (HSL)
fn style_palette(style: &str) -> (f32, f32, f32) {
    match style {
        "cyberpunk" => (0.83, 1.0, 0.60), // Magenta/Neon
        "vintage" => (0.08, 0.6, 0.5), // Sepia-ish
        "neon" => (0.5, 1.0, 0.65), // Cyan/Verde
        "grayscale" => (0.0, 0.0, 0.5), // Gris
        "sepia" => (0.1, 0.5, 0.45), // Sepia clásico
        "warm" => (0.05, 0.3, 0.6), // Cálido
        "cool" => (0.6, 0.4, 0.55), // Frío
        _ => (0.3, 0.9, 0.65), // Default abstract
    }
}

/// RGB a HSL
fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let delta = max - min;

    let l = (max + min) / 2.0;

    let s = if delta < 0.0001 {
        0.0
    } else {
        delta / (1.0 - (2.0 * l - 1.0).abs())
    };

    let h = if delta < 0.0001 {
        0.0
    } else if max == r {
        ((g - b) / delta) % 6.0
    } else if max == g {
        (b - r) / delta + 2.0
    } else {
        (r - g) / delta + 4.0
    };

    let h = if h < 0.0 { h + 6.0 } else { h } / 6.0;

    (h, s, l)
}

/// HSL a RGB (copiado de BSRE)
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s < 0.001 {
        return (l, l, l);
    }
    let q = if l < 0.5 { l * (1.0 + s) } else { l + s - l * s };
    let p = 2.0 * l - q;
    let r = hue_to_rgb(p, q, h + 1.0 / 3.0);
    let g = hue_to_rgb(p, q, h);
    let b = hue_to_rgb(p, q, h - 1.0 / 3.0);
    (r, g, b)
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

/// FBM 2D (copiado de BSRE)
fn fbm_2d(x: f32, y: f32, seed: u64) -> f32 {
    let mut value = 0.0f32;
    let mut amplitude = 0.5f32;
    let mut f = 1.0f32;
    for _oct in 0..4 {
        let nx = x * f;
        let ny = y * f;
        let ix = nx.floor() as i64;
        let iy = ny.floor() as i64;
        let frac_x = nx - nx.floor();
        let frac_y = ny - ny.floor();
        let sx = frac_x * frac_x * (3.0 - 2.0 * frac_x);
        let sy = frac_y * frac_y * (3.0 - 2.0 * frac_y);

        let n00 = hash_2d(ix, iy, seed);
        let n10 = hash_2d(ix + 1, iy, seed);
        let n01 = hash_2d(ix, iy + 1, seed);
        let n11 = hash_2d(ix + 1, iy + 1, seed);

        let n = n00 * (1.0 - sx) * (1.0 - sy)
            + n10 * sx * (1.0 - sy)
            + n01 * (1.0 - sx) * sy
            + n11 * sx * sy;

        value += n * amplitude;
        amplitude *= 0.5;
        f *= 2.0;
    }
    value.clamp(0.0, 1.0)
}

/// Hash 2D (copiado de BSRE)
fn hash_2d(ix: i64, iy: i64, seed: u64) -> f32 {
    let h = (ix as u64)
        .wrapping_mul(1000003)
        .wrapping_add((iy as u64).wrapping_mul(1000033))
        .wrapping_add(seed)
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    ((h >> 32) as f32) / (u32::MAX as f32)
}

/// Hash de imagen (simple)
fn image_hash(img: &RgbaImage) -> u64 {
    let w = img.width();
    let h = img.height();
    let mut hash = 0u64;
    for y in (0..h).step_by(10) {
        for x in (0..w).step_by(10) {
            let pixel = img.get_pixel(x, y);
            hash = hash.wrapping_mul(31).wrapping_add(pixel[0] as u64);
            hash = hash.wrapping_mul(31).wrapping_add(pixel[1] as u64);
            hash = hash.wrapping_mul(31).wrapping_add(pixel[2] as u64);
        }
    }
    hash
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
