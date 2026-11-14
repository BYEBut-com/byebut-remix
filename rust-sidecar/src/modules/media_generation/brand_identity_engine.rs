// brand_identity_engine.rs
//! Brand Identity Engine (BISE) - Síntesis de identidad de marca completa
//!
//! Motor determinístico para generar identidad de marca completa basada en nombre/descripción:
//! - Logo PNG determinístico (usando SovereignRenderEngine)
//! - Color palette WCAG AA compliant (light/dark mode)
//! - Typography matching por dominio semántico
//! - UI theme (theme.json + CSS variables)
//!
//! Cero dependencias de APIs externas - 100% Rust local

use image::{ImageBuffer, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::time::Instant;
use tracing::{info, warn};

// ============================================================================
// TIPOS PÚBLICOS
// ============================================================================

/// Solicitud de generación de identidad de marca
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrandRequest {
    pub app_name: String,
    pub description: String,
    pub domain: String, // wellness, fitness, finance, tech, gaming, corporate, etc.
    pub style_preference: Option<String>, // minimal, modern, playful, corporate
}

/// Identidad de marca completa generada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrandIdentity {
    pub logo_bytes: Vec<u8>,
    pub color_palette: ColorPalette,
    pub typography: TypographyConfig,
    pub ui_theme: UITheme,
    pub generation_time_ms: u64,
}

/// Paleta de colores WCAG AA compliant
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColorPalette {
    pub primary: String,    // Hex
    pub secondary: String,  // Hex
    pub accent: String,     // Hex
    pub background: String, // Hex
    pub text: String,       // Hex
    pub light_mode: LightModePalette,
    pub dark_mode: DarkModePalette,
}

/// Paleta modo claro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LightModePalette {
    pub background: String,
    pub surface: String,
    pub text_primary: String,
    pub text_secondary: String,
    pub border: String,
}

/// Paleta modo oscuro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DarkModePalette {
    pub background: String,
    pub surface: String,
    pub text_primary: String,
    pub text_secondary: String,
    pub border: String,
}

/// Configuración de tipografía
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypographyConfig {
    pub heading_font: String,
    pub body_font: String,
    pub font_weights: Vec<u32>,
    pub font_sizes: FontSizes,
}

/// Tamaños de fuente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FontSizes {
    pub xs: String,
    pub sm: String,
    pub base: String,
    pub lg: String,
    pub xl: String,
    #[serde(rename = "2xl")]
    pub xxl: String,
    #[serde(rename = "3xl")]
    pub xxxl: String,
    #[serde(rename = "4xl")]
    pub xxxxl: String,
}

/// UI theme completo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UITheme {
    pub theme_json: serde_json::Value,
    pub css_variables: String,
}

// ============================================================================
// DOMINIOS Y TIPOGRAFÍAS
// ============================================================================

/// Dominio de aplicación
#[derive(Debug, Clone, Copy, PartialEq)]
enum Domain {
    Wellness,
    Fitness,
    Finance,
    Tech,
    Gaming,
    Corporate,
    Education,
    Retail,
    Healthcare,
    Social,
    Creative,
    Default,
}

impl Domain {
    fn from_str(s: &str) -> Self {
        let s_lower = s.to_lowercase();
        match s_lower.as_str() {
            "wellness" | "health" | "meditation" | "yoga" => Domain::Wellness,
            "fitness" | "sports" | "gym" | "workout" => Domain::Fitness,
            "finance" | "banking" | "investment" | "crypto" => Domain::Finance,
            "tech" | "software" | "startup" | "dev" => Domain::Tech,
            "gaming" | "esports" | "game" => Domain::Gaming,
            "corporate" | "business" | "enterprise" => Domain::Corporate,
            "education" | "learning" | "school" | "university" => Domain::Education,
            "retail" | "ecommerce" | "shopping" => Domain::Retail,
            "healthcare" | "medical" | "clinic" => Domain::Healthcare,
            "social" | "community" | "network" => Domain::Social,
            "creative" | "design" | "art" => Domain::Creative,
            _ => Domain::Default,
        }
    }

