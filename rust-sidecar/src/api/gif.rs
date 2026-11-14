//! GIF Generator API endpoints
//!
//! Provides GIF generation from video or frames

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

use crate::modules::media_generation::gif_generator::{
    generate_gif_from_frames, generate_gif_from_video, CaptionPosition, GifEffect,
    GifGenerationRequest, GifGenerationResult, GifQuality,
};

/// Request body for GIF generation from video
#[derive(Deserialize)]
pub struct GifFromVideoRequest {
    pub video_base64: String,
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
    pub quality: String, // "low", "medium", "high"
    pub include_captions: bool,
    pub caption_text: Option<String>,
    pub caption_position: Option<String>, // "top", "bottom", "center"
    pub effects: Option<Vec<String>>,     // ["grayscale", "sepia", "blur", "pixelate", "invert"]
}

/// Request body for GIF generation from frames
#[derive(Deserialize)]
pub struct GifFromFramesRequest {
    pub frames: Vec<String>, // Base64 encoded frames
    pub duration_seconds: u32,
    pub fps: u32,
    pub width: u32,
    pub height: u32,
    pub quality: String,
    pub include_captions: bool,
    pub caption_text: Option<String>,
    pub caption_position: Option<String>,
    pub effects: Option<Vec<String>>,
}

/// Response from GIF generation
#[derive(Serialize)]
pub struct GifGenerationResponse {
    pub success: bool,
    pub result: Option<GifGenerationResult>,
    pub error: Option<String>,
}

/// Helper to parse quality string
fn parse_quality(quality: &str) -> GifQuality {
    match quality.to_lowercase().as_str() {
        "low" => GifQuality::Low,
        "high" => GifQuality::High,
        _ => GifQuality::Medium,
    }
}

/// Helper to parse caption position
fn parse_caption_position(position: Option<&str>) -> CaptionPosition {
    match position {
        Some("top") => CaptionPosition::Top,
        Some("center") => CaptionPosition::Center,
        _ => CaptionPosition::Bottom,
    }
}

/// Helper to parse effects
fn parse_effects(effects: Option<Vec<String>>) -> Vec<GifEffect> {
    effects
        .unwrap_or_default()
        .into_iter()
        .filter_map(|effect| match effect.to_lowercase().as_str() {
            "grayscale" => Some(GifEffect::Grayscale),
            "sepia" => Some(GifEffect::Sepia),
            "blur" => Some(GifEffect::Blur),
            "pixelate" => Some(GifEffect::Pixelate),
            "invert" => Some(GifEffect::Invert),
            _ => None,
        })
        .collect()
}

/// POST /api/v1/gif/generate-from-video - Generate GIF from video
pub async fn generate_from_video_endpoint(
    req_body: web::Json<GifFromVideoRequest>,
) -> impl Responder {
    let request = GifGenerationRequest {
        video_base64: Some(req_body.video_base64.clone()),
        frames: None,
        duration_seconds: req_body.duration_seconds,
        fps: req_body.fps,
        width: req_body.width,
        height: req_body.height,
        quality: parse_quality(&req_body.quality),
        include_captions: req_body.include_captions,
        caption_text: req_body.caption_text.clone(),
        caption_position: parse_caption_position(req_body.caption_position.as_deref()),
        effects: parse_effects(req_body.effects.clone()),
    };

    match generate_gif_from_video(request).await {
        Ok(result) => HttpResponse::Ok().json(GifGenerationResponse {
            success: true,
            result: Some(result),
            error: None,
        }),
        Err(e) => HttpResponse::BadRequest().json(GifGenerationResponse {
            success: false,
            result: None,
            error: Some(e.to_string()),
        }),
    }
}

/// POST /api/v1/gif/generate-from-frames - Generate GIF from frames
pub async fn generate_from_frames_endpoint(
    req_body: web::Json<GifFromFramesRequest>,
) -> impl Responder {
    let request = GifGenerationRequest {
        video_base64: None,
        frames: Some(req_body.frames.clone()),
        duration_seconds: req_body.duration_seconds,
        fps: req_body.fps,
        width: req_body.width,
        height: req_body.height,
        quality: parse_quality(&req_body.quality),
        include_captions: req_body.include_captions,
        caption_text: req_body.caption_text.clone(),
        caption_position: parse_caption_position(req_body.caption_position.as_deref()),
        effects: parse_effects(req_body.effects.clone()),
    };

    match generate_gif_from_frames(request).await {
        Ok(result) => HttpResponse::Ok().json(GifGenerationResponse {
            success: true,
            result: Some(result),
            error: None,
        }),
        Err(e) => HttpResponse::BadRequest().json(GifGenerationResponse {
            success: false,
            result: None,
            error: Some(e.to_string()),
        }),
    }
}

/// Configure GIF routes
pub fn configure_gif_routes(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/generate-from-video",
        web::post().to(generate_from_video_endpoint),
    )
    .route(
        "/generate-from-frames",
        web::post().to(generate_from_frames_endpoint),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_quality() {
        assert!(matches!(parse_quality("low"), GifQuality::Low));
        assert!(matches!(parse_quality("high"), GifQuality::High));
        assert!(matches!(parse_quality("medium"), GifQuality::Medium));
        assert!(matches!(parse_quality("invalid"), GifQuality::Medium));
    }

    #[test]
    fn test_parse_caption_position() {
        assert!(matches!(
            parse_caption_position(Some("top")),
            CaptionPosition::Top
        ));
        assert!(matches!(
            parse_caption_position(Some("center")),
            CaptionPosition::Center
        ));
        assert!(matches!(
            parse_caption_position(Some("bottom")),
            CaptionPosition::Bottom
        ));
        assert!(matches!(
            parse_caption_position(None),
            CaptionPosition::Bottom
        ));
    }

    #[test]
    fn test_parse_effects() {
        let effects = parse_effects(Some(vec!["grayscale".to_string(), "blur".to_string()]));
        assert_eq!(effects.len(), 2);
        assert!(matches!(effects[0], GifEffect::Grayscale));
        assert!(matches!(effects[1], GifEffect::Blur));

        let effects = parse_effects(Some(vec!["invalid".to_string()]));
        assert_eq!(effects.len(), 0);
    }
}
