//! Local Image Generator — Generación de imágenes determinística sin API externa
//!
//! Genera imágenes PNG usando la crate `image` con:
//! - Gradientes determinísticos basados en hash del prompt
//! - Patrones geométricos animados
//! - Sin dependencias de APIs externas
//! - Perfecto para fallback o demostración

use crate::modules::media_generation::provider_adapter::{
    GenerationError, MediaGenerationRequest, MediaGenerationResult, MediaType, OutputFormat,
};
use image::{ImageBuffer, Rgba, RgbaImage};
use std::time::Instant;

/// Generador de imágenes local
pub struct LocalImageGenerator;

impl LocalImageGenerator {
    /// Generar imagen PNG local basada en el prompt
    pub async fn generate(
        request: &MediaGenerationRequest,
    ) -> Result<MediaGenerationResult, GenerationError> {
        let start = Instant::now();

        // Validar que es una solicitud de imagen
        if !matches!(request.media_type, MediaType::Image) {
            return Err(GenerationError::UnsupportedOperation(
                "LocalImageGenerator only supports image generation".to_string(),
            ));
        }

        // Obtener dimensiones
        let (width, height) = Self::dimensions(&request.output_format);

        // Generar imagen
        let img = Self::render_image(&request.prompt, width, height);

        // Convertir a bytes PNG
        let mut bytes = Vec::new();
        let dynamic_img = image::DynamicImage::ImageRgba8(img);
        dynamic_img
            .write_to(
                &mut std::io::Cursor::new(&mut bytes),
                image::ImageFormat::Png,
            )
            .map_err(|e| GenerationError::ProviderError(format!("Failed to encode PNG: {}", e)))?;

        let elapsed = start.elapsed().as_millis() as u64;

        Ok(MediaGenerationResult {
            id: request.id,
            media_data: bytes,
            media_type: MediaType::Image,
            format: "png".to_string(),
            width,
            height,
            quality_score: 0.85,
            generation_time_ms: elapsed,
            provider: "local".to_string(),
            model: "algorithmic".to_string(),
            cost_usd: 0.0,
            metadata: serde_json::json!({
                "prompt": request.prompt,
                "size": format!("{}x{}", width, height),
                "generator": "local-algorithmic"
            }),
        })
    }

    /// Obtener dimensiones según formato
    fn dimensions(format: &OutputFormat) -> (u32, u32) {
        match format {
            OutputFormat::Square => (1024, 1024),
            OutputFormat::Portrait => (768, 1344),
            OutputFormat::Landscape => (1344, 768),
            OutputFormat::Story => (1080, 1920),
            OutputFormat::Custom { width, height } => (*width, *height),
        }
    }

    /// Renderizar imagen basada en prompt
    fn render_image(prompt: &str, width: u32, height: u32) -> RgbaImage {
        // Hash del prompt para determinismo
        let hash: u64 = prompt
            .bytes()
            .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64));

        // Paleta de colores basada en hash
        let palettes: &[(u8, u8, u8, u8, u8, u8)] = &[
            (15, 23, 42, 56, 189, 248),  // Deep blue / cyan
            (17, 24, 39, 234, 179, 8),   // Dark / amber
            (3, 7, 18, 139, 92, 246),    // Very dark / violet
            (6, 78, 59, 52, 211, 153),   // Forest green / emerald
            (88, 28, 135, 250, 204, 21), // Purple / yellow
            (7, 89, 133, 14, 165, 233),  // Ocean blue
            (30, 27, 75, 251, 191, 36),  // Indigo / gold
        ];

        let idx = (hash % palettes.len() as u64) as usize;
        let (r1, g1, b1, r2, g2, b2) = palettes[idx];

        let mut img: ImageBuffer<Rgba<u8>, Vec<u8>> = ImageBuffer::new(width, height);

        // Gradiente radial animado
        let time_offset = (hash % 1000) as f32 / 1000.0;
        let cx = 0.5 + 0.3 * (time_offset * std::f32::consts::TAU).sin();
        let cy = 0.5 + 0.3 * (time_offset * std::f32::consts::TAU * 0.7).cos();

        for (x, y, pixel) in img.enumerate_pixels_mut() {
            let fx = x as f32 / width as f32;
            let fy = y as f32 / height as f32;

            let dx = fx - cx;
            let dy = fy - cy;
            let dist = (dx * dx + dy * dy).sqrt().min(1.0);

            let blend = (dist * std::f32::consts::PI * 0.5).sin();
            let r = (r1 as f32 * blend + r2 as f32 * (1.0 - blend)) as u8;
            let g = (g1 as f32 * blend + g2 as f32 * (1.0 - blend)) as u8;
            let b = (b1 as f32 * blend + b2 as f32 * (1.0 - blend)) as u8;

            *pixel = Rgba([r, g, b, 255]);
        }

        // Agregar patrón de líneas
        let line_spacing = 20 + (hash % 30) as u32;
        for y in (0..height).step_by(line_spacing as usize) {
            for x in 0..width {
                let alpha = 100u8;
                img.put_pixel(x, y, Rgba([r2, g2, b2, alpha]));
            }
        }

        // Agregar círculo central
        let center_x = width / 2;
        let center_y = height / 2;
        let radius = (height / 4) as i32;

        for y_off in -radius..=radius {
            for x_off in -radius..=radius {
                let dist = (x_off as f32).powi(2) + (y_off as f32).powi(2);
                if dist <= (radius as f32).powi(2) {
                    let px = (center_x as i32 + x_off) as u32;
                    let py = (center_y as i32 + y_off) as u32;
                    if px < width && py < height {
                        let alpha = 180u8;
                        img.put_pixel(px, py, Rgba([r1, g1, b1, alpha]));
                    }
                }
            }
        }

        img
    }
}
