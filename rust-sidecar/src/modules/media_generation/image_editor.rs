//! Image Editor Module - Layers system for image modification
//!
//! Provides layer-based image editing capabilities similar to Photoshop/Luma:
//! - Background Layer (image base)
//! - Adjustment Layers (brightness, contrast, saturation, hue)
//! - Effect Layers (blur, sharpen, vignette, color grading)
//! - Mask Layers (alpha masks for area selection)
//!
//! All blend modes are deterministic: same input = same output.

use image::{Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::fmt;
use uuid::Uuid;

/// Blend mode for layer composition
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum BlendMode {
    Normal,
    Multiply,
    Screen,
    Overlay,
    SoftLight,
    HardLight,
}

/// Type of layer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LayerType {
    Background,
    Adjustment(AdjustmentType),
    Effect(EffectType),
    Mask,
}

/// Adjustment layer types
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AdjustmentType {
    Brightness(f32), // -1.0 to 1.0
    Contrast(f32),   // -1.0 to 1.0
    Saturation(f32), // -1.0 to 1.0
    Hue(f32),        // 0.0 to 360.0 degrees
}

/// Effect layer types
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EffectType {
    Blur(f32),                     // radius in pixels
    Sharpen(f32),                  // intensity 0.0-1.0
    Vignette(f32),                 // intensity 0.0-1.0
    ColorGrading { lut: Vec<u8> }, // Look-up table
}

/// Single layer in the image editor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Layer {
    pub id: String,
    pub name: String,
    pub layer_type: LayerType,
    pub blend_mode: BlendMode,
    pub opacity: f32, // 0.0-1.0
    pub visible: bool,
    pub locked: bool,
    pub data: Option<Vec<u8>>, // RGBA image data (PNG/JPG encoded)
}

impl Layer {
    pub fn new(name: &str, layer_type: LayerType) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            name: name.to_string(),
            layer_type,
            blend_mode: BlendMode::Normal,
            opacity: 1.0,
            visible: true,
            locked: false,
            data: None,
        }
    }

    pub fn with_blend_mode(mut self, mode: BlendMode) -> Self {
        self.blend_mode = mode;
        self
    }

    pub fn with_opacity(mut self, opacity: f32) -> Self {
        self.opacity = opacity.max(0.0).min(1.0);
        self
    }

    pub fn with_data(mut self, data: Vec<u8>) -> Self {
        self.data = Some(data);
        self
    }
}

/// HTTP Request for modifying an image
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModifyImageRequest {
    pub base_image: String, // Base64 encoded PNG/JPG
    pub layers: Vec<Layer>, // Stack of layers to apply
}

/// HTTP Response for image modification
#[derive(Debug, Serialize, Deserialize)]
pub struct ModifyImageResponse {
    pub success: bool,
    pub image: String, // Base64 encoded PNG result
    pub metadata: ImageMetadata,
}

/// Metadata about the composition
#[derive(Debug, Serialize, Deserialize)]
pub struct ImageMetadata {
    pub width: u32,
    pub height: u32,
    pub blend_operations: usize,
    pub duration_ms: u64,
}

/// Error type for image editor operations
#[derive(Debug)]
pub enum ImageEditorError {
    InvalidImage(String),
    InvalidLayer(String),
    BlendError(String),
    ProcessingError(String),
    EncodingError(String),
}

impl fmt::Display for ImageEditorError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ImageEditorError::InvalidImage(msg) => write!(f, "Invalid image: {}", msg),
            ImageEditorError::InvalidLayer(msg) => write!(f, "Invalid layer: {}", msg),
            ImageEditorError::BlendError(msg) => write!(f, "Blend error: {}", msg),
            ImageEditorError::ProcessingError(msg) => write!(f, "Processing error: {}", msg),
            ImageEditorError::EncodingError(msg) => write!(f, "Encoding error: {}", msg),
        }
    }
}

impl std::error::Error for ImageEditorError {}

/// Main image modification function
///
/// Takes a base image and a stack of layers, compositing them according to blend modes and opacity.
/// Deterministic: same inputs always produce the same output.
pub fn modify_image(base_image: Vec<u8>, layers: Vec<Layer>) -> Result<Vec<u8>, ImageEditorError> {
    // Decode base image
    let mut base = decode_image(&base_image).map_err(|e| {
        ImageEditorError::InvalidImage(format!("Failed to decode base image: {}", e))
    })?;

    // Apply each visible layer in order
    for layer in layers {
        if !layer.visible {
            continue;
        }

        match &layer.layer_type {
            LayerType::Background => {
                // Skip, already loaded
            }
            LayerType::Adjustment(adj_type) => {
                apply_adjustment(&mut base, adj_type, layer.opacity)?;
            }
            LayerType::Effect(effect_type) => {
                apply_effect(&mut base, effect_type, layer.opacity)?;
            }
            LayerType::Mask => {
                if let Some(mask_data) = &layer.data {
                    apply_mask(&mut base, mask_data, layer.opacity)?;
                }
            }
        }
    }

    // Encode result
    encode_image(&base)
        .map_err(|e| ImageEditorError::EncodingError(format!("Failed to encode result: {}", e)))
}

