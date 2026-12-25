//! Mockup Generator Module (Puro Rust - Composición de Capas)
//! Genera mockups de dispositivos (apparel, device, product) mediante composición
//! Sin dependencias externas (no ThreadForge, no Monkr)

use base64::Engine;
use image::{imageops, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;

#[derive(Debug, Serialize, Deserialize)]
pub struct MockupRequest {
    pub product_image: String, // base64 PNG
    pub mockup_type: String, // "tshirt", "phone", "mug", "laptop"
    pub placement: String, // "center", "top-left", "bottom-right"
    pub scale: f32, // 0.1 - 1.0
    pub rotation: f32, // grados
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MockupResponse {
    pub output_image: String, // base64 PNG
    pub mockup_type: String,
    pub latency_ms: u64,
}

/// Genera mockup mediante composición
pub fn generate_mockup(req: &MockupRequest) -> Result<MockupResponse, String> {
    let start = std::time::Instant::now();

    let scale = req.scale.clamp(0.1, 1.0);

    // Decodificar producto
    let product_bytes = decode_base64(&req.product_image)?;
    let product = image::load_from_memory(&product_bytes)
        .map_err(|e| format!("Failed to decode product: {}", e))?
        .to_rgba8();

    // Generar template base según tipo
    let template = generate_template(&req.mockup_type);

    // Colocar producto en template
    let mut composed = template.clone();
    let placement_rect = calculate_placement(&composed, &product, &req.placement, scale);

    // Rotar producto si necesario
    let mut product_placed = if req.rotation.abs() > 0.1 {
        rotate_image(&product, req.rotation)
    } else {
        product.clone()
    };

    // Resize al tamaño de placement
    let w = placement_rect.2;
    let h = placement_rect.3;
    product_placed = imageops::resize(&product_placed, w, h, imageops::FilterType::Lanczos3);

    // Blend en posición
    for y in 0..h {
        for x in 0..w {
            let px = placement_rect.0 + x;
            let py = placement_rect.1 + y;
            if px < composed.width() && py < composed.height() {
                let product_pixel = product_placed.get_pixel(x, y);
                let template_pixel = composed.get_pixel(px, py);

                // Alpha blend
                let alpha = product_pixel[3] as f32 / 255.0;
                let r = (product_pixel[0] as f32 * alpha + template_pixel[0] as f32 * (1.0 - alpha)) as u8;
                let g = (product_pixel[1] as f32 * alpha + template_pixel[1] as f32 * (1.0 - alpha)) as u8;
                let b = (product_pixel[2] as f32 * alpha + template_pixel[2] as f32 * (1.0 - alpha)) as u8;

                composed.put_pixel(px, py, Rgba([r, g, b, 255]));
            }
        }
    }

    // Codificar resultado
    let mut output_bytes = Vec::new();
    composed
        .write_to(&mut Cursor::new(&mut output_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let output_b64 = base64::engine::general_purpose::STANDARD.encode(&output_bytes);

    Ok(MockupResponse {
        output_image: output_b64,
        mockup_type: req.mockup_type.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}

/// Genera template base según tipo
fn generate_template(mockup_type: &str) -> RgbaImage {
    match mockup_type {
        "tshirt" => {
            // Camiseta blanca simple
            let mut img = RgbaImage::new(512, 512);
            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let fx = x as f32 / 512.0;
                let fy = y as f32 / 512.0;

                // Forma de camiseta simplificada
                let is_shirt = fx > 0.2 && fx < 0.8 && fy > 0.1 && fy < 0.9;
                let is_sleeve_left = fx > 0.05 && fx < 0.25 && fy > 0.15 && fy < 0.5;
                let is_sleeve_right = fx > 0.75 && fx < 0.95 && fy > 0.15 && fy < 0.5;

                if is_shirt || is_sleeve_left || is_sleeve_right {
                    *pixel = Rgba([240, 240, 240, 255]); // Blanco
                } else {
                    *pixel = Rgba([0, 0, 0, 0]); // Transparente
                }
            }
            img
        }
        "phone" => {
            // Teléfono con marco
            let mut img = RgbaImage::new(512, 512);
            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let fx = x as f32 / 512.0;
                let fy = y as f32 / 512.0;

                let is_screen = fx > 0.1 && fx < 0.9 && fy > 0.15 && fy < 0.95;
                let is_frame = fx > 0.05 && fx < 0.95 && fy > 0.1 && fy < 0.98;

                if is_screen {
                    *pixel = Rgba([10, 10, 10, 255]); // Pantalla negra
                } else if is_frame {
                    *pixel = Rgba([50, 50, 50, 255]); // Marco gris
                } else {
                    *pixel = Rgba([0, 0, 0, 0]);
                }
            }
            img
        }
        "mug" => {
            // Taza cilíndrica
            let mut img = RgbaImage::new(512, 512);
            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let fx = x as f32 / 512.0;
                let fy = y as f32 / 512.0;

                let cx = 0.5;
                let cy = 0.5;
                let dx = fx - cx;
                let dy = fy - cy;
                let dist = (dx * dx + dy * dy).sqrt();

                // Cuerpo de taza
                let is_body = dist < 0.3 && dist > 0.15 && fy > 0.2 && fy < 0.8;
                // Asa
                let is_handle = fx > 0.75 && fx < 0.85 && fy > 0.3 && fy < 0.6;

                if is_body || is_handle {
                    *pixel = Rgba([255, 255, 255, 255]);
                } else {
                    *pixel = Rgba([0, 0, 0, 0]);
                }
            }
            img
        }
        "laptop" => {
            // Laptop abierto
            let mut img = RgbaImage::new(512, 512);
            for (x, y, pixel) in img.enumerate_pixels_mut() {
                let fx = x as f32 / 512.0;
                let fy = y as f32 / 512.0;

                let is_screen = fx > 0.1 && fx < 0.9 && fy > 0.1 && fy < 0.6;
                let is_keyboard = fx > 0.1 && fx < 0.9 && fy > 0.65 && fy < 0.9;

                if is_screen {
                    *pixel = Rgba([20, 20, 20, 255]);
                } else if is_keyboard {
                    *pixel = Rgba([40, 40, 40, 255]);
                } else {
                    *pixel = Rgba([0, 0, 0, 0]);
                }
            }
            img
        }
        _ => {
            // Fallback: cuadro blanco
            RgbaImage::from_fn(512, 512, |_, _| Rgba([255, 255, 255, 255]))
        }
    }
}

/// Calcula posición de placement
fn calculate_placement(
    template: &RgbaImage,
    product: &RgbaImage,
    placement: &str,
    scale: f32,
) -> (u32, u32, u32, u32) {
    let w = (product.width() as f32 * scale) as u32;
    let h = (product.height() as f32 * scale) as u32;

    let (x, y) = match placement {
        "center" => {
            let x = (template.width() - w) / 2;
            let y = (template.height() - h) / 2;
            (x, y)
        }
        "top-left" => (0, 0),
        "bottom-right" => (template.width() - w, template.height() - h),
        _ => {
            let x = (template.width() - w) / 2;
            let y = (template.height() - h) / 2;
            (x, y)
        }
    };

    (x, y, w, h)
}

/// Rotación simple (90 grados por ahora)
fn rotate_image(img: &RgbaImage, degrees: f32) -> RgbaImage {
    if (degrees - 90.0).abs() < 1.0 {
        imageops::rotate90(img)
    } else if (degrees + 90.0).abs() < 1.0 {
        imageops::rotate270(img)
    } else if (degrees - 180.0).abs() < 1.0 {
        imageops::rotate180(img)
    } else {
        img.clone()
    }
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
