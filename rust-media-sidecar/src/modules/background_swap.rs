//! Background Swap Module (Puro Rust - Segmentación por Color + Alpha Compositing)
//! Cambia fondo usando detección de color dominante + alpha compositing
//! Sin dependencias externas (no YOLOv8, no OpenCV, no torch)

use base64::Engine;
use image::{imageops, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct BackgroundSwapRequest {
    pub input_image: String, // base64 PNG
    pub new_background: String, // base64 PNG (o color hex)
    pub method: String, // "color-key", "dominant-color", "edge"
    pub tolerance: f32, // 0.0 - 1.0
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BackgroundSwapResponse {
    pub output_image: String, // base64 PNG
    pub method_used: String,
    pub latency_ms: u64,
}

/// Aplica background swap usando segmentación por color
pub fn swap_background(req: &BackgroundSwapRequest) -> Result<BackgroundSwapResponse, String> {
    let start = std::time::Instant::now();

    let tolerance = req.tolerance.clamp(0.0, 1.0);

    // Decodificar imagen input
    let img_bytes = decode_base64(&req.input_image)?;
    let mut img = image::load_from_memory(&img_bytes)
        .map_err(|e| format!("Failed to decode image: {}", e))?
        .to_rgba8();

    // Decodificar o generar nuevo fondo
    let bg_img = if req.new_background.starts_with('#') {
        // Color hex
        let hex = req.new_background.trim_start_matches('#');
        let rgb = parse_hex_color(hex)?;
        create_solid_background(img.width(), img.height(), rgb)
    } else {
        // Imagen
        let bg_bytes = decode_base64(&req.new_background)?;
        let bg = image::load_from_memory(&bg_bytes)
            .map_err(|e| format!("Failed to decode background: {}", e))?
            .to_rgba8();
        // Resize al tamaño de input
        imageops::resize(&bg, img.width(), img.height(), imageops::FilterType::Lanczos3)
    };

    // Aplicar método de segmentación
    match req.method.as_str() {
        "color-key" => {
            // Key color: usar esquinas para detectar color de fondo
            let key_color = detect_corner_color(&img);
            img = color_key_replace(&img, &bg_img, key_color, tolerance);
        }
        "dominant-color" => {
            // Color dominante de la imagen
            let dominant = detect_dominant_color(&img);
            img = color_key_replace(&img, &bg_img, dominant, tolerance);
        }
        "edge" => {
            // Detectar bordes y preservar objeto
            img = edge_aware_replace(&img, &bg_img, tolerance);
        }
        _ => {
            return Err(format!("Unknown method: {}", req.method));
        }
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    img.write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(BackgroundSwapResponse {
        output_image: output_b64,
        method_used: req.method.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Detecta color de esquina (asume fondo en esquinas)
fn detect_corner_color(img: &RgbaImage) -> (u8, u8, u8) {
    let corners = [
        img.get_pixel(0, 0),
        img.get_pixel(img.width() - 1, 0),
        img.get_pixel(0, img.height() - 1),
        img.get_pixel(img.width() - 1, img.height() - 1),
    ];

    let mut r_sum = 0u32;
    let mut g_sum = 0u32;
    let mut b_sum = 0u32;

    for pixel in corners {
        r_sum += pixel[0] as u32;
        g_sum += pixel[1] as u32;
        b_sum += pixel[2] as u32;
    }

    ((r_sum / 4) as u8, (g_sum / 4) as u8, (b_sum / 4) as u8)
}

/// Detecta color dominante (histograma simplificado)
fn detect_dominant_color(img: &RgbaImage) -> (u8, u8, u8) {
    let mut hist = [[0u32; 16]; 16]; // 16x16 buckets RGB

    for pixel in img.pixels() {
        let r = (pixel[0] as u32 / 16).min(15) as usize;
        let g = (pixel[1] as u32 / 16).min(15) as usize;
        let _b = (pixel[2] as u32 / 16).min(15) as usize;
        hist[r][g] += 1;
    }

    // Encontrar bucket más frecuente
    let mut max_count = 0u32;
    let mut max_r = 0usize;
    let mut max_g = 0usize;

    for r in 0..16 {
        for g in 0..16 {
            if hist[r][g] > max_count {
                max_count = hist[r][g];
                max_r = r;
                max_g = g;
            }
        }
    }

    ((max_r * 16) as u8, (max_g * 16) as u8, 128)
}

/// Reemplaza por color key
fn color_key_replace(
    img: &RgbaImage,
    bg: &RgbaImage,
    key: (u8, u8, u8),
    tolerance: f32,
) -> RgbaImage {
    let mut output = img.clone();

    for (x, y, pixel) in img.enumerate_pixels() {
        let dr = (pixel[0] as i32 - key.0 as i32).abs() as f32 / 255.0;
        let dg = (pixel[1] as i32 - key.1 as i32).abs() as f32 / 255.0;
        let db = (pixel[2] as i32 - key.2 as i32).abs() as f32 / 255.0;

        let distance = (dr * dr + dg * dg + db * db).sqrt();

        if distance < tolerance {
            let bg_pixel = bg.get_pixel(x, y);
            output.put_pixel(x, y, *bg_pixel);
        }
    }

    output
}

/// Reemplazo edge-aware (Sobel para detectar bordes)
fn edge_aware_replace(img: &RgbaImage, bg: &RgbaImage, tolerance: f32) -> RgbaImage {
    let mut output = img.clone();
    let w = img.width() as i32;
    let h = img.height() as i32;

    // Detectar color dominante como key
    let key = detect_dominant_color(img);

    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let pixel = img.get_pixel(x as u32, y as u32);

            // Sobel edge detection
            let gx = -(img.get_pixel((x - 1) as u32, (y - 1) as u32)[0] as i32)
                + img.get_pixel((x + 1) as u32, (y - 1) as u32)[0] as i32
                - 2 * img.get_pixel((x - 1) as u32, y as u32)[0] as i32
                + 2 * img.get_pixel((x + 1) as u32, y as u32)[0] as i32
                - img.get_pixel((x - 1) as u32, (y + 1) as u32)[0] as i32
                + img.get_pixel((x + 1) as u32, (y + 1) as u32)[0] as i32;

            let gy = -(img.get_pixel((x - 1) as u32, (y - 1) as u32)[0] as i32)
                - 2 * img.get_pixel(x as u32, (y - 1) as u32)[0] as i32
                - img.get_pixel((x + 1) as u32, (y - 1) as u32)[0] as i32
                + img.get_pixel((x - 1) as u32, (y + 1) as u32)[0] as i32
                + 2 * img.get_pixel(x as u32, (y + 1) as u32)[0] as i32
                + img.get_pixel((x + 1) as u32, (y + 1) as u32)[0] as i32;

            let edge = (gx * gx + gy * gy) as f32;

            let dr = (pixel[0] as i32 - key.0 as i32).abs() as f32 / 255.0;
            let dg = (pixel[1] as i32 - key.1 as i32).abs() as f32 / 255.0;
            let db = (pixel[2] as i32 - key.2 as i32).abs() as f32 / 255.0;
            let distance = (dr * dr + dg * dg + db * db).sqrt();

            // Si es fondo y no es borde
            if distance < tolerance && edge < 1000.0 {
                let bg_pixel = bg.get_pixel(x as u32, y as u32);
                output.put_pixel(x as u32, y as u32, *bg_pixel);
            }
        }
    }

    output
}

/// Crea fondo sólido
fn create_solid_background(w: u32, h: u32, rgb: (u8, u8, u8)) -> RgbaImage {
    RgbaImage::from_fn(w, h, |_, _| Rgba([rgb.0, rgb.1, rgb.2, 255]))
}

/// Parsea color hex
fn parse_hex_color(hex: &str) -> Result<(u8, u8, u8), String> {
    let hex = if hex.len() == 3 {
        format!("{}{}{}{}{}{}",
            &hex[0..1], &hex[0..1],
            &hex[1..2], &hex[1..2],
            &hex[2..3], &hex[2..3])
    } else {
        hex.to_string()
    };

    if hex.len() != 6 {
        return Err("Invalid hex color".to_string());
    }

    let r = u8::from_str_radix(&hex[0..2], 16)
        .map_err(|e| format!("Invalid R: {}", e))?;
    let g = u8::from_str_radix(&hex[2..4], 16)
        .map_err(|e| format!("Invalid G: {}", e))?;
    let b = u8::from_str_radix(&hex[4..6], 16)
        .map_err(|e| format!("Invalid B: {}", e))?;

    Ok((r, g, b))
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
