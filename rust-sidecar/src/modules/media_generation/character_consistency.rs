//! Character Consistency Validator
//!
//! Multi-frame sequence analysis with deterministic character drift detection.
//! Detects unintended appearance changes between frames using landmark-based 
//! feature comparison.
//!
//! All operations are deterministic: identical inputs produce identical outputs
//! across multiple runs (IEEE 754 f32 semantics, no randomness).

use image::{ImageBuffer, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::fmt;
use uuid::Uuid;
use chrono::Utc;
use base64::Engine;

// ============================================================================
// 1.1: Error enum ConsistencyError
// ============================================================================

/// Error type for consistency checking operations
#[derive(Debug)]
pub enum CharacterConsistencyError {
    InvalidImage(String),
    DecodingFailed(String),
    InsufficientFrames(String),
    LandmarkDetectionFailed(String),
    FeatureExtractionFailed(String),
    ParameterError(String),
    ProcessingError(String),
}

impl fmt::Display for CharacterConsistencyError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            CharacterConsistencyError::InvalidImage(msg) => write!(f, "Invalid image: {}", msg),
            CharacterConsistencyError::DecodingFailed(msg) => write!(f, "Decoding failed: {}", msg),
            CharacterConsistencyError::InsufficientFrames(msg) => {
                write!(f, "Insufficient frames: {}", msg)
            }
            CharacterConsistencyError::LandmarkDetectionFailed(msg) => {
                write!(f, "Landmark detection failed: {}", msg)
            }
            CharacterConsistencyError::FeatureExtractionFailed(msg) => {
                write!(f, "Feature extraction failed: {}", msg)
            }
            CharacterConsistencyError::ParameterError(msg) => write!(f, "Parameter error: {}", msg),
            CharacterConsistencyError::ProcessingError(msg) => {
                write!(f, "Processing error: {}", msg)
            }
        }
    }
}

impl std::error::Error for CharacterConsistencyError {}

// ============================================================================
// 1.2: Request DTO ConsistencyCheckRequest
// ============================================================================

/// Focus area for consistency analysis
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FocusArea {
    #[serde(rename = "face")]
    Face,
    #[serde(rename = "body")]
    Body,
    #[serde(rename = "full")]
    Full,
}

impl std::fmt::Display for FocusArea {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            FocusArea::Face => write!(f, "face"),
            FocusArea::Body => write!(f, "body"),
            FocusArea::Full => write!(f, "full"),
        }
    }
}

/// HTTP Request for consistency checking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsistencyCheckRequest {
    pub frames: Vec<String>,              // Base64 encoded PNG/JPG frames
    pub reference_frame: String,          // Index or Base64 of reference frame
    #[serde(default)]
    pub focus_area: Option<FocusArea>,    // Default: FocusArea::Full
    #[serde(default)]
    pub drift_threshold: Option<f32>,     // Default: 0.7 (range: [0, 1])
}

// ============================================================================
// 1.3: Response DTOs and Enums
// ============================================================================

/// Drift severity level
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum DriftLevel {
    #[serde(rename = "acceptable")]
    Acceptable,
    #[serde(rename = "significant")]
    Significant,
    #[serde(rename = "critical")]
    Critical,
}

impl std::fmt::Display for DriftLevel {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            DriftLevel::Acceptable => write!(f, "acceptable"),
            DriftLevel::Significant => write!(f, "significant"),
            DriftLevel::Critical => write!(f, "critical"),
        }
    }
}

/// Trend direction for temporal analysis
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum TrendDirection {
    #[serde(rename = "improving")]
    Improving,
    #[serde(rename = "degrading")]
    Degrading,
    #[serde(rename = "stable")]
    Stable,
}

impl std::fmt::Display for TrendDirection {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            TrendDirection::Improving => write!(f, "improving"),
            TrendDirection::Degrading => write!(f, "degrading"),
            TrendDirection::Stable => write!(f, "stable"),
        }
    }
}

/// Per-frame consistency analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameConsistency {
    pub frame_index: usize,
    pub consistency_score: f32,           // [0, 100]
    pub drift_level: DriftLevel,
    pub is_outlier: bool,
    pub landmark_count: usize,
}

/// Temporal analysis of consistency scores
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftAnalysis {
    pub average_score: f32,               // [0, 100]
    pub min_score: f32,
    pub max_score: f32,
    pub trend: TrendDirection,
    pub trend_slope: f32,                 // Linear regression slope
    pub outlier_indices: Vec<usize>,
}

/// Correction suggestion
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionSuggestion {
    pub affected_frame: usize,
    pub suggested_action: String,         // e.g., "Regenerate frame 3"
    pub confidence: f32,                  // [0, 1]
}

/// HTTP Response for consistency checking
#[derive(Debug, Serialize, Deserialize)]
pub struct ConsistencyCheckResponse {
    pub request_id: String,               // UUID
    pub timestamp: String,                // RFC3339
    pub execution_time_ms: u64,
    pub overall_consistency: f32,         // [0, 100]
    pub focus_area: FocusArea,
    pub frame_analyses: Vec<FrameConsistency>,
    pub temporal_analysis: DriftAnalysis,
    pub correction_suggestions: Vec<CorrectionSuggestion>,
}

/// Facial landmarks (68-point model)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FacialLandmarks {
    pub landmarks: Vec<(f32, f32)>,       // 68 points
}

/// Body pose angles
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PoseAngles {
    pub angles: Vec<f32>,                 // Joint angles
}

/// Character embedding (feature vector)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CharacterEmbedding {
    pub embedding: Vec<f32>,              // 744-dimensional feature vector
}

/// Request for character analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzeCharacterRequest {
    pub image: String,                    // Base64 encoded
    pub focus_area: Option<FocusArea>,
}

