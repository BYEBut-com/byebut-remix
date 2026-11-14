//! Landing Composition Engine
//!
//! Renderiza HTML/CSS completo a partir de LandingSpec con assets integrados.
//! Genera markup final para frontend con responsive design.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use crate::modules::landing_generator::{
    CallToAction, ColorPalette, FeatureItem, HeroSection, LandingSpec, Testimonial,
};
use serde::{Deserialize, Serialize};

// ─── Types ────────────────────────────────────────────────────────────────

/// Configuración de renderizado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderConfig {
    /// Responsive breakpoints
    pub responsive: bool,
    /// Incluir Tailwind CSS
    pub include_tailwind: bool,
    /// Incluir custom CSS
    pub include_custom_css: bool,
    /// Incluir JS para interactividad
    pub include_js: bool,
    /// Output format
    pub output_format: OutputFormat,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OutputFormat {
    /// HTML completo (single file)
    SingleHTML,
    /// Separado: HTML + CSS + JS
    Separated,
    /// React JSX component
    ReactJSX,
}

impl Default for RenderConfig {
    fn default() -> Self {
        Self {
            responsive: true,
            include_tailwind: true,
            include_custom_css: true,
            include_js: true,
            output_format: OutputFormat::SingleHTML,
        }
    }
}

/// Resultado de renderizado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderedLanding {
    /// HTML completo
    pub html: String,
    /// CSS (si separated)
    pub css: Option<String>,
    /// JS (si separated)
    pub js: Option<String>,
    /// Metadata
    pub metadata: RenderMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderMetadata {
    pub title: String,
    pub description: String,
    pub has_hero_image: bool,
    pub has_logo: bool,
    pub has_audio: bool,
    pub features_count: usize,
    pub testimonials_count: usize,
    pub word_count: usize,
}

// ─── Landing Composition Engine ───────────────────────────────────────────────

pub struct LandingCompositionEngine {
    config: RenderConfig,
}

impl LandingCompositionEngine {
    pub fn new(config: RenderConfig) -> Self {
        Self { config }
    }

    pub fn with_default_config() -> Self {
        Self::new(RenderConfig::default())
    }

    /// Renderizar landing page completa desde LandingSpec
    pub fn render(&self, spec: &LandingSpec) -> RenderedLanding {
        match self.config.output_format {
            OutputFormat::SingleHTML => self.render_single_html(spec),
            OutputFormat::Separated => self.render_separated(spec),
            OutputFormat::ReactJSX => self.render_react_jsx(spec),
        }
    }

    /// Renderizar como HTML single-file
    fn render_single_html(&self, spec: &LandingSpec) -> RenderedLanding {
        let html = format!(
            r#"<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{}</title>
    <meta name="description" content="{}">
    {}
    {}
    <style>
        {}
    </style>
</head>
<body class="bg-{}">
    {}
    <script>
        {}
    </script>
</body>
</html>"#,
            spec.seo.title,
            spec.seo.description,
            self.render_og_tags(spec),
            self.render_tailwind_cdn(),
            self.render_custom_css(spec),
            self.background_hsl(spec),
            self.render_body(spec),
            self.render_interactivity_js(spec)
        );

        let metadata = self.build_metadata(spec);

        RenderedLanding {
            html,
            css: None,
            js: None,
            metadata,
        }
    }

    /// Renderizar como archivos separados
    fn render_separated(&self, spec: &LandingSpec) -> RenderedLanding {
        let html = format!(
            r#"<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{}</title>
    <meta name="description" content="{}">
    {}
    <link rel="stylesheet" href="styles.css">
</head>
<body class="bg-{}">
    {}
    <script src="script.js"></script>
</body>
</html>"#,
            spec.seo.title,
            spec.seo.description,
            self.render_og_tags(spec),
            self.background_hsl(spec),
            self.render_body(spec)
        );

        let css = self.render_custom_css(spec);
        let js = self.render_interactivity_js(spec);
        let metadata = self.build_metadata(spec);

        RenderedLanding {
            html,
            css: Some(css),
            js: Some(js),
            metadata,
        }
    }

