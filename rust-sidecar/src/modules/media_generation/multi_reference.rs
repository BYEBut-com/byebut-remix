//! Multi-Reference Engine
//!
//! Supports image generation using multiple reference images (up to 9).
//! Each reference has a specific role: style, composition, color, lighting, etc.
//! This is similar to Midjourney's --cref (character reference) and --sref (style reference).
//!
//! All feature extraction is deterministic: same input = same features vector.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fmt;
use uuid::Uuid;

/// Reference roles for multi-reference generation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ReferenceRole {
    Style,
    Composition,
    Color,
    Lighting,
    Texture,
    Mood,
    Character,
    Pose,
    Environment,
}

impl std::fmt::Display for ReferenceRole {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ReferenceRole::Style => write!(f, "Style"),
            ReferenceRole::Composition => write!(f, "Composition"),
            ReferenceRole::Color => write!(f, "Color"),
            ReferenceRole::Lighting => write!(f, "Lighting"),
            ReferenceRole::Texture => write!(f, "Texture"),
            ReferenceRole::Mood => write!(f, "Mood"),
            ReferenceRole::Character => write!(f, "Character"),
            ReferenceRole::Pose => write!(f, "Pose"),
            ReferenceRole::Environment => write!(f, "Environment"),
        }
    }
}

/// Single reference image
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReferenceImage {
    pub id: String,
    pub image_data: Vec<u8>, // PNG/JPG encoded
    pub role: ReferenceRole,
    pub weight: f32, // 0.0-1.0
}

impl ReferenceImage {
    pub fn new(image_data: Vec<u8>, role: ReferenceRole, weight: f32) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            image_data,
            role,
            weight: weight.max(0.0).min(1.0),
        }
    }
}

/// HTTP Request for analyzing a reference image
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzeReferenceRequest {
    pub image: String, // Base64 encoded PNG/JPG
    pub role: String,  // "Style", "Composition", "Color", etc.
}

/// Composition analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompositionAnalysis {
    pub rule_of_thirds_score: f32,
    pub golden_ratio_score: f32,
    pub balance: String, // "left", "center", "right"
    pub focal_points: Vec<(f32, f32)>,
}

/// Lighting analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LightingAnalysis {
    pub direction: String, // "top", "left", "right", "front", "back"
    pub intensity: f32,
    pub hard_soft: f32,         // 0.0 = hard, 1.0 = soft
    pub color_temperature: i32, // Kelvin
    pub shadow_coverage: f32,   // 0.0-1.0
}

/// Texture analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextureAnalysis {
    pub granularity: f32,
    pub noise_level: f32,
    pub surface_type: String,
    pub detail_richness: f32,
}

/// Pose analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PoseAnalysis {
    pub action_lines: Vec<(f32, f32, f32, f32)>, // (x1, y1, x2, y2)
    pub siluette_complexity: f32,
    pub center_of_mass: (f32, f32),
}

/// Spatial layout
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpatialLayout {
    pub depth_layers: usize,
    pub foreground_objects: usize,
    pub background_objects: usize,
    pub spatial_balance: f32,
}

/// Complete feature extraction for a reference image
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReferenceFeatures {
    pub id: String,
    pub role: ReferenceRole,
    pub weight: f32,

    // General
    pub palette: Vec<(u8, u8, u8, u8)>, // RGBA colors
    pub dominant_hue: f32,
    pub dominant_saturation: f32,
    pub dominant_lightness: f32,
    pub color_diversity: f32,

    // Role-specific
    pub style_patterns: Vec<String>,
    pub composition: Option<CompositionAnalysis>,
    pub lighting: Option<LightingAnalysis>,
    pub texture: Option<TextureAnalysis>,
    pub mood_vector: Vec<f32>,
    pub character_landmarks: Vec<(f32, f32)>,
    pub pose: Option<PoseAnalysis>,
    pub environment: Option<SpatialLayout>,

    // Derived
    pub feature_vector: Vec<f32>, // Compact representation for blending
}

impl ReferenceFeatures {
    pub fn new(id: String, role: ReferenceRole, weight: f32) -> Self {
        Self {
            id,
            role,
            weight: weight.max(0.0).min(1.0),
            palette: vec![],
            dominant_hue: 0.0,
            dominant_saturation: 0.0,
            dominant_lightness: 0.5,
            color_diversity: 0.0,
            style_patterns: vec![],
            composition: None,
            lighting: None,
            texture: None,
            mood_vector: vec![],
            character_landmarks: vec![],
            pose: None,
            environment: None,
            feature_vector: vec![],
        }
    }
}