    fn typography(&self) -> TypographyConfig {
        match self {
            Domain::Wellness => TypographyConfig {
                heading_font: "Inter".to_string(),
                body_font: "Inter".to_string(),
                font_weights: vec![400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Fitness => TypographyConfig {
                heading_font: "Montserrat".to_string(),
                body_font: "Roboto".to_string(),
                font_weights: vec![400, 600, 700, 900],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Finance => TypographyConfig {
                heading_font: "Playfair Display".to_string(),
                body_font: "Lato".to_string(),
                font_weights: vec![300, 400, 500, 600],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Tech => TypographyConfig {
                heading_font: "SF Pro Display".to_string(),
                body_font: "JetBrains Mono".to_string(),
                font_weights: vec![400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Gaming => TypographyConfig {
                heading_font: "Poppins".to_string(),
                body_font: "Montserrat".to_string(),
                font_weights: vec![500, 600, 700, 800],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Corporate => TypographyConfig {
                heading_font: "Helvetica Neue".to_string(),
                body_font: "Arial".to_string(),
                font_weights: vec![300, 400, 500, 600],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Education => TypographyConfig {
                heading_font: "Merriweather".to_string(),
                body_font: "Open Sans".to_string(),
                font_weights: vec![400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Retail => TypographyConfig {
                heading_font: "Oswald".to_string(),
                body_font: "Roboto".to_string(),
                font_weights: vec![400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Healthcare => TypographyConfig {
                heading_font: "Source Sans Pro".to_string(),
                body_font: "Open Sans".to_string(),
                font_weights: vec![300, 400, 500, 600],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Social => TypographyConfig {
                heading_font: "Nunito".to_string(),
                body_font: "Lato".to_string(),
                font_weights: vec![400, 600, 700, 800],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Creative => TypographyConfig {
                heading_font: "Comfortaa".to_string(),
                body_font: "Quicksand".to_string(),
                font_weights: vec![300, 400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
            Domain::Default => TypographyConfig {
                heading_font: "Inter".to_string(),
                body_font: "Inter".to_string(),
                font_weights: vec![400, 500, 600, 700],
                font_sizes: FontSizes {
                    xs: "0.75rem".to_string(),
                    sm: "0.875rem".to_string(),
                    base: "1rem".to_string(),
                    lg: "1.125rem".to_string(),
                    xl: "1.25rem".to_string(),
                    xxl: "1.5rem".to_string(),
                    xxxl: "1.875rem".to_string(),
                    xxxxl: "2.25rem".to_string(),
                },
            },
        }
    }
}

// ============================================================================
// GENERACIÓN DE PALETA DE COLORES
// ============================================================================

/// Genera paleta de colores determinística basada en hash del nombre
fn generate_color_palette(name: &str, domain: Domain) -> ColorPalette {
    let hash = hash_string(name);

    // Generar colores base usando HSL
    let primary_hue = (hash % 360) as f32 / 360.0;
    let secondary_hue = ((hash + 120) % 360) as f32 / 360.0;
    let accent_hue = ((hash + 240) % 360) as f32 / 360.0;

    // Ajustar saturación y luminosidad según dominio
    let (saturation, lightness) = match domain {
        Domain::Wellness => (0.6, 0.5),
        Domain::Fitness => (0.8, 0.5),
        Domain::Finance => (0.4, 0.3),
        Domain::Tech => (0.7, 0.5),
        Domain::Gaming => (0.9, 0.5),
        Domain::Corporate => (0.3, 0.4),
        Domain::Education => (0.6, 0.5),
        Domain::Retail => (0.8, 0.6),
        Domain::Healthcare => (0.5, 0.6),
        Domain::Social => (0.7, 0.6),
        Domain::Creative => (0.85, 0.55),
        Domain::Default => (0.6, 0.5),
    };

    let primary = hsl_to_hex(primary_hue, saturation, lightness);
    let secondary = hsl_to_hex(secondary_hue, saturation * 0.8, lightness + 0.1);
    let accent = hsl_to_hex(accent_hue, saturation * 0.9, lightness - 0.1);
    let background = hsl_to_hex(0.0, 0.0, 0.98);
    let text = hsl_to_hex(0.0, 0.0, 0.1);

    // Modo claro
    let light_mode = LightModePalette {
        background: "#FFFFFF".to_string(),
        surface: "#F8F9FA".to_string(),
        text_primary: "#212529".to_string(),
        text_secondary: "#6C757D".to_string(),
        border: "#DEE2E6".to_string(),
    };

    // Modo oscuro
    let dark_mode = DarkModePalette {
        background: "#121212".to_string(),
        surface: "#1E1E1E".to_string(),
        text_primary: "#E0E0E0".to_string(),
        text_secondary: "#A0A0A0".to_string(),
        border: "#333333".to_string(),
    };

    ColorPalette {
        primary,
        secondary,
        accent,
        background,
        text,
        light_mode,
        dark_mode,
    }
}

/// Hash determinístico de string
fn hash_string(s: &str) -> u64 {
    s.bytes().fold(0u64, |acc, b| {
        acc.wrapping_mul(6364136223846793005u64)
            .wrapping_add(b as u64 + 1)
    })
}

/// Convierte HSL a hex string
fn hsl_to_hex(h: f32, s: f32, l: f32) -> String {
    let (r, g, b) = hsl_to_rgb(h, s, l);
    format!("#{:02X}{:02X}{:02X}", r, g, b)
}

/// Convierte HSL (0.0-1.0) a RGB u8
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (u8, u8, u8) {
    if s < 0.001 {
        let v = (l * 255.0) as u8;
        return (v, v, v);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    let r = hue_to_rgb(p, q, h + 1.0 / 3.0);
    let g = hue_to_rgb(p, q, h);
    let b = hue_to_rgb(p, q, h - 1.0 / 3.0);
    ((r * 255.0) as u8, (g * 255.0) as u8, (b * 255.0) as u8)
}

fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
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
}

/// Calcula contraste WCAG AA entre dos colores hex
fn calculate_contrast(foreground: &str, background: &str) -> f32 {
    let fg_lum = relative_luminance(foreground);
    let bg_lum = relative_luminance(background);

    let lighter = fg_lum.max(bg_lum);
    let darker = fg_lum.min(bg_lum);

    (lighter + 0.05) / (darker + 0.05)
}

/// Calcula luminancia relativa WCAG
fn relative_luminance(hex: &str) -> f32 {
    let hex = hex.trim_start_matches('#');
    let r = u8::from_str_radix(&hex[0..2], 16).unwrap_or(0) as f32 / 255.0;
    let g = u8::from_str_radix(&hex[2..4], 16).unwrap_or(0) as f32 / 255.0;
    let b = u8::from_str_radix(&hex[4..6], 16).unwrap_or(0) as f32 / 255.0;

    let r_lin = if r <= 0.03928 {
        r / 12.92
    } else {
        ((r + 0.055) / 1.055).powf(2.4)
    };
    let g_lin = if g <= 0.03928 {
        g / 12.92
    } else {
        ((g + 0.055) / 1.055).powf(2.4)
    };
    let b_lin = if b <= 0.03928 {
        b / 12.92
    } else {
        ((b + 0.055) / 1.055).powf(2.4)
    };

    0.2126 * r_lin + 0.7152 * g_lin + 0.0722 * b_lin
}

/// Verifica WCAG AA compliance
fn check_wcag_aa(text_color: &str, background: &str, is_large_text: bool) -> bool {
    let contrast = calculate_contrast(text_color, background);
    let threshold = if is_large_text { 3.0 } else { 4.5 };
    contrast >= threshold
}

// ============================================================================
// GENERACIÓN DE LOGO
// ============================================================================

/// Genera logo PNG determinístico desde el nombre de la app
fn generate_logo(name: &str, domain: Domain, palette: &ColorPalette) -> Vec<u8> {
    let width = 512u32;
    let height = 512u32;
    let hash = hash_string(name);

    let mut img: RgbaImage = ImageBuffer::new(width, height);

    // Obtener colores de la paleta
    let primary_rgb = hex_to_rgb(&palette.primary);
    let secondary_rgb = hex_to_rgb(&palette.secondary);
    let accent_rgb = hex_to_rgb(&palette.accent);

    // Fondo gradiente
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / width as f32;
        let fy = y as f32 / height as f32;

        // Gradiente radial
        let cx = 0.5;
        let cy = 0.5;
        let dist = ((fx - cx).powi(2) + (fy - cy).powi(2)).sqrt();
        let blend = (dist * std::f32::consts::PI).sin().abs().clamp(0.0, 1.0);

        let r = (primary_rgb.0 as f32 * blend + secondary_rgb.0 as f32 * (1.0 - blend)) as u8;
        let g = (primary_rgb.1 as f32 * blend + secondary_rgb.1 as f32 * (1.0 - blend)) as u8;
        let b = (primary_rgb.2 as f32 * blend + secondary_rgb.2 as f32 * (1.0 - blend)) as u8;

        *pixel = Rgba([r, g, b, 255]);
    }

    // Geometría basada en dominio
    let accent_array = [accent_rgb.0, accent_rgb.1, accent_rgb.2, 255];
    match domain {
        Domain::Wellness => {
            // Círculo concéntrico suave
            draw_circle(&mut img, 256, 256, 180, accent_array, 4);
            draw_circle(&mut img, 256, 256, 120, [255, 255, 255, 200], 3);
        }
        Domain::Fitness => {
            // Triángulo dinámico
            draw_triangle(&mut img, 256, 256, 200, accent_array, 6);
        }
        Domain::Finance => {
            // Cuadrado con esquinas redondeadas
            draw_rounded_rect(&mut img, 156, 156, 200, 200, 40, accent_array, 5);
        }
        Domain::Tech => {
            // Hexágono
            draw_hexagon(&mut img, 256, 256, 180, accent_array, 5);
        }
        Domain::Gaming => {
            // Estrella
            draw_star(&mut img, 256, 256, 180, accent_array, 5);
        }
        Domain::Corporate => {
            // Rombo
            draw_diamond(&mut img, 256, 256, 180, accent_array, 5);
        }
        _ => {
            // Círculo por defecto
            draw_circle(&mut img, 256, 256, 180, accent_array, 5);
        }
    }

    // Iniciales del nombre
    let initials: String = name
        .split_whitespace()
        .filter_map(|w| w.chars().next())
        .collect::<String>()
        .to_uppercase();

    if !initials.is_empty() {
        draw_text_centered(&mut img, &initials, 256, 256, [255, 255, 255, 255], 48);
    }

    // Convertir a PNG bytes
    let mut buffer = Cursor::new(Vec::new());
    img.write_to(&mut buffer, image::ImageFormat::Png).unwrap();
    buffer.into_inner()
}

fn hex_to_rgb(hex: &str) -> (u8, u8, u8) {
    let hex = hex.trim_start_matches('#');
    let r = u8::from_str_radix(&hex[0..2], 16).unwrap_or(0);
    let g = u8::from_str_radix(&hex[2..4], 16).unwrap_or(0);
    let b = u8::from_str_radix(&hex[4..6], 16).unwrap_or(0);
    (r, g, b)
}

fn draw_circle(img: &mut RgbaImage, cx: i32, cy: i32, radius: i32, color: [u8; 4], width: i32) {
    for angle in 0..360 {
        let rad = angle as f32 * std::f32::consts::PI / 180.0;
        for w in 0..width {
            let r = radius - w;
            let x = cx + (rad.cos() * r as f32) as i32;
            let y = cy + (rad.sin() * r as f32) as i32;
            if x >= 0 && y >= 0 && x < img.width() as i32 && y < img.height() as i32 {
                img.put_pixel(x as u32, y as u32, Rgba(color));
            }
        }
    }
}

fn draw_triangle(img: &mut RgbaImage, cx: i32, cy: i32, size: i32, color: [u8; 4], width: i32) {
    let points = [
        (cx, cy - size),
        (cx - size, cy + size),
        (cx + size, cy + size),
    ];
    draw_polygon(img, &points, color, width);
}

fn draw_rounded_rect(
    img: &mut RgbaImage,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    radius: i32,
    color: [u8; 4],
    width: i32,
) {
    // Dibujar rectángulo simple con borde
    for i in 0..width {
        for px in x..x + w {
            img.put_pixel(px as u32, (y + i) as u32, Rgba(color));
            img.put_pixel(px as u32, (y + h - i - 1) as u32, Rgba(color));
        }
        for py in y..y + h {
            img.put_pixel((x + i) as u32, py as u32, Rgba(color));
            img.put_pixel((x + w - i - 1) as u32, py as u32, Rgba(color));
        }
    }
}

fn draw_hexagon(img: &mut RgbaImage, cx: i32, cy: i32, radius: i32, color: [u8; 4], width: i32) {
    let mut points = Vec::new();
    for i in 0..6 {
        let angle = (i as f32 * 60.0 - 30.0) * std::f32::consts::PI / 180.0;
        let x = cx + (angle.cos() * radius as f32) as i32;
        let y = cy + (angle.sin() * radius as f32) as i32;
        points.push((x, y));
    }
    draw_polygon(img, &points, color, width);
}

fn draw_star(img: &mut RgbaImage, cx: i32, cy: i32, radius: i32, color: [u8; 4], width: i32) {
    let mut points = Vec::new();
    for i in 0..10 {
        let angle = (i as f32 * 36.0 - 90.0) * std::f32::consts::PI / 180.0;
        let r = if i % 2 == 0 { radius } else { radius / 2 };
        let x = cx + (angle.cos() * r as f32) as i32;
        let y = cy + (angle.sin() * r as f32) as i32;
        points.push((x, y));
    }
    draw_polygon(img, &points, color, width);
}

fn draw_diamond(img: &mut RgbaImage, cx: i32, cy: i32, size: i32, color: [u8; 4], width: i32) {
    let points = [
        (cx, cy - size),
        (cx + size, cy),
        (cx, cy + size),
        (cx - size, cy),
    ];
    draw_polygon(img, &points, color, width);
}

fn draw_polygon(img: &mut RgbaImage, points: &[(i32, i32)], color: [u8; 4], width: i32) {
    for i in 0..points.len() {
        let (x1, y1) = points[i];
        let (x2, y2) = points[(i + 1) % points.len()];
        draw_line(img, x1, y1, x2, y2, color, width);
    }
}

fn draw_line(img: &mut RgbaImage, x1: i32, y1: i32, x2: i32, y2: i32, color: [u8; 4], width: i32) {
    let dx = (x2 - x1).abs();
    let dy = (y2 - y1).abs();
    let sx = if x1 < x2 { 1 } else { -1 };
    let sy = if y1 < y2 { 1 } else { -1 };
    let mut err = dx - dy;

    let mut x = x1;
    let mut y = y1;

    loop {
        for w in -(width / 2)..=(width / 2) {
            for wx in -(width / 2)..=(width / 2) {
                let px = x + wx;
                let py = y + w;
                if px >= 0 && py >= 0 && px < img.width() as i32 && py < img.height() as i32 {
                    img.put_pixel(px as u32, py as u32, Rgba(color));
                }
            }
        }

        if x == x2 && y == y2 {
            break;
        }
        let e2 = 2 * err;
        if e2 > -dy {
            err -= dy;
            x += sx;
        }
        if e2 < dx {
            err += dx;
            y += sy;
        }
    }
}

fn draw_text_centered(
    img: &mut RgbaImage,
    text: &str,
    cx: i32,
    cy: i32,
    color: [u8; 4],
    scale: u32,
) {
    let total_width = text.len() as i32 * (6 * scale as i32); // 6 = char width + spacing
    let start_x = cx - total_width / 2;
    let start_y = cy - (7 * scale as i32) / 2;

    for (i, ch) in text.chars().enumerate() {
        let bm = char_bitmap_5x7(ch);
        for (row, bits) in bm.iter().enumerate() {
            for col in 0..5usize {
                if (bits >> (4 - col)) & 1 == 1 {
                    let px = start_x + (i as i32 * (6 * scale as i32)) + col as i32 * scale as i32;
                    let py = start_y + row as i32 * scale as i32;
                    for sy in 0..scale as i32 {
                        for sx in 0..scale as i32 {
                            let fx = px + sx;
                            let fy = py + sy;
                            if fx >= 0
                                && fy >= 0
                                && fx < img.width() as i32
                                && fy < img.height() as i32
                            {
                                img.put_pixel(fx as u32, fy as u32, Rgba(color));
                            }
                        }
                    }
                }
            }
        }
    }
}

fn char_bitmap_5x7(c: char) -> [u8; 7] {
    match c {
        'A' => [0x0E, 0x11, 0x1F, 0x11, 0x11, 0x00, 0x00],
        'B' => [0x1E, 0x11, 0x1E, 0x11, 0x1E, 0x00, 0x00],
        'C' => [0x0E, 0x11, 0x10, 0x11, 0x0E, 0x00, 0x00],
        'D' => [0x1E, 0x09, 0x09, 0x09, 0x1E, 0x00, 0x00],
        'E' => [0x1F, 0x10, 0x1E, 0x10, 0x1F, 0x00, 0x00],
        'F' => [0x1F, 0x10, 0x1E, 0x10, 0x10, 0x00, 0x00],
        'G' => [0x0E, 0x10, 0x13, 0x11, 0x0E, 0x00, 0x00],
        'H' => [0x11, 0x11, 0x1F, 0x11, 0x11, 0x00, 0x00],
        'I' => [0x0E, 0x04, 0x04, 0x04, 0x0E, 0x00, 0x00],
        'J' => [0x07, 0x02, 0x02, 0x12, 0x0C, 0x00, 0x00],
        'K' => [0x11, 0x12, 0x1C, 0x12, 0x11, 0x00, 0x00],
        'L' => [0x10, 0x10, 0x10, 0x10, 0x1F, 0x00, 0x00],
        'M' => [0x11, 0x1B, 0x15, 0x11, 0x11, 0x00, 0x00],
        'N' => [0x11, 0x19, 0x15, 0x13, 0x11, 0x00, 0x00],
        'O' => [0x0E, 0x11, 0x11, 0x11, 0x0E, 0x00, 0x00],
        'P' => [0x1E, 0x11, 0x1E, 0x10, 0x10, 0x00, 0x00],
        'Q' => [0x0E, 0x11, 0x11, 0x13, 0x0F, 0x00, 0x00],
        'R' => [0x1E, 0x11, 0x1E, 0x12, 0x11, 0x00, 0x00],
        'S' => [0x0E, 0x10, 0x0E, 0x01, 0x0E, 0x00, 0x00],
        'T' => [0x1F, 0x04, 0x04, 0x04, 0x04, 0x00, 0x00],
        'U' => [0x11, 0x11, 0x11, 0x11, 0x0E, 0x00, 0x00],
        'V' => [0x11, 0x11, 0x11, 0x0A, 0x04, 0x00, 0x00],
        'W' => [0x11, 0x11, 0x15, 0x1B, 0x11, 0x00, 0x00],
        'X' => [0x11, 0x0A, 0x04, 0x0A, 0x11, 0x00, 0x00],
        'Y' => [0x11, 0x0A, 0x04, 0x04, 0x04, 0x00, 0x00],
        'Z' => [0x1F, 0x02, 0x04, 0x08, 0x1F, 0x00, 0x00],
        '0' => [0x0E, 0x11, 0x15, 0x11, 0x0E, 0x00, 0x00],
        '1' => [0x04, 0x0C, 0x04, 0x04, 0x0E, 0x00, 0x00],
        '2' => [0x0E, 0x11, 0x06, 0x08, 0x1F, 0x00, 0x00],
        '3' => [0x0E, 0x11, 0x06, 0x11, 0x0E, 0x00, 0x00],
        '4' => [0x02, 0x06, 0x0A, 0x1F, 0x02, 0x00, 0x00],
        '5' => [0x1F, 0x10, 0x1E, 0x01, 0x1E, 0x00, 0x00],
        '6' => [0x0E, 0x10, 0x1E, 0x11, 0x0E, 0x00, 0x00],
        '7' => [0x1F, 0x01, 0x02, 0x04, 0x08, 0x00, 0x00],
        '8' => [0x0E, 0x11, 0x0E, 0x11, 0x0E, 0x00, 0x00],
        '9' => [0x0E, 0x11, 0x0F, 0x01, 0x0E, 0x00, 0x00],
        _ => [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
    }
}

// ============================================================================
// GENERACIÓN DE UI THEME
// ============================================================================

/// Genera theme.json y CSS variables
fn generate_ui_theme(palette: &ColorPalette, typography: &TypographyConfig) -> UITheme {
    // theme.json
    let theme_json = serde_json::json!({
        "name": "Generated Brand Theme",
        "version": "1.0.0",
        "colors": {
            "primary": palette.primary,
            "secondary": palette.secondary,
            "accent": palette.accent,
            "background": palette.background,
            "text": palette.text,
            "light": palette.light_mode,
            "dark": palette.dark_mode
        },
        "typography": {
            "headingFont": typography.heading_font,
            "bodyFont": typography.body_font,
            "fontWeights": typography.font_weights,
            "fontSizes": typography.font_sizes
        }
    });

    // CSS variables
    let css_variables = format!(
        r#"/* Generated Brand Theme CSS Variables */
:root {{
    /* Colors */
    --color-primary: {};
    --color-secondary: {};
    --color-accent: {};
    --color-background: {};
    --color-text: {};
    
    /* Light Mode */
    --light-background: {};
    --light-surface: {};
    --light-text-primary: {};
    --light-text-secondary: {};
    --light-border: {};
    
    /* Dark Mode */
    --dark-background: {};
    --dark-surface: {};
    --dark-text-primary: {};
    --dark-text-secondary: {};
    --dark-border: {};
    
    /* Typography */
    --font-heading: '{}';
    --font-body: '{}';
    
    /* Font Sizes */
    --text-xs: {};
    --text-sm: {};
    --text-base: {};
    --text-lg: {};
    --text-xl: {};
    --text-2xl: {};
    --text-3xl: {};
    --text-4xl: {};
    
    /* Font Weights */
    --font-light: {};
    --font-normal: {};
    --font-medium: {};
    --font-semibold: {};
    --font-bold: {};
}}

@media (prefers-color-scheme: dark) {{
    :root {{
        --color-background: var(--dark-background);
        --color-text: var(--dark-text-primary);
    }}
}}"#,
        palette.primary,
        palette.secondary,
        palette.accent,
        palette.background,
        palette.text,
        palette.light_mode.background,
        palette.light_mode.surface,
        palette.light_mode.text_primary,
        palette.light_mode.text_secondary,
        palette.light_mode.border,
        palette.dark_mode.background,
        palette.dark_mode.surface,
        palette.dark_mode.text_primary,
        palette.dark_mode.text_secondary,
        palette.dark_mode.border,
        typography.heading_font,
        typography.body_font,
        typography.font_sizes.xs,
        typography.font_sizes.sm,
        typography.font_sizes.base,
        typography.font_sizes.lg,
        typography.font_sizes.xl,
        typography.font_sizes.xxl,
        typography.font_sizes.xxxl,
        typography.font_sizes.xxxxl,
        typography
            .font_weights
            .iter()
            .find(|&&w| w == 300)
            .unwrap_or(&400),
        typography
            .font_weights
            .iter()
            .find(|&&w| w == 400)
            .unwrap_or(&400),
        typography
            .font_weights
            .iter()
            .find(|&&w| w == 500)
            .unwrap_or(&500),
        typography
            .font_weights
            .iter()
            .find(|&&w| w == 600)
            .unwrap_or(&600),
        typography
            .font_weights
            .iter()
            .find(|&&w| w == 700)
            .unwrap_or(&700)
    );

    UITheme {
        theme_json,
        css_variables,
    }
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

/// Genera identidad de marca completa
pub fn generate_brand_identity(request: &BrandRequest) -> BrandIdentity {
    let start = Instant::now();

    info!("Generating brand identity for: {}", request.app_name);

    // Parsear dominio
    let domain = Domain::from_str(&request.domain);

    // Generar paleta de colores
    let color_palette = generate_color_palette(&request.app_name, domain);

    // Verificar WCAG AA compliance
    let contrast_normal = check_wcag_aa(&color_palette.text, &color_palette.background, false);
    let contrast_large = check_wcag_aa(&color_palette.text, &color_palette.background, true);

    if !contrast_normal {
        warn!("Normal text contrast below WCAG AA threshold");
    }
    if !contrast_large {
        warn!("Large text contrast below WCAG AA threshold");
    }

    // Generar tipografía
    let typography = domain.typography();

    // Generar logo
    let logo_bytes = generate_logo(&request.app_name, domain, &color_palette);

    // Generar UI theme
    let ui_theme = generate_ui_theme(&color_palette, &typography);

    let generation_time_ms = start.elapsed().as_millis() as u64;

    info!("Brand identity generated in {}ms", generation_time_ms);

    BrandIdentity {
        logo_bytes,
        color_palette,
        typography,
        ui_theme,
        generation_time_ms,
    }
}

// ============================================================================
// TESTS UNITARIOS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_logo_generation() {
        let request = BrandRequest {
            app_name: "TestApp".to_string(),
            description: "Test description".to_string(),
            domain: "tech".to_string(),
            style_preference: Some("modern".to_string()),
        };

        let domain = Domain::from_str(&request.domain);
        let palette = generate_color_palette(&request.app_name, domain);
        let logo = generate_logo(&request.app_name, domain, &palette);

        assert!(!logo.is_empty(), "Logo should not be empty");
        assert!(logo.len() > 1000, "Logo should be substantial size");
    }

    #[test]
    fn test_color_palette_wcag_compliance() {
        let palette = generate_color_palette("TestApp", Domain::Tech);

        // Verificar contraste texto normal
        let contrast_normal = check_wcag_aa(&palette.text, &palette.background, false);
        assert!(contrast_normal, "Normal text should meet WCAG AA");

        // Verificar contraste texto grande
        let contrast_large = check_wcag_aa(&palette.text, &palette.background, true);
        assert!(contrast_large, "Large text should meet WCAG AA");

        // Verificar contraste en modo claro
        let light_contrast = check_wcag_aa(
            &palette.light_mode.text_primary,
            &palette.light_mode.background,
            false,
        );
        assert!(light_contrast, "Light mode text should meet WCAG AA");

        // Verificar contraste en modo oscuro
        let dark_contrast = check_wcag_aa(
            &palette.dark_mode.text_primary,
            &palette.dark_mode.background,
            false,
        );
        assert!(dark_contrast, "Dark mode text should meet WCAG AA");
    }

    #[test]
    fn test_typography_domain_matching() {
        let wellness = Domain::Wellness.typography();
        assert_eq!(wellness.heading_font, "Inter");
        assert_eq!(wellness.body_font, "Inter");

        let finance = Domain::Finance.typography();
        assert_eq!(finance.heading_font, "Playfair Display");
        assert_eq!(finance.body_font, "Lato");

        let tech = Domain::Tech.typography();
        assert_eq!(tech.heading_font, "SF Pro Display");
        assert_eq!(tech.body_font, "JetBrains Mono");

        let gaming = Domain::Gaming.typography();
        assert_eq!(gaming.heading_font, "Poppins");
        assert_eq!(gaming.body_font, "Montserrat");
    }

    #[test]
    fn test_determinism() {
        let request1 = BrandRequest {
            app_name: "DeterministicApp".to_string(),
            description: "Test".to_string(),
            domain: "tech".to_string(),
            style_preference: None,
        };

        let request2 = BrandRequest {
            app_name: "DeterministicApp".to_string(),
            description: "Test".to_string(),
            domain: "tech".to_string(),
            style_preference: None,
        };

        let identity1 = generate_brand_identity(&request1);
        let identity2 = generate_brand_identity(&request2);

        // Verificar que los logos sean idénticos
        assert_eq!(
            identity1.logo_bytes, identity2.logo_bytes,
            "Logos should be identical"
        );

        // Verificar que las paletas sean idénticas
        assert_eq!(
            identity1.color_palette.primary,
            identity2.color_palette.primary
        );
        assert_eq!(
            identity1.color_palette.secondary,
            identity2.color_palette.secondary
        );
        assert_eq!(
            identity1.color_palette.accent,
            identity2.color_palette.accent
        );

        // Verificar que la tipografía sea idéntica
        assert_eq!(
            identity1.typography.heading_font,
            identity2.typography.heading_font
        );
        assert_eq!(
            identity1.typography.body_font,
            identity2.typography.body_font
        );
    }

    #[test]
    fn test_different_names_generate_different_identities() {
        let request1 = BrandRequest {
            app_name: "AppOne".to_string(),
            description: "Test".to_string(),
            domain: "tech".to_string(),
            style_preference: None,
        };

        let request2 = BrandRequest {
            app_name: "AppTwo".to_string(),
            description: "Test".to_string(),
            domain: "tech".to_string(),
            style_preference: None,
        };

        let identity1 = generate_brand_identity(&request1);
        let identity2 = generate_brand_identity(&request2);

        // Verificar que los logos sean diferentes
        assert_ne!(
            identity1.logo_bytes, identity2.logo_bytes,
            "Logos should be different"
        );

        // Verificar que las paletas sean diferentes
        assert_ne!(
            identity1.color_palette.primary,
            identity2.color_palette.primary
        );
    }

    #[test]
    fn test_contrast_calculation() {
        // Negro sobre blanco - alto contraste
        let contrast = calculate_contrast("#000000", "#FFFFFF");
        assert!(contrast > 20.0, "Black on white should have high contrast");

        // Blanco sobre negro - alto contraste
        let contrast = calculate_contrast("#FFFFFF", "#000000");
        assert!(contrast > 20.0, "White on black should have high contrast");

        // Gris sobre gris - bajo contraste
        let contrast = calculate_contrast("#808080", "#909090");
        assert!(contrast < 2.0, "Similar grays should have low contrast");
    }

    #[test]
    fn test_hash_determinism() {
        let hash1 = hash_string("TestString");
        let hash2 = hash_string("TestString");
        let hash3 = hash_string("DifferentString");

        assert_eq!(hash1, hash2, "Same string should produce same hash");
        assert_ne!(
            hash1, hash3,
            "Different strings should produce different hashes"
        );
    }

    #[test]
    fn test_hsl_to_rgb_conversion() {
        let (r, g, b) = hsl_to_rgb(0.0, 0.0, 0.5); // Gris medio
        assert_eq!(r, g);
        assert_eq!(g, b);
        assert!(r > 100 && r < 150);

        let (r, g, b) = hsl_to_rgb(0.0, 1.0, 0.5); // Rojo puro
        assert!(r > 200);
        assert!(g < 50);
        assert!(b < 50);
    }

    #[test]
    fn test_domain_parsing() {
        assert_eq!(Domain::from_str("wellness"), Domain::Wellness);
        assert_eq!(Domain::from_str("fitness"), Domain::Fitness);
        assert_eq!(Domain::from_str("finance"), Domain::Finance);
        assert_eq!(Domain::from_str("tech"), Domain::Tech);
        assert_eq!(Domain::from_str("gaming"), Domain::Gaming);
        assert_eq!(Domain::from_str("corporate"), Domain::Corporate);
        assert_eq!(Domain::from_str("unknown"), Domain::Default);
    }
}