    /// Renderizar como React JSX component
    fn render_react_jsx(&self, spec: &LandingSpec) -> RenderedLanding {
        let jsx = format!(
            r#"import React from 'react';

const {}Landing = () => {{
  return (
    <div className="bg-{} min-h-screen">
      {}
    </div>
  );
}};

export default {}Landing;"#,
            self.sanitize_class_name(&spec.app_name),
            self.background_hsl(spec),
            self.render_react_body(spec),
            self.sanitize_class_name(&spec.app_name)
        );

        let metadata = self.build_metadata(spec);

        RenderedLanding {
            html: jsx,
            css: None,
            js: None,
            metadata,
        }
    }

    /// Renderizar Open Graph tags
    fn render_og_tags(&self, spec: &LandingSpec) -> String {
        format!(
            r#"<meta property="og:title" content="{}">
<meta property="og:description" content="{}">
<meta property="og:image" content="{}">"#,
            spec.seo.og_title,
            spec.seo.og_description,
            spec.assets.og_image_url.as_deref().unwrap_or("")
        )
    }

    /// Renderizar Tailwind CDN
    fn render_tailwind_cdn(&self) -> String {
        if self.config.include_tailwind {
            r#"<script src="https://cdn.tailwindcss.com"></script>"#.to_string()
        } else {
            String::new()
        }
    }

    /// Renderizar custom CSS
    fn render_custom_css(&self, spec: &LandingSpec) -> String {
        if !self.config.include_custom_css {
            return String::new();
        }

        format!(
            r#"
/* Custom Styles for {} */
.text-gradient {{
    background: linear-gradient(135deg, hsl({}), hsl({}));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
}}

.hero-section {{
    background: linear-gradient(135deg, hsl({}) 0%, hsl({}) 100%);
}}

.feature-card {{
    background: hsl({});
    border: 1px solid hsl({});
    transition: all 0.3s ease;
}}

.feature-card:hover {{
    transform: translateY(-4px);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}}

.cta-button {{
    background: hsl({});
    color: white;
    transition: all 0.3s ease;
}}

.cta-button:hover {{
    background: hsl({});
    transform: scale(1.05);
}}
"#,
            spec.app_name,
            spec.palette.primary,
            spec.palette.accent,
            spec.palette.background,
            spec.palette.surface,
            spec.palette.surface,
            spec.palette.primary,
            spec.palette.primary,
            spec.palette.accent
        )
    }

    /// Renderizar body HTML
    fn render_body(&self, spec: &LandingSpec) -> String {
        format!(
            r#"
        <!-- Navigation -->
        <nav class="container mx-auto px-6 py-4 flex justify-between items-center">
            <div class="flex items-center space-x-2">
                {}
                <span class="text-xl font-bold text-white">{}</span>
            </div>
            <button class="cta-button px-6 py-2 rounded-lg font-semibold">Login</button>
        </nav>

        <!-- Hero Section -->
        <section class="hero-section py-20 px-6">
            <div class="container mx-auto text-center">
                {}
                <h1 class="text-5xl md:text-6xl font-bold text-white mb-6">{}</h1>
                <p class="text-xl text-gray-200 mb-8 max-w-2xl mx-auto">{}</p>
                <div class="flex justify-center space-x-4">
                    <button class="cta-button px-8 py-3 rounded-lg font-semibold text-lg">{}</button>
                    {}
                </div>
                {}
            </div>
        </section>

        <!-- Features Section -->
        <section class="py-20 px-6">
            <div class="container mx-auto">
                <h2 class="text-3xl font-bold text-white mb-12 text-center">Features</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {}
                </div>
            </div>
        </section>

        <!-- Testimonials Section -->
        <section class="py-20 px-6">
            <div class="container mx-auto">
                <h2 class="text-3xl font-bold text-white mb-12 text-center">Testimonials</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {}
                </div>
            </div>
        </section>

        <!-- CTA Section -->
        <section class="py-20 px-6">
            <div class="container mx-auto text-center">
                <h2 class="text-4xl font-bold text-white mb-4">{}</h2>
                <p class="text-xl text-gray-200 mb-8">{}</p>
                <a href="{}" class="cta-button px-8 py-3 rounded-lg font-semibold text-lg inline-block">{}</a>
            </div>
        </section>

        <!-- Footer -->
        <footer class="py-8 px-6 border-t border-gray-700">
            <div class="container mx-auto text-center text-gray-400">
                <p>&copy; 2026 {}. All rights reserved.</p>
            </div>
        </footer>
"#,
            self.render_logo(spec),
            spec.app_name,
            self.render_badge(&spec.hero.badge),
            spec.hero.headline,
            spec.hero.subheadline,
            spec.hero.cta_primary,
            self.render_secondary_cta(&spec.hero.cta_secondary),
            self.render_hero_image(spec),
            self.render_features(spec),
            self.render_testimonials(spec),
            spec.cta.headline,
            spec.cta.subtext,
            spec.cta.button_url,
            spec.cta.button_label,
            spec.app_name
        )
    }

