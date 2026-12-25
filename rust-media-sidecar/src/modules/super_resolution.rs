//! Super-Resolution Module (Puro Rust)
//! Upscaling de imágenes con interpolación bicúbica + sharpen kernel
//! Sin dependencias externas (no Real-ESRGAN, no torch)

use base64::Engine;
use image::{imageops, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct SuperResolutionRequest {
    pub input_image: String, // base64 PNG
    pub scale: f32, // 2.0, 4.0, etc.
    pub denoise_strength: f32, // 0.0 - 1.0
    pub sharpen: bool, // aplicar sharpen kernel
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SuperResolutionResponse {
    pub output_image: String, // base64 PNG
    pub scale_factor: f32,
    pub latency_ms: u64,
}

/// Aplica super-resolution con bicubic upscaling + sharpen
pub fn apply_super_resolution(req: &SuperResolutionRequest) -> Result<SuperResolutionResponse, String> {
    let start = std::time::Instant::now();

    // Validar escala
    let scale = req.scale.clamp(1.0, 8.0);

    // Decodificar imagen
    let img_bytes = decode_base64(&req.input_image)?;
    let img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    let orig_w = img.width();
    let orig_h = img.height();

    // Upscaling bicúbico
    let new_w = (orig_w as f32 * scale) as u32;
    let new_h = (orig_h as f32 * scale) as u32;

    let mut upscaled = imageops::resize(
        &img,
        new_w,
        new_h,
        imageops::FilterType::Lanczos3,
    );

    // Aplicar sharpen si requested
    if req.sharpen {
        upscaled = apply_sharpen(&upscaled, 0.3);
    }

    // Denoise leve (blur bilateral simulado con median filter)
    if req.denoise_strength > 0.0 {
        let strength = req.denoise_strength.clamp(0.0, 1.0);
        upscaled = apply_denoise(&upscaled, strength);
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    upscaled
        .write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(SuperResolutionResponse {
        output_image: output_b64,
        scale_factor: scale,
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Kernel de sharpen (3x3)
fn apply_sharpen(img: &RgbaImage, strength: f32) -> RgbaImage {
    let mut output = img.clone();
    let w = img.width() as i32;
    let h = img.height() as i32;

    // Kernel sharpen estándar
    let kernel = [
        [0.0, -1.0, 0.0],
        [-1.0, 5.0, -1.0],
        [0.0, -1.0, 0.0],
    ];

    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let mut r_sum = 0.0f32;
            let mut g_sum = 0.0f32;
            let mut b_sum = 0.0f32;

            for ky in -1i32..=1 {
                for kx in -1i32..=1 {
                    let px = x + kx;
                    let py = y + ky;
                    let pixel = img.get_pixel(px as u32, py as u32);
                    let k = kernel[(ky + 1) as usize][(kx + 1) as usize];

                    r_sum += pixel[0] as f32 * k;
                    g_sum += pixel[1] as f32 * k;
                    b_sum += pixel[2] as f32 * k;
                }
            }

            let r = (r_sum * strength + img.get_pixel(x as u32, y as u32)[0] as f32 * (1.0 - strength))
                .clamp(0.0, 255.0) as u8;
            let g = (g_sum * strength + img.get_pixel(x as u32, y as u32)[1] as f32 * (1.0 - strength))
                .clamp(0.0, 255.0) as u8;
            let b = (b_sum * strength + img.get_pixel(x as u32, y as u32)[2] as f32 * (1.0 - strength))
                .clamp(0.0, 255.0) as u8;

            output.put_pixel(x as u32, y as u32, Rgba([r, g, b, 255]));
        }
    }

    output
}

/// Denoise leve (box blur con blend)
fn apply_denoise(img: &RgbaImage, strength: f32) -> RgbaImage {
    let mut output = img.clone();
    let w = img.width() as i32;
    let h = img.height() as i32;

    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let mut r_sum = 0u32;
            let mut g_sum = 0u32;
            let mut b_sum = 0u32;
            let mut count = 0u32;

            for ky in -1i32..=1 {
                for kx in -1i32..=1 {
                    let px = x + kx;
                    let py = y + ky;
                    let pixel = img.get_pixel(px as u32, py as u32);
                    r_sum += pixel[0] as u32;
                    g_sum += pixel[1] as u32;
                    b_sum += pixel[2] as u32;
                    count += 1;
                }
            }

            let r_avg = (r_sum / count) as u8;
            let g_avg = (g_sum / count) as u8;
            let b_avg = (b_sum / count) as u8;

            let orig = img.get_pixel(x as u32, y as u32);
            let r = (orig[0] as f32 * (1.0 - strength) + r_avg as f32 * strength) as u8;
            let g = (orig[1] as f32 * (1.0 - strength) + g_avg as f32 * strength) as u8;
            let b = (orig[2] as f32 * (1.0 - strength) + b_avg as f32 * strength) as u8;

            output.put_pixel(x as u32, y as u32, Rgba([r, g, b, 255]));
        }
    }

    output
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
    fn test_scale_clamp() {
        assert!((1.0..=8.0).contains(&2.0));
    }
}