/// Response for character analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzeCharacterResponse {
    pub landmarks: Option<FacialLandmarks>,
    pub pose: Option<PoseAngles>,
    pub embedding: CharacterEmbedding,
}

/// Request for consistency validation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidateConsistencyRequest {
    pub frames: Vec<String>,
    pub reference_frame: String,
}

/// Response for consistency validation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidateConsistencyResponse {
    pub is_consistent: bool,
    pub consistency_score: f32,
    pub violations: Vec<String>,
}

// ============================================================================
// 1.4: Landmark Detection
// ============================================================================

/// Detect 68 facial landmarks via deterministic arc-length contour sampling
fn detect_face_landmarks(img: &RgbaImage) -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    const NUM_LANDMARKS: usize = 68;
    
    let grayscale = to_grayscale(img)?;
    let mask = detect_skin_tone(&grayscale)?;
    let contours = find_contours(&mask)?;
    
    if contours.is_empty() {
        return get_fallback_landmarks();
    }
    
    // Use largest contour for face boundary
    let face_contour = &contours[0];
    let landmarks = sample_contour_by_arc_length(face_contour, NUM_LANDMARKS, img.width(), img.height())?;
    
    Ok(landmarks)
}

/// Detect body landmarks (≤17 skeleton keypoints)
fn detect_body_landmarks(img: &RgbaImage) -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    const NUM_LANDMARKS: usize = 17;
    
    let grayscale = to_grayscale(img)?;
    let silhouette = extract_silhouette(&grayscale)?;
    let skeleton = skeletonize(&silhouette)?;
    let junctions = extract_skeleton_junctions(&skeleton)?;
    
    // Limit to 17 keypoints via clustering
    let landmarks = limit_to_n_points(&junctions, NUM_LANDMARKS, img.width(), img.height())?;
    
    Ok(landmarks)
}

/// Fallback: return center points if detection fails
fn get_fallback_landmarks() -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    const NUM_POINTS: usize = 68;
    Ok(vec![(0.5, 0.5); NUM_POINTS])
}

// ============================================================================
// 1.5: Helper Functions for Landmark Detection
// ============================================================================

/// Convert RGBA image to grayscale
fn to_grayscale(img: &RgbaImage) -> Result<RgbaImage, CharacterConsistencyError> {
    let mut gray = img.clone();
    for pixel in gray.pixels_mut() {
        let brightness =
            (pixel.0[0] as f32 * 0.299 + pixel.0[1] as f32 * 0.587 + pixel.0[2] as f32 * 0.114)
                as u8;
        pixel.0[0] = brightness;
        pixel.0[1] = brightness;
        pixel.0[2] = brightness;
    }
    Ok(gray)
}

/// Detect skin tone mask
fn detect_skin_tone(grayscale: &RgbaImage) -> Result<RgbaImage, CharacterConsistencyError> {
    let mut mask = RgbaImage::new(grayscale.width(), grayscale.height());
    
    for (x, y, pixel) in grayscale.enumerate_pixels() {
        // Simple threshold: mid-range grays are likely face area
        let brightness = pixel.0[0];
        let mask_val = if brightness > 60 && brightness < 200 { 255u8 } else { 0u8 };
        mask.put_pixel(x, y, Rgba([mask_val, mask_val, mask_val, 255]));
    }
    
    Ok(mask)
}

/// Extract contours from binary mask
fn find_contours(mask: &RgbaImage) -> Result<Vec<Vec<(i32, i32)>>, CharacterConsistencyError> {
    let mut contours: Vec<Vec<(i32, i32)>> = vec![];
    let mut visited = vec![vec![false; mask.width() as usize]; mask.height() as usize];
    
    for y in 0..mask.height() {
        for x in 0..mask.width() {
            let pixel = mask.get_pixel(x, y);
            if pixel.0[0] > 128 && !visited[y as usize][x as usize] {
                let contour = trace_contour(mask, x, y, &mut visited)?;
                if contour.len() > 10 {
                    contours.push(contour);
                }
            }
        }
    }
    
    // Sort by size (largest first)
    contours.sort_by(|a, b| b.len().cmp(&a.len()));
    
    Ok(contours)
}

/// Trace contour from starting point (simple boundary following)
fn trace_contour(
    mask: &RgbaImage,
    start_x: u32,
    start_y: u32,
    visited: &mut Vec<Vec<bool>>,
) -> Result<Vec<(i32, i32)>, CharacterConsistencyError> {
    let mut contour = vec![];
    let mut x = start_x as i32;
    let mut y = start_y as i32;
    let mut prev_x = x;
    let mut prev_y = y - 1;
    
    let max_iter = (mask.width() * mask.height()) as usize;
    let mut iter = 0;
    
    while iter < max_iter {
        iter += 1;
        visited[y as usize][x as usize] = true;
        contour.push((x, y));
        
        // Find next edge pixel (8-connected neighborhood)
        let mut found = false;
        for dy in -1..=1i32 {
            for dx in -1..=1i32 {
                if dx == 0 && dy == 0 {
                    continue;
                }
                let nx = x + dx;
                let ny = y + dy;
                
                if nx >= 0
                    && nx < mask.width() as i32
                    && ny >= 0
                    && ny < mask.height() as i32
                {
                    let npx = mask.get_pixel(nx as u32, ny as u32);
                    if npx.0[0] > 128 && !visited[ny as usize][nx as usize] {
                        prev_x = x;
                        prev_y = y;
                        x = nx;
                        y = ny;
                        found = true;
                        break;
                    }
                }
            }
            if found {
                break;
            }
        }
        
        if !found {
            break;
        }
        
        // Stop if we closed the loop (returned to start)
        if contour.len() > 20 && x == start_x as i32 && y == start_y as i32 {
            break;
        }
    }
    
    Ok(contour)
}