    /// Renderizar body para React
    fn render_react_body(&self, spec: &LandingSpec) -> String {
        format!(
            r#"
      <nav className="container mx-auto px-6 py-4 flex justify-between items-center">
        <div className="flex items-center space-x-2">
          {}
          <span className="text-xl font-bold text-white">{}</span>
        </div>
        <button className="cta-button px-6 py-2 rounded-lg font-semibold">Login</button>
      </nav>

      <section className="hero-section py-20 px-6">
        <div className="container mx-auto text-center">
          <h1 className="text-5xl md:text-6xl font-bold text-white mb-6">{}</h1>
          <p className="text-xl text-gray-200 mb-8 max-w-2xl mx-auto">{}</p>
          <div className="flex justify-center space-x-4">
            <button className="cta-button px-8 py-3 rounded-lg font-semibold text-lg">{}</button>
          </div>
        </div>
      </section>
"#,
            self.render_react_logo(spec),
            spec.app_name,
            spec.hero.headline,
            spec.hero.subheadline,
            spec.hero.cta_primary
        )
    }

    /// Renderizar logo
    fn render_logo(&self, spec: &LandingSpec) -> String {
        if let Some(logo_url) = &spec.assets.logo_url {
            format!(
                r#"<img src="{}" alt="{} Logo" class="h-8 w-8">"#,
                logo_url, spec.app_name
            )
        } else {
            format!(
                r#"<div class="h-8 w-8 bg-{} rounded"></div>"#,
                spec.palette.primary
            )
        }
    }

    /// Renderizar logo para React
    fn render_react_logo(&self, spec: &LandingSpec) -> String {
        if let Some(logo_url) = &spec.assets.logo_url {
            format!(
                r#"<img src="{}" alt="{} Logo" className="h-8 w-8" />"#,
                logo_url, spec.app_name
            )
        } else {
            format!(
                r#"<div className="h-8 w-8 bg-{} rounded"></div>"#,
                spec.palette.primary
            )
        }
    }

    /// Renderizar badge
    fn render_badge(&self, badge: &Option<String>) -> String {
        if let Some(badge) = badge {
            format!(
                r#"<div class="bg-{} text-white px-4 py-1 rounded-full text-sm mb-4 inline-block">{}</div>"#,
                "262 83% 58%", badge
            )
        } else {
            String::new()
        }
    }

    /// Renderizar secondary CTA
    fn render_secondary_cta(&self, cta: &Option<String>) -> String {
        if let Some(cta) = cta {
            format!(
                r#"<button class="px-8 py-3 rounded-lg font-semibold text-lg border-2 border-white text-white hover:bg-white hover:text-gray-900 transition">{}</button>"#,
                cta
            )
        } else {
            String::new()
        }
    }

    /// Renderizar hero image
    fn render_hero_image(&self, spec: &LandingSpec) -> String {
        if let Some(hero_url) = &spec.hero.hero_image_url {
            format!(
                r#"<img src="{}" alt="Hero" class="mt-12 mx-auto rounded-lg shadow-2xl max-w-4xl">"#,
                hero_url
            )
        } else if let Some(hero_url) = &spec.assets.hero_image_url {
            format!(
                r#"<img src="{}" alt="Hero" class="mt-12 mx-auto rounded-lg shadow-2xl max-w-4xl">"#,
                hero_url
            )
        } else {
            String::new()
        }
    }