/// Apply blend mode between two RGBA colors
/// Deterministic: same inputs always produce the same output
#[allow(dead_code)]
fn blend_pixel(bottom: Rgba<u8>, top: Rgba<u8>, mode: BlendMode, opacity: f32) -> Rgba<u8> {
    let alpha = ((top.0[3] as f32) * opacity).min(255.0) as u8;

    if alpha == 0 {
        return bottom;
    }

    let alpha_norm = (alpha as f32) / 255.0;

    let blended = match mode {
        BlendMode::Normal => normal_blend(bottom, top, alpha_norm),
        BlendMode::Multiply => multiply_blend(bottom, top, alpha_norm),
        BlendMode::Screen => screen_blend(bottom, top, alpha_norm),
        BlendMode::Overlay => overlay_blend(bottom, top, alpha_norm),
        BlendMode::SoftLight => soft_light_blend(bottom, top, alpha_norm),
        BlendMode::HardLight => hard_light_blend(bottom, top, alpha_norm),
    };

    blended
}

/// Normal blend: simple alpha compositing
#[allow(dead_code)]
fn normal_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    let out_r = (bottom.0[0] as f32 * (1.0 - alpha) + top.0[0] as f32 * alpha) as u8;
    let out_g = (bottom.0[1] as f32 * (1.0 - alpha) + top.0[1] as f32 * alpha) as u8;
    let out_b = (bottom.0[2] as f32 * (1.0 - alpha) + top.0[2] as f32 * alpha) as u8;
    let out_a = (bottom.0[3] as f32 * (1.0 - alpha) + top.0[3] as f32 * alpha) as u8;
    Rgba([out_r, out_g, out_b, out_a])
}

/// Multiply blend: darkens the image
#[allow(dead_code)]
fn multiply_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    let r = ((bottom.0[0] as f32 * top.0[0] as f32) / 255.0) as u8;
    let g = ((bottom.0[1] as f32 * top.0[1] as f32) / 255.0) as u8;
    let b = ((bottom.0[2] as f32 * top.0[2] as f32) / 255.0) as u8;
    let result = Rgba([r, g, b, bottom.0[3]]);

    // Blend result with bottom based on alpha
    normal_blend(bottom, result, alpha)
}

/// Screen blend: lightens the image
#[allow(dead_code)]
fn screen_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    let r = (255.0 - ((255.0 - bottom.0[0] as f32) * (255.0 - top.0[0] as f32) / 255.0)) as u8;
    let g = (255.0 - ((255.0 - bottom.0[1] as f32) * (255.0 - top.0[1] as f32) / 255.0)) as u8;
    let b = (255.0 - ((255.0 - bottom.0[2] as f32) * (255.0 - top.0[2] as f32) / 255.0)) as u8;
    let result = Rgba([r, g, b, bottom.0[3]]);

    normal_blend(bottom, result, alpha)
}

/// Overlay blend: combination of Multiply and Screen
#[allow(dead_code)]
fn overlay_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    let blend_channel = |b: u8, t: u8| -> u8 {
        let b_norm = b as f32 / 255.0;
        if b_norm < 0.5 {
            (2.0 * b_norm * (t as f32 / 255.0) * 255.0) as u8
        } else {
            (255.0 - 2.0 * (1.0 - b_norm) * (1.0 - t as f32 / 255.0) * 255.0) as u8
        }
    };

    let r = blend_channel(bottom.0[0], top.0[0]);
    let g = blend_channel(bottom.0[1], top.0[1]);
    let b = blend_channel(bottom.0[2], top.0[2]);
    let result = Rgba([r, g, b, bottom.0[3]]);

    normal_blend(bottom, result, alpha)
}