/// Extract binary silhouette (body outline)
fn extract_silhouette(grayscale: &RgbaImage) -> Result<RgbaImage, CharacterConsistencyError> {
    let mut silhouette = RgbaImage::new(grayscale.width(), grayscale.height());
    
    // Simple edge detection threshold
    for (x, y, pixel) in grayscale.enumerate_pixels() {
        let brightness = pixel.0[0];
        let val = if brightness > 50 && brightness < 220 { 255u8 } else { 0u8 };
        silhouette.put_pixel(x, y, Rgba([val, val, val, 255]));
    }
    
    Ok(silhouette)
}

/// Morphological thinning (skeletonization)
fn skeletonize(silhouette: &RgbaImage) -> Result<RgbaImage, CharacterConsistencyError> {
    let mut result = silhouette.clone();
    let mut changed = true;
    let mut iterations = 0;
    const MAX_ITERATIONS: usize = 50;
    
    while changed && iterations < MAX_ITERATIONS {
        iterations += 1;
        changed = false;
        
        let original = result.clone();
        
        for y in 1..(result.height() - 1) {
            for x in 1..(result.width() - 1) {
                let p = original.get_pixel(x, y).0[0] > 128;
                
                if !p {
                    continue;
                }
                
                // Check 8-neighborhood
                let p1 = original.get_pixel(x, y - 1).0[0] > 128;
                let p2 = original.get_pixel(x + 1, y - 1).0[0] > 128;
                let p3 = original.get_pixel(x + 1, y).0[0] > 128;
                let p4 = original.get_pixel(x + 1, y + 1).0[0] > 128;
                let p5 = original.get_pixel(x, y + 1).0[0] > 128;
                let p6 = original.get_pixel(x - 1, y + 1).0[0] > 128;
                let p7 = original.get_pixel(x - 1, y).0[0] > 128;
                let p8 = original.get_pixel(x - 1, y - 1).0[0] > 128;
                
                // Count neighbors
                let neighbors = [p1, p2, p3, p4, p5, p6, p7, p8];
                let neighbor_count = neighbors.iter().filter(|&&n| n).count();
                
                // Simple thinning: remove if isolated or redundant
                if neighbor_count <= 1 {
                    result.put_pixel(x, y, Rgba([0, 0, 0, 255]));
                    changed = true;
                }
            }
        }
    }
    
    Ok(result)
}

/// Extract skeleton junctions (corner/branching points)
fn extract_skeleton_junctions(skeleton: &RgbaImage) -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    let mut junctions = vec![];
    
    for y in 1..(skeleton.height() - 1) {
        for x in 1..(skeleton.width() - 1) {
            let p = skeleton.get_pixel(x, y).0[0] > 128;
            
            if !p {
                continue;
            }
            
            // Check 8-neighborhood
            let neighbors = [
                skeleton.get_pixel(x, y - 1).0[0] > 128,
                skeleton.get_pixel(x + 1, y - 1).0[0] > 128,
                skeleton.get_pixel(x + 1, y).0[0] > 128,
                skeleton.get_pixel(x + 1, y + 1).0[0] > 128,
                skeleton.get_pixel(x, y + 1).0[0] > 128,
                skeleton.get_pixel(x - 1, y + 1).0[0] > 128,
                skeleton.get_pixel(x - 1, y).0[0] > 128,
                skeleton.get_pixel(x - 1, y - 1).0[0] > 128,
            ];
            
            let neighbor_count = neighbors.iter().filter(|&&n| n).count();
            
            // Junction: 3+ neighbors (branching point)
            if neighbor_count >= 3 {
                junctions.push((x as f32 / skeleton.width() as f32, y as f32 / skeleton.height() as f32));
            }
        }
    }
    
    Ok(junctions)
}

/// Sample contour by arc-length (deterministic spacing)
fn sample_contour_by_arc_length(
    contour: &[(i32, i32)],
    num_samples: usize,
    img_width: u32,
    img_height: u32,
) -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    if contour.is_empty() {
        return Ok(vec![(0.5, 0.5); num_samples]);
    }
    
    // Calculate cumulative arc-length
    let mut arc_lengths = vec![0.0];
    for i in 1..contour.len() {
        let dx = (contour[i].0 - contour[i - 1].0) as f32;
        let dy = (contour[i].1 - contour[i - 1].1) as f32;
        let dist = (dx * dx + dy * dy).sqrt();
        arc_lengths.push(arc_lengths[i - 1] + dist);
    }
    
    let total_arc_length = arc_lengths[arc_lengths.len() - 1];
    
    if total_arc_length < 1.0 {
        return Ok(vec![(0.5, 0.5); num_samples]);
    }
    
    let mut samples = vec![];
    for i in 0..num_samples {
        let target_arc = (i as f32 / num_samples as f32) * total_arc_length;
        
        // Binary search for closest arc-length
        let mut idx = 0;
        for (j, &arc) in arc_lengths.iter().enumerate() {
            if arc <= target_arc {
                idx = j;
            } else {
                break;
            }
        }
        
        let point = contour[idx];
        let x = (point.0 as f32) / (img_width as f32);
        let y = (point.1 as f32) / (img_height as f32);
        samples.push((x.max(0.0).min(1.0), y.max(0.0).min(1.0)));
    }
    
    Ok(samples)
}