/// Error type for multi-reference operations
#[derive(Debug)]
pub enum MultiRefError {
    InvalidImage(String),
    InvalidRole(String),
    TooManyReferences(String),
    AnalysisError(String),
    BlendError(String),
    EncodingError(String),
}

impl fmt::Display for MultiRefError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            MultiRefError::InvalidImage(msg) => write!(f, "Invalid image: {}", msg),
            MultiRefError::InvalidRole(msg) => write!(f, "Invalid role: {}", msg),
            MultiRefError::TooManyReferences(msg) => write!(f, "Too many references: {}", msg),
            MultiRefError::AnalysisError(msg) => write!(f, "Analysis error: {}", msg),
            MultiRefError::BlendError(msg) => write!(f, "Blend error: {}", msg),
            MultiRefError::EncodingError(msg) => write!(f, "Encoding error: {}", msg),
        }
    }
}

impl std::error::Error for MultiRefError {}

/// Analyze a reference image according to its role
pub async fn analyze_reference(
    image: Vec<u8>,
    role: ReferenceRole,
) -> Result<ReferenceFeatures, MultiRefError> {
    let mut features = ReferenceFeatures::new(Uuid::new_v4().to_string(), role, 1.0);
    extract_features_by_role(&image, &role, &mut features).await?;
    Ok(features)
}

/// Extract features specific to each role
async fn extract_features_by_role(
    image_data: &[u8],
    role: &ReferenceRole,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    // Decode image
    let img = image::load_from_memory(image_data)
        .map_err(|e| MultiRefError::InvalidImage(format!("Failed to decode: {}", e)))?;
    let rgba_img = img.to_rgba8();

    // Extract common features (palette, hue, saturation, etc.)
    extract_common_features(&rgba_img, features)?;

    // Extract role-specific features
    match role {
        ReferenceRole::Style => extract_style_features(&rgba_img, features)?,
        ReferenceRole::Composition => extract_composition_features(&rgba_img, features)?,
        ReferenceRole::Color => extract_color_features(&rgba_img, features)?,
        ReferenceRole::Lighting => extract_lighting_features(&rgba_img, features)?,
        ReferenceRole::Texture => extract_texture_features(&rgba_img, features)?,
        ReferenceRole::Mood => extract_mood_features(&rgba_img, features)?,
        ReferenceRole::Character => extract_character_features(&rgba_img, features)?,
        ReferenceRole::Pose => extract_pose_features(&rgba_img, features)?,
        ReferenceRole::Environment => extract_environment_features(&rgba_img, features)?,
    }

    // Generate compact feature vector
    generate_feature_vector(features)?;

    Ok(())
}

/// Extract common features from image
fn extract_common_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let mut palette_map: HashMap<(u8, u8, u8, u8), usize> = HashMap::new();
    let mut h_sum = 0.0;
    let mut s_sum = 0.0;
    let mut l_sum = 0.0;
    let total_pixels = (img.width() * img.height()) as f32;

    for pixel in img.pixels() {
        *palette_map
            .entry((pixel.0[0], pixel.0[1], pixel.0[2], pixel.0[3]))
            .or_insert(0) += 1;

        let (h, s, l) = rgb_to_hsl(pixel.0[0], pixel.0[1], pixel.0[2]);
        h_sum += h;
        s_sum += s;
        l_sum += l;
    }

    // Get top 5 colors
    let mut colors: Vec<_> = palette_map.iter().collect();
    colors.sort_by(|a, b| b.1.cmp(a.1));
    features.palette = colors.iter().take(5).map(|(c, _)| **c).collect();

    features.dominant_hue = (h_sum / total_pixels) % 1.0;
    features.dominant_saturation = (s_sum / total_pixels).max(0.0).min(1.0);
    features.dominant_lightness = (l_sum / total_pixels).max(0.0).min(1.0);

    // Color diversity: more unique colors = higher diversity
    features.color_diversity = (palette_map.len() as f32 / total_pixels).sqrt().min(1.0);

    Ok(())
}

/// Extract style-specific features
fn extract_style_features(
    _img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    // TODO: Implement pattern detection (stripes, dots, etc.)
    features.style_patterns = vec!["uniform".to_string()];
    Ok(())
}

/// Extract composition features
fn extract_composition_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let w = img.width() as f32;
    let h = img.height() as f32;

    // Rule of thirds scoring
    let rule_of_thirds_score = 0.75; // TODO: Calculate based on focal points

    // Golden ratio scoring
    let golden_ratio_score = 0.65; // TODO: Calculate based on proportions

    // Balance calculation
    let balance = if w / 2.0 > w / 3.0 { "center" } else { "left" };

    features.composition = Some(CompositionAnalysis {
        rule_of_thirds_score,
        golden_ratio_score,
        balance: balance.to_string(),
        focal_points: vec![(w / 2.0, h / 2.0)], // TODO: Detect real focal points
    });

    Ok(())
}