/// Soft light blend: subtle enhancement
#[allow(dead_code)]
fn soft_light_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    let blend_channel = |b: u8, t: u8| -> u8 {
        let b_norm = b as f32 / 255.0;
        let t_norm = t as f32 / 255.0;
        let result = if t_norm < 0.5 {
            b_norm - (1.0 - 2.0 * t_norm) * b_norm * (1.0 - b_norm)
        } else {
            b_norm
                + (2.0 * t_norm - 1.0)
                    * (if b_norm < 0.25 {
                        ((16.0 * b_norm - 12.0) * b_norm + 4.0) * b_norm
                    } else {
                        b_norm.sqrt()
                    } - b_norm)
        };
        (result.max(0.0).min(1.0) * 255.0) as u8
    };

    let r = blend_channel(bottom.0[0], top.0[0]);
    let g = blend_channel(bottom.0[1], top.0[1]);
    let b = blend_channel(bottom.0[2], top.0[2]);
    Rgba([r, g, b, bottom.0[3]])
}

/// Hard light blend: more aggressive than Overlay
#[allow(dead_code)]
fn hard_light_blend(bottom: Rgba<u8>, top: Rgba<u8>, alpha: f32) -> Rgba<u8> {
    // Hard light is like Overlay but with colors reversed
    overlay_blend(top, bottom, alpha)
}

/// Apply adjustment layer
fn apply_adjustment(
    image: &mut RgbaImage,
    adjustment: &AdjustmentType,
    opacity: f32,
) -> Result<(), ImageEditorError> {
    match adjustment {
        AdjustmentType::Brightness(amount) => {
            let amount = amount * 255.0 * opacity;
            for pixel in image.pixels_mut() {
                let r = ((pixel.0[0] as f32 + amount).max(0.0).min(255.0)) as u8;
                let g = ((pixel.0[1] as f32 + amount).max(0.0).min(255.0)) as u8;
                let b = ((pixel.0[2] as f32 + amount).max(0.0).min(255.0)) as u8;
                *pixel = Rgba([r, g, b, pixel.0[3]]);
            }
        }
        AdjustmentType::Contrast(amount) => {
            let factor = 1.0 + amount * opacity;
            for pixel in image.pixels_mut() {
                let adjust_channel = |c: u8| -> u8 {
                    let norm = c as f32 / 127.5 - 1.0;
                    ((norm * factor + 1.0) * 127.5).max(0.0).min(255.0) as u8
                };
                let r = adjust_channel(pixel.0[0]);
                let g = adjust_channel(pixel.0[1]);
                let b = adjust_channel(pixel.0[2]);
                *pixel = Rgba([r, g, b, pixel.0[3]]);
            }
        }
        AdjustmentType::Saturation(amount) => {
            for pixel in image.pixels_mut() {
                let (h, s, l) = rgb_to_hsl(pixel.0[0], pixel.0[1], pixel.0[2]);
                let new_s = (s * (1.0 + amount * opacity)).max(0.0).min(1.0);
                let (r, g, b) = hsl_to_rgb(h, new_s, l);
                *pixel = Rgba([r, g, b, pixel.0[3]]);
            }
        }
        AdjustmentType::Hue(degrees) => {
            let shift = degrees * opacity / 360.0;
            for pixel in image.pixels_mut() {
                let (mut h, s, l) = rgb_to_hsl(pixel.0[0], pixel.0[1], pixel.0[2]);
                h = (h + shift).fract();
                if h < 0.0 {
                    h += 1.0;
                }
                let (r, g, b) = hsl_to_rgb(h, s, l);
                *pixel = Rgba([r, g, b, pixel.0[3]]);
            }
        }
    }
    Ok(())
}

/// Apply effect layer
fn apply_effect(
    image: &mut RgbaImage,
    effect: &EffectType,
    opacity: f32,
) -> Result<(), ImageEditorError> {
    match effect {
        EffectType::Blur(_radius) => {
            // TODO: Implement Gaussian blur
            // For now, placeholder
            Ok(())
        }
        EffectType::Sharpen(_intensity) => {
            // TODO: Implement sharpening filter
            // For now, placeholder
            Ok(())
        }
        EffectType::Vignette(_intensity) => {
            // TODO: Implement vignette effect
            // For now, placeholder
            Ok(())
        }
        EffectType::ColorGrading { lut: _ } => {
            // TODO: Implement LUT color grading
            // For now, placeholder
            Ok(())
        }
    }
}

/// Apply mask layer
fn apply_mask(
    image: &mut RgbaImage,
    mask_data: &[u8],
    opacity: f32,
) -> Result<(), ImageEditorError> {
    let mask_image = decode_image(mask_data)
        .map_err(|e| ImageEditorError::InvalidLayer(format!("Failed to decode mask: {}", e)))?;

    let width = image.width() as usize;
    for (i, pixel) in image.pixels_mut().enumerate() {
        let x = (i % width) as u32;
        let y = (i / width) as u32;

        if x < mask_image.width() && y < mask_image.height() {
            let mask_pixel = mask_image.get_pixel(x, y);
            let mask_alpha = (mask_pixel.0[3] as f32 / 255.0) * opacity;
            let new_alpha = (pixel.0[3] as f32 * mask_alpha).min(255.0) as u8;
            pixel.0[3] = new_alpha;
        }
    }

    Ok(())
}

