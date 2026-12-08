//! Adaptive UI Component Library (AUG-MF)
//!
//! Módulo para generación de componentes UI-aware de media.
//! Genera componentes React/Next.js que aceptan media generado con:
//! - Lazy loading con React.lazy() y Suspense
//! - Placeholder mientras carga (generado programáticamente)
//! - Fallback si asset falla (placeholder estilizado)
//! - Responsive sizing automático (detecta resolución de asset)
//!
//! Componentes soportados:
//! - HeroCard (acepta hero image generada)
//! - Logo (acepta logo generado)
//! - BackgroundVideo (acepta video generado)
//! - AudioPlayer (acepta audio generado)
//! - BrandBanner (combinación de logo + hero)

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

// ============================================================================
// ERROR TYPES
// ============================================================================

#[derive(Error, Debug)]
pub enum ComponentGenerationError {
    #[error("Invalid component type: {0}")]
    InvalidComponentType(String),

    #[error("Unsupported framework: {0}")]
    UnsupportedFramework(String),

    #[error("Unsupported styling: {0}")]
    UnsupportedStyling(String),

    #[error("Missing required asset: {0}")]
    MissingRequiredAsset(String),

    #[error("Code generation failed: {0}")]
    CodeGenerationFailed(String),

    #[error("Asset encoding error: {0}")]
    AssetEncodingError(String),
}

// ============================================================================
// ENUMS
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum ComponentType {
    HeroCard,
    Logo,
    BackgroundVideo,
    AudioPlayer,
    BrandBanner,
}