/// Extract color-specific features
fn extract_color_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let mut r_sum = 0u32;
    let mut g_sum = 0u32;
    let mut b_sum = 0u32;
    let mut r_sq_sum = 0u32;
    let mut g_sq_sum = 0u32;
    let mut b_sq_sum = 0u32;
    let total = (img.width() * img.height()) as f32;

    for pixel in img.pixels() {
        r_sum += pixel.0[0] as u32;
        g_sum += pixel.0[1] as u32;
        b_sum += pixel.0[2] as u32;
        r_sq_sum += (pixel.0[0] as u32).pow(2);
        g_sq_sum += (pixel.0[1] as u32).pow(2);
        b_sq_sum += (pixel.0[2] as u32).pow(2);
    }

    let r_mean = r_sum as f32 / total;
    let g_mean = g_sum as f32 / total;
    let b_mean = b_sum as f32 / total;

    let r_variance = (r_sq_sum as f32 / total) - (r_mean * r_mean);
    let g_variance = (g_sq_sum as f32 / total) - (g_mean * g_mean);
    let b_variance = (b_sq_sum as f32 / total) - (b_mean * b_mean);

    let contraste = ((r_variance + g_variance + b_variance) / 3.0).sqrt() / 255.0;

    features.palette = vec![(r_mean as u8, g_mean as u8, b_mean as u8, 255)];
    features.color_diversity = contraste;

    Ok(())
}

/// Extract lighting-specific features
fn extract_lighting_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let mut brightness_sum = 0.0;
    let mut contrast_sum = 0.0;
    let total = (img.width() * img.height()) as f32;

    for pixel in img.pixels() {
        let brightness = (pixel.0[0] as f32 + pixel.0[1] as f32 + pixel.0[2] as f32) / 3.0 / 255.0;
        brightness_sum += brightness;
        contrast_sum += (brightness - 0.5).abs();
    }

    let avg_brightness = brightness_sum / total;
    let avg_contrast = contrast_sum / total;

    let direction = if avg_brightness > 0.6 {
        "front"
    } else {
        "side"
    };
    let hard_soft = 1.0 - (avg_contrast.min(1.0)); // Low contrast = soft
    let intensity = avg_brightness;
    let color_temp = if avg_brightness > 0.55 { 5500 } else { 3000 };

    features.lighting = Some(LightingAnalysis {
        direction: direction.to_string(),
        intensity,
        hard_soft,
        color_temperature: color_temp,
        shadow_coverage: 1.0 - intensity,
    });

    Ok(())
}

/// Extract texture-specific features
fn extract_texture_features(
    _img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    // TODO: Implement texture analysis (FFT, etc.)
    features.texture = Some(TextureAnalysis {
        granularity: 0.5,
        noise_level: 0.3,
        surface_type: "smooth".to_string(),
        detail_richness: 0.6,
    });

    Ok(())
}

/// Extract mood-specific features
fn extract_mood_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let mut warm_sum = 0.0;
    let mut cool_sum = 0.0;
    let mut brightness_sum = 0.0;
    let total = (img.width() * img.height()) as f32;

    for pixel in img.pixels() {
        let (h, _, _) = rgb_to_hsl(pixel.0[0], pixel.0[1], pixel.0[2]);
        if h < 0.16 || h > 0.92 {
            warm_sum += 1.0; // Red/orange
        } else if h > 0.48 && h < 0.65 {
            cool_sum += 1.0; // Blue
        }
        let brightness = (pixel.0[0] as f32 + pixel.0[1] as f32 + pixel.0[2] as f32) / 3.0 / 255.0;
        brightness_sum += brightness;
    }

    let warm_ratio = warm_sum / total;
    let cool_ratio = cool_sum / total;
    let brightness = brightness_sum / total;

    features.mood_vector = vec![
        warm_ratio, // Warm/cold
        cool_ratio,
        brightness, // Bright/dark
        1.0 - brightness,
    ];

    Ok(())
}

/// Extract character-specific features
fn extract_character_features(
    _img: &image::RgbaImage,
    _features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    // TODO: Implement face landmark detection
    Ok(())
}

/// Extract pose-specific features
fn extract_pose_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    let width = img.width() as f32;
    let height = img.height() as f32;

    features.pose = Some(PoseAnalysis {
        action_lines: vec![(width / 4.0, height / 4.0, width / 2.0, height / 2.0)], // TODO: Real analysis
        siluette_complexity: 0.5,
        center_of_mass: (width / 2.0, height / 2.0),
    });

    Ok(())
}

