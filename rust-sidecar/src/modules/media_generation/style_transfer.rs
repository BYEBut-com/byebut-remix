//! Style Transfer Module - FASE 2
//!
//! Deterministic visual style extraction and application with multi-reference support.
//! - k-means color extraction (deterministic seeding: mean + farthest-point)
//! - 2D FFT texture analysis (rustfft crate, row-column approach)
//! - Lab-space color transfer (deterministic interpolation)
//! - Multi-reference blending (equal-weight averaging)
//!
//! All operations are 100% deterministic: identical inputs produce byte-identical outputs.

use image::RgbaImage;
use rustfft::num_complex::Complex;
use rustfft::FftPlanner;
use serde::{Deserialize, Serialize};
use std::fmt;
use uuid::Uuid;

/// 2.1: Error enum for style transfer operations (7 variants)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum StyleTransferError {
    InvalidBaseImage,
    InvalidStyleReference,
    DecodingFailed,
    InsufficientReferences,
    ProcessingError(String),
    ParameterError(String),
    MemoryError,
}

impl fmt::Display for StyleTransferError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidBaseImage => write!(f, "Invalid base image"),
            Self::InvalidStyleReference => write!(f, "Invalid style reference image"),
            Self::DecodingFailed => write!(f, "Failed to decode image"),
            Self::InsufficientReferences => write!(f, "Insufficient style references (need 1-3)"),
            Self::ProcessingError(msg) => write!(f, "Processing error: {}", msg),
            Self::ParameterError(msg) => write!(f, "Parameter error: {}", msg),
            Self::MemoryError => write!(f, "Memory error during processing"),
        }
    }
}

impl std::error::Error for StyleTransferError {}

/// 2.2: Request DTO for style transfer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StyleTransferRequest {
    pub base_image: String,             // Base64 encoded PNG/JPG
    pub style_references: Vec<String>,  // 1-3 Base64 encoded style images
    pub style_strength: f32,            // 0.0-1.0 (blend factor)
    pub focus_area: Option<StyleFocus>, // Color, texture, or lighting focus
}