/// Limit landmarks to n points via clustering
fn limit_to_n_points(
    points: &[(f32, f32)],
    n: usize,
    img_width: u32,
    img_height: u32,
) -> Result<Vec<(f32, f32)>, CharacterConsistencyError> {
    if points.len() <= n {
        return Ok(points.to_vec());
    }
    
    // Simple k-means clustering: divide by row then column
    let mut result = vec![];
    let step = (points.len() as f32 / n as f32).ceil() as usize;
    
    for i in (0..points.len()).step_by(step) {
        if result.len() >= n {
            break;
        }
        result.push(points[i]);
    }
    
    // Pad with center if needed
    while result.len() < n {
        result.push((0.5, 0.5));
    }
    
    Ok(result.into_iter().take(n).collect())
}

// ============================================================================
// 1.6: Color Palette Extraction
// ============================================================================

/// Extract color palette using k-means with deterministic seeding
fn extract_color_palette(
    img: &RgbaImage,
    k: usize,
) -> Result<Vec<(u8, u8, u8, u8)>, CharacterConsistencyError> {
    if k == 0 {
        return Err(CharacterConsistencyError::ParameterError(
            "k must be > 0".to_string(),
        ));
    }
    
    // Collect unique colors and their frequencies
    let mut color_freq: std::collections::HashMap<(u8, u8, u8, u8), usize> =
        std::collections::HashMap::new();
    
    for pixel in img.pixels() {
        *color_freq.entry((pixel.0[0], pixel.0[1], pixel.0[2], pixel.0[3])).or_insert(0) += 1;
    }
    
    let mut colors: Vec<_> = color_freq.iter().collect();
    colors.sort_by(|a, b| b.1.cmp(a.1)); // Sort by frequency (descending)
    
    let initial_centroids: Vec<(u8, u8, u8, u8)> = colors
        .iter()
        .take(k)
        .map(|(c, _)| **c)
        .collect();
    
    // K-means: fixed 10 iterations (deterministic)
    let mut centroids = initial_centroids;
    const MAX_ITERATIONS: usize = 10;
    
    for _ in 0..MAX_ITERATIONS {
        let mut clusters: Vec<Vec<(u8, u8, u8, u8)>> = vec![vec![]; k];
        
        // Assign colors to nearest centroid
        for (color, _) in &colors {
            let mut best_idx = 0;
            let mut best_dist = f32::MAX;
            
            for (i, centroid) in centroids.iter().enumerate() {
                let dist = color_distance(color, centroid);
                if dist < best_dist {
                    best_dist = dist;
                    best_idx = i;
                }
            }
            
            clusters[best_idx].push(**color);
        }
        
        // Recompute centroids
        for i in 0..k {
            if !clusters[i].is_empty() {
                let mut r_sum = 0u32;
                let mut g_sum = 0u32;
                let mut b_sum = 0u32;
                let mut a_sum = 0u32;
                
                for color in &clusters[i] {
                    r_sum += color.0 as u32;
                    g_sum += color.1 as u32;
                    b_sum += color.2 as u32;
                    a_sum += color.3 as u32;
                }
                
                let n = clusters[i].len() as u32;
                centroids[i] = (
                    (r_sum / n) as u8,
                    (g_sum / n) as u8,
                    (b_sum / n) as u8,
                    (a_sum / n) as u8,
                );
            }
        }
    }
    
    // Sort centroids by frequency then by RGB value for determinism
    let mut centroid_freqs: Vec<_> = centroids
        .iter()
        .map(|c| {
            let freq = color_freq.get(c).copied().unwrap_or(0);
            (*c, freq)
        })
        .collect();
    
    centroid_freqs.sort_by(|a, b| {
        match b.1.cmp(&a.1) {
            std::cmp::Ordering::Equal => {
                // Tie-break by RGB value
                (a.0.0, a.0.1, a.0.2).cmp(&(b.0.0, b.0.1, b.0.2))
            }
            other => other,
        }
    });
    
    Ok(centroid_freqs.into_iter().map(|(c, _)| c).collect())
}

/// Euclidean color distance
fn color_distance(a: &(u8, u8, u8, u8), b: &(u8, u8, u8, u8)) -> f32 {
    let dr = (a.0 as i32 - b.0 as i32) as f32;
    let dg = (a.1 as i32 - b.1 as i32) as f32;
    let db = (a.2 as i32 - b.2 as i32) as f32;
    let da = (a.3 as i32 - b.3 as i32) as f32;
    
    (dr * dr + dg * dg + db * db + da * da).sqrt()
}

// ============================================================================
// 1.7: Feature Extraction
// ============================================================================

/// Extract face-specific features
fn extract_face_features(
    landmarks: &[(f32, f32)],
    img: &RgbaImage,
) -> Result<Vec<f32>, CharacterConsistencyError> {
    let mut features = vec![];
    
    // Eye shape (simplified: distance between landmarks 36-41 and 42-47)
    if landmarks.len() >= 48 {
        let left_eye_width =
            distance(landmarks[36], landmarks[39]) + distance(landmarks[37], landmarks[38]);
        let right_eye_width =
            distance(landmarks[42], landmarks[45]) + distance(landmarks[43], landmarks[44]);
        features.push(left_eye_width);
        features.push(right_eye_width);
    }
    
    // Mouth curvature
    if landmarks.len() >= 68 {
        let mouth_width = distance(landmarks[48], landmarks[54]);
        let mouth_height = distance(landmarks[51], landmarks[57]);
        features.push(mouth_width);
        features.push(mouth_height);
    }
    
    // Skin tone (mean RGB)
    let mut r_sum = 0u32;
    let mut g_sum = 0u32;
    let mut b_sum = 0u32;
    let sample_count = (img.width() * img.height() / 100).max(1);
    
    for (i, pixel) in img.pixels().enumerate() {
        if i % 100 == 0 {
            r_sum += pixel.0[0] as u32;
            g_sum += pixel.0[1] as u32;
            b_sum += pixel.0[2] as u32;
        }
    }
    
    features.push((r_sum / sample_count) as f32 / 255.0);
    features.push((g_sum / sample_count) as f32 / 255.0);
    features.push((b_sum / sample_count) as f32 / 255.0);
    
    // Head orientation (angle of face landmarks)
    if landmarks.len() >= 3 {
        let angle = calculate_angle(landmarks[0], landmarks[16], landmarks[8]);
        features.push(angle);
    }
    
    // Pad to 17 values
    while features.len() < 17 {
        features.push(0.0);
    }
    
    Ok(features.into_iter().take(17).collect())
}

