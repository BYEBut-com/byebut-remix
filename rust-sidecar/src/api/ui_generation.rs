//! API endpoints for UI Generation (AUG-MF)
//!
//! Endpoints:
//! - POST /api/v1/ui/generate-component - Generate UI component from media assets

use crate::modules::ui_generation::{AdaptiveComponentGenerator, ComponentRequest};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct GenerateComponentRequest {
    pub component_type: String,
    pub media_assets: MediaAssetsRequest,
    pub framework: String,
    pub styling: String,
    #[serde(default)]
    pub component_name: Option<String>,
    #[serde(default)]
    pub custom_props: Option<serde_json::Value>,
    #[serde(default)]
    pub enable_lazy_loading: bool,
    #[serde(default)]
    pub enable_responsive: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MediaAssetsRequest {
    #[serde(default)]
    pub logo: Option<AssetRequest>,
    #[serde(default)]
    pub hero: Option<AssetRequest>,
    #[serde(default)]
    pub video: Option<AssetRequest>,
    #[serde(default)]
    pub audio: Option<AssetRequest>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetRequest {
    pub filename: String,
    pub base64_data: String,
    pub format: String,
    #[serde(default)]
    pub width: Option<u32>,
    #[serde(default)]
    pub height: Option<u32>,
    #[serde(default)]
    pub duration_seconds: Option<f32>,
}

#[derive(Debug, Serialize)]
pub struct GenerateComponentResponse {
    pub success: bool,
    pub component_code: String,
    pub hook_code: Option<String>,
    pub styles_code: Option<String>,
    pub import_statements: Vec<String>,
    pub component_name: String,
    pub asset_files: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub success: bool,
    pub error: String,
}

/// POST /api/v1/ui/generate-component
///
/// Generate a UI component from media assets
pub async fn generate_component(req: web::Json<GenerateComponentRequest>) -> impl Responder {
    // Convert request to internal types
    let component_type = match req.component_type.to_lowercase().as_str() {
        "herocard" | "hero_card" => crate::modules::ui_generation::ComponentType::HeroCard,
        "logo" => crate::modules::ui_generation::ComponentType::Logo,
        "backgroundvideo" | "background_video" => {
            crate::modules::ui_generation::ComponentType::BackgroundVideo
        }
        "audioplayer" | "audio_player" => crate::modules::ui_generation::ComponentType::AudioPlayer,
        "brandbanner" | "brand_banner" => crate::modules::ui_generation::ComponentType::BrandBanner,
        _ => {
            return HttpResponse::BadRequest().json(ErrorResponse {
                success: false,
                error: format!("Invalid component type: {}", req.component_type),
            });
        }
    };

    let framework = match req.framework.to_lowercase().as_str() {
        "react" => crate::modules::ui_generation::Framework::React,
        "nextjs" | "next_js" => crate::modules::ui_generation::Framework::NextJs,
        "vue" => crate::modules::ui_generation::Framework::Vue,
        _ => {
            return HttpResponse::BadRequest().json(ErrorResponse {
                success: false,
                error: format!("Unsupported framework: {}", req.framework),
            });
        }
    };

    let styling = match req.styling.to_lowercase().as_str() {
        "tailwind" => crate::modules::ui_generation::StylingPreference::Tailwind,
        "cssmodules" | "css_modules" => {
            crate::modules::ui_generation::StylingPreference::CssModules
        }
        "styledcomponents" | "styled_components" => {
            crate::modules::ui_generation::StylingPreference::StyledComponents
        }
        "inlinecss" | "inline_css" => crate::modules::ui_generation::StylingPreference::InlineCss,
        _ => {
            return HttpResponse::BadRequest().json(ErrorResponse {
                success: false,
                error: format!("Unsupported styling: {}", req.styling),
            });
        }
    };

    let media_assets = crate::modules::ui_generation::MediaAssetBundle {
        logo: req.media_assets.logo.as_ref().map(|asset| {
            let mut media_asset = crate::modules::ui_generation::MediaAsset::new(
                asset.filename.clone(),
                asset.base64_data.clone(),
                asset.format.clone(),
            );
            if let (Some(w), Some(h)) = (asset.width, asset.height) {
                media_asset = media_asset.with_dimensions(w, h);
            }
            if let Some(d) = asset.duration_seconds {
                media_asset = media_asset.with_duration(d);
            }
            media_asset
        }),
        hero: req.media_assets.hero.as_ref().map(|asset| {
            let mut media_asset = crate::modules::ui_generation::MediaAsset::new(
                asset.filename.clone(),
                asset.base64_data.clone(),
                asset.format.clone(),
            );
            if let (Some(w), Some(h)) = (asset.width, asset.height) {
                media_asset = media_asset.with_dimensions(w, h);
            }
            if let Some(d) = asset.duration_seconds {
                media_asset = media_asset.with_duration(d);
            }
            media_asset
        }),
        video: req.media_assets.video.as_ref().map(|asset| {
            let mut media_asset = crate::modules::ui_generation::MediaAsset::new(
                asset.filename.clone(),
                asset.base64_data.clone(),
                asset.format.clone(),
            );
            if let (Some(w), Some(h)) = (asset.width, asset.height) {
                media_asset = media_asset.with_dimensions(w, h);
            }
            if let Some(d) = asset.duration_seconds {
                media_asset = media_asset.with_duration(d);
            }
            media_asset
        }),
        audio: req.media_assets.audio.as_ref().map(|asset| {
            let mut media_asset = crate::modules::ui_generation::MediaAsset::new(
                asset.filename.clone(),
                asset.base64_data.clone(),
                asset.format.clone(),
            );
            if let (Some(w), Some(h)) = (asset.width, asset.height) {
                media_asset = media_asset.with_dimensions(w, h);
            }
            if let Some(d) = asset.duration_seconds {
                media_asset = media_asset.with_duration(d);
            }
            media_asset
        }),
    };

    let custom_props = req.custom_props.as_ref().and_then(|v| {
        serde_json::from_value::<std::collections::HashMap<String, String>>(v.clone()).ok()
    });

    let component_request = ComponentRequest {
        component_type,
        media_assets,
        framework,
        styling,
        component_name: req.component_name.clone(),
        custom_props,
        enable_lazy_loading: req.enable_lazy_loading,
        enable_responsive: req.enable_responsive,
    };

    let generator = AdaptiveComponentGenerator::new()
        .with_lazy_loading(req.enable_lazy_loading)
        .with_responsive(req.enable_responsive);

    match generator.generate_component(&component_request) {
        Ok(result) => HttpResponse::Ok().json(GenerateComponentResponse {
            success: true,
            component_code: result.component_code,
            hook_code: result.hook_code,
            styles_code: result.styles_code,
            import_statements: result.import_statements,
            component_name: result.component_name,
            asset_files: result.asset_files,
            error: None,
        }),
        Err(e) => HttpResponse::BadRequest().json(ErrorResponse {
            success: false,
            error: e.to_string(),
        }),
    }
}

/// Configure UI generation routes
pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::resource("/api/v1/ui/generate-component").route(web::post().to(generate_component)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_convert_component_type() {
        // Test component type conversion
        let types = vec![
            (
                "herocard",
                crate::modules::ui_generation::ComponentType::HeroCard,
            ),
            ("logo", crate::modules::ui_generation::ComponentType::Logo),
            (
                "backgroundvideo",
                crate::modules::ui_generation::ComponentType::BackgroundVideo,
            ),
            (
                "audioplayer",
                crate::modules::ui_generation::ComponentType::AudioPlayer,
            ),
            (
                "brandbanner",
                crate::modules::ui_generation::ComponentType::BrandBanner,
            ),
        ];

        for (input, expected) in types {
            let result = match input.to_lowercase().as_str() {
                "herocard" | "hero_card" => crate::modules::ui_generation::ComponentType::HeroCard,
                "logo" => crate::modules::ui_generation::ComponentType::Logo,
                "backgroundvideo" | "background_video" => {
                    crate::modules::ui_generation::ComponentType::BackgroundVideo
                }
                "audioplayer" | "audio_player" => {
                    crate::modules::ui_generation::ComponentType::AudioPlayer
                }
                "brandbanner" | "brand_banner" => {
                    crate::modules::ui_generation::ComponentType::BrandBanner
                }
                _ => panic!("Invalid type"),
            };
            assert_eq!(result, expected);
        }
    }
}