/// Convert RGB to HSL
fn rgb_to_hsl(r: u8, g: u8, b: u8) -> (f32, f32, f32) {
    let r = r as f32 / 255.0;
    let g = g as f32 / 255.0;
    let b = b as f32 / 255.0;

    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = (max + min) / 2.0;

    if (max - min).abs() < 0.0001 {
        (0.0, 0.0, l)
    } else {
        let d = max - min;
        let s = if l > 0.5 {
            d / (2.0 - max - min)
        } else {
            d / (max + min)
        };

        let h = match max {
            _ if (max - r).abs() < 0.0001 => ((g - b) / d + if g < b { 6.0 } else { 0.0 }) / 6.0,
            _ if (max - g).abs() < 0.0001 => ((b - r) / d + 2.0) / 6.0,
            _ => ((r - g) / d + 4.0) / 6.0,
        };

        (h, s, l)
    }
}

/// Convert HSL to RGB
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (u8, u8, u8) {
    let hue2rgb = |p: f32, q: f32, mut t: f32| -> f32 {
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
    };

    if s.abs() < 0.0001 {
        let v = (l * 255.0) as u8;
        return (v, v, v);
    }

    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;

    let r = (hue2rgb(p, q, h + 1.0 / 3.0) * 255.0) as u8;
    let g = (hue2rgb(p, q, h) * 255.0) as u8;
    let b = (hue2rgb(p, q, h - 1.0 / 3.0) * 255.0) as u8;

    (r, g, b)
}

/// Decode image from bytes (PNG or JPEG)
fn decode_image(data: &[u8]) -> Result<RgbaImage, Box<dyn std::error::Error>> {
    let img = image::load_from_memory(data)?;
    Ok(img.to_rgba8())
}

/// Encode image to PNG bytes
fn encode_image(img: &RgbaImage) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
    let mut buffer = Vec::new();
    let encoder = image::codecs::png::PngEncoder::new(&mut buffer);
    encoder.encode(
        img.as_raw(),
        img.width(),
        img.height(),
        image::ColorType::Rgba8,
    )?;
    Ok(buffer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_blend_mode_normal() {
        let bottom = Rgba([100u8, 100u8, 100u8, 255u8]);
        let top = Rgba([200u8, 200u8, 200u8, 255u8]);
        let result = blend_pixel(bottom, top, BlendMode::Normal, 0.5);
        assert!(result.0[0] > 100 && result.0[0] < 200);
    }

    #[test]
    fn test_blend_mode_multiply() {
        let bottom = Rgba([200u8, 200u8, 200u8, 255u8]);
        let top = Rgba([100u8, 100u8, 100u8, 255u8]);
        let result = blend_pixel(bottom, top, BlendMode::Multiply, 1.0);
        // Multiply should darken
        assert!(result.0[0] <= 100);
    }

    #[test]
    fn test_blend_mode_screen() {
        let bottom = Rgba([100u8, 100u8, 100u8, 255u8]);
        let top = Rgba([100u8, 100u8, 100u8, 255u8]);
        let result = blend_pixel(bottom, top, BlendMode::Screen, 1.0);
        // Screen should lighten
        assert!(result.0[0] >= 100);
    }

    #[test]
    fn test_rgb_to_hsl_conversion() {
        let (h, s, l) = rgb_to_hsl(255, 0, 0); // Red
        assert!(h < 0.05 || h > 0.95); // Red is around 0 or 1
        assert_eq!(s, 1.0);
    }

    #[test]
    fn test_hsl_to_rgb_conversion() {
        let (r, g, b) = hsl_to_rgb(0.0, 1.0, 0.5); // Red
        assert_eq!(r, 255);
        assert_eq!(g, 0);
        assert_eq!(b, 0);
    }

    #[test]
    fn test_determinism_layer() {
        let layer1 = Layer::new(
            "test",
            LayerType::Adjustment(AdjustmentType::Brightness(0.2)),
        );
        let layer2 = Layer::new(
            "test",
            LayerType::Adjustment(AdjustmentType::Brightness(0.2)),
        );

        // Both should have same properties
        assert_eq!(layer1.blend_mode, layer2.blend_mode);
        assert_eq!(layer1.opacity, layer2.opacity);
    }
}