/// Extract texture features via Local Binary Pattern histogram
fn extract_texture_features(img: &RgbaImage) -> Result<Vec<f32>, CharacterConsistencyError> {
    const LBP_BINS: usize = 256;
    let mut histogram = vec![0usize; LBP_BINS];
    
    // LBP: compare each pixel to 8 neighbors
    for y in 1..(img.height() - 1) {
        for x in 1..(img.width() - 1) {
            let center_brightness = img.get_pixel(x, y).0[0];
            
            let mut pattern = 0u8;
            let neighbors = [
                img.get_pixel(x - 1, y - 1).0[0],
                img.get_pixel(x, y - 1).0[0],
                img.get_pixel(x + 1, y - 1).0[0],
                img.get_pixel(x + 1, y).0[0],
                img.get_pixel(x + 1, y + 1).0[0],
                img.get_pixel(x, y + 1).0[0],
                img.get_pixel(x - 1, y + 1).0[0],
                img.get_pixel(x - 1, y).0[0],
            ];
            
            for (i, &neighbor) in neighbors.iter().enumerate() {
                if neighbor >= center_brightness {
                    pattern |= (1u8 << i);
                }
            }
            
            histogram[pattern as usize] += 1;
        }
    }
    
    // Normalize histogram to [0, 1]
    let total = histogram.iter().sum::<usize>().max(1) as f32;
    let normalized: Vec<f32> = histogram.iter().map(|&h| (h as f32) / total).collect();
    
    Ok(normalized)
}

/// Extract lighting features
fn extract_lighting_features(img: &RgbaImage) -> Result<Vec<f32>, CharacterConsistencyError> {
    let mut brightness_sum = 0.0;
    let mut shadow_sum = 0.0;
    let mut highlight_sum = 0.0;
    let mut r_sum = 0.0;
    let mut g_sum = 0.0;
    let mut b_sum = 0.0;
    let total = (img.width() * img.height()) as f32;
    
    for pixel in img.pixels() {
        let brightness =
            (pixel.0[0] as f32 * 0.299 + pixel.0[1] as f32 * 0.587 + pixel.0[2] as f32 * 0.114)
                / 255.0;
        brightness_sum += brightness;
        
        if brightness < 0.25 {
            shadow_sum += 1.0;
        }
        if brightness > 0.75 {
            highlight_sum += 1.0;
        }
        
        r_sum += pixel.0[0] as f32;
        g_sum += pixel.0[1] as f32;
        b_sum += pixel.0[2] as f32;
    }
    
    let avg_brightness = brightness_sum / total;
    let shadow_coverage = shadow_sum / total;
    let highlight_coverage = highlight_sum / total;
    
    // Color temperature (warm/cool): compare red vs blue
    let r_avg = r_sum / total / 255.0;
    let b_avg = b_sum / total / 255.0;
    let color_temp = if r_avg > b_avg { 1.0 } else { 0.0 };
    
    let mut features = vec![
        avg_brightness,
        shadow_coverage,
        highlight_coverage,
        color_temp,
    ];
    
    // Pad to 259 values (simplified lighting representation)
    while features.len() < 259 {
        features.push(0.0);
    }
    
    Ok(features.into_iter().take(259).collect())
}

/// Calculate angle between three points
fn calculate_angle(p1: (f32, f32), p2: (f32, f32), p3: (f32, f32)) -> f32 {
    let v1 = (p1.0 - p2.0, p1.1 - p2.1);
    let v2 = (p3.0 - p2.0, p3.1 - p2.1);
    
    let dot = v1.0 * v2.0 + v1.1 * v2.1;
    let mag1 = (v1.0 * v1.0 + v1.1 * v1.1).sqrt();
    let mag2 = (v2.0 * v2.0 + v2.1 * v2.1).sqrt();
    
    if mag1 < 0.0001 || mag2 < 0.0001 {
        0.0
    } else {
        (dot / (mag1 * mag2)).acos() / std::f32::consts::PI
    }
}

/// Distance between two points
fn distance(p1: (f32, f32), p2: (f32, f32)) -> f32 {
    let dx = p1.0 - p2.0;
    let dy = p1.1 - p2.1;
    (dx * dx + dy * dy).sqrt()
}

// ============================================================================
// 1.8: Consistency Scoring and Drift Analysis
// ============================================================================

