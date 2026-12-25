//! Templates Generation Module (Puro Rust - Composición Procedural)
//! Genera templates de video/gráfico/presentación usando composición de capas BSRE
//! Sin dependencias externas (no Manim, no python-pptx)

use base64::Engine;
use image::{imageops, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplateRequest {
    pub template_type: String, // "social-post", "presentation", "video-story"
    pub theme: String, // "dark", "light", "vibrant"
    pub content: Vec<TemplateElement>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplateElement {
    pub element_type: String, // "text", "image", "shape"
    pub content: String, // texto o base64 imagen
    pub x: f32, // posición 0-1
    pub y: f32,
    pub width: f32, // tamaño 0-1
    pub height: f32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TemplateResponse {
    pub output_image: String, // base64 PNG
    pub template_type: String,
    pub latency_ms: u64,
}

/// Genera template mediante composición de capas
pub fn generate_template(req: &TemplateRequest) -> Result<TemplateResponse, String> {
    let start = std::time::Instant::now();

    // Dimensiones base según tipo
    let (w, h) = match req.template_type.as_str() {
        "social-post" => (1080, 1080),
        "presentation" => (1920, 1080),
        "video-story" => (1080, 1920),
        _ => (1024, 1024),
    };

    // Crear canvas con fondo según tema
    let mut canvas = create_background(w, h, &req.theme);

    // Componer elementos
    for element in &req.content {
        let px = (element.x * w as f32) as u32;
        let py = (element.y * h as f32) as u32;
        let pw = (element.width * w as f32) as u32;
        let ph = (element.height * h as f32) as u32;

        match element.element_type.as_str() {
            "text" => {
                // Render texto simple (usando placeholder gráfico)
                let text_layer = render_text_placeholder(&element.content, pw, ph);
                composite_layer(&mut canvas, &text_layer, px, py);
            }
            "image" => {
                // Decodificar y colocar imagen
                if let Ok(img_bytes) = decode_base64(&element.content) {
                    if let Ok(img) = image::load_from_memory(&img_bytes) {
                        let img_rgba = img.to_rgba8();
                        let img_resized = imageops::resize(&img_rgba, pw, ph, imageops::FilterType::Lanczos3);
                        composite_layer(&mut canvas, &img_resized, px, py);
                    }
                }
            }
            "shape" => {
                // Render forma simple
                let shape_layer = render_shape(&element.content, pw, ph);
                composite_layer(&mut canvas, &shape_layer, px, py);
            }
            _ => {}
        }
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    canvas
        .write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(TemplateResponse {
        output_image: output_b64,
        template_type: req.template_type.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Crea fondo según tema
fn create_background(w: u32, h: u32, theme: &str) -> RgbaImage {
    let mut img = RgbaImage::new(w, h);

    let (bg_r, bg_g, bg_b) = match theme {
        "dark" => (20, 20, 30),
        "light" => (245, 245, 250),
        "vibrant" => (50, 20, 80),
        _ => (30, 30, 40),
    };

    for pixel in img.pixels_mut() {
        *pixel = Rgba([bg_r, bg_g, bg_b, 255]);
    }

    // Agregar gradiente sutil
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;
        let gradient = (fx + fy) * 0.5;

        let r = (bg_r as f32 * (1.0 - gradient) + (bg_r as f32 + 20.0) * gradient) as u8;
        let g = (bg_g as f32 * (1.0 - gradient) + (bg_g as f32 + 20.0) * gradient) as u8;
        let b = (bg_b as f32 * (1.0 - gradient) + (bg_b as f32 + 20.0) * gradient) as u8;

        *pixel = Rgba([r, g, b, 255]);
    }

    img
}

/// Render placeholder de texto
fn render_text_placeholder(text: &str, w: u32, h: u32) -> RgbaImage {
    let mut img = RgbaImage::new(w, h);

    // Hash del texto para color determinístico
    let hash = text_hash(text);
    let r = ((hash >> 16) % 256) as u8;
    let g = ((hash >> 8) % 256) as u8;
    let b = (hash % 256) as u8;

    // Fondo semi-transparente
    for pixel in img.pixels_mut() {
        *pixel = Rgba([r, g, b, 200]);
    }

    // Texto simplificado (patrón)
    let char_count = text.chars().count().min(10) as u32;
    for i in 0..char_count {
        let x = (i * (w / 10)) as u32;
        let y = h / 2;
        if x < w && y < h {
            img.put_pixel(x, y, Rgba([255, 255, 255, 255]));
        }
    }

    img
}

/// Render forma simple
fn render_shape(shape_type: &str, w: u32, h: u32) -> RgbaImage {
    let mut img = RgbaImage::new(w, h);

    let (r, g, b) = match shape_type {
        "circle" => (100, 150, 255),
        "square" => (255, 100, 100),
        "triangle" => (100, 255, 100),
        _ => (200, 200, 200),
    };

    match shape_type {
        "circle" => {
            let cx = w / 2;
            let cy = h / 2;
            let radius = (w.min(h) / 2) as f32;

            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let dx = x as f32 - cx as f32;
                let dy = y as f32 - cy as f32;
                let dist = (dx * dx + dy * dy).sqrt();

                if dist < radius {
                    *pixel = Rgba([r, g, b, 255]);
                } else {
                    *pixel = Rgba([0, 0, 0, 0]);
                }
            }
        }
        "square" => {
            for pixel in img.pixels_mut() {
                *pixel = Rgba([r, g, b, 255]);
            }
        }
        "triangle" => {
            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let fx = x as f32 / w as f32;
                let fy = y as f32 / h as f32;

                // Triángulo simple
                let is_inside = fy > 0.2 && fy < 0.9 &&
                    fx > 0.5 - (fy - 0.5) &&
                    fx < 0.5 + (fy - 0.5);

                if is_inside {
                    *pixel = Rgba([r, g, b, 255]);
                } else {
                    *pixel = Rgba([0, 0, 0, 0]);
                }
            }
        }
        _ => {
            for pixel in img.pixels_mut() {
                *pixel = Rgba([r, g, b, 255]);
            }
        }
    }

    img
}

/// Composite layer sobre canvas
fn composite_layer(canvas: &mut RgbaImage, layer: &RgbaImage, x: u32, y: u32) {
    for (ly, lx, pixel) in layer.enumerate_pixels() {
        let px = x + lx;
        let py = y + ly;

        if px < canvas.width() && py < canvas.height() {
            let alpha = pixel[3] as f32 / 255.0;
            if alpha > 0.001 {
                let canvas_pixel = canvas.get_pixel_mut(px, py);
                let ca = canvas_pixel[3] as f32 / 255.0;

                let r = (pixel[0] as f32 * alpha + canvas_pixel[0] as f32 * (1.0 - alpha)) as u8;
                let g = (pixel[1] as f32 * alpha + canvas_pixel[1] as f32 * (1.0 - alpha)) as u8;
                let b = (pixel[2] as f32 * alpha + canvas_pixel[2] as f32 * (1.0 - alpha)) as u8;
                let a = (alpha.max(ca) * 255.0) as u8;

                *canvas_pixel = Rgba([r, g, b, a]);
            }
        }
    }
}

/// Hash de texto
fn text_hash(text: &str) -> u64 {
    text.bytes()
        .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64))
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