impl ComponentType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ComponentType::HeroCard => "HeroCard",
            ComponentType::Logo => "Logo",
            ComponentType::BackgroundVideo => "BackgroundVideo",
            ComponentType::AudioPlayer => "AudioPlayer",
            ComponentType::BrandBanner => "BrandBanner",
        }
    }

    pub fn required_assets(&self) -> Vec<&'static str> {
        match self {
            ComponentType::HeroCard => vec!["hero"],
            ComponentType::Logo => vec!["logo"],
            ComponentType::BackgroundVideo => vec!["video"],
            ComponentType::AudioPlayer => vec!["audio"],
            ComponentType::BrandBanner => vec!["logo", "hero"],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Framework {
    React,
    NextJs,
    Vue,
}

impl Framework {
    pub fn as_str(&self) -> &'static str {
        match self {
            Framework::React => "react",
            Framework::NextJs => "nextjs",
            Framework::Vue => "vue",
        }
    }

    pub fn import_react(&self) -> &'static str {
        match self {
            Framework::React => "react",
            Framework::NextJs => "react",
            Framework::Vue => "vue",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum StylingPreference {
    Tailwind,
    CssModules,
    StyledComponents,
    InlineCss,
}

impl StylingPreference {
    pub fn as_str(&self) -> &'static str {
        match self {
            StylingPreference::Tailwind => "tailwind",
            StylingPreference::CssModules => "css-modules",
            StylingPreference::StyledComponents => "styled-components",
            StylingPreference::InlineCss => "inline-css",
        }
    }
}

// ============================================================================
// DATA STRUCTURES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComponentRequest {
    pub component_type: ComponentType,
    pub media_assets: MediaAssetBundle,
    pub framework: Framework,
    pub styling: StylingPreference,
    #[serde(default)]
    pub component_name: Option<String>,
    #[serde(default)]
    pub custom_props: Option<HashMap<String, String>>,
    #[serde(default)]
    pub enable_lazy_loading: bool,
    #[serde(default)]
    pub enable_responsive: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MediaAssetBundle {
    pub logo: Option<MediaAsset>,
    pub hero: Option<MediaAsset>,
    pub video: Option<MediaAsset>,
    pub audio: Option<MediaAsset>,
}

impl MediaAssetBundle {
    pub fn has_asset(&self, asset_type: &str) -> bool {
        match asset_type {
            "logo" => self.logo.is_some(),
            "hero" => self.hero.is_some(),
            "video" => self.video.is_some(),
            "audio" => self.audio.is_some(),
            _ => false,
        }
    }

    pub fn get_asset(&self, asset_type: &str) -> Option<&MediaAsset> {
        match asset_type {
            "logo" => self.logo.as_ref(),
            "hero" => self.hero.as_ref(),
            "video" => self.video.as_ref(),
            "audio" => self.audio.as_ref(),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaAsset {
    pub filename: String,
    pub base64_data: String,
    pub format: String,
    #[serde(default)]
    pub width: Option<u32>,
    #[serde(default)]
    pub height: Option<u32>,
    #[serde(default)]
    pub duration_seconds: Option<f32>, // For video/audio
}

impl MediaAsset {
    pub fn new(filename: String, base64_data: String, format: String) -> Self {
        Self {
            filename,
            base64_data,
            format,
            width: None,
            height: None,
            duration_seconds: None,
        }
    }

    pub fn with_dimensions(mut self, width: u32, height: u32) -> Self {
        self.width = Some(width);
        self.height = Some(height);
        self
    }

    pub fn with_duration(mut self, duration: f32) -> Self {
        self.duration_seconds = Some(duration);
        self
    }

    pub fn get_mime_type(&self) -> String {
        match self.format.to_lowercase().as_str() {
            "png" => "image/png".to_string(),
            "jpg" | "jpeg" => "image/jpeg".to_string(),
            "webp" => "image/webp".to_string(),
            "svg" => "image/svg+xml".to_string(),
            "mp4" => "video/mp4".to_string(),
            "webm" => "video/webm".to_string(),
            "mp3" => "audio/mpeg".to_string(),
            "wav" => "audio/wav".to_string(),
            "ogg" => "audio/ogg".to_string(),
            _ => format!("application/{}", self.format),
        }
    }

    pub fn get_data_url(&self) -> String {
        format!("data:{};base64,{}", self.get_mime_type(), self.base64_data)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComponentResult {
    pub component_code: String,
    pub hook_code: Option<String>,
    pub styles_code: Option<String>,
    pub import_statements: Vec<String>,
    pub component_name: String,
    pub asset_files: Vec<String>, // Files to save externally
}

// ============================================================================
// COMPONENT GENERATOR
// ============================================================================

pub struct AdaptiveComponentGenerator {
    enable_lazy_loading: bool,
    enable_responsive: bool,
}

impl AdaptiveComponentGenerator {
    pub fn new() -> Self {
        Self {
            enable_lazy_loading: true,
            enable_responsive: true,
        }
    }

    pub fn with_lazy_loading(mut self, enabled: bool) -> Self {
        self.enable_lazy_loading = enabled;
        self
    }

    pub fn with_responsive(mut self, enabled: bool) -> Self {
        self.enable_responsive = enabled;
        self
    }

    /// Generate a UI component from a request
    pub fn generate_component(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        // Validate required assets
        self.validate_assets(request)?;

        // Generate component based on type
        let result = match request.component_type {
            ComponentType::HeroCard => self.generate_hero_card(request),
            ComponentType::Logo => self.generate_logo(request),
            ComponentType::BackgroundVideo => self.generate_background_video(request),
            ComponentType::AudioPlayer => self.generate_audio_player(request),
            ComponentType::BrandBanner => self.generate_brand_banner(request),
        };

        result
    }

    fn validate_assets(&self, request: &ComponentRequest) -> Result<(), ComponentGenerationError> {
        let required = request.component_type.required_assets();
        for asset_type in required {
            if !request.media_assets.has_asset(asset_type) {
                return Err(ComponentGenerationError::MissingRequiredAsset(
                    asset_type.to_string(),
                ));
            }
        }
        Ok(())
    }

    // ------------------------------------------------------------------------
    // HERO CARD GENERATOR
    // ------------------------------------------------------------------------

    fn generate_hero_card(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        let hero_asset = request
            .media_assets
            .get_asset("hero")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("hero".to_string()))?;

        let component_name = request
            .component_name
            .clone()
            .unwrap_or_else(|| "HeroCard".to_string());

        let mut imports = vec![];
        let mut hook_code = None;
        let mut styles_code = None;

        // Framework-specific imports
        match request.framework {
            Framework::React | Framework::NextJs => {
                imports.push("import { lazy, Suspense, useState } from 'react';".to_string());
                if self.enable_lazy_loading {
                    imports.push(format!(
                        "const HeroImage = lazy(() => import('./{}'));",
                        hero_asset.filename
                    ));
                }
            }
            Framework::Vue => {
                imports.push("import { defineComponent, ref } from 'vue';".to_string());
            }
        }

        // Generate component code
        let component_code = match request.framework {
            Framework::React | Framework::NextJs => {
                self.generate_hero_card_react(request, hero_asset, &component_name)
            }
            Framework::Vue => self.generate_hero_card_vue(request, hero_asset, &component_name),
        };

        // Generate styles
        styles_code = Some(self.generate_hero_card_styles(request, &component_name));

        // Generate custom hook if needed
        if self.enable_responsive {
            hook_code = Some(self.generate_use_responsive_asset_hook());
            imports.push(
                "import { useResponsiveAsset } from './hooks/useResponsiveAsset';".to_string(),
            );
        }

        Ok(ComponentResult {
            component_code,
            hook_code,
            styles_code,
            import_statements: imports,
            component_name,
            asset_files: vec![hero_asset.filename.clone()],
        })
    }

    fn generate_hero_card_react(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("hero", request);

        let lazy_wrapper = if self.enable_lazy_loading {
            format!(
                r#"
      <Suspense fallback={{<HeroPlaceholder />}}>
        <img
          src={{HeroImage}}
          alt="Hero"
          className="hero-image"
          loading="lazy"
        />
      </Suspense>"#
            )
        } else {
            format!(
                r#"
      <img
        src="{}"
        alt="Hero"
        className="hero-image"
        onError={{(e) => {{
          e.target.src = '{}';
        }}}}
      />"#,
                data_url, placeholder
            )
        };

        let responsive_props = if self.enable_responsive {
            r#"const { src, sizes } = useResponsiveAsset({
    originalSrc: heroSrc,
    widths: [640, 1280, 1920],
    format: 'webp',
  });"#
        } else {
            ""
        };

        format!(
            r#"export function {component_name}({{ title, subtitle, heroSrc }}) {{
  {responsive_props}

  return (
    <div className="{component_name}">
      {lazy_wrapper}
      <h1 className="hero-title">{{title}}</h1>
      <p className="hero-subtitle">{{subtitle}}</p>
    </div>
  );
}}

function HeroPlaceholder() {{
  return (
    <div className="hero-placeholder">
      <div className="placeholder-animation"></div>
    </div>
  );
}}"#
        )
    }

    fn generate_hero_card_vue(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("hero", request);

        format!(
            r#"<template>
  <div class="{component_name}">
    <img
      :src="imageSrc"
      :alt="title"
      class="hero-image"
      @error="handleImageError"
      v-if="imageLoaded"
    />
    <div v-else class="hero-placeholder">
      <div class="placeholder-animation"></div>
    </div>
    <h1 class="hero-title">{{{{ title }}}}</h1>
    <p class="hero-subtitle">{{{{ subtitle }}}}</p>
  </div>
</template>

<script setup>
import {{ ref, onMounted }} from 'vue';

const props = defineProps({{
  title: String,
  subtitle: String,
  heroSrc: String,
}});

const imageSrc = ref(props.heroSrc);
const imageLoaded = ref(false);
const placeholderSrc = ref('{placeholder}');

const handleImageError = () => {{
  imageSrc.value = placeholderSrc.value;
}};

onMounted(() => {{
  const img = new Image();
  img.src = props.heroSrc;
  img.onload = () => {{
    imageLoaded.value = true;
  }};
  img.onerror = () => {{
    imageSrc.value = placeholderSrc.value;
    imageLoaded.value = true;
  }};
}});
</script>"#
        )
    }

    fn generate_hero_card_styles(
        &self,
        request: &ComponentRequest,
        component_name: &str,
    ) -> String {
        match request.styling {
            StylingPreference::Tailwind => {
                // Tailwind classes are inline, no separate styles needed
                String::new()
            }
            StylingPreference::CssModules => {
                format!(
                    r#".{component_name} {{
  position: relative;
  width: 100%;
  min-height: 400px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}}

.hero-image {{
  width: 100%;
  height: 100%;
  object-fit: cover;
  position: absolute;
  top: 0;
  left: 0;
}}

.hero-title {{
  position: relative;
  z-index: 1;
  font-size: 2.5rem;
  font-weight: bold;
  color: white;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
  text-align: center;
}}

.hero-subtitle {{
  position: relative;
  z-index: 1;
  font-size: 1.25rem;
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  text-align: center;
  margin-top: 0.5rem;
}}

.hero-placeholder {{
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
}}

.placeholder-animation {{
  width: 60px;
  height: 60px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}}

@keyframes spin {{
  to {{
    transform: rotate(360deg);
  }}
}}"#
                )
            }
            StylingPreference::StyledComponents => {
                format!(
                    r#"import styled from 'styled-components';

export const {component_name}Container = styled.div`
  position: relative;
  width: 100%;
  min-height: 400px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
`;

export const HeroImage = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  position: absolute;
  top: 0;
  left: 0;
`;

export const HeroTitle = styled.h1`
  position: relative;
  z-index: 1;
  font-size: 2.5rem;
  font-weight: bold;
  color: white;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
  text-align: center;
`;

export const HeroSubtitle = styled.p`
  position: relative;
  z-index: 1;
  font-size: 1.25rem;
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  text-align: center;
  margin-top: 0.5rem;
`;

export const HeroPlaceholder = styled.div`
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const PlaceholderAnimation = styled.div`
  width: 60px;
  height: 60px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;

  @keyframes spin {{
    to {{
      transform: rotate(360deg);
    }}
  }}
`;"#
                )
            }
            StylingPreference::InlineCss => {
                format!(
                    r#"const styles = {{
  {component_name}: {{
    position: 'relative',
    width: '100%',
    minHeight: '400px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  }},
  heroImage: {{
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    position: 'absolute',
    top: 0,
    left: 0,
  }},
  heroTitle: {{
    position: 'relative',
    zIndex: 1,
    fontSize: '2.5rem',
    fontWeight: 'bold',
    color: 'white',
    textShadow: '0 2px 4px rgba(0, 0, 0, 0.5)',
    textAlign: 'center',
  }},
  heroSubtitle: {{
    position: 'relative',
    zIndex: 1,
    fontSize: '1.25rem',
    color: 'rgba(255, 255, 255, 0.9)',
    textShadow: '0 1px 2px rgba(0, 0, 0, 0.5)',
    textAlign: 'center',
    marginTop: '0.5rem',
  }},
}};"#
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // LOGO GENERATOR
    // ------------------------------------------------------------------------

    fn generate_logo(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        let logo_asset = request
            .media_assets
            .get_asset("logo")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("logo".to_string()))?;

        let component_name = request
            .component_name
            .clone()
            .unwrap_or_else(|| "Logo".to_string());

        let mut imports = vec![];
        let hook_code = None;
        let mut styles_code = None;

        match request.framework {
            Framework::React | Framework::NextJs => {
                imports.push("import { lazy, Suspense } from 'react';".to_string());
                if self.enable_lazy_loading {
                    imports.push(format!(
                        "const LogoImage = lazy(() => import('./{}'));",
                        logo_asset.filename
                    ));
                }
            }
            Framework::Vue => {
                imports.push("import { defineComponent } from 'vue';".to_string());
            }
        }

        let component_code = match request.framework {
            Framework::React | Framework::NextJs => {
                self.generate_logo_react(request, logo_asset, &component_name)
            }
            Framework::Vue => self.generate_logo_vue(request, logo_asset, &component_name),
        };

        styles_code = Some(self.generate_logo_styles(request, &component_name));

        Ok(ComponentResult {
            component_code,
            hook_code,
            styles_code,
            import_statements: imports,
            component_name,
            asset_files: vec![logo_asset.filename.clone()],
        })
    }

    fn generate_logo_react(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("logo", request);

        let lazy_wrapper = if self.enable_lazy_loading {
            format!(
                r#"
      <Suspense fallback={{<LogoPlaceholder />}}>
        <img src={{LogoImage}} alt="Logo" className="logo-image" />
      </Suspense>"#
            )
        } else {
            format!(
                r#"
      <img
        src="{}"
        alt="Logo"
        className="logo-image"
        onError={{(e) => {{
          e.target.src = '{}';
        }}}}
      />"#,
                data_url, placeholder
            )
        };

        format!(
            r#"export function {component_name}({{ width, height, alt }}) {{
  return (
    <div className="{component_name}">
      {lazy_wrapper}
    </div>
  );
}}

function LogoPlaceholder() {{
  return (
    <div className="logo-placeholder">
      <span className="placeholder-text">LOGO</span>
    </div>
  );
}}"#
        )
    }

    fn generate_logo_vue(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("logo", request);

        format!(
            r#"<template>
  <div class="{component_name}">
    <img
      :src="logoSrc"
      :alt="alt"
      class="logo-image"
      @error="handleError"
      v-if="imageLoaded"
    />
    <div v-else class="logo-placeholder">
      <span class="placeholder-text">LOGO</span>
    </div>
  </div>
</template>

<script setup>
import {{ ref, onMounted }} from 'vue';

const props = defineProps({{
  width: {{ type: [String, Number], default: 'auto' }},
  height: {{ type: [String, Number], default: 'auto' }},
  alt: {{ type: String, default: 'Logo' }},
}});

const logoSrc = ref('{data_url}');
const imageLoaded = ref(false);
const placeholderSrc = ref('{placeholder}');

const handleError = () => {{
  logoSrc.value = placeholderSrc.value;
}};

onMounted(() => {{
  const img = new Image();
  img.src = logoSrc.value;
  img.onload = () => {{ imageLoaded.value = true; }};
  img.onerror = () => {{
    logoSrc.value = placeholderSrc.value;
    imageLoaded.value = true;
  }};
}});
</script>"#
        )
    }

    fn generate_logo_styles(&self, request: &ComponentRequest, component_name: &str) -> String {
        match request.styling {
            StylingPreference::Tailwind => String::new(),
            StylingPreference::CssModules => {
                format!(
                    r#".{component_name} {{
  display: inline-block;
}}

.logo-image {{
  max-width: 100%;
  height: auto;
  display: block;
}}

.logo-placeholder {{
  width: 120px;
  height: 40px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
}}

.placeholder-text {{
  color: white;
  font-weight: bold;
  font-size: 0.875rem;
  letter-spacing: 2px;
}}"#
                )
            }
            StylingPreference::StyledComponents => {
                format!(
                    r#"import styled from 'styled-components';

export const {component_name}Container = styled.div`
  display: inline-block;
`;

export const LogoImage = styled.img`
  max-width: 100%;
  height: auto;
  display: block;
`;

export const LogoPlaceholder = styled.div`
  width: 120px;
  height: 40px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
`;

export const PlaceholderText = styled.span`
  color: white;
  font-weight: bold;
  font-size: 0.875rem;
  letter-spacing: 2px;
`;"#
                )
            }
            StylingPreference::InlineCss => {
                format!(
                    r#"const styles = {{
  {component_name}: {{
    display: 'inline-block',
  }},
  logoImage: {{
    maxWidth: '100%',
    height: 'auto',
    display: 'block',
  }},
  logoPlaceholder: {{
    width: '120px',
    height: '40px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '8px',
  }},
  placeholderText: {{
    color: 'white',
    fontWeight: 'bold',
    fontSize: '0.875rem',
    letterSpacing: '2px',
  }},
}};"#
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // BACKGROUND VIDEO GENERATOR
    // ------------------------------------------------------------------------

    fn generate_background_video(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        let video_asset = request
            .media_assets
            .get_asset("video")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("video".to_string()))?;

        let component_name = request
            .component_name
            .clone()
            .unwrap_or_else(|| "BackgroundVideo".to_string());

        let mut imports = vec![];
        let mut styles_code = None;

        match request.framework {
            Framework::React | Framework::NextJs => {
                imports.push("import { useRef, useEffect, useState } from 'react';".to_string());
            }
            Framework::Vue => {
                imports.push("import { ref, onMounted, onUnmounted } from 'vue';".to_string());
            }
        }

        let component_code = match request.framework {
            Framework::React | Framework::NextJs => {
                self.generate_background_video_react(request, video_asset, &component_name)
            }
            Framework::Vue => {
                self.generate_background_video_vue(request, video_asset, &component_name)
            }
        };

        styles_code = Some(self.generate_background_video_styles(request, &component_name));

        Ok(ComponentResult {
            component_code,
            hook_code: None,
            styles_code,
            import_statements: imports,
            component_name,
            asset_files: vec![video_asset.filename.clone()],
        })
    }

    fn generate_background_video_react(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("video", request);

        format!(
            r#"export function {component_name}({{ children, muted = true, loop = true, autoplay = true }}) {{
  const videoRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {{
    const video = videoRef.current;
    if (video) {{
      video.load();
    }}
  }}, []);

  const handleLoad = () => {{
    setIsLoaded(true);
  }};

  const handleError = () => {{
    setHasError(true);
  }};

  return (
    <div className="{component_name}">
      {{!isLoaded && !hasError && (
        <div className="video-placeholder">
          <div className="placeholder-animation"></div>
        </div>
      )}}
      {{hasError && (
        <div className="video-fallback">
          <img src="{placeholder}" alt="Fallback" className="fallback-image" />
        </div>
      )}}
      <video
        ref={{videoRef}}
        src="{data_url}"
        muted={{muted}}
        loop={{loop}}
        autoPlay={{autoplay}}
        playsInline
        className="background-video"
        onLoadedData={{handleLoad}}
        onError={{handleError}}
        style={{{{ display: isLoaded ? 'block' : 'none' }}}}
      />
      <div className="video-overlay">
        {{children}}
      </div>
    </div>
  );
}}"#
        )
    }

    fn generate_background_video_vue(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let placeholder = self.generate_placeholder_code("video", request);

        format!(
            r#"<template>
  <div class="{component_name}">
    <div v-if="!isLoaded && !hasError" class="video-placeholder">
      <div class="placeholder-animation"></div>
    </div>
    <div v-if="hasError" class="video-fallback">
      <img :src="placeholderSrc" alt="Fallback" class="fallback-image" />
    </div>
    <video
      ref="videoRef"
      :src="videoSrc"
      :muted="muted"
      :loop="loop"
      :autoplay="autoplay"
      playsinline
      class="background-video"
      @loadeddata="handleLoad"
      @error="handleError"
      :style="{{ display: isLoaded ? 'block' : 'none' }}"
    ></video>
    <div class="video-overlay">
      <slot></slot>
    </div>
  </div>
</template>

<script setup>
import {{ ref, onMounted }} from 'vue';

const props = defineProps({{
  muted: {{ type: Boolean, default: true }},
  loop: {{ type: Boolean, default: true }},
  autoplay: {{ type: Boolean, default: true }},
}});

const videoRef = ref(null);
const videoSrc = ref('{data_url}');
const placeholderSrc = ref('{placeholder}');
const isLoaded = ref(false);
const hasError = ref(false);

const handleLoad = () => {{
  isLoaded.value = true;
}};

const handleError = () => {{
  hasError.value = true;
}};

onMounted(() => {{
  if (videoRef.value) {{
    videoRef.value.load();
  }}
}});
</script>"#
        )
    }

    fn generate_background_video_styles(
        &self,
        request: &ComponentRequest,
        component_name: &str,
    ) -> String {
        match request.styling {
            StylingPreference::Tailwind => String::new(),
            StylingPreference::CssModules => {
                format!(
                    r#".{component_name} {{
  position: relative;
  width: 100%;
  height: 100vh;
  overflow: hidden;
}}

.background-video {{
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
}}

.video-overlay {{
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}}

.video-placeholder,
.video-fallback {{
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 0;
}}

.fallback-image {{
  width: 100%;
  height: 100%;
  object-fit: cover;
}}

.placeholder-animation {{
  width: 60px;
  height: 60px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}}

@keyframes spin {{
  to {{
    transform: rotate(360deg);
  }}
}}"#
                )
            }
            StylingPreference::StyledComponents => {
                format!(
                    r#"import styled from 'styled-components';

export const {component_name}Container = styled.div`
  position: relative;
  width: 100%;
  height: 100vh;
  overflow: hidden;
`;

export const BackgroundVideo = styled.video`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
`;

export const VideoOverlay = styled.div`
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const VideoPlaceholder = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 0;
`; "#
                )
            }
            StylingPreference::InlineCss => {
                format!(
                    r#"const styles = {{
  {component_name}: {{
    position: 'relative',
    width: '100%',
    height: '100vh',
    overflow: 'hidden',
  }},
  backgroundVideo: {{
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    zIndex: 0,
  }},
  videoOverlay: {{
    position: 'relative',
    zIndex: 1,
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  }},
}};"#
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // AUDIO PLAYER GENERATOR
    // ------------------------------------------------------------------------

    fn generate_audio_player(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        let audio_asset = request
            .media_assets
            .get_asset("audio")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("audio".to_string()))?;

        let component_name = request
            .component_name
            .clone()
            .unwrap_or_else(|| "AudioPlayer".to_string());

        let mut imports = vec![];
        let mut styles_code = None;

        match request.framework {
            Framework::React | Framework::NextJs => {
                imports.push("import { useRef, useState, useEffect } from 'react';".to_string());
            }
            Framework::Vue => {
                imports.push(
                    "import { ref, computed, onMounted, onUnmounted } from 'vue';".to_string(),
                );
            }
        }

        let component_code = match request.framework {
            Framework::React | Framework::NextJs => {
                self.generate_audio_player_react(request, audio_asset, &component_name)
            }
            Framework::Vue => self.generate_audio_player_vue(request, audio_asset, &component_name),
        };

        styles_code = Some(self.generate_audio_player_styles(request, &component_name));

        Ok(ComponentResult {
            component_code,
            hook_code: None,
            styles_code,
            import_statements: imports,
            component_name,
            asset_files: vec![audio_asset.filename.clone()],
        })
    }

    fn generate_audio_player_react(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();

        format!(
            r#"export function {component_name}({{ src, title, artist }}) {{
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [hasError, setHasError] = useState(false);

  const togglePlay = () => {{
    if (audioRef.current) {{
      if (isPlaying) {{
        audioRef.current.pause();
      }} else {{
        audioRef.current.play();
      }}
      setIsPlaying(!isPlaying);
    }}
  }};

  const handleTimeUpdate = () => {{
    if (audioRef.current) {{
      setCurrentTime(audioRef.current.currentTime);
    }}
  }};

  const handleLoadedMetadata = () => {{
    if (audioRef.current) {{
      setDuration(audioRef.current.duration);
    }}
  }};

  const handleSeek = (e) => {{
    const time = parseFloat(e.target.value);
    if (audioRef.current) {{
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }}
  }};

  const handleVolumeChange = (e) => {{
    const vol = parseFloat(e.target.value);
    if (audioRef.current) {{
      audioRef.current.volume = vol;
      setVolume(vol);
    }}
  }};

  const formatTime = (time) => {{
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${{minutes}}:${{seconds.toString().padStart(2, '0')}}`;
  }};

  const handleError = () => {{
    setHasError(true);
  }};

  return (
    <div className="{component_name}">
      {{hasError && (
        <div className="audio-error">
          <span>⚠️ Audio failed to load</span>
        </div>
      )}}
      <audio
        ref={{audioRef}}
        src="{data_url}"
        onTimeUpdate={{handleTimeUpdate}}
        onLoadedMetadata={{handleLoadedMetadata}}
        onEnded={{() => setIsPlaying(false)}}
        onError={{handleError}}
      />
      <div className="player-info">
        <div className="track-title">{{title}}</div>
        <div className="track-artist">{{artist}}</div>
      </div>
      <div className="player-controls">
        <button
          onClick={{togglePlay}}
          className="play-button"
          disabled={{hasError}}
        >
          {{isPlaying ? '⏸️' : '▶️'}}
        </button>
        <div className="progress-container">
          <span className="time">{{formatTime(currentTime)}}</span>
          <input
            type="range"
            min="0"
            max={{duration || 0}}
            value={{currentTime}}
            onChange={{handleSeek}}
            className="progress-bar"
            disabled={{hasError}}
          />
          <span className="time">{{formatTime(duration)}}</span>
        </div>
        <div className="volume-container">
          <span>🔊</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={{volume}}
            onChange={{handleVolumeChange}}
            className="volume-slider"
          />
        </div>
      </div>
    </div>
  );
}}"#
        )
    }

    fn generate_audio_player_vue(
        &self,
        request: &ComponentRequest,
        asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let data_url = asset.get_data_url();

        format!(
            r#"<template>
  <div class="{component_name}">
    <div v-if="hasError" class="audio-error">
      <span>⚠️ Audio failed to load</span>
    </div>
    <audio
      ref="audioRef"
      :src="audioSrc"
      @timeupdate="handleTimeUpdate"
      @loadedmetadata="handleLoadedMetadata"
      @ended="() => isPlaying = false"
      @error="handleError"
    ></audio>
    <div class="player-info">
      <div class="track-title">{{{{ title }}}}</div>
      <div class="track-artist">{{{{ artist }}}}</div>
    </div>
    <div class="player-controls">
      <button
        @click="togglePlay"
        class="play-button"
        :disabled="hasError"
      >
        {{{{ isPlaying ? '⏸️' : '▶️' }}}}
      </button>
      <div class="progress-container">
        <span class="time">{{{{ formatTime(currentTime) }}}}</span>
        <input
          type="range"
          min="0"
          :max="duration"
          v-model.number="currentTime"
          @input="handleSeek"
          class="progress-bar"
          :disabled="hasError"
        />
        <span class="time">{{{{ formatTime(duration) }}}}</span>
      </div>
      <div class="volume-container">
        <span>🔊</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          v-model.number="volume"
          @input="handleVolumeChange"
          class="volume-slider"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import {{ ref, computed }} from 'vue';

const props = defineProps({{
  src: String,
  title: {{ type: String, default: 'Unknown Track' }},
  artist: {{ type: String, default: 'Unknown Artist' }},
}});

const audioRef = ref(null);
const audioSrc = ref('{data_url}');
const isPlaying = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const volume = ref(1);
const hasError = ref(false);

const togglePlay = () => {{
  if (audioRef.value) {{
    if (isPlaying.value) {{
      audioRef.value.pause();
    }} else {{
      audioRef.value.play();
    }}
    isPlaying.value = !isPlaying.value;
  }}
}};

const handleTimeUpdate = () => {{
  if (audioRef.value) {{
    currentTime.value = audioRef.value.currentTime;
  }}
}};

const handleLoadedMetadata = () => {{
  if (audioRef.value) {{
    duration.value = audioRef.value.duration;
  }}
}};

const handleSeek = () => {{
  if (audioRef.value) {{
    audioRef.value.currentTime = currentTime.value;
  }}
}};

const handleVolumeChange = () => {{
  if (audioRef.value) {{
    audioRef.value.volume = volume.value;
  }}
}};

const handleError = () => {{
  hasError.value = true;
}};

const formatTime = (time) => {{
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${{minutes}}:${{seconds.toString().padStart(2, '0')}}`;
}};
</script>"#
        )
    }

    fn generate_audio_player_styles(
        &self,
        request: &ComponentRequest,
        component_name: &str,
    ) -> String {
        match request.styling {
            StylingPreference::Tailwind => String::new(),
            StylingPreference::CssModules => {
                format!(
                    r#".{component_name} {{
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 12px;
  color: white;
}}

.player-info {{
  text-align: center;
}}

.track-title {{
  font-size: 1.25rem;
  font-weight: bold;
  margin-bottom: 0.25rem;
}}

.track-artist {{
  font-size: 0.875rem;
  opacity: 0.8;
}}

.player-controls {{
  display: flex;
  align-items: center;
  gap: 1rem;
}}

.play-button {{
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: none;
  background: white;
  color: #667eea;
  font-size: 1.25rem;
  cursor: pointer;
  transition: transform 0.2s;
}}

.play-button:hover:not(:disabled) {{
  transform: scale(1.1);
}}

.play-button:disabled {{
  opacity: 0.5;
  cursor: not-allowed;
}}

.progress-container {{
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}}

.progress-bar {{
  flex: 1;
  height: 4px;
  border-radius: 2px;
  cursor: pointer;
}}

.volume-container {{
  display: flex;
  align-items: center;
  gap: 0.5rem;
}}

.volume-slider {{
  width: 80px;
}}

.audio-error {{
  padding: 0.75rem;
  background: rgba(255, 0, 0, 0.2);
  border-radius: 8px;
  text-align: center;
}}"#
                )
            }
            StylingPreference::StyledComponents => {
                format!(
                    r#"import styled from 'styled-components';

export const {component_name}Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 12px;
  color: white;
`;

export const PlayerInfo = styled.div`
  text-align: center;
`;

export const TrackTitle = styled.div`
  font-size: 1.25rem;
  font-weight: bold;
  margin-bottom: 0.25rem;
`;

export const TrackArtist = styled.div`
  font-size: 0.875rem;
  opacity: 0.8;
`;

export const PlayerControls = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

export const PlayButton = styled.button`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: none;
  background: white;
  color: #667eea;
  font-size: 1.25rem;
  cursor: pointer;
  transition: transform 0.2s;

  &:hover:not(:disabled) {{
    transform: scale(1.1);
  }}

  &:disabled {{
    opacity: 0.5;
    cursor: not-allowed;
  }}
`; "#
                )
            }
            StylingPreference::InlineCss => {
                format!(
                    r#"const styles = {{
  {component_name}: {{
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    padding: '1.5rem',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    borderRadius: '12px',
    color: 'white',
  }},
  playerControls: {{
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
  }},
  playButton: {{
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    border: 'none',
    background: 'white',
    color: '#667eea',
    fontSize: '1.25rem',
    cursor: 'pointer',
    transition: 'transform 0.2s',
  }},
}};"#
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // BRAND BANNER GENERATOR
    // ------------------------------------------------------------------------

    fn generate_brand_banner(
        &self,
        request: &ComponentRequest,
    ) -> Result<ComponentResult, ComponentGenerationError> {
        let logo_asset = request
            .media_assets
            .get_asset("logo")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("logo".to_string()))?;

        let hero_asset = request
            .media_assets
            .get_asset("hero")
            .ok_or_else(|| ComponentGenerationError::MissingRequiredAsset("hero".to_string()))?;

        let component_name = request
            .component_name
            .clone()
            .unwrap_or_else(|| "BrandBanner".to_string());

        let mut imports = vec![];
        let mut styles_code = None;

        match request.framework {
            Framework::React | Framework::NextJs => {
                imports.push("import { lazy, Suspense } from 'react';".to_string());
                if self.enable_lazy_loading {
                    imports.push(format!(
                        "const LogoImage = lazy(() => import('./{}'));",
                        logo_asset.filename
                    ));
                    imports.push(format!(
                        "const HeroImage = lazy(() => import('./{}'));",
                        hero_asset.filename
                    ));
                }
            }
            Framework::Vue => {
                imports.push("import { defineComponent } from 'vue';".to_string());
            }
        }

        let component_code = match request.framework {
            Framework::React | Framework::NextJs => {
                self.generate_brand_banner_react(request, logo_asset, hero_asset, &component_name)
            }
            Framework::Vue => {
                self.generate_brand_banner_vue(request, logo_asset, hero_asset, &component_name)
            }
        };

        styles_code = Some(self.generate_brand_banner_styles(request, &component_name));

        Ok(ComponentResult {
            component_code,
            hook_code: None,
            styles_code,
            import_statements: imports,
            component_name,
            asset_files: vec![logo_asset.filename.clone(), hero_asset.filename.clone()],
        })
    }

    fn generate_brand_banner_react(
        &self,
        request: &ComponentRequest,
        logo_asset: &MediaAsset,
        hero_asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let logo_data_url = logo_asset.get_data_url();
        let hero_data_url = hero_asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let logo_placeholder = self.generate_placeholder_code("logo", request);
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let hero_placeholder = self.generate_placeholder_code("hero", request);

        let lazy_logo = if self.enable_lazy_loading {
            format!(
                r#"<Suspense fallback={{<LogoPlaceholder />}}>
        <img src={{LogoImage}} alt="Logo" className="brand-logo" />
      </Suspense>"#
            )
        } else {
            format!(
                r#"<img
        src="{}"
        alt="Logo"
        className="brand-logo"
        onError={{(e) => {{ e.target.src = '{}'; }}}}
      />"#,
                logo_data_url, logo_placeholder
            )
        };

        let lazy_hero = if self.enable_lazy_loading {
            format!(
                r#"<Suspense fallback={{<HeroPlaceholder />}}>
        <img src={{HeroImage}} alt="Hero" className="brand-hero" />
      </Suspense>"#
            )
        } else {
            format!(
                r#"<img
        src="{}"
        alt="Hero"
        className="brand-hero"
        onError={{(e) => {{ e.target.src = '{}'; }}}}
      />"#,
                hero_data_url, hero_placeholder
            )
        };

        format!(
            r#"export function {component_name}({{ title, subtitle, ctaText, onCtaClick }}) {{
  return (
    <div className="{component_name}">
      <div className="brand-background">
        {{lazy_hero}}
      </div>
      <div className="brand-content">
        <div className="brand-header">
          {{lazy_logo}}
        </div>
        <div className="brand-text">
          <h1 className="brand-title">{{title}}</h1>
          <p className="brand-subtitle">{{subtitle}}</p>
          {{ctaText && (
            <button className="brand-cta" onClick={{onCtaClick}}>
              {{ctaText}}
            </button>
          )}}
        </div>
      </div>
    </div>
  );
}}

function LogoPlaceholder() {{
  return (
    <div className="logo-placeholder">
      <span className="placeholder-text">LOGO</span>
    </div>
  );
}}

function HeroPlaceholder() {{
  return (
    <div className="hero-placeholder">
      <div className="placeholder-animation"></div>
    </div>
  );
}}"#
        )
    }

    fn generate_brand_banner_vue(
        &self,
        request: &ComponentRequest,
        logo_asset: &MediaAsset,
        hero_asset: &MediaAsset,
        component_name: &str,
    ) -> String {
        let logo_data_url = logo_asset.get_data_url();
        let hero_data_url = hero_asset.get_data_url();
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let logo_placeholder = self.generate_placeholder_code("logo", request);
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        let hero_placeholder = self.generate_placeholder_code("hero", request);

        format!(
            r#"<template>
  <div class="{component_name}">
    <div class="brand-background">
      <img
        :src="heroSrc"
        alt="Hero"
        class="brand-hero"
        @error="heroError = true"
        v-if="!heroError"
      />
      <div v-else class="hero-placeholder">
        <div class="placeholder-animation"></div>
      </div>
    </div>
    <div class="brand-content">
      <div class="brand-header">
        <img
          :src="logoSrc"
          alt="Logo"
          class="brand-logo"
          @error="logoError = true"
          v-if="!logoError"
        />
        <div v-else class="logo-placeholder">
          <span class="placeholder-text">LOGO</span>
        </div>
      </div>
      <div class="brand-text">
        <h1 class="brand-title">{{{{ title }}}}</h1>
        <p class="brand-subtitle">{{{{ subtitle }}}}</p>
        <button v-if="ctaText" class="brand-cta" @click="$emit('cta')">
          {{{{ ctaText }}}}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import {{ ref }} from 'vue';

const props = defineProps({{
  title: String,
  subtitle: String,
  ctaText: {{ type: String, default: '' }},
}});

defineEmits(['cta']);

const logoSrc = ref('{logo_data_url}');
const heroSrc = ref('{hero_data_url}');
const logoPlaceholder = ref('{logo_placeholder}');
const heroPlaceholder = ref('{hero_placeholder}');
const logoError = ref(false);
const heroError = ref(false);
</script>"#
        )
    }

    fn generate_brand_banner_styles(
        &self,
        request: &ComponentRequest,
        component_name: &str,
    ) -> String {
        match request.styling {
            StylingPreference::Tailwind => String::new(),
            StylingPreference::CssModules => {
                format!(
                    r#".{component_name} {{
  position: relative;
  width: 100%;
  min-height: 500px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}}

.brand-background {{
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
}}

.brand-hero {{
  width: 100%;
  height: 100%;
  object-fit: cover;
}}

.brand-content {{
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2rem;
}}

.brand-header {{
  margin-bottom: 2rem;
}}

.brand-logo {{
  max-width: 200px;
  height: auto;
}}

.brand-text {{
  color: white;
}}

.brand-title {{
  font-size: 3rem;
  font-weight: bold;
  margin-bottom: 1rem;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
}}

.brand-subtitle {{
  font-size: 1.5rem;
  margin-bottom: 2rem;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
}}

.brand-cta {{
  padding: 1rem 2rem;
  font-size: 1.125rem;
  font-weight: bold;
  color: white;
  background: rgba(255, 255, 255, 0.2);
  border: 2px solid white;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;
}}

.brand-cta:hover {{
  background: white;
  color: #667eea;
}}

.logo-placeholder,
.hero-placeholder {{
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
}}

.placeholder-text {{
  color: white;
  font-weight: bold;
  letter-spacing: 2px;
}}

.placeholder-animation {{
  width: 60px;
  height: 60px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}}

@keyframes spin {{
  to {{
    transform: rotate(360deg);
  }}
}}"#
                )
            }
            StylingPreference::StyledComponents => {
                format!(
                    r#"import styled from 'styled-components';

export const {component_name}Container = styled.div`
  position: relative;
  width: 100%;
  min-height: 500px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
`;

export const BrandBackground = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
`;

export const BrandHero = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

export const BrandContent = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2rem;
`;

export const BrandTitle = styled.h1`
  font-size: 3rem;
  font-weight: bold;
  margin-bottom: 1rem;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
`;

export const BrandCta = styled.button`
  padding: 1rem 2rem;
  font-size: 1.125rem;
  font-weight: bold;
  color: white;
  background: rgba(255, 255, 255, 0.2);
  border: 2px solid white;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;

  &:hover {{
    background: white;
    color: #667eea;
  }}
`; "#
                )
            }
            StylingPreference::InlineCss => {
                format!(
                    r#"const styles = {{
  {component_name}: {{
    position: 'relative',
    width: '100%',
    minHeight: '500px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  }},
  brandContent: {{
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    padding: '2rem',
  }},
  brandTitle: {{
    fontSize: '3rem',
    fontWeight: 'bold',
    marginBottom: '1rem',
    textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)',
  }},
  brandCta: {{
    padding: '1rem 2rem',
    fontSize: '1.125rem',
    fontWeight: 'bold',
    color: 'white',
    background: 'rgba(255, 255, 255, 0.2)',
    border: '2px solid white',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.3s',
  }},
}};"#
                )
            }
        }
    }

    // ------------------------------------------------------------------------
    // HELPER FUNCTIONS
    // ------------------------------------------------------------------------

    // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
    fn generate_placeholder_code(&self, asset_type: &str, request: &ComponentRequest) -> String {
        // Generate a programmatic placeholder as data URL
        match asset_type {
            "logo" => {
                // Simple SVG placeholder for logo
                r#"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='40'%3E%3Crect fill='%23667eea' width='120' height='40' rx='8'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='white' font-weight='bold' font-size='12'%3ELOGO%3C/text%3E%3C/svg%3E"#.to_string()
            }
            "hero" => {
                // Gradient placeholder for hero
                r#"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1920' height='1080'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%23667eea'/%3E%3Cstop offset='100%25' stop-color='%23764ba2'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect fill='url(%23g)' width='1920' height='1080'/%3E%3C/svg%3E"#.to_string()
            }
            "video" => {
                // Placeholder for video
                r#"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1920' height='1080'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%23667eea'/%3E%3Cstop offset='100%25' stop-color='%23764ba2'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect fill='url(%23g)' width='1920' height='1080'/%3E%3Ccircle cx='50%25' cy='50%25' r='60' fill='rgba(255,255,255,0.3)'/%3E%3C/svg%3E"#.to_string()
            }
            _ => {
                // Default placeholder
                r#"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect fill='%23667eea' width='100' height='100'/%3E%3C/svg%3E"#.to_string()
            }
        }
    }

    fn generate_use_responsive_asset_hook(&self) -> String {
        r#"import { useState, useEffect } from 'react';

export function useResponsiveAsset({ originalSrc, widths, format }) {
  const [src, setSrc] = useState(originalSrc);
  const [sizes, setSizes] = useState('');

  useEffect(() => {
    // Detect screen width and select appropriate asset
    const screenWidth = window.innerWidth;
    const selectedWidth = widths.find(w => screenWidth <= w) || widths[widths.length - 1];
    
    // In a real implementation, you would have pre-generated assets at different widths
    // For now, we just return the original with a size attribute
    setSizes(`${widths.map(w => `${w}px`).join(', ')}`);
  }, [originalSrc, widths, format]);

  return { src, sizes };
}"#
        .to_string()
    }
}

impl Default for AdaptiveComponentGenerator {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// BATCH GENERATION
// ============================================================================

pub struct BatchComponentGenerator {
    generator: AdaptiveComponentGenerator,
}

impl BatchComponentGenerator {
    pub fn new() -> Self {
        Self {
            generator: AdaptiveComponentGenerator::new(),
        }
    }

    pub fn generate_batch(
        &self,
        requests: Vec<ComponentRequest>,
    ) -> Vec<Result<ComponentResult, ComponentGenerationError>> {
        requests
            .into_iter()
            .map(|req| self.generator.generate_component(&req))
            .collect()
    }
}

impl Default for BatchComponentGenerator {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_asset(filename: &str, format: &str) -> MediaAsset {
        MediaAsset::new(
            filename.to_string(),
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==".to_string(), // 1x1 transparent PNG
            format.to_string(),
        )
    }

    #[test]
    fn test_hero_card_generation() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: Some("TestHeroCard".to_string()),
            custom_props: None,
            enable_lazy_loading: true,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert_eq!(component.component_name, "TestHeroCard");
        assert!(!component.component_code.is_empty());
        assert!(component.import_statements.len() > 0);
    }

    #[test]
    fn test_lazy_loading_code() {
        let generator = AdaptiveComponentGenerator::new().with_lazy_loading(true);
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: true,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert!(component.component_code.contains("Suspense"));
        assert!(component.component_code.contains("lazy"));
    }

    #[test]
    fn test_fallback_system() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        // Check for onError fallback handling
        assert!(
            component.component_code.contains("onError")
                || component.component_code.contains("Placeholder")
        );
    }

    #[test]
    fn test_responsive_sizing() {
        let generator = AdaptiveComponentGenerator::new().with_responsive(true);
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: true,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert!(component.hook_code.is_some());
        assert!(component.hook_code.unwrap().contains("useResponsiveAsset"));
    }

    #[test]
    fn test_missing_asset_error() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: None,
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_err());

        match result.unwrap_err() {
            ComponentGenerationError::MissingRequiredAsset(asset) => {
                assert_eq!(asset, "hero");
            }
            _ => panic!("Expected MissingRequiredAsset error"),
        }
    }

    #[test]
    fn test_logo_generation() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::Logo,
            media_assets: MediaAssetBundle {
                logo: Some(create_test_asset("logo.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::CssModules,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: true,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert_eq!(component.component_name, "Logo");
        assert!(component.styles_code.is_some());
    }

    #[test]
    fn test_background_video_generation() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::BackgroundVideo,
            media_assets: MediaAssetBundle {
                video: Some(create_test_asset("video.mp4", "mp4").with_duration(30.0)),
                ..Default::default()
            },
            framework: Framework::NextJs,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert!(component.component_code.contains("video"));
        assert!(component.component_code.contains("onError"));
    }

    #[test]
    fn test_audio_player_generation() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::AudioPlayer,
            media_assets: MediaAssetBundle {
                audio: Some(create_test_asset("audio.mp3", "mp3").with_duration(180.0)),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::StyledComponents,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert!(component.component_code.contains("audio"));
        assert!(
            component.component_code.contains("play")
                || component.component_code.contains("toggle")
        );
    }

    #[test]
    fn test_brand_banner_generation() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::BrandBanner,
            media_assets: MediaAssetBundle {
                logo: Some(create_test_asset("logo.png", "png")),
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::React,
            styling: StylingPreference::Tailwind,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: true,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert_eq!(component.component_name, "BrandBanner");
        assert!(component.component_code.contains("logo"));
        assert!(component.component_code.contains("hero"));
    }

    #[test]
    fn test_vue_framework() {
        let generator = AdaptiveComponentGenerator::new();
        let request = ComponentRequest {
            component_type: ComponentType::HeroCard,
            media_assets: MediaAssetBundle {
                hero: Some(create_test_asset("hero.png", "png")),
                ..Default::default()
            },
            framework: Framework::Vue,
            styling: StylingPreference::CssModules,
            component_name: None,
            custom_props: None,
            enable_lazy_loading: false,
            enable_responsive: false,
        };

        let result = generator.generate_component(&request);
        assert!(result.is_ok());

        let component = result.unwrap();
        assert!(component.component_code.contains("<template>"));
        assert!(component.component_code.contains("<script"));
    }

    #[test]
    fn test_batch_generation() {
        let batch_generator = BatchComponentGenerator::new();

        let requests = vec![
            ComponentRequest {
                component_type: ComponentType::HeroCard,
                media_assets: MediaAssetBundle {
                    hero: Some(create_test_asset("hero1.png", "png")),
                    ..Default::default()
                },
                framework: Framework::React,
                styling: StylingPreference::Tailwind,
                component_name: None,
                custom_props: None,
                enable_lazy_loading: false,
                enable_responsive: false,
            },
            ComponentRequest {
                component_type: ComponentType::Logo,
                media_assets: MediaAssetBundle {
                    logo: Some(create_test_asset("logo1.png", "png")),
                    ..Default::default()
                },
                framework: Framework::React,
                styling: StylingPreference::Tailwind,
                component_name: None,
                custom_props: None,
                enable_lazy_loading: false,
                enable_responsive: false,
            },
        ];

        let results = batch_generator.generate_batch(requests);
        assert_eq!(results.len(), 2);
        assert!(results[0].is_ok());
        assert!(results[1].is_ok());
    }

    #[test]
    fn test_media_asset_data_url() {
        let asset = MediaAsset::new(
            "test.png".to_string(),
            "ABC123".to_string(),
            "png".to_string(),
        );

        let data_url = asset.get_data_url();
        assert!(data_url.starts_with("data:image/png;base64,"));
        assert!(data_url.ends_with("ABC123"));
    }

    #[test]
    fn test_media_asset_mime_type() {
        let png_asset =
            MediaAsset::new("test.png".to_string(), "ABC".to_string(), "png".to_string());
        assert_eq!(png_asset.get_mime_type(), "image/png");

        let jpg_asset =
            MediaAsset::new("test.jpg".to_string(), "ABC".to_string(), "jpg".to_string());
        assert_eq!(jpg_asset.get_mime_type(), "image/jpeg");

        let mp4_asset =
            MediaAsset::new("test.mp4".to_string(), "ABC".to_string(), "mp4".to_string());
        assert_eq!(mp4_asset.get_mime_type(), "video/mp4");

        let mp3_asset =
            MediaAsset::new("test.mp3".to_string(), "ABC".to_string(), "mp3".to_string());
        assert_eq!(mp3_asset.get_mime_type(), "audio/mpeg");
    }

    #[test]
    fn test_component_type_required_assets() {
        assert_eq!(ComponentType::HeroCard.required_assets(), vec!["hero"]);
        assert_eq!(ComponentType::Logo.required_assets(), vec!["logo"]);
        assert_eq!(
            ComponentType::BackgroundVideo.required_assets(),
            vec!["video"]
        );
        assert_eq!(ComponentType::AudioPlayer.required_assets(), vec!["audio"]);
        assert_eq!(
            ComponentType::BrandBanner.required_assets(),
            vec!["logo", "hero"]
        );
    }

    #[test]
    fn test_media_asset_bundle() {
        let bundle = MediaAssetBundle {
            logo: Some(create_test_asset("logo.png", "png")),
            hero: Some(create_test_asset("hero.png", "png")),
            ..Default::default()
        };

        assert!(bundle.has_asset("logo"));
        assert!(bundle.has_asset("hero"));
        assert!(!bundle.has_asset("video"));
        assert!(!bundle.has_asset("audio"));

        assert!(bundle.get_asset("logo").is_some());
        assert!(bundle.get_asset("hero").is_some());
        assert!(bundle.get_asset("video").is_none());
    }
}
