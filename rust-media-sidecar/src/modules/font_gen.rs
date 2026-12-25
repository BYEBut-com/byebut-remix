//! Font Generation Module — Vector SVG typography & CSS font-pairing generator.
//!
//! Produces crisp SVG specimen cards, CSS @import / variable-font tokens, and
//! deterministic typographic metrics without heavy GPU font diffusion models.

use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Deserialize)]
pub struct FontGenRequest {
    pub brand_name: String,
    #[serde(default = "default_style")]
    pub style: String, // "geometric" | "serif" | "display" | "mono"
    #[serde(default = "default_color")]
    pub color: String,
}

fn default_style() -> String {
    "geometric".to_string()
}
fn default_color() -> String {
    "#0F172A".to_string()
}

#[derive(Debug, Serialize)]
pub struct FontGenResponse {
    pub success: bool,
    pub font_family: String,
    pub google_fonts_import: String,
    pub svg_specimen: String,
    pub css_variables: String,
    pub latency_ms: u64,
    pub engine: String,
}

pub fn generate_font_specimen(req: &FontGenRequest) -> Result<FontGenResponse, String> {
    if req.brand_name.trim().is_empty() {
        return Err("brand_name cannot be empty".to_string());
    }
    let start = Instant::now();
    let style = req.style.to_lowercase();

    let (family, weight, tracking) = match style.as_str() {
        "serif" => ("Playfair Display", "700", "-0.02em"),
        "display" => ("Space Grotesk", "700", "-0.03em"),
        "mono" => ("JetBrains Mono", "600", "0.02em"),
        _ => ("Plus Jakarta Sans", "700", "-0.02em"),
    };

    let escaped = req
        .brand_name
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");

    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="600" height="160" viewBox="0 0 600 160">
  <rect width="600" height="160" rx="12" fill="#F8FAFC"/>
  <text x="300" y="95" text-anchor="middle" font-family="{family}, sans-serif" font-weight="{weight}" font-size="44" letter-spacing="{tracking}" fill="{color}">{escaped}</text>
</svg>"##,
        family = family,
        weight = weight,
        tracking = tracking,
        color = req.color,
        escaped = escaped
    );

    let import_url = format!(
        "@import url('https://fonts.googleapis.com/css2?family={}:wght@400;600;700&display=swap');",
        family.replace(' ', "+")
    );
    let css_vars = format!(
        ":root {{ --font-brand: '{}', sans-serif; --font-tracking: {}; }}",
        family, tracking
    );

    Ok(FontGenResponse {
        success: true,
        font_family: family.to_string(),
        google_fonts_import: import_url,
        svg_specimen: svg,
        css_variables: css_vars,
        latency_ms: start.elapsed().as_millis() as u64,
        engine: "bsre_typography_svg".to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_font_specimen() {
        let req = FontGenRequest {
            brand_name: "ByeBut Studio".to_string(),
            style: "display".to_string(),
            color: "#111827".to_string(),
        };
        let res = generate_font_specimen(&req).unwrap();
        assert!(res.success);
        assert_eq!(res.font_family, "Space Grotesk");
        assert!(res.svg_specimen.contains("ByeBut Studio"));
    }
}