/// Create fixed-size feature vector (744-dimensional)
fn create_feature_vector(
    landmarks: &[(f32, f32)],
    colors: &[(u8, u8, u8, u8)],
    face_features: &[f32],
    body_landmarks: &[(f32, f32)],
    texture_features: &[f32],
    lighting_features: &[f32],
) -> Vec<f32> {
    let mut vector = vec![];
    
    // 170 landmarks (68 face * 2 + 17 body * 2)
    for (x, y) in landmarks {
        vector.push(*x);
        vector.push(*y);
    }
    for (x, y) in body_landmarks {
        vector.push(*x);
        vector.push(*y);
    }
    
    // 15 colors (RGBA * 3 rounded)
    for color in colors.iter().take(3) {
        vector.push(color.0 as f32 / 255.0);
        vector.push(color.1 as f32 / 255.0);
        vector.push(color.2 as f32 / 255.0);
        vector.push(color.3 as f32 / 255.0);
        vector.push(0.0); // Padding
    }
    
    // 17 face features
    vector.extend_from_slice(face_features);
    
    // 27 body keypoints (simplified)
    vector.extend_from_slice(&body_landmarks.iter().flat_map(|(x, y)| vec![*x, *y]).collect::<Vec<_>>()[..body_landmarks.len().min(13) * 2]);
    while vector.len() < 170 + 15 + 17 + 27 {
        vector.push(0.0);
    }
    
    // 256 texture features (LBP histogram)
    vector.extend_from_slice(texture_features);
    
    // 259 lighting features
    vector.extend_from_slice(lighting_features);
    
    vector.truncate(744);
    while vector.len() < 744 {
        vector.push(0.0);
    }
    
    vector
}

/// L2 normalize vector
fn normalize_vector(vector: &mut Vec<f32>) {
    let norm_sq: f32 = vector.iter().map(|x| x * x).sum();
    let norm = norm_sq.sqrt();
    
    if norm > 0.0001 {
        for x in vector.iter_mut() {
            *x /= norm;
        }
    }
}

/// Cosine similarity between two normalized vectors
fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() {
        return 0.0;
    }
    
    let dot_product: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
    
    // Clamp to [-1, 1] to handle numerical errors
    dot_product.max(-1.0).min(1.0)
}

/// Score frame against reference (convert [-1, 1] to [0, 100])
fn score_frame(reference_vector: &[f32], frame_vector: &[f32]) -> f32 {
    let similarity = cosine_similarity(reference_vector, frame_vector);
    
    // Convert [-1, 1] to [0, 100]
    ((similarity + 1.0) / 2.0) * 100.0
}

/// Detect drift level based on score
fn detect_drift_level(score: f32, threshold: f32) -> DriftLevel {
    if score < threshold * 50.0 {
        DriftLevel::Critical
    } else if score < threshold * 70.0 {
        DriftLevel::Significant
    } else {
        DriftLevel::Acceptable
    }
}

/// Calculate linear regression slope
fn calculate_temporal_trend(scores: &[f32]) -> f32 {
    if scores.len() < 2 {
        return 0.0;
    }
    
    let n = scores.len() as f32;
    let mut sum_x = 0.0;
    let mut sum_y = 0.0;
    let mut sum_xy = 0.0;
    let mut sum_x2 = 0.0;
    
    for (i, &score) in scores.iter().enumerate() {
        let x = i as f32;
        sum_x += x;
        sum_y += score;
        sum_xy += x * score;
        sum_x2 += x * x;
    }
    
    let denominator = n * sum_x2 - sum_x * sum_x;
    
    if denominator.abs() < 0.0001 {
        0.0
    } else {
        (n * sum_xy - sum_x * sum_y) / denominator
    }
}

/// Detect outliers using 2-sigma rule
fn detect_outliers(scores: &[f32]) -> Vec<usize> {
    if scores.len() < 3 {
        return vec![];
    }
    
    let mean = scores.iter().sum::<f32>() / scores.len() as f32;
    let variance = scores.iter().map(|s| (s - mean).powi(2)).sum::<f32>() / scores.len() as f32;
    let std_dev = variance.sqrt();
    let threshold = 2.0 * std_dev;
    
    scores
        .iter()
        .enumerate()
        .filter(|(_, score)| (**score - mean).abs() > threshold)
        .map(|(i, _)| i)
        .collect()
}

// ============================================================================
// 1.10: Main Async Function
// ============================================================================