    /// Renderizar features
    fn render_features(&self, spec: &LandingSpec) -> String {
        spec.features
            .iter()
            .map(|f| {
                format!(
                    r#"<div class="feature-card p-6 rounded-lg">
                        <div class="text-4xl mb-4">{}</div>
                        <h3 class="text-xl font-bold text-white mb-2">{}</h3>
                        <p class="text-gray-300">{}</p>
                    </div>"#,
                    f.icon, f.title, f.description
                )
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Renderizar testimonials
    fn render_testimonials(&self, spec: &LandingSpec) -> String {
        spec.testimonials
            .iter()
            .map(|t| {
                format!(
                    r#"<div class="feature-card p-6 rounded-lg">
                        <div class="flex items-center mb-4">
                            <div class="h-12 w-12 bg-{} rounded-full flex items-center justify-center text-white font-bold">{}</div>
                            <div class="ml-4">
                                <div class="text-white font-semibold">{}</div>
                                <div class="text-gray-400 text-sm">{}</div>
                            </div>
                        </div>
                        <p class="text-gray-300 italic">"{}</p>
                    </div>"#,
                    spec.palette.primary,
                    t.avatar_initials,
                    t.name,
                    t.role,
                    t.quote
                )
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Renderizar interactivity JS
    fn render_interactivity_js(&self, spec: &LandingSpec) -> String {
        if !self.config.include_js {
            return String::new();
        }

        let click_sound = spec.assets.click_sound_url.as_deref().unwrap_or("");

        format!(
            r##"
// Click sound
const clickSound = new Audio("{}");

document.querySelectorAll('button, a').forEach(el => {{
    el.addEventListener('click', () => {{
        clickSound.play().catch(() => {{}});
    }});
}});

// Smooth scroll
document.querySelectorAll('a[href^="#"]').forEach(anchor => {{
    anchor.addEventListener('click', function (e) {{
        e.preventDefault();
        document.querySelector(this.getAttribute('href')).scrollIntoView({{
            behavior: 'smooth'
        }});
    }});
}});
"##,
            click_sound
        )
    }

    /// Extraer background HSL
    fn background_hsl(&self, spec: &LandingSpec) -> String {
        spec.palette.background.clone()
    }

    /// Sanitizar nombre para clase CSS
    fn sanitize_class_name(&self, name: &str) -> String {
        name.chars()
            .map(|c| match c {
                'a'..='z' | 'A'..='Z' | '0'..='9' => c,
                _ => '_',
            })
            .collect()
    }

    /// Construir metadata
    fn build_metadata(&self, spec: &LandingSpec) -> RenderMetadata {
        let word_count = spec.hero.headline.split_whitespace().count()
            + spec.hero.subheadline.split_whitespace().count()
            + spec
                .features
                .iter()
                .map(|f| {
                    f.title.split_whitespace().count() + f.description.split_whitespace().count()
                })
                .sum::<usize>();

        RenderMetadata {
            title: spec.seo.title.clone(),
            description: spec.seo.description.clone(),
            has_hero_image: spec.hero.hero_image_url.is_some()
                || spec.assets.hero_image_url.is_some(),
            has_logo: spec.assets.logo_url.is_some(),
            has_audio: spec.assets.click_sound_url.is_some(),
            features_count: spec.features.len(),
            testimonials_count: spec.testimonials.len(),
            word_count,
        }
    }
}

impl Default for LandingCompositionEngine {
    fn default() -> Self {
        Self::with_default_config()
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::landing_generator::{AppBlueprint, LandingGenerator};

    #[test]
    fn test_render_single_html() {
        let generator = LandingGenerator::new();
        let blueprint = AppBlueprint {
            app_name: "TestApp".to_string(),
            app_type: "saas".to_string(),
            features: vec!["auth".to_string()],
            template: "nextjs".to_string(),
            user_message: "Test".to_string(),
        };

        let spec = generator.generate_from_blueprint(&blueprint);
        let engine = LandingCompositionEngine::with_default_config();
        let rendered = engine.render(&spec);

        assert!(rendered.html.contains("<!DOCTYPE html>"));
        assert!(rendered.html.contains("TestApp"));
        assert!(rendered.metadata.features_count > 0);
    }

    #[test]
    fn test_render_react_jsx() {
        let generator = LandingGenerator::new();
        let blueprint = AppBlueprint {
            app_name: "TestApp".to_string(),
            app_type: "saas".to_string(),
            features: vec![],
            template: "nextjs".to_string(),
            user_message: "Test".to_string(),
        };

        let spec = generator.generate_from_blueprint(&blueprint);
        let mut config = RenderConfig::default();
        config.output_format = OutputFormat::ReactJSX;
        let engine = LandingCompositionEngine::new(config);
        let rendered = engine.render(&spec);

        assert!(rendered.html.contains("import React"));
        assert!(rendered.html.contains("TestAppLanding"));
    }
}