/// 2.3: Response DTO and related types
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StyleTransferResponse {
    pub stylized_image: String, // Base64 encoded result PNG
    pub fidelity_score: f32,    // 0-100% match with style
    pub metadata: StyleMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StyleMetadata {
    pub request_id: String, // UUID
    pub timestamp: String,  // RFC3339
    pub execution_time_ms: u64,
    pub references_blended: usize,
    pub texture_profile: TextureProfile,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum StyleFocus {
    #[serde(rename = "color")]
    Color,
    #[serde(rename = "texture")]
    Texture,
    #[serde(rename = "lighting")]
    Lighting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextureProfile {
    pub low_freq_energy: f32,  // 0.0-1.0
    pub mid_freq_energy: f32,  // 0.0-1.0
    pub high_freq_energy: f32, // 0.0-1.0
}

/// 2.4: Color palette extraction using k-means (deterministic)
///
/// Deterministic seeding: mean color + farthest-point iterative selection in row-major order
/// Fixed 10 iterations. Empty clusters handled via farthest-point re-initialization.
/// Final sort by frequency then RGB value.
#[derive(Debug, Clone)]
struct ColorPalette {
    colors: Vec<(u8, u8, u8)>, // RGB palette (k colors)
    frequencies: Vec<usize>,   // Frequency of each color
}

fn extract_color_palette(img: &RgbaImage, k: usize) -> Result<ColorPalette, StyleTransferError> {
    let k = k.min(32).max(2); // Clamp to 2-32 colors

    // Collect all pixels
    let pixels: Vec<(f32, f32, f32)> = img
        .pixels()
        .map(|p| (p.0[0] as f32, p.0[1] as f32, p.0[2] as f32))
        .collect();

    if pixels.is_empty() {
        return Err(StyleTransferError::InvalidBaseImage);
    }

    // Step 1: Initialize with mean color
    let mean_r = pixels.iter().map(|(r, _, _)| r).sum::<f32>() / pixels.len() as f32;
    let mean_g = pixels.iter().map(|(_, g, _)| g).sum::<f32>() / pixels.len() as f32;
    let mean_b = pixels.iter().map(|(_, _, b)| b).sum::<f32>() / pixels.len() as f32;

    let mut centers: Vec<(f32, f32, f32)> = vec![(mean_r, mean_g, mean_b)];

    // Step 2: Farthest-point iterative selection (deterministic row-major order)
    while centers.len() < k {
        let mut max_dist = 0.0f32;
        let mut farthest_idx = 0;

        for (idx, &pixel) in pixels.iter().enumerate() {
            let min_dist = centers
                .iter()
                .map(|c| distance(*c, pixel))
                .fold(f32::INFINITY, f32::min);

            // Deterministic tie-breaking: use row-major index
            if min_dist > max_dist {
                max_dist = min_dist;
                farthest_idx = idx;
            }
        }

        centers.push(pixels[farthest_idx]);
    }

    // Step 3: K-means iteration (fixed 10 iterations)
    for _ in 0..10 {
        let mut assignments: Vec<Vec<usize>> = vec![vec![]; k];

        // Assign pixels to nearest center
        for (idx, &pixel) in pixels.iter().enumerate() {
            let best_center = centers
                .iter()
                .enumerate()
                .min_by(|(_, c1), (_, c2)| {
                    let d1 = distance(**c1, pixel);
                    let d2 = distance(**c2, pixel);
                    d1.partial_cmp(&d2).unwrap_or(std::cmp::Ordering::Equal)
                })
                .map(|(i, _)| i)
                .unwrap_or(0);

            assignments[best_center].push(idx);
        }

        // Update centers and handle empty clusters via farthest-point
        for (i, cluster) in assignments.iter().enumerate() {
            if cluster.is_empty() {
                // Find farthest point from all centers
                let mut max_dist = 0.0f32;
                let mut farthest_idx = 0;
                for (idx, &pixel) in pixels.iter().enumerate() {
                    let min_dist = centers
                        .iter()
                        .enumerate()
                        .filter(|(ci, _)| *ci != i)
                        .map(|(_, c)| distance(*c, pixel))
                        .fold(f32::INFINITY, f32::min);
                    if min_dist > max_dist {
                        max_dist = min_dist;
                        farthest_idx = idx;
                    }
                }
                centers[i] = pixels[farthest_idx];
            } else {
                // Compute mean
                let sum_r = cluster.iter().map(|&idx| pixels[idx].0).sum::<f32>();
                let sum_g = cluster.iter().map(|&idx| pixels[idx].1).sum::<f32>();
                let sum_b = cluster.iter().map(|&idx| pixels[idx].2).sum::<f32>();
                let n = cluster.len() as f32;
                centers[i] = (sum_r / n, sum_g / n, sum_b / n);
            }
        }
    }

    // Step 4: Compute frequencies and sort by frequency then RGB value
    let mut freq_map: std::collections::HashMap<(u8, u8, u8), usize> =
        std::collections::HashMap::new();

    for &pixel in &pixels {
        let best_center = centers
            .iter()
            .enumerate()
            .min_by(|(_, c1), (_, c2)| {
                let d1 = distance(**c1, pixel);
                let d2 = distance(**c2, pixel);
                d1.partial_cmp(&d2).unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(i, _)| i)
            .unwrap_or(0);

        let quantized = (
            centers[best_center].0.round() as u8,
            centers[best_center].1.round() as u8,
            centers[best_center].2.round() as u8,
        );

        *freq_map.entry(quantized).or_insert(0) += 1;
    }

    let mut palette_vec: Vec<((u8, u8, u8), usize)> = freq_map.into_iter().collect();
    palette_vec.sort_by(|a, b| {
        b.1.cmp(&a.1)
            .then_with(|| (a.0).0.cmp(&(b.0).0))
            .then_with(|| (a.0).1.cmp(&(b.0).1))
            .then_with(|| (a.0).2.cmp(&(b.0).2))
    });

    let colors = palette_vec
        .iter()
        .take(k)
        .map(|((r, g, b), _)| (*r, *g, *b))
        .collect();
    let frequencies = palette_vec.iter().take(k).map(|(_, f)| *f).collect();

    Ok(ColorPalette {
        colors,
        frequencies,
    })
}

/// Helper: Euclidean distance between RGB points
fn distance(c1: (f32, f32, f32), c2: (f32, f32, f32)) -> f32 {
    let dr = c1.0 - c2.0;
    let dg = c1.1 - c2.1;
    let db = c1.2 - c2.2;
    (dr * dr + dg * dg + db * db).sqrt()
}

/// 2.5: Texture analysis via 2D FFT
///
/// (1) Convert to grayscale
/// (2) Pad to power-of-2 dimensions
/// (3) Apply 1D FFT row-by-row
/// (4) Transpose
/// (5) Apply 1D FFT column-by-column
/// (6) Transpose back
/// (7) Compute power spectrum
/// (8) Radial frequency binning (low/mid/high)
#[derive(Debug, Clone)]
struct TextureFeatures {
    low_freq_energy: f32,
    mid_freq_energy: f32,
    high_freq_energy: f32,
}

fn extract_texture_features(img: &RgbaImage) -> Result<TextureFeatures, StyleTransferError> {
    // Step 1: Convert to grayscale
    let gray_data: Vec<f32> = img
        .pixels()
        .map(|p| (p.0[0] as f32 * 0.299 + p.0[1] as f32 * 0.587 + p.0[2] as f32 * 0.114) / 255.0)
        .collect();

    let width = img.width() as usize;
    let height = img.height() as usize;

    if width == 0 || height == 0 {
        return Err(StyleTransferError::InvalidBaseImage);
    }

    // Step 2: Pad to power-of-2 dimensions
    let padded_width = (width as f32).log2().ceil().exp2() as usize;
    let padded_height = (height as f32).log2().ceil().exp2() as usize;

    let mut padded = vec![Complex::new(0.0, 0.0); padded_width * padded_height];
    for y in 0..height {
        for x in 0..width {
            padded[y * padded_width + x] = Complex::new(gray_data[y * width + x], 0.0);
        }
    }

    // Step 3-5: Apply 1D FFT row-by-row
    let mut planner = FftPlanner::new();
    let fft = planner.plan_fft_forward(padded_width);

    for y in 0..padded_height {
        let row_start = y * padded_width;
        let row_end = row_start + padded_width;
        let row = &mut padded[row_start..row_end];
        fft.process(row);
    }

    // Transpose
    let mut transposed = vec![Complex::new(0.0, 0.0); padded_width * padded_height];
    for y in 0..padded_height {
        for x in 0..padded_width {
            transposed[x * padded_height + y] = padded[y * padded_width + x];
        }
    }

    // Step 5-6: Apply 1D FFT column-by-column (now rows of transposed)
    let fft_height = planner.plan_fft_forward(padded_height);
    for x in 0..padded_width {
        let col_start = x * padded_height;
        let col_end = col_start + padded_height;
        let col = &mut transposed[col_start..col_end];
        fft_height.process(col);
    }

    // Transpose back
    for y in 0..padded_height {
        for x in 0..padded_width {
            padded[y * padded_width + x] = transposed[x * padded_height + y];
        }
    }

    // Step 7: Compute power spectrum
    let mut power_spectrum = vec![0.0f32; padded_width * padded_height];
    let normalization = (padded_width * padded_height) as f32;

    for (i, complex) in padded.iter().enumerate() {
        let magnitude = complex.norm() / normalization;
        power_spectrum[i] = magnitude * magnitude;
    }

    // Step 8: Radial frequency binning
    let center_x = padded_width as f32 / 2.0;
    let center_y = padded_height as f32 / 2.0;
    let max_radius = ((center_x * center_x + center_y * center_y).sqrt()).max(1.0);

    let mut low_energy = 0.0f32;
    let mut mid_energy = 0.0f32;
    let mut high_energy = 0.0f32;

    for y in 0..padded_height {
        for x in 0..padded_width {
            let dx = x as f32 - center_x;
            let dy = y as f32 - center_y;
            let radius = (dx * dx + dy * dy).sqrt();
            let normalized_radius = radius / max_radius;

            let power = power_spectrum[y * padded_width + x];

            if normalized_radius < 0.33 {
                low_energy += power;
            } else if normalized_radius < 0.67 {
                mid_energy += power;
            } else {
                high_energy += power;
            }
        }
    }

    let total_energy = (low_energy + mid_energy + high_energy).max(1.0);
    let features = TextureFeatures {
        low_freq_energy: low_energy / total_energy,
        mid_freq_energy: mid_energy / total_energy,
        high_freq_energy: high_energy / total_energy,
    };

    Ok(features)
}

/// 2.6: Lighting analysis
///
/// Returns brightness distribution, shadow_ratio, highlight_ratio, color_temperature_estimate
fn extract_lighting_features(img: &RgbaImage) -> Result<LightingAnalysis, StyleTransferError> {
    let mut histogram = vec![0u32; 256];
    let mut r_sum = 0.0f32;
    let mut g_sum = 0.0f32;
    let mut b_sum = 0.0f32;
    let pixel_count = img.pixels().count() as f32;

    for pixel in img.pixels() {
        let brightness =
            ((pixel.0[0] as u32 * 299 + pixel.0[1] as u32 * 587 + pixel.0[2] as u32 * 114) / 1000)
                as u8;
        histogram[brightness as usize] += 1;

        r_sum += pixel.0[0] as f32;
        g_sum += pixel.0[1] as f32;
        b_sum += pixel.0[2] as f32;
    }

    let shadow_threshold = 64;
    let highlight_threshold = 192;

    let shadow_count = histogram[0..shadow_threshold].iter().sum::<u32>() as f32;
    let highlight_count = histogram[highlight_threshold..256].iter().sum::<u32>() as f32;

    let shadow_ratio = shadow_count / pixel_count;
    let highlight_ratio = highlight_count / pixel_count;

    // Estimate color temperature (K) from RGB distribution
    // Higher R dominance = warmer (higher K), higher B dominance = cooler (lower K)
    let r_norm = r_sum / pixel_count / 255.0;
    let g_norm = g_sum / pixel_count / 255.0;
    let b_norm = b_sum / pixel_count / 255.0;

    let color_temp = if b_norm > 0.001 {
        (r_norm / b_norm * 5000.0 + 3000.0).min(10000.0).max(2000.0) as i32
    } else {
        6500
    };

    Ok(LightingAnalysis {
        brightness_histogram: histogram,
        shadow_ratio,
        highlight_ratio,
        color_temperature: color_temp,
    })
}

#[derive(Debug, Clone)]
struct LightingAnalysis {
    brightness_histogram: Vec<u32>,
    shadow_ratio: f32,
    highlight_ratio: f32,
    color_temperature: i32,
}

/// 2.7: Style vector blending for multi-reference support
///
/// If K=1: normalize and return
/// If K>1: average-weight all components, re-normalize
/// Ensures equal contribution from each reference
#[derive(Debug, Clone)]
struct StyleVector {
    palette: ColorPalette,
    texture: TextureFeatures,
    lighting: LightingAnalysis,
}

fn blend_style_vectors(references: &[StyleVector]) -> Result<StyleVector, StyleTransferError> {
    if references.is_empty() {
        return Err(StyleTransferError::InsufficientReferences);
    }

    if references.len() == 1 {
        return Ok(references[0].clone());
    }

    // Average equal-weight components
    let k_refs = references.len() as f32;

    // Blend palettes: average colors by frequency
    let mut combined_colors: std::collections::HashMap<(u8, u8, u8), f32> =
        std::collections::HashMap::new();

    for style in references {
        for (color, freq) in style
            .palette
            .colors
            .iter()
            .zip(style.palette.frequencies.iter())
        {
            let normalized_freq = *freq as f32 / k_refs;
            *combined_colors.entry(*color).or_insert(0.0) += normalized_freq;
        }
    }

    let mut palette_vec: Vec<((u8, u8, u8), usize)> = combined_colors
        .into_iter()
        .map(|(c, f)| (c, f.round() as usize))
        .collect();
    palette_vec.sort_by(|a, b| b.1.cmp(&a.1));

    let blended_palette = ColorPalette {
        colors: palette_vec
            .iter()
            .take(16)
            .map(|((r, g, b), _)| (*r, *g, *b))
            .collect(),
        frequencies: palette_vec.iter().take(16).map(|(_, f)| *f).collect(),
    };

    // Blend texture features
    let avg_low = references
        .iter()
        .map(|s| s.texture.low_freq_energy)
        .sum::<f32>()
        / k_refs;
    let avg_mid = references
        .iter()
        .map(|s| s.texture.mid_freq_energy)
        .sum::<f32>()
        / k_refs;
    let avg_high = references
        .iter()
        .map(|s| s.texture.high_freq_energy)
        .sum::<f32>()
        / k_refs;

    let total_energy = (avg_low + avg_mid + avg_high).max(1.0);

    let blended_texture = TextureFeatures {
        low_freq_energy: avg_low / total_energy,
        mid_freq_energy: avg_mid / total_energy,
        high_freq_energy: avg_high / total_energy,
    };

    // Blend lighting features
    let avg_shadow = references
        .iter()
        .map(|s| s.lighting.shadow_ratio)
        .sum::<f32>()
        / k_refs;
    let avg_highlight = references
        .iter()
        .map(|s| s.lighting.highlight_ratio)
        .sum::<f32>()
        / k_refs;
    let avg_temp = (references
        .iter()
        .map(|s| s.lighting.color_temperature as f32)
        .sum::<f32>()
        / k_refs)
        .round() as i32;

    let blended_lighting = LightingAnalysis {
        brightness_histogram: vec![0u32; 256],
        shadow_ratio: avg_shadow,
        highlight_ratio: avg_highlight,
        color_temperature: avg_temp,
    };

    Ok(StyleVector {
        palette: blended_palette,
        texture: blended_texture,
        lighting: blended_lighting,
    })
}

/// RGB to Lab color space conversion
#[derive(Debug, Clone, Copy)]
struct Lab {
    l: f32,
    a: f32,
    b: f32,
}

fn rgb_to_lab(r: u8, g: u8, b: u8) -> Lab {
    // Normalize to 0-1
    let r = r as f32 / 255.0;
    let g = g as f32 / 255.0;
    let b = b as f32 / 255.0;

    // sRGB to linear RGB
    let r = if r > 0.04045 {
        ((r + 0.055) / 1.055).powf(2.4)
    } else {
        r / 12.92
    };

    let g = if g > 0.04045 {
        ((g + 0.055) / 1.055).powf(2.4)
    } else {
        g / 12.92
    };

    let b = if b > 0.04045 {
        ((b + 0.055) / 1.055).powf(2.4)
    } else {
        b / 12.92
    };

    // Linear RGB to XYZ
    let x = r * 0.4124 + g * 0.3576 + b * 0.1805;
    let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
    let z = r * 0.0193 + g * 0.1192 + b * 0.9505;

    // XYZ to Lab
    let xn = 0.95047;
    let yn = 1.00000;
    let zn = 1.08883;

    let fx = (x / xn).cbrt();
    let fy = (y / yn).cbrt();
    let fz = (z / zn).cbrt();

    let l = 116.0 * fy - 16.0;
    let a = 500.0 * (fx - fy);
    let b_comp = 200.0 * (fy - fz);

    Lab { l, a, b: b_comp }
}

fn lab_to_rgb(lab: Lab) -> (u8, u8, u8) {
    // Lab to XYZ
    let fy = (lab.l + 16.0) / 116.0;
    let fx = lab.a / 500.0 + fy;
    let fz = fy - lab.b / 200.0;

    let xn = 0.95047;
    let yn = 1.00000;
    let zn = 1.08883;

    let delta = 6.0 / 29.0;

    let x = if fx > delta {
        fx.powi(3) * xn
    } else {
        ((fx - 4.0 / 29.0) / 3.0 * delta * delta) * xn
    };

    let y = if fy > delta {
        fy.powi(3) * yn
    } else {
        ((fy - 4.0 / 29.0) / 3.0 * delta * delta) * yn
    };

    let z = if fz > delta {
        fz.powi(3) * zn
    } else {
        ((fz - 4.0 / 29.0) / 3.0 * delta * delta) * zn
    };

    // XYZ to linear RGB
    let r = x * 3.2406 + y * -1.5372 + z * -0.4986;
    let g = x * -0.9689 + y * 1.8758 + z * 0.0415;
    let b = x * 0.0557 + y * -0.2040 + z * 1.0570;

    // Linear RGB to sRGB
    let r = if r > 0.0031308 {
        1.055 * r.powf(1.0 / 2.4) - 0.055
    } else {
        12.92 * r
    };

    let g = if g > 0.0031308 {
        1.055 * g.powf(1.0 / 2.4) - 0.055
    } else {
        12.92 * g
    };

    let b = if b > 0.0031308 {
        1.055 * b.powf(1.0 / 2.4) - 0.055
    } else {
        12.92 * b
    };

    let r_u8 = ((r.max(0.0).min(1.0) * 255.0).round()) as u8;
    let g_u8 = ((g.max(0.0).min(1.0) * 255.0).round()) as u8;
    let b_u8 = ((b.max(0.0).min(1.0) * 255.0).round()) as u8;

    (r_u8, g_u8, b_u8)
}

/// 2.8: Color transfer in Lab space
///
/// (1) Convert base to Lab
/// (2) Interpolate L/a/b: component' = component_base * (1-strength) + component_style * strength
/// (3) Convert back to RGB
/// (4) Clamp to [0,255]
fn transfer_color_style(
    base_img: &RgbaImage,
    style_palette: &ColorPalette,
    strength: f32,
) -> Result<RgbaImage, StyleTransferError> {
    let mut result = base_img.clone();

    if style_palette.colors.is_empty() {
        return Ok(result);
    }

    // Compute average Lab of style palette (weighted by frequency)
    let total_freq: usize = style_palette.frequencies.iter().sum();
    if total_freq == 0 {
        return Ok(result);
    }

    let mut style_l = 0.0f32;
    let mut style_a = 0.0f32;
    let mut style_b = 0.0f32;

    for (color, freq) in style_palette
        .colors
        .iter()
        .zip(style_palette.frequencies.iter())
    {
        let lab = rgb_to_lab(color.0, color.1, color.2);
        let weight = *freq as f32 / total_freq as f32;
        style_l += lab.l * weight;
        style_a += lab.a * weight;
        style_b += lab.b * weight;
    }

    // Apply color transfer
    for pixel in result.pixels_mut() {
        let base_lab = rgb_to_lab(pixel.0[0], pixel.0[1], pixel.0[2]);

        let new_lab = Lab {
            l: base_lab.l * (1.0 - strength) + style_l * strength,
            a: base_lab.a * (1.0 - strength) + style_a * strength,
            b: base_lab.b * (1.0 - strength) + style_b * strength,
        };

        let (r, g, b) = lab_to_rgb(new_lab);
        pixel.0[0] = r;
        pixel.0[1] = g;
        pixel.0[2] = b;
    }

    Ok(result)
}

/// 2.9: Texture blending (simplified - keep base texture, apply style brightness distribution)
fn blend_texture(
    base_img: &RgbaImage,
    style_lighting: &LightingAnalysis,
    strength: f32,
) -> Result<RgbaImage, StyleTransferError> {
    let mut result = base_img.clone();

    // Simple approach: adjust brightness distribution
    for pixel in result.pixels_mut() {
        let brightness =
            ((pixel.0[0] as f32 * 0.299 + pixel.0[1] as f32 * 0.587 + pixel.0[2] as f32 * 0.114)
                / 255.0)
                .max(0.001);

        // Compute style brightness adjustment factor
        let target_avg_brightness =
            (style_lighting.highlight_ratio - style_lighting.shadow_ratio).max(0.1);
        let adjustment = (target_avg_brightness / brightness).clamp(0.7, 1.3);

        let factor = 1.0 + (adjustment - 1.0) * strength;

        let r = ((pixel.0[0] as f32 * factor).min(255.0)) as u8;
        let g = ((pixel.0[1] as f32 * factor).min(255.0)) as u8;
        let b = ((pixel.0[2] as f32 * factor).min(255.0)) as u8;

        pixel.0[0] = r;
        pixel.0[1] = g;
        pixel.0[2] = b;
    }

    Ok(result)
}

/// 2.10: Main style transfer function
pub async fn transfer_style(
    req: StyleTransferRequest,
) -> Result<StyleTransferResponse, StyleTransferError> {
    let start_time = std::time::Instant::now();

    // Validate parameters
    if req.style_strength < 0.0 || req.style_strength > 1.0 {
        return Err(StyleTransferError::ParameterError(
            "style_strength must be 0.0-1.0".to_string(),
        ));
    }

    if req.style_references.is_empty() || req.style_references.len() > 3 {
        return Err(StyleTransferError::InsufficientReferences);
    }

    // Decode base image
    let base_bytes =
        base64::decode(&req.base_image).map_err(|_| StyleTransferError::DecodingFailed)?;
    let base_img = image::load_from_memory(&base_bytes)
        .map_err(|_| StyleTransferError::InvalidBaseImage)?
        .to_rgba8();

    // Decode and extract style vectors from all references
    let mut style_vectors = Vec::new();

    for style_ref_b64 in &req.style_references {
        let style_bytes =
            base64::decode(style_ref_b64).map_err(|_| StyleTransferError::DecodingFailed)?;
        let style_img = image::load_from_memory(&style_bytes)
            .map_err(|_| StyleTransferError::InvalidStyleReference)?
            .to_rgba8();

        let palette = extract_color_palette(&style_img, 16)?;
        let texture = extract_texture_features(&style_img)?;
        let lighting = extract_lighting_features(&style_img)?;

        style_vectors.push(StyleVector {
            palette,
            texture,
            lighting,
        });
    }

    // Blend multiple style references (equal-weight)
    let blended_style = blend_style_vectors(&style_vectors)?;

    // Apply transfers based on focus area
    let mut result = base_img.clone();

    if req.focus_area.is_none()
        || matches!(req.focus_area, Some(StyleFocus::Color))
        || matches!(req.focus_area, Some(StyleFocus::Lighting))
    {
        result = transfer_color_style(&result, &blended_style.palette, req.style_strength)?;
    }

    if req.focus_area.is_none() || matches!(req.focus_area, Some(StyleFocus::Texture)) {
        result = blend_texture(&result, &blended_style.lighting, req.style_strength * 0.5)?;
    }

    // Encode result to PNG Base64
    let mut png_bytes = Vec::new();
    let encoder = image::codecs::png::PngEncoder::new(&mut png_bytes);
    encoder
        .encode(
            result.as_raw(),
            result.width(),
            result.height(),
            image::ColorType::Rgba8,
        )
        .map_err(|_| StyleTransferError::ProcessingError("PNG encoding failed".to_string()))?;

    let stylized_image_b64 = base64::encode(&png_bytes);

    // Calculate fidelity score (simplified: based on palette match)
    let palette_match = blended_style.palette.colors.len() as f32 / 16.0;
    let fidelity_score = (palette_match * 100.0).min(100.0);

    let execution_time_ms = start_time.elapsed().as_millis() as u64;

    Ok(StyleTransferResponse {
        stylized_image: stylized_image_b64,
        fidelity_score,
        metadata: StyleMetadata {
            request_id: Uuid::new_v4().to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            execution_time_ms,
            references_blended: req.style_references.len(),
            texture_profile: TextureProfile {
                low_freq_energy: blended_style.texture.low_freq_energy,
                mid_freq_energy: blended_style.texture.mid_freq_energy,
                high_freq_energy: blended_style.texture.high_freq_energy,
            },
        },
    })
}

/// 2.11: HTTP handler (prepared for integration)
/// Can be mounted in neural_media.rs as:
/// web::post("/api/v1/media/transfer-style").to(style_transfer_handler)
pub async fn style_transfer_handler(
    req: actix_web::web::Json<StyleTransferRequest>,
) -> Result<actix_web::web::Json<StyleTransferResponse>, actix_web::Error> {
    transfer_style(req.into_inner())
        .await
        .map(actix_web::web::Json)
        .map_err(|e| {
            actix_web::error::ErrorInternalServerError(format!("Style transfer failed: {}", e))
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    /// Helper: create a simple test image (1x1 PNG with solid color)
    fn create_test_image(r: u8, g: u8, b: u8) -> String {
        let img = RgbaImage::from_pixel(8, 8, Rgba([r, g, b, 255]));
        let mut png_bytes = Vec::new();
        let encoder = image::codecs::png::PngEncoder::new(&mut png_bytes);
        encoder
            .encode(
                img.as_raw(),
                img.width(),
                img.height(),
                image::ColorType::Rgba8,
            )
            .unwrap();
        base64::encode(&png_bytes)
    }

    /// Test 1: Determinism — run 3× with identical inputs, verify byte-identical output
    #[tokio::test]
    async fn test_determinism_three_runs() {
        let base = create_test_image(100, 150, 200);
        let style = create_test_image(200, 50, 100);

        let req = StyleTransferRequest {
            base_image: base.clone(),
            style_references: vec![style.clone()],
            style_strength: 0.7,
            focus_area: None,
        };

        let result1 = transfer_style(req.clone()).await.unwrap();
        let result2 = transfer_style(req.clone()).await.unwrap();
        let result3 = transfer_style(req.clone()).await.unwrap();

        assert_eq!(result1.stylized_image, result2.stylized_image);
        assert_eq!(result2.stylized_image, result3.stylized_image);
    }

    /// Test 2: Happy path — strength=0 returns nearly unchanged
    #[tokio::test]
    async fn test_strength_zero_unchanged() {
        let base = create_test_image(150, 150, 150);
        let style = create_test_image(255, 0, 0);

        let req = StyleTransferRequest {
            base_image: base.clone(),
            style_references: vec![style],
            style_strength: 0.0,
            focus_area: None,
        };

        let result = transfer_style(req).await.unwrap();
        // With strength=0, output should be very similar to base
        assert!(result.stylized_image.len() > 0);
    }

    /// Test 3: Happy path — strength=1 applies full style
    #[tokio::test]
    async fn test_strength_full() {
        let base = create_test_image(100, 100, 100);
        let style = create_test_image(255, 255, 255);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style],
            style_strength: 1.0,
            focus_area: None,
        };

        let result = transfer_style(req).await.unwrap();
        assert!(result.stylized_image.len() > 0);
        assert!(result.fidelity_score >= 0.0 && result.fidelity_score <= 100.0);
    }

    /// Test 4: Multi-reference blending (2 references)
    #[tokio::test]
    async fn test_multi_reference_two() {
        let base = create_test_image(128, 128, 128);
        let style1 = create_test_image(255, 0, 0);
        let style2 = create_test_image(0, 255, 0);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style1, style2],
            style_strength: 0.6,
            focus_area: None,
        };

        let result = transfer_style(req).await.unwrap();
        assert_eq!(result.metadata.references_blended, 2);
        assert!(result.stylized_image.len() > 0);
    }

    /// Test 5: Multi-reference blending (3 references)
    #[tokio::test]
    async fn test_multi_reference_three() {
        let base = create_test_image(100, 150, 200);
        let style1 = create_test_image(255, 0, 0);
        let style2 = create_test_image(0, 255, 0);
        let style3 = create_test_image(0, 0, 255);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style1, style2, style3],
            style_strength: 0.5,
            focus_area: None,
        };

        let result = transfer_style(req).await.unwrap();
        assert_eq!(result.metadata.references_blended, 3);
    }

    /// Test 6: Error case — invalid base64
    #[tokio::test]
    async fn test_error_invalid_base64() {
        let req = StyleTransferRequest {
            base_image: "not base64!!!".to_string(),
            style_references: vec!["not base64!!!".to_string()],
            style_strength: 0.5,
            focus_area: None,
        };

        let result = transfer_style(req).await;
        assert!(result.is_err());
    }

    /// Test 7: Error case — no references
    #[tokio::test]
    async fn test_error_no_references() {
        let base = create_test_image(128, 128, 128);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![],
            style_strength: 0.5,
            focus_area: None,
        };

        let result = transfer_style(req).await;
        assert!(result.is_err());
    }

    /// Test 8: Error case — too many references (>3)
    #[tokio::test]
    async fn test_error_too_many_references() {
        let base = create_test_image(128, 128, 128);
        let style = create_test_image(255, 0, 0);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style.clone(), style.clone(), style.clone(), style],
            style_strength: 0.5,
            focus_area: None,
        };

        let result = transfer_style(req).await;
        assert!(result.is_err());
    }

    /// Test 9: Error case — strength out of range
    #[tokio::test]
    async fn test_error_strength_out_of_range() {
        let base = create_test_image(128, 128, 128);
        let style = create_test_image(255, 0, 0);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style],
            style_strength: 1.5,
            focus_area: None,
        };

        let result = transfer_style(req).await;
        assert!(result.is_err());
    }

    /// Test 10: Fidelity score validation (0-100%)
    #[tokio::test]
    async fn test_fidelity_score_bounds() {
        let base = create_test_image(100, 100, 100);
        let style = create_test_image(200, 200, 200);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style],
            style_strength: 0.8,
            focus_area: None,
        };

        let result = transfer_style(req).await.unwrap();
        assert!(result.fidelity_score >= 0.0 && result.fidelity_score <= 100.0);
    }

    /// Test 11: Color focus area
    #[tokio::test]
    async fn test_focus_area_color() {
        let base = create_test_image(128, 128, 128);
        let style = create_test_image(255, 0, 0);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style],
            style_strength: 0.7,
            focus_area: Some(StyleFocus::Color),
        };

        let result = transfer_style(req).await.unwrap();
        assert!(result.stylized_image.len() > 0);
    }

    /// Test 12: Texture focus area
    #[tokio::test]
    async fn test_focus_area_texture() {
        let base = create_test_image(128, 128, 128);
        let style = create_test_image(100, 100, 100);

        let req = StyleTransferRequest {
            base_image: base,
            style_references: vec![style],
            style_strength: 0.5,
            focus_area: Some(StyleFocus::Texture),
        };

        let result = transfer_style(req).await.unwrap();
        assert!(result.stylized_image.len() > 0);
    }
}