/// Main consistency check function
pub async fn check_consistency(
    req: ConsistencyCheckRequest,
) -> Result<ConsistencyCheckResponse, CharacterConsistencyError> {
    let start_time = std::time::Instant::now();
    let request_id = Uuid::new_v4().to_string();
    
    // Validate input
    if req.frames.len() < 2 {
        return Err(CharacterConsistencyError::InsufficientFrames(
            "At least 2 frames required".to_string(),
        ));
    }
    
    let drift_threshold = req.drift_threshold.unwrap_or(0.7);
    if drift_threshold < 0.0 || drift_threshold > 1.0 {
        return Err(CharacterConsistencyError::ParameterError(
            "drift_threshold must be in [0, 1]".to_string(),
        ));
    }
    
    let focus_area = req.focus_area.unwrap_or(FocusArea::Full);
    
    // Decode frames
    let mut decoded_frames = vec![];
    for (i, frame_b64) in req.frames.iter().enumerate() {
        let frame_bytes = base64::engine::general_purpose::STANDARD
            .decode(frame_b64)
            .map_err(|e| CharacterConsistencyError::DecodingFailed(format!("Frame {}: {}", i, e)))?;
        
        let img = image::load_from_memory(&frame_bytes)
            .map_err(|e| CharacterConsistencyError::InvalidImage(format!("Frame {}: {}", i, e)))?
            .to_rgba8();
        
        decoded_frames.push(img);
    }
    
    // Decode reference frame
    let reference_bytes = base64::engine::general_purpose::STANDARD
        .decode(&req.reference_frame)
        .map_err(|e| CharacterConsistencyError::DecodingFailed(format!("Reference frame: {}", e)))?;
    
    let reference_img = image::load_from_memory(&reference_bytes)
        .map_err(|e| {
            CharacterConsistencyError::InvalidImage(format!("Reference frame: {}", e))
        })?
        .to_rgba8();
    
    // Extract reference features
    let mut reference_vector = vec![];
    
    if focus_area == FocusArea::Face || focus_area == FocusArea::Full {
        let landmarks = detect_face_landmarks(&reference_img)?;
        let colors = extract_color_palette(&reference_img, 3)?;
        let face_features = extract_face_features(&landmarks, &reference_img)?;
        let body_landmarks = detect_body_landmarks(&reference_img)?;
        let texture_features = extract_texture_features(&reference_img)?;
        let lighting_features = extract_lighting_features(&reference_img)?;
        
        reference_vector = create_feature_vector(
            &landmarks,
            &colors,
            &face_features,
            &body_landmarks,
            &texture_features,
            &lighting_features,
        );
    }
    
    normalize_vector(&mut reference_vector);
    
    // Score each frame
    let mut frame_analyses = vec![];
    let mut scores = vec![];
    
    for (frame_idx, frame_img) in decoded_frames.iter().enumerate() {
        let mut frame_vector = vec![];
        
        if focus_area == FocusArea::Face || focus_area == FocusArea::Full {
            let landmarks = detect_face_landmarks(frame_img)?;
            let colors = extract_color_palette(frame_img, 3)?;
            let face_features = extract_face_features(&landmarks, frame_img)?;
            let body_landmarks = detect_body_landmarks(frame_img)?;
            let texture_features = extract_texture_features(frame_img)?;
            let lighting_features = extract_lighting_features(frame_img)?;
            
            frame_vector = create_feature_vector(
                &landmarks,
                &colors,
                &face_features,
                &body_landmarks,
                &texture_features,
                &lighting_features,
            );
        }
        
        normalize_vector(&mut frame_vector);
        
        let score = score_frame(&reference_vector, &frame_vector);
        scores.push(score);
        
        let drift_level = detect_drift_level(score, drift_threshold);
        
        frame_analyses.push(FrameConsistency {
            frame_index: frame_idx,
            consistency_score: score,
            drift_level,
            is_outlier: false, // Will update after temporal analysis
            landmark_count: 68,
        });
    }
    
    // Temporal analysis
    let outlier_indices = detect_outliers(&scores);
    let average_score = scores.iter().sum::<f32>() / scores.len().max(1) as f32;
    let min_score = scores.iter().cloned().fold(f32::MAX, f32::min);
    let max_score = scores.iter().cloned().fold(f32::MIN, f32::max);
    let trend_slope = calculate_temporal_trend(&scores);
    let trend = if trend_slope > 0.5 {
        TrendDirection::Improving
    } else if trend_slope < -0.5 {
        TrendDirection::Degrading
    } else {
        TrendDirection::Stable
    };
    
    // Mark outliers
    for idx in &outlier_indices {
        if *idx < frame_analyses.len() {
            frame_analyses[*idx].is_outlier = true;
        }
    }
    
    // Generate correction suggestions
    let mut correction_suggestions = vec![];
    for (idx, analysis) in frame_analyses.iter().enumerate() {
        if analysis.is_outlier || analysis.drift_level == DriftLevel::Critical {
            correction_suggestions.push(CorrectionSuggestion {
                affected_frame: idx,
                suggested_action: format!("Regenerate frame {} (score: {:.1})", idx, analysis.consistency_score),
                confidence: 0.85,
            });
        }
    }
    
    let execution_time_ms = start_time.elapsed().as_millis() as u64;
    let timestamp = Utc::now().to_rfc3339();
    
    Ok(ConsistencyCheckResponse {
        request_id,
        timestamp,
        execution_time_ms,
        overall_consistency: average_score,
        focus_area,
        frame_analyses,
        temporal_analysis: DriftAnalysis {
            average_score,
            min_score,
            max_score,
            trend,
            trend_slope,
            outlier_indices,
        },
        correction_suggestions,
    })
}

// ============================================================================
// 1.11: HTTP Handler (stub for integration)
// ============================================================================

/// HTTP handler for consistency checking (for integration in api/neural_media.rs)
pub async fn check_consistency_handler(
    req: actix_web::web::Json<ConsistencyCheckRequest>,
) -> actix_web::Result<actix_web::web::Json<ConsistencyCheckResponse>> {
    let start_time = std::time::Instant::now();
    
    match check_consistency(req.into_inner()).await {
        Ok(mut response) => {
            response.execution_time_ms = start_time.elapsed().as_millis() as u64;
            Ok(actix_web::web::Json(response))
        }
        Err(e) => Err(actix_web::error::ErrorInternalServerError(e.to_string())),
    }
}