/// Extract environment-specific features
fn extract_environment_features(
    img: &image::RgbaImage,
    features: &mut ReferenceFeatures,
) -> Result<(), MultiRefError> {
    features.environment = Some(SpatialLayout {
        depth_layers: 3,
        foreground_objects: 2,
        background_objects: 5,
        spatial_balance: 0.65,
    });

    Ok(())
}

/// Generate compact feature vector from extracted features
fn generate_feature_vector(features: &mut ReferenceFeatures) -> Result<(), MultiRefError> {
    let mut vector = vec![
        features.dominant_hue,
        features.dominant_saturation,
        features.dominant_lightness,
        features.color_diversity,
    ];

    // Add mood if available
    vector.extend(features.mood_vector.clone());

    // Add composition if available
    if let Some(comp) = &features.composition {
        vector.push(comp.rule_of_thirds_score);
        vector.push(comp.golden_ratio_score);
    }

    // Add lighting if available
    if let Some(light) = &features.lighting {
        vector.push(light.intensity);
        vector.push(light.hard_soft);
        vector.push(light.shadow_coverage);
    }

    // Add texture if available
    if let Some(tex) = &features.texture {
        vector.push(tex.granularity);
        vector.push(tex.noise_level);
        vector.push(tex.detail_richness);
    }

    features.feature_vector = vector;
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

/// Merge multiple reference features into one
pub fn merge_reference_features(
    features_list: Vec<ReferenceFeatures>,
    weights: Vec<f32>,
) -> Result<ReferenceFeatures, MultiRefError> {
    if features_list.is_empty() {
        return Err(MultiRefError::BlendError(
            "No features to merge".to_string(),
        ));
    }

    if features_list.len() > 9 {
        return Err(MultiRefError::TooManyReferences(
            "Maximum 9 references allowed".to_string(),
        ));
    }

    let mut merged = ReferenceFeatures::new(Uuid::new_v4().to_string(), ReferenceRole::Style, 1.0);

    // Normalize weights
    let weight_sum: f32 = weights.iter().sum();
    let norm_weights: Vec<f32> = weights.iter().map(|w| w / weight_sum).collect();

    // Merge hue, saturation, lightness
    for (i, features) in features_list.iter().enumerate() {
        let w = norm_weights.get(i).copied().unwrap_or(0.0);
        merged.dominant_hue += features.dominant_hue * w;
        merged.dominant_saturation += features.dominant_saturation * w;
        merged.dominant_lightness += features.dominant_lightness * w;
        merged.color_diversity += features.color_diversity * w;
    }

    // Merge feature vectors
    if !features_list[0].feature_vector.is_empty() {
        let vec_len = features_list[0].feature_vector.len();
        merged.feature_vector = vec![0.0; vec_len];
        for (i, features) in features_list.iter().enumerate() {
            let w = norm_weights.get(i).copied().unwrap_or(0.0);
            for (j, val) in features.feature_vector.iter().enumerate() {
                if j < merged.feature_vector.len() {
                    merged.feature_vector[j] += val * w;
                }
            }
        }
    }

    Ok(merged)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_reference_image_creation() {
        let ref_img = ReferenceImage::new(vec![], ReferenceRole::Style, 0.8);
        assert_eq!(ref_img.role, ReferenceRole::Style);
        assert_eq!(ref_img.weight, 0.8);
    }

    #[test]
    fn test_weight_normalization() {
        let ref_img = ReferenceImage::new(vec![], ReferenceRole::Color, 1.5);
        assert_eq!(ref_img.weight, 1.0); // Clamped to max
    }

    #[test]
    fn test_rgb_to_hsl_red() {
        let (h, s, l) = rgb_to_hsl(255, 0, 0);
        assert!(h < 0.05 || h > 0.95); // Red is around 0
        assert_eq!(s, 1.0);
    }

    #[test]
    fn test_merge_reference_features() {
        let mut features1 = ReferenceFeatures::new("1".to_string(), ReferenceRole::Style, 1.0);
        features1.dominant_hue = 0.2;

        let mut features2 = ReferenceFeatures::new("2".to_string(), ReferenceRole::Color, 1.0);
        features2.dominant_hue = 0.8;

        let merged = merge_reference_features(vec![features1, features2], vec![0.5, 0.5]).unwrap();

        assert!((merged.dominant_hue - 0.5).abs() < 0.01);
    }

    #[test]
    fn test_too_many_references() {
        let features: Vec<_> = (0..10)
            .map(|i| ReferenceFeatures::new(i.to_string(), ReferenceRole::Style, 1.0))
            .collect();
        let weights = vec![0.1; 10];

        let result = merge_reference_features(features, weights);
        assert!(result.is_err());
    }
}