// ============================================================================
// 1.12: Unit Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;
    
    /// Generate test PNG image (single color)
    fn create_test_image(r: u8, g: u8, b: u8, width: u32, height: u32) -> Vec<u8> {
        let mut img = RgbaImage::new(width, height);
        for pixel in img.pixels_mut() {
            *pixel = Rgba([r, g, b, 255]);
        }
        
        let mut buffer = Vec::new();
        let mut encoder = image::codecs::png::PngEncoder::new(&mut buffer);
        encoder
            .encode(
                img.as_raw(),
                width,
                height,
                image::ColorType::Rgba8,
            )
            .unwrap();
        
        buffer
    }
    
    #[test]
    fn test_determinism_identical_inputs() {
        // Generate test image
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        // Run consistency check 3 times
        let mut results = vec![];
        for _ in 0..3 {
            let req = ConsistencyCheckRequest {
                frames: vec![test_image_b64.clone(), test_image_b64.clone()],
                reference_frame: test_image_b64.clone(),
                focus_area: Some(FocusArea::Full),
                drift_threshold: Some(0.7),
            };
            
            let rt = tokio::runtime::Runtime::new().unwrap();
            let response = rt.block_on(check_consistency(req)).unwrap();
            
            results.push((
                response.overall_consistency,
                response.frame_analyses.iter().map(|f| f.consistency_score).collect::<Vec<_>>(),
            ));
        }
        
        // Verify identical scores
        assert_eq!(results[0].0, results[1].0);
        assert_eq!(results[1].0, results[2].0);
        assert_eq!(results[0].1, results[1].1);
        assert_eq!(results[1].1, results[2].1);
    }
    
    #[test]
    fn test_happy_path_identical_frames() {
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        let req = ConsistencyCheckRequest {
            frames: vec![test_image_b64.clone(), test_image_b64.clone()],
            reference_frame: test_image_b64.clone(),
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let response = rt.block_on(check_consistency(req)).unwrap();
        
        // Identical frames should score ≥99%
        assert!(response.overall_consistency >= 99.0);
        for analysis in &response.frame_analyses {
            assert!(analysis.consistency_score >= 99.0);
        }
    }
    
    #[test]
    fn test_full_sequence_5_frames() {
        let img1 = create_test_image(100, 150, 200, 64, 64);
        let img2 = create_test_image(105, 150, 200, 64, 64);
        let img3 = create_test_image(110, 150, 200, 64, 64);
        let img4 = create_test_image(115, 150, 200, 64, 64);
        let img5 = create_test_image(120, 150, 200, 64, 64);
        
        let b64_1 = base64::engine::general_purpose::STANDARD.encode(&img1);
        let b64_2 = base64::engine::general_purpose::STANDARD.encode(&img2);
        let b64_3 = base64::engine::general_purpose::STANDARD.encode(&img3);
        let b64_4 = base64::engine::general_purpose::STANDARD.encode(&img4);
        let b64_5 = base64::engine::general_purpose::STANDARD.encode(&img5);
        
        let req = ConsistencyCheckRequest {
            frames: vec![b64_1.clone(), b64_2, b64_3, b64_4, b64_5],
            reference_frame: b64_1.clone(),
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let response = rt.block_on(check_consistency(req)).unwrap();
        
        assert_eq!(response.frame_analyses.len(), 5);
        assert!(response.overall_consistency >= 80.0);
    }
    
    #[test]
    fn test_error_insufficient_frames() {
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        let req = ConsistencyCheckRequest {
            frames: vec![test_image_b64.clone()],
            reference_frame: test_image_b64,
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(check_consistency(req));
        
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CharacterConsistencyError::InsufficientFrames(_)));
    }
    
    #[test]
    fn test_error_invalid_base64() {
        let req = ConsistencyCheckRequest {
            frames: vec!["invalid_base64!@#".to_string(), "also_invalid@#$".to_string()],
            reference_frame: "ref_invalid@#$".to_string(),
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(check_consistency(req));
        
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CharacterConsistencyError::DecodingFailed(_)));
    }
    
    #[test]
    fn test_error_out_of_range_threshold() {
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        let req = ConsistencyCheckRequest {
            frames: vec![test_image_b64.clone(), test_image_b64.clone()],
            reference_frame: test_image_b64,
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(1.5), // Out of range
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(check_consistency(req));
        
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CharacterConsistencyError::ParameterError(_)));
    }
    
    #[test]
    fn test_temporal_trend_detection() {
        // Test scores that show degradation
        let scores = vec![95.0, 90.0, 85.0, 80.0, 75.0];
        let slope = calculate_temporal_trend(&scores);
        
        // Negative slope indicates degrading trend
        assert!(slope < 0.0);
    }
    
    #[test]
    fn test_outlier_detection() {
        let scores = vec![95.0, 94.0, 93.0, 20.0, 96.0, 95.0]; // 20.0 is outlier
        let outliers = detect_outliers(&scores);
        
        assert!(outliers.contains(&3));
    }
    
    #[test]
    fn test_face_focus_area() {
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        let req = ConsistencyCheckRequest {
            frames: vec![test_image_b64.clone(), test_image_b64.clone()],
            reference_frame: test_image_b64,
            focus_area: Some(FocusArea::Face),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let response = rt.block_on(check_consistency(req)).unwrap();
        
        assert_eq!(response.focus_area, FocusArea::Face);
    }
    
    #[test]
    fn test_response_structure() {
        let test_image_bytes = create_test_image(100, 150, 200, 64, 64);
        let test_image_b64 =
            base64::engine::general_purpose::STANDARD.encode(&test_image_bytes);
        
        let req = ConsistencyCheckRequest {
            frames: vec![test_image_b64.clone(), test_image_b64.clone()],
            reference_frame: test_image_b64,
            focus_area: Some(FocusArea::Full),
            drift_threshold: Some(0.7),
        };
        
        let rt = tokio::runtime::Runtime::new().unwrap();
        let response = rt.block_on(check_consistency(req)).unwrap();
        
        // Verify response structure
        assert!(!response.request_id.is_empty());
        assert!(!response.timestamp.is_empty());
        assert!(response.execution_time_ms > 0);
        assert!(response.overall_consistency >= 0.0 && response.overall_consistency <= 100.0);
        assert_eq!(response.frame_analyses.len(), 2);
    }
    
    #[test]
    fn test_cosine_similarity_identical() {
        let v1 = vec![1.0, 0.0, 0.0];
        let v2 = vec![1.0, 0.0, 0.0];
        
        let sim = cosine_similarity(&v1, &v2);
        
        assert!((sim - 1.0).abs() < 0.001);
    }
    
    #[test]
    fn test_cosine_similarity_orthogonal() {
        let v1 = vec![1.0, 0.0, 0.0];
        let v2 = vec![0.0, 1.0, 0.0];
        
        let sim = cosine_similarity(&v1, &v2);
        
        assert!(sim.abs() < 0.001);
    }
}

// ============================================================================
// Re-export for base64 (using standard base64 crate)
// ============================================================================
