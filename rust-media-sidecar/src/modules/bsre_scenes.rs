// bsre_scenes.rs
//! ByeBut Sovereign Scene Composer (BSSC)
//!
//! Escenas reconocibles compuestas por capas con profundidad (parallax).
//! Misma doctrina que byebut-kernel3d Composite: primitivas + transforms,
//! acá: capas + profundidad + cámara. Determinístico, sin APIs externas.
//!
//! Arquetipos:
//!   Space      — starfield + nebulosa FBM + planeta con anillos + meteoritos
//!   Landscape  — cielo + sol/luna + 3 cordilleras FBM + bosque + nubes
//!   City       — dusk sky + skyline procedural + ventanas + tráfico
//!   Ocean      — cielo + sol + oleaje + reflejo + velero
//!   Ui         — mockup de dashboard/app (navbar, sidebar, stat cards, charts)
//!   Poster     — composición tipográfica bold con halftone
//!   Abstract   — fallback: grid perspectiva + orbes + aurora

use image::{ImageBuffer, Rgba, RgbaImage};
use std::f32::consts::TAU;

use super::sovereign_render_engine::{
    blend_pixel, hsl_to_rgb, hash_2d, layer_text_overlay, SceneGraph, VisualTheme,
};

// ============================================================================
// TIPOS
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SceneArchetype {
    Space,
    Landscape,
    City,
    Ocean,
    Ui,
    Poster,
    Abstract,
}

impl SceneArchetype {
    pub fn name(&self) -> &'static str {
        match self {
            Self::Space => "space",
            Self::Landscape => "landscape",
            Self::City => "city",
            Self::Ocean => "ocean",
            Self::Ui => "ui",
            Self::Poster => "poster",
            Self::Abstract => "abstract",
        }
    }
}

/// Detecta el arquetipo desde el prompt (ES + EN) con fallback por tema/hash.
pub fn detect_archetype(prompt: &str, theme: VisualTheme, hash: u64) -> SceneArchetype {
    let p = prompt.to_lowercase();
    // Keywords cortas (≤3 chars) exigen límites de palabra para evitar
    // falsos positivos: "erp"⊂cyberpunk, "mar"⊂smart, "ola"⊂hola, "ui"⊂guide.
    let padded = format!(" {} ", p);
    let has = |words: &[&str]| {
        words.iter().any(|w| {
            if w.chars().count() <= 3 {
                padded.contains(&format!(" {} ", w))
            } else {
                p.contains(w)
            }
        })
    };

    // UI/app primero — es el caso de uso principal del Studio
    if has(&[
        "dashboard", "app", "aplicacion", "aplicación", "interface", "ui", "admin",
        "panel", "web", "landing", "login", "registro", "formulario", "sistema",
        "gestión", "gestion", "crm", "erp", "portal", "sitio", "website", "mockup",
        "software", "plataforma", "plataforma",
    ]) {
        return SceneArchetype::Ui;
    }
    if has(&[
        "poster", "cover", "banner", "flyer", "portada", "thumbnail", "miniatura",
        "titular", "headline",
    ]) {
        return SceneArchetype::Poster;
    }
    if has(&[
        "space", "cosmos", "galaxy", "galaxia", "star", "estrella", "nebula",
        "nebulosa", "planet", "planeta", "universe", "universo", "astro", "luna",
        "moon", "astronauta", "rocket", "cohete",
    ]) {
        return SceneArchetype::Space;
    }
    if has(&[
        "city", "ciudad", "urban", "skyline", "edificio", "building", "cyberpunk",
        "neon", "matrix", "tokio", "metropolis", "calle", "street", "night city",
    ]) {
        return SceneArchetype::City;
    }
    if has(&[
        "ocean", "sea", "water", "agua", "beach", "playa", "wave", "ola", "mar",
        "surf", "nadar", "isla", "island", "barco", "boat", "velero",
    ]) {
        return SceneArchetype::Ocean;
    }
    if has(&[
        "mountain", "montaña", "montana", "landscape", "paisaje", "nature", "naturaleza",
        "forest", "bosque", "tree", "arbol", "árbol", "sunset", "atardecer", "sunrise",
        "amanecer", "valley", "valle", "campo", "field", "hill", "colina", "river",
        "rio", "río", "lake", "lago", "desert", "desierto",
    ]) {
        return SceneArchetype::Landscape;
    }
    // Fallback por tema
    match theme {
        VisualTheme::Cosmic => SceneArchetype::Space,
        VisualTheme::Ocean => SceneArchetype::Ocean,
        VisualTheme::Nature => SceneArchetype::Landscape,
        VisualTheme::Cyberpunk => SceneArchetype::City,
        VisualTheme::Minimal => SceneArchetype::Poster,
        _ => {
            let archs = [
                SceneArchetype::Landscape,
                SceneArchetype::Space,
                SceneArchetype::Ocean,
                SceneArchetype::City,
                SceneArchetype::Abstract,
            ];
            archs[(hash % archs.len() as u64) as usize]
        }
    }
}

/// Título sanitizado para poster/UI (charset de la fuente bitmap 5x7).
pub fn sanitize_title(prompt: &str) -> String {
    let upper = prompt.to_uppercase();
    let mut out = String::new();
    for ch in upper.chars() {
        let mapped = match ch {
            'Á' | 'À' | 'Ä' | 'Â' => 'A',
            'É' | 'È' | 'Ë' | 'Ê' => 'E',
            'Í' | 'Ì' | 'Ï' | 'Î' => 'I',
            'Ó' | 'Ò' | 'Ö' | 'Ô' => 'O',
            'Ú' | 'Ù' | 'Ü' | 'Û' => 'U',
            'Ñ' => 'N',
            '—' | '–' | '‐' | '‑' => '-',
            c if c.is_ascii_alphanumeric() || " .,:;!?-_/()".contains(c) => c,
            _ => ' ',
        };
        out.push(mapped);
    }
    let collapsed: String = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.chars().count() > 30 {
        let cut: String = collapsed.chars().take(30).collect();
        format!("{}", cut.trim_end())
    } else {
        collapsed
    }
}

// ============================================================================
// HELPERS DE DIBUJO
// ============================================================================

#[inline]
fn put(img: &mut RgbaImage, x: i32, y: i32, c: Rgba<u8>) {
    if x >= 0 && y >= 0 && x < img.width() as i32 && y < img.height() as i32 {
        let p = img.get_pixel_mut(x as u32, y as u32);
        *p = blend_pixel(*p, c, 1.0);
    }
}

fn fill_rect(img: &mut RgbaImage, x0: i32, y0: i32, x1: i32, y1: i32, c: Rgba<u8>) {
    for y in y0.max(0)..y1.min(img.height() as i32) {
        for x in x0.max(0)..x1.min(img.width() as i32) {
            put(img, x, y, c);
        }
    }
}

fn fill_rounded_rect(
    img: &mut RgbaImage,
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
    radius: i32,
    c: Rgba<u8>,
) {
    for y in y0..y1 {
        for x in x0..x1 {
            let dx = if x < x0 + radius {
                x0 + radius - x
            } else if x > x1 - radius - 1 {
                x - (x1 - radius - 1)
            } else {
                0
            };
            let dy = if y < y0 + radius {
                y0 + radius - y
            } else if y > y1 - radius - 1 {
                y - (y1 - radius - 1)
            } else {
                0
            };
            if dx * dx + dy * dy <= radius * radius || (dx == 0 || dy == 0) {
                put(img, x, y, c);
            }
        }
    }
}

/// Círculo con falloff radial suave (glow / orbe / planeta base).
fn fill_circle_soft(
    img: &mut RgbaImage,
    cx: f32,
    cy: f32,
    r: f32,
    inner: (f32, f32, f32),
    outer: (f32, f32, f32),
    inner_l: f32,
    outer_l: f32,
    alpha: f32,
) {
    let x0 = (cx - r - 1.0).max(0.0) as i32;
    let x1 = (cx + r + 1.0).min(img.width() as f32) as i32;
    let y0 = (cy - r - 1.0).max(0.0) as i32;
    let y1 = (cy + r + 1.0).min(img.height() as f32) as i32;
    for y in y0..y1 {
        for x in x0..x1 {
            let d = (((x as f32 + 0.5 - cx).powi(2) + (y as f32 + 0.5 - cy).powi(2)).sqrt()) / r;
            if d < 1.0 {
                let k = d * d; // falloff cuadrático
                let h = inner.0 * (1.0 - k) + outer.0 * k;
                let s = inner.1 * (1.0 - k) + outer.1 * k;
                let l = inner_l * (1.0 - k) + outer_l * k;
                let (r8, g8, b8) = hsl_to_rgb(h.fract().abs(), s.clamp(0.0, 1.0), l.clamp(0.0, 1.0));
                let a = (alpha * 255.0 * (1.0 - k * 0.6)) as u8;
                put(img, x, y, Rgba([r8, g8, b8, a]));
            }
        }
    }
}

/// Triángulo relleno (árboles, velas, play).
fn fill_tri(img: &mut RgbaImage, ax: f32, ay: f32, bx: f32, by: f32, cx: f32, cy: f32, c: Rgba<u8>) {
    let min_x = ax.min(bx).min(cx) as i32 - 1;
    let max_x = ax.max(bx).max(cx) as i32 + 1;
    let min_y = ay.min(by).min(cy) as i32 - 1;
    let max_y = ay.max(by).max(cy) as i32 + 1;
    let d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if d.abs() < 1e-6 {
        return;
    }
    for y in min_y..=max_y {
        for x in min_x..=max_x {
            let w0 = ((by - cy) * (x as f32 - cx) + (cx - bx) * (y as f32 - cy)) / d;
            let w1 = ((cy - ay) * (x as f32 - cx) + (ax - cx) * (y as f32 - cy)) / d;
            let w2 = 1.0 - w0 - w1;
            if w0 >= 0.0 && w1 >= 0.0 && w2 >= 0.0 {
                put(img, x, y, c);
            }
        }
    }
}

/// Ruido 1D determinístico para cordilleras/olas (FBM simple).
fn noise1(x: f32, seed: u64, octaves: u32) -> f32 {
    let mut v = 0.0f32;
    let mut amp = 0.5f32;
    let mut f = 1.0f32;
    for o in 0..octaves {
        let n = hash_2d((x * f * 8.0) as i64, o as i64 * 131 + seed as i64, seed);
        v += (n * 2.0 - 1.0) * amp;
        amp *= 0.5;
        f *= 2.0;
    }
    (v + 1.0) * 0.5
}

/// Proyección estéreo: `view` ∈ {-1, +1} desplaza capas según profundidad.
#[inline]
fn project(fx: f32, fy: f32, depth: f32, view: f32) -> (f32, f32) {
    // profundidad 0 = fondo (casi sin shift), 1 = primer plano (máximo)
    let shift = view * depth * 0.022;
    (fx - shift, fy)
}

// ============================================================================
// ENTRY POINT
// ============================================================================

/// Renderiza una escena reconocible. `view`: -1.0 ojo izq / +1.0 ojo der (estéreo).
pub(crate) fn render_scene(
    scene: &SceneGraph,
    archetype: SceneArchetype,
    view: f32,
    t: f32,
    width: u32,
    height: u32,
) -> RgbaImage {
    // anim_speed de la paleta escala todo el movimiento de la escena
    let ts = t * scene.palette.anim_speed;
    match archetype {
        SceneArchetype::Space => scene_space(scene, view, ts, width, height),
        SceneArchetype::Landscape => scene_landscape(scene, view, ts, width, height),
        SceneArchetype::City => scene_city(scene, view, ts, width, height),
        SceneArchetype::Ocean => scene_ocean(scene, view, ts, width, height),
        SceneArchetype::Ui => scene_ui(scene, view, ts, width, height),
        SceneArchetype::Poster => scene_poster(scene, view, ts, width, height),
        SceneArchetype::Abstract => scene_abstract(scene, view, ts, width, height),
    }
}

// ============================================================================
// SPACE — starfield + nebulosa + planeta
// ============================================================================

fn scene_space(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let pal = &scene.palette;
    let seed = scene.hash;
    let (bh, bs, bl) = pal.bg;
    let (ph, ps, pl) = pal.primary;
    let (sh, ss, sl) = pal.secondary;

    // Planeta: posición y radio determinísticos
    let px = 0.70 - view * 0.008;
    let py = 0.30;
    let pr = (w.min(h) as f32) * 0.22;
    let pcx = px * w as f32;
    let pcy = py * h as f32;
    let ring_tilt = 0.35;

    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;
        let (fx, fy) = project(fx, fy, 0.0, view);
        if fx < 0.0 || fx > 1.0 || fy < 0.0 || fy > 1.0 {
            *pixel = Rgba([0, 0, 0, 255]);
            continue;
        }

        // Gradiente vertical profundo
        let l = bl * 0.4 + fy * bl * 1.2;
        let (r, g, b) = hsl_to_rgb(bh, bs, l.clamp(0.01, 0.2));
        *pixel = Rgba([r, g, b, 255]);

        // Nebulosa: FBM low-freq tint
        let nz = noise1(fx * 3.0 + fy * 2.0, seed ^ 0x4E42, 4);
        let nz2 = noise1(fx * 5.0 - fy * 3.0, seed ^ 0x4E43, 3);
        let neb = ((nz * 0.6 + nz2 * 0.4 - 0.45) * 2.0).clamp(0.0, 1.0);
        if neb > 0.02 {
            let h = (ph + 0.55).fract();
            let (nr, ng, nb) = hsl_to_rgb(h, ps * 0.7, pl * 0.25 + neb * 0.30);
            let a = (neb * 175.0 * scene.palette.noise_intensity.clamp(0.2, 1.0)) as u8;
            *pixel = blend_pixel(*pixel, Rgba([nr, ng, nb, a]), 1.0);
        }

        // Estrellas: grid hash + twinkle
        let cell = 26.0f32;
        let gx = (fx * w as f32 / cell) as i64;
        let gy = (fy * h as f32 / cell) as i64;
        for dy in -1i64..=1 {
            for dx in -1i64..=1 {
                let cx = gx + dx;
                let cy = gy + dy;
                let hs = hash_2d(cx, cy, seed ^ 0x57A5);
                if hs < 0.16 {
                    // posición de la estrella dentro de la celda
                    let hx = hash_2d(cx, cy, seed ^ 0xA11CE);
                    let hy = hash_2d(cx.wrapping_mul(7), cy.wrapping_mul(13), seed ^ 0xBEEF);
                    let sx = (cx as f32 + 0.15 + hx * 0.7) * cell;
                    let sy = (cy as f32 + 0.15 + hy * 0.7) * cell;
                    let d = ((x as f32 - sx).powi(2) + (y as f32 - sy).powi(2)).sqrt();
                    let bright = (hs / 0.10).clamp(0.3, 1.0);
                    let tw = 0.6 + 0.4 * (t * 2.0 + hs * TAU).sin();
                    let sr = 0.8 + bright * 1.6;
                    if d < sr {
                        let fade = 1.0 - d / sr;
                        let lval = (0.55 + bright * 0.4) * tw;
                        let (r, g, b) = hsl_to_rgb(hx.fract(), 0.4, lval.clamp(0.0, 1.0));
                        let a = (fade * 220.0 * tw) as u8;
                        *pixel = blend_pixel(*pixel, Rgba([r, g, b, a]), 1.0);
                    }
                }
            }
        }

        // Planeta (solo si pixel cerca)
        let dx = x as f32 - pcx;
        let dy = y as f32 - pcy;
        let dist = (dx * dx + dy * dy).sqrt();
        if dist < pr * 1.9 {
            // Anillo: elipse inclinada alrededor del planeta
            let rx = dx;
            let ry = (dy / ring_tilt) - pr * 0.9;
            let rd = (rx * rx + ry * ry).sqrt();
            let ring_r = pr * 1.55;
            let ring_w = pr * 0.10;
            let ring_d = (rd - ring_r).abs();
            let in_ring = ring_d < ring_w && rd > pr * 0.8;
            if in_ring {
                let fade = 1.0 - ring_d / ring_w;
                let (r, g, b) = hsl_to_rgb(sh, ss * 0.6, sl * 0.5 + 0.3);
                *pixel = blend_pixel(*pixel, Rgba([r, g, b, (fade * 200.0) as u8]), 1.0);
            } else if dist < pr {
                // Disco planetario: bandas latitudinales + limb darkening
                let lat = (dy / pr * 4.0).sin() * 0.5 + 0.5;
                let limb = (1.0 - dist / pr).sqrt();
                let h = ph * 0.7 + lat * 0.15;
                let l = (0.25 + lat * 0.35) * (0.4 + limb * 0.6);
                let (mut r, mut g, mut b) = hsl_to_rgb(h.fract(), ps * 0.8, l.clamp(0.05, 0.8));
                let night = ((dx + dy * 0.5) / pr * 0.5 + 0.5).clamp(0.0, 1.0);
                if night > 0.55 {
                    let dk = (1.0 - (night - 0.55) * 0.8).max(0.15);
                    r = (r as f32 * dk) as u8;
                    g = (g as f32 * dk) as u8;
                    b = (b as f32 * dk) as u8;
                }
                // Atmosfera: borde brillante
                let rim = if dist > pr * 0.88 { (dist - pr * 0.88) / (pr * 0.12) } else { 0.0 };
                let (ar, ag, ab) = hsl_to_rgb(ph, ps, 0.7);
                let ia = 1.0 - rim * 0.6;
                *pixel = Rgba([
                    (r as f32 * ia + ar as f32 * rim * 0.6) as u8,
                    (g as f32 * ia + ag as f32 * rim * 0.6) as u8,
                    (b as f32 * ia + ab as f32 * rim * 0.6) as u8,
                    255,
                ]);
            }
        }

    }

    // Meteorito periódico (una pasada — antes estaba dentro del loop de píxeles)
    let period = 3.7f32;
    let mt = (t % period) / period;
    if mt < 0.12 {
        let head = mt / 0.12;
        let sx = (0.15 + head * 0.55) * w as f32;
        let sy = (0.10 + head * 0.30) * h as f32;
        for k in 0..14 {
            let bx = sx - k as f32 * 6.0;
            let by = sy - k as f32 * 3.0;
            let fade = (1.0 - k as f32 / 14.0) * (1.0 - head) * 0.8;
            if fade > 0.05 {
                let xi = bx as i32;
                let yi = by as i32;
                if xi >= 0 && yi >= 0 && xi < w as i32 && yi < h as i32 {
                    let p = img.get_pixel_mut(xi as u32, yi as u32);
                    *p = blend_pixel(*p, Rgba([220, 230, 255, (fade * 200.0) as u8]), 1.0);
                }
            }
        }
    }
    img
}

// ============================================================================
// LANDSCAPE — cielo + sol/luna + cordilleras + bosque + nubes
// ============================================================================

fn scene_landscape(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let pal = &scene.palette;
    let seed = scene.hash;
    let (bh, bs, bl) = pal.bg;

    // Hora del día por hash: amanecer / día / atardecer / noche
    let day_phase = (seed % 4) as f32 / 3.0; // 0=amanecer 1=día 2=tarde 3=noche
    let is_night = day_phase > 0.6 && day_phase < 0.95;
    let horizon_y = (0.60 + ((seed >> 8) % 10) as f32 * 0.01) * h as f32;
    let sun_x = (0.25 + ((seed >> 16) % 50) as f32 / 100.0) * w as f32 - view * 14.0;
    let sun_y = horizon_y - h as f32 * (0.28 + day_phase * 0.1);

    // Cielo (pasada por pixel)
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;
        let (_, fy) = project(fx, fy, 0.0, view);
        if fy * h as f32 <= horizon_y {
            // gradiente cielo
            let k = (fy * h as f32 / horizon_y).clamp(0.0, 1.0);
            let (top_h, top_l) = if is_night {
                (0.65, 0.05 + k * 0.10)
            } else {
                (bh + 0.05, bl * 0.5 + k * (bl + 0.35))
            };
            let warm = (1.0 - k).powi(2) * if is_night { 0.0 } else { 0.9 };
            let h = top_h * (1.0 - warm) + 0.07 * warm; // naranja en horizonte
            let s = if is_night { 0.4 } else { bs * 0.8 + warm * 0.2 };
            let l = top_l.clamp(0.02, 0.85);
            let (r, g, b) = hsl_to_rgb(h.fract().abs(), s.clamp(0.0, 1.0), l);
            *pixel = Rgba([r, g, b, 255]);
        }
    }

    // Sol / luna con glow
    let (sx_h, sx_s, sx_l) = if is_night {
        (0.12, 0.3, 0.9) // luna pálida
    } else {
        (0.10, 0.95, 0.65) // sol cálido
    };
    fill_circle_soft(
        &mut img,
        sun_x,
        sun_y,
        h as f32 * 0.09,
        (sx_h, sx_s, sx_l),
        (sx_h, sx_s, sx_l * 0.6),
        sx_l,
        sx_l * 0.4,
        1.0,
    );
    fill_circle_soft(
        &mut img,
        sun_x,
        sun_y,
        h as f32 * 0.22,
        (sx_h, sx_s, sx_l),
        (sx_h, 0.0, sx_l),
        sx_l,
        sx_l * 0.3,
        0.25,
    );

    // Estrellas si es de noche (solo cielo)
    if is_night {
        for i in 0..140 {
            let hs = hash_2d(i as i64, 77, seed);
            let hx = hash_2d(i as i64 * 3, 78, seed);
            let hy = hash_2d(i as i64 * 5, 79, seed);
            let sx = hx * w as f32;
            let sy = hy * horizon_y * 0.9;
            let tw = 0.5 + 0.5 * (t * 2.5 + hs * TAU).sin();
            let r = 0.5 + hs * 1.4;
            let xi = sx as i32;
            let yi = sy as i32;
            for dy in -2i32..=2 {
                for dx in -2i32..=2 {
                    let d = ((dx * dx + dy * dy) as f32).sqrt();
                    if d < r {
                        let a = ((1.0 - d / r) * 200.0 * tw) as u8;
                        if xi + dx >= 0 && yi + dy >= 0 && xi + dx < w as i32 && yi + dy < h as i32 {
                            let p = img.get_pixel_mut((xi + dx) as u32, (yi + dy) as u32);
                            *p = blend_pixel(*p, Rgba([230, 235, 255, a]), 1.0);
                        }
                    }
                }
            }
        }
    }

    // Cordilleras: 3 capas con distinta profundidad → parallax
    let ridge_layers = [
        (0.0f32, 0.10f32, 0.55f32, 3u32, 0.45f32),  // lejana, azulada, suave
        (0.35, 0.16, 0.38, 4, 0.30),               // media
        (0.70, 0.22, 0.22, 5, 0.18),               // cercana, oscura
    ];
    for (li, &(depth, amp_frac, base_l, oct, haze)) in ridge_layers.iter().enumerate() {
        let _ = li;
        let base_y = horizon_y + h as f32 * 0.02;
        let amp = h as f32 * amp_frac;
        for x in 0..w {
            let fx = x as f32 / w as f32;
            let (fxp, _) = project(fx, 0.0, depth, view);
            let ridge = noise1(fxp * 2.2 + depth * 9.0, seed ^ (0xA11 + li as u64), oct);
            let top = base_y - ridge * amp - h as f32 * base_l * 0.4;
            // color por profundidad
            let hh = if is_night { 0.65 } else { bh * 0.6 + depth * 0.1 };
            let ll = (base_l * (1.0 - haze) + bl * haze * 0.4).clamp(0.03, 0.7);
            let (r, g, b) = hsl_to_rgb(hh.fract().abs(), (bs * 0.5).clamp(0.1, 0.8), ll);
            for y in (top as i32).max(0)..(base_y as i32 + h as i32 / 3) {
                if y < h as i32 && y >= top as i32 {
                    let p = img.get_pixel_mut(x, y as u32);
                    // niebla en la cresta lejana
                    let crest = ((y as f32 - top) / amp.max(1.0)).clamp(0.0, 1.0);
                    let a = (200.0 + crest * 55.0) as u8;
                    *p = blend_pixel(*p, Rgba([r, g, b, a]), 1.0);
                }
            }
        }
    }

    // Bosque en primer plano (triángulos determinísticos)
    let tree_color = {
        let (r, g, b) = hsl_to_rgb(0.35, 0.55, if is_night { 0.06 } else { 0.14 });
        Rgba([r, g, b, 255])
    };
    let trunk_color = {
        let (r, g, b) = hsl_to_rgb(0.07, 0.5, if is_night { 0.05 } else { 0.10 });
        Rgba([r, g, b, 255])
    };
    for i in 0..46 {
        let hs = hash_2d(i as i64 * 17, 5, seed);
        let hx = hash_2d(i as i64 * 31, 6, seed);
        let base_y = horizon_y + h as f32 * (0.30 + hs * 0.25);
        let tx = (hx * 1.1 - 0.05) * w as f32 - view * 26.0;
        let th = h as f32 * (0.03 + hash_2d(i as i64, 9, seed) * 0.05);
        let tw = th * 0.7;
        // copa: 2 triángulos
        fill_tri(&mut img, tx, base_y - th, tx - tw, base_y, tx + tw, base_y, tree_color);
        fill_tri(
            &mut img,
            tx,
            base_y - th * 1.7,
            tx - tw * 0.8,
            base_y - th * 0.5,
            tx + tw * 0.8,
            base_y - th * 0.5,
            tree_color,
        );
        fill_rect(
            &mut img,
            tx as i32 - 1,
            (base_y - th * 0.4) as i32,
            tx as i32 + 2,
            base_y as i32,
            trunk_color,
        );
    }

    // Nubes: blobs suaves a la deriva
    for c in 0..4 {
        let ch = hash_2d(c as i64, 42, seed);
        let cx = ((ch * 1.4 + t * 0.008 * (c as f32 + 1.0)) % 1.2 - 0.1) * w as f32;
        let cy = horizon_y * (0.15 + hash_2d(c as i64, 43, seed) * 0.45);
        let cw = w as f32 * (0.10 + hash_2d(c as i64, 44, seed) * 0.12);
        let chh = h as f32 * 0.02;
        fill_circle_soft(
            &mut img,
            cx,
            cy,
            cw * 0.5,
            (0.6, 0.2, 0.9),
            (0.6, 0.2, 0.7),
            0.9,
            0.75,
            0.30,
        );
        let _ = chh;
    }

    // Pájaros: pequeñas "v" en el cielo
    for b in 0..5 {
        let bh2 = hash_2d(b as i64, 55, seed);
        let bx = (bh2 * 1.2 + t * 0.01) % 1.0 * w as f32;
        let by = horizon_y * (0.25 + hash_2d(b as i64, 56, seed) * 0.4) + (t * 8.0 * (b as f32 % 2.0 - 0.5)) as f32;
        let s = 4.0 + hash_2d(b as i64, 57, seed) * 4.0;
        let (r, g, bl2) = hsl_to_rgb(0.6, 0.1, 0.15);
        for k in 0..s as i32 {
            let xx = bx as i32 + k;
            let yy = by as i32 - (k as f32 * 0.4) as i32;
            let yy2 = yy - (s as f32 * 0.3) as i32;
            if xx >= 0 && yy2 >= 0 && xx < w as i32 && (yy2 as u32) < h {
                img.put_pixel(xx as u32, yy2 as u32, Rgba([r, g, bl2, 200]));
            }
        }
    }

    img
}

// ============================================================================
// CITY — dusk + skyline + ventanas + tráfico
// ============================================================================

fn scene_city(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let seed = scene.hash;
    let is_neon = matches!(scene.theme, VisualTheme::Cyberpunk);

    let horizon_y = h as f32 * 0.52;
    let sky_top = if is_neon { 0.78 } else { 0.62 };
    let sky_bot = if is_neon { 0.05 } else { 0.12 };

    // Cielo dusk
    for (_x, y, pixel) in img.enumerate_pixels_mut() {
        let fy = y as f32 / h as f32;
        if fy * h as f32 <= horizon_y {
            let k = (fy * h as f32 / horizon_y).clamp(0.0, 1.0);
            let l = sky_bot + k * (sky_top - sky_bot);
            let h_deg = 0.68 - k * 0.12; // azul→magenta
            let (r, g, b) = hsl_to_rgb(h_deg.fract().abs(), 0.55, l.clamp(0.03, 0.5));
            *pixel = Rgba([r, g, b, 255]);
        }
    }

    // Luna / estrellas pocas
    fill_circle_soft(
        &mut img,
        w as f32 * 0.78 - view * 10.0,
        h as f32 * 0.14,
        h as f32 * 0.045,
        (0.12, 0.3, 0.95),
        (0.12, 0.3, 0.8),
        0.95,
        0.8,
        0.9,
    );
    for i in 0..60 {
        let hs = hash_2d(i as i64, 88, seed);
        if hs < 0.5 {
            let sx = hash_2d(i as i64 * 7, 89, seed) * w as f32;
            let sy = hash_2d(i as i64 * 11, 90, seed) * horizon_y * 0.7;
            let xi = sx as i32;
            let yi = sy as i32;
            if xi >= 0 && yi >= 0 && xi < w as i32 && yi < h as i32 {
                let a = (120.0 + 100.0 * (t * 2.0 + hs * TAU).sin()) as u8;
                img.put_pixel(xi as u32, yi as u32, Rgba([220, 225, 255, a.max(40)]));
            }
        }
    }

    // Skyline: edificios densos y variados a lo largo del ancho
    let mut bx = -20.0f32;
    let mut bi = 0usize;
    while bx < w as f32 + 40.0 {
        let hs = hash_2d(bi as i64, 100, seed);
        let bw = w as f32 * (0.030 + hs * 0.055);
        let bh_max = h as f32 * (0.38 + hash_2d(bi as i64, 101, seed) * 0.45);
        let by_top = horizon_y - bh_max * (0.50 + hash_2d(bi as i64, 102, seed) * 0.50);
        let bxp = bx - view * (8.0 + hs * 20.0); // parallax por edificio
        let shade = 0.05 + hs * 0.06;
        let (r, g, b) = if is_neon {
            hsl_to_rgb(0.75, 0.5, shade + 0.03)
        } else {
            hsl_to_rgb(0.62, 0.4, shade)
        };
        fill_rect(&mut img, bxp as i32, by_top as i32, (bxp + bw) as i32, horizon_y as i32 + 2, Rgba([r, g, b, 255]));

        // Antena en algunos edificios
        if hs > 0.72 {
            let ax = (bxp + bw * 0.5) as i32;
            let ah = 8 + (hs * 20.0) as i32;
            fill_rect(&mut img, ax, by_top as i32 - ah, ax + 1, by_top as i32, Rgba([r, g, b, 255]));
            // luz antiaérea parpadeante
            let blink = ((t * 1.5 + hs * 10.0).sin() > 0.6) as u8;
            if blink > 0 {
                put(&mut img, ax, by_top as i32 - ah - 2, Rgba([255, 60, 60, 255]));
            }
        }

        // Ventanas iluminadas
        let cols = (bw / 14.0) as i32;
        let rows = ((horizon_y - by_top) / 18.0) as i32;
        for wy in 0..rows.max(1) {
            for wx in 0..cols.max(1) {
                let wh = hash_2d(bi as i64 * 1000 + wy as i64 * 50 + wx as i64, 200, seed);
                if wh < 0.38 {
                    let flicker = if wh > 0.30 {
                        0.7 + 0.3 * (t * 3.0 + wh * TAU).sin()
                    } else {
                        1.0
                    };
                    let warm = wh < 0.22;
                    let (wr, wg, wb) = if is_neon && wh > 0.25 {
                        hsl_to_rgb(0.5 + wh * 0.4, 1.0, 0.6)
                    } else if warm {
                        hsl_to_rgb(0.09, 0.9, 0.65 * flicker)
                    } else {
                        hsl_to_rgb(0.55, 0.6, 0.75 * flicker)
                    };
                    let wxp = (bxp + 5.0 + wx as f32 * 13.0) as i32;
                    let wyp = (by_top + 8.0 + wy as f32 * 17.0) as i32;
                    fill_rect(&mut img, wxp, wyp, wxp + 5, wyp + 7, Rgba([wr, wg, wb, 220]));
                }
            }
        }

        // Neón en cyberpunk: franja en algunos edificios
        if is_neon && hs > 0.55 {
            let nh = hash_2d(bi as i64, 300, seed);
            let (nr, ng, nb) = hsl_to_rgb((nh * 0.8 + t * 0.05).fract(), 1.0, 0.55);
            let ny = (by_top + 4.0 + nh * (horizon_y - by_top) * 0.7) as i32;
            fill_rect(&mut img, bxp as i32, ny, (bxp + bw) as i32, ny + 2, Rgba([nr, ng, nb, 180]));
        }

        bx += bw + w as f32 * 0.004;
        bi += 1;
    }

    // Calle: asfalto con reflejo de ventanas + línea central + coches
    let street_y = horizon_y as i32;
    fill_rect(&mut img, 0, street_y, w as i32, h as i32, {
        let (r, g, b) = hsl_to_rgb(0.60, 0.35, 0.055);
        Rgba([r, g, b, 255])
    });
    // reflejo de luces de ventanas sobre el asfalto (streaks verticales tenues)
    for i in 0..60 {
        let hs = hash_2d(i as i64, 450, seed);
        if hs < 0.55 {
            let rx = (hash_2d(i as i64 * 3, 451, seed) * w as f32) as i32;
            let ry0 = street_y + 2 + (hs * (h as i32 - street_y) as f32 * 0.5) as i32;
            let ry1 = street_y + ((h as i32 - street_y) as f32 * (0.4 + hs * 0.6)) as i32;
            let warm = hs > 0.3;
            let (rr, rg, rb) = if warm { hsl_to_rgb(0.10, 0.9, 0.6) } else { hsl_to_rgb(0.55, 0.5, 0.7) };
            for y in ry0.min(ry1)..ry0.max(ry1) {
                if y >= street_y && (y as u32) < h {
                    let fade = 1.0 - (y - street_y) as f32 / (h as i32 - street_y) as f32;
                    let a = (fade * 70.0) as u8;
                    let p = img.get_pixel_mut(rx as u32, y as u32);
                    *p = blend_pixel(*p, Rgba([rr, rg, rb, a]), 1.0);
                }
            }
        }
    }
    // línea central discontinua
    for x in (0..w).step_by(28) {
        fill_rect(&mut img, x as i32, street_y + (h as i32 - street_y) / 2, x as i32 + 14, street_y + (h as i32 - street_y) / 2 + 2, {
            let (r, g, b) = hsl_to_rgb(0.12, 0.8, 0.6);
            Rgba([r, g, b, 160])
        });
    }
    for c in 0..7 {
        let ch = hash_2d(c as i64, 400, seed);
        let speed = 0.02 + ch * 0.03;
        let dir = if c % 2 == 0 { 1.0 } else { -1.0 };
        let cx = ((ch + t * speed * dir).rem_euclid(1.0)) * (w as f32 + 80.0) - 40.0;
        let cy = street_y + 6 + (ch * 20.0) as i32;
        let len = 14 + (ch * 20.0) as i32;
        // headlights
        let (hr, hg, hb) = hsl_to_rgb(0.12, 0.9, 0.8);
        let front_x = if dir > 0.0 { cx as i32 + len } else { cx as i32 };
        put(&mut img, front_x, cy, Rgba([hr, hg, hb, 255]));
        put(&mut img, front_x, cy + 2, Rgba([hr, hg, hb, 200]));
        // tail
        let (tr, tg, tb) = hsl_to_rgb(0.0, 1.0, 0.5);
        let tail_x = if dir > 0.0 { cx as i32 } else { cx as i32 + len };
        put(&mut img, tail_x, cy, Rgba([tr, tg, tb, 255]));
    }

    // Bruma sobre el horizonte
    for x in 0..w {
        for dy in 0..14u32 {
            let y = horizon_y as i32 - 14 + dy as i32;
            if y >= 0 && (y as u32) < h {
                let fade = 1.0 - dy as f32 / 14.0;
                let p = img.get_pixel_mut(x, y as u32);
                let (r, g, b) = hsl_to_rgb(0.75, 0.4, 0.3);
                *p = blend_pixel(*p, Rgba([r, g, b, (fade * 90.0) as u8]), 1.0);
            }
        }
    }

    img
}

// ============================================================================
// OCEAN — cielo + sol + oleaje + reflejo + velero
// ============================================================================

fn scene_ocean(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let seed = scene.hash;
    let horizon = h as f32 * 0.44;

    // Cielo
    for (_x, y, pixel) in img.enumerate_pixels_mut() {
        let fy = y as f32;
        if fy <= horizon {
            let k = (fy / horizon).clamp(0.0, 1.0);
            let l = 0.55 - k * 0.42;
            let (r, g, b) = hsl_to_rgb(0.55 - k * 0.1, 0.7, l.clamp(0.05, 0.6));
            *pixel = Rgba([r, g, b, 255]);
        }
    }

    // Sol sobre el horizonte
    let sun_x = w as f32 * (0.3 + ((seed >> 4) % 40) as f32 / 100.0) - view * 8.0;
    let sun_y = horizon - h as f32 * 0.06;
    fill_circle_soft(&mut img, sun_x, sun_y, h as f32 * 0.075, (0.09, 1.0, 0.7), (0.09, 1.0, 0.55), 0.75, 0.5, 1.0);
    fill_circle_soft(&mut img, sun_x, sun_y, h as f32 * 0.2, (0.09, 1.0, 0.7), (0.09, 0.0, 0.5), 0.75, 0.4, 0.22);

 // Agua: base + olas + reflejo solar
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fy = y as f32;
        if fy > horizon {
            let fx = x as f32 / w as f32;
            let depth_k = ((fy - horizon) / (h as f32 - horizon)).clamp(0.0, 1.0);
            // color base agua
            let (r, g, b) = hsl_to_rgb(0.55, 0.65, (0.35 - depth_k * 0.22).clamp(0.05, 0.4));
            *pixel = Rgba([r, g, b, 255]);

            // líneas de ola: bandas senoidales horizontales
            let wave = (fy * 0.09 + fx * 8.0 + t * 1.2).sin()
                + 0.5 * (fy * 0.21 - t * 2.0).sin();
            let foam_band = ((wave - 0.9) / 0.4).clamp(0.0, 1.0);
            if foam_band > 0.4 {
                let (fr, fg, fb) = hsl_to_rgb(0.55, 0.3, 0.75);
                *pixel = blend_pixel(*pixel, Rgba([fr, fg, fb, (foam_band * 120.0) as u8]), 1.0);
            }

            // reflejo del sol: columna vertical con shimmer
            let dxs = (x as f32 - sun_x).abs();
            let col_w = 20.0 + depth_k * 60.0;
            if dxs < col_w {
                let shimmer = (fy * 0.35 + t * 4.0 + dxs * 0.4).sin().abs();
                let a = ((1.0 - dxs / col_w) * shimmer * 160.0) as u8;
                let (sr2, sg2, sb2) = hsl_to_rgb(0.10, 0.9, 0.65);
                *pixel = blend_pixel(*pixel, Rgba([sr2, sg2, sb2, a]), 1.0);
            }
        }
    }

    // Velero
    let bx = w as f32 * (0.62 + ((seed >> 6) % 20) as f32 / 100.0) - view * 16.0;
    let by = horizon + h as f32 * 0.10 + (t * 3.0).sin() * 2.0;
    let hull = {
        let (r, g, b) = hsl_to_rgb(0.07, 0.6, 0.12);
        Rgba([r, g, b, 255])
    };
    let sail = {
        let (r, g, b) = hsl_to_rgb(0.0, 0.0, 0.92);
        Rgba([r, g, b, 255])
    };
    // casco
    fill_tri(&mut img, bx - 26.0, by, bx + 26.0, by, bx + 14.0, by + 10.0, hull);
    fill_tri(&mut img, bx - 26.0, by, bx + 14.0, by + 10.0, bx - 14.0, by + 10.0, hull);
    // mástil + velas
    fill_rect(&mut img, bx as i32, (by - 46.0) as i32, bx as i32 + 2, by as i32, hull);
    fill_tri(&mut img, bx + 2.0, by - 44.0, bx + 2.0, by - 6.0, bx + 30.0, by - 6.0, sail);
    fill_tri(&mut img, bx - 2.0, by - 40.0, bx - 2.0, by - 8.0, bx - 24.0, by - 8.0, sail);

    // Nubes bajas
    for c in 0..3 {
        let cx = ((hash_2d(c as i64, 501, seed) * 1.3 + t * 0.006) % 1.2 - 0.1) * w as f32;
        let cy = horizon * (0.2 + hash_2d(c as i64, 502, seed) * 0.4);
        fill_circle_soft(&mut img, cx, cy, w as f32 * 0.09, (0.6, 0.25, 0.85), (0.6, 0.25, 0.7), 0.85, 0.75, 0.28);
    }

    img
}

// ============================================================================
// UI — mockup de dashboard/app (el caso Studio)
// ============================================================================

fn scene_ui(scene: &SceneGraph, _view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let pal = &scene.palette;
    let seed = scene.hash;
    let (ph, ps, pl) = pal.primary;
    let dark_ui = pl < 0.4;

    // Fondo app
    let (bg_r, bg_g, bg_b) = if dark_ui {
        hsl_to_rgb(0.62, 0.35, 0.07)
    } else {
        hsl_to_rgb(0.58, 0.25, 0.93)
    };
    for pixel in img.pixels_mut() {
        *pixel = Rgba([bg_r, bg_g, bg_b, 255]);
    }

    let accent = {
        let (r, g, b) = hsl_to_rgb(ph, ps.max(0.6), pl.max(0.55));
        Rgba([r, g, b, 255])
    };
    let card_bg = {
        let (r, g, b) = if dark_ui {
            hsl_to_rgb(0.62, 0.3, 0.11)
        } else {
            hsl_to_rgb(0.0, 0.0, 0.99)
        };
        Rgba([r, g, b, 255])
    };
    let muted = {
        let (r, g, b) = if dark_ui {
            hsl_to_rgb(0.6, 0.2, 0.45)
        } else {
            hsl_to_rgb(0.0, 0.0, 0.75)
        };
        Rgba([r, g, b, 255])
    };
    let sidebar_bg = {
        let (r, g, b) = if dark_ui {
            hsl_to_rgb(0.65, 0.4, 0.05)
        } else {
            hsl_to_rgb(0.6, 0.35, 0.96)
        };
        Rgba([r, g, b, 255])
    };

    let m = (w as f32 * 0.025) as i32; // margin
    let top_h = (h as f32 * 0.085) as i32;

    // ── Top navbar ──
    fill_rect(&mut img, 0, 0, w as i32, top_h, sidebar_bg);
    // logo
    fill_circle_soft(&mut img, (m + 18) as f32, (top_h / 2) as f32, 13.0,
        (ph, ps, pl), (ph, ps, pl), pl.max(0.6), pl.max(0.5), 1.0);
    // logo text bars
    fill_rounded_rect(&mut img, m + 38, top_h / 2 - 7, m + 38 + w as i32 / 12, top_h / 2 - 3, 2, accent);
    fill_rounded_rect(&mut img, m + 38, top_h / 2 + 2, m + 38 + w as i32 / 18, top_h / 2 + 5, 2, muted);
    // links centro
    for i in 0..3 {
        let lx = w as i32 / 2 - 90 + i * 70;
        let active = i == 0;
        let c = if active { accent } else { muted };
        fill_rounded_rect(&mut img, lx, top_h / 2 - 4, lx + 44, top_h / 2 + 4, 4, c);
    }
    // search bar
    let sw = w as i32 / 4;
    let sx0 = w as i32 - m - sw - 60;
    fill_rounded_rect(&mut img, sx0, top_h / 2 - 9, sx0 + sw, top_h / 2 + 9, 9, card_bg);
    fill_rounded_rect(&mut img, sx0 + 10, top_h / 2 - 3, sx0 + sw - 14, top_h / 2 + 3, 3, muted);
    // avatar
    fill_circle_soft(&mut img, (w as i32 - m - 22) as f32, (top_h / 2) as f32, 14.0,
        (0.55, 0.7, 0.65), (0.55, 0.7, 0.5), 0.7, 0.5, 1.0);

    // ── Sidebar ──
    let side_w = (w as f32 * 0.16) as i32;
    fill_rect(&mut img, 0, top_h, side_w, h as i32, sidebar_bg);
    fill_rect(&mut img, side_w - 1, top_h, side_w, h as i32, muted);
    for i in 0..6 {
        let iy = top_h + 20 + i * ((h as i32 - top_h) / 7);
        let active = i == 1;
        if active {
            fill_rounded_rect(&mut img, m + 6, iy - 4, side_w - m - 8, iy + 18, 8, accent);
        }
        // icon square
        fill_rounded_rect(
            &mut img,
            m + 14,
            iy,
            m + 30,
            iy + 14,
            4,
            if active { card_bg } else { muted },
        );
        // label bar
        let lw = (side_w as f32 * (0.45 + hash_2d(i as i64, 600, seed) as f32 * 0.3)) as i32;
        fill_rounded_rect(&mut img, m + 40, iy + 4, m + 40 + lw, iy + 9, 2, if active { card_bg } else { muted });
    }

    // ── Área principal ──
    let main_x = side_w + m;
    let main_w = w as i32 - main_x - m;
    let content_y = top_h + m;
    let card_gap = (h as f32 * 0.018) as i32;

    // Stat cards row (3)
    let stat_h = (h as f32 * 0.16) as i32;
    let stat_w = (main_w - card_gap * 2) / 3;
    let labels = ["INGRESOS", "USUARIOS", "CONVERSION"];
    for i in 0..3 {
        let cx = main_x + i * (stat_w + card_gap);
        fill_rounded_rect(&mut img, cx, content_y, cx + stat_w, content_y + stat_h, 12, card_bg);
        // label
        layer_text_overlay(labels[i as usize], &mut img, cx + 16, content_y + 12, [muted[0], muted[1], muted[2], 255], 1);
        // valor grande (barras que simulan dígitos)
        let val = 40 + (hash_2d(i as i64, 700, seed) * 55.0) as i32;
        fill_rounded_rect(&mut img, cx + 16, content_y + 32, cx + 16 + val, content_y + 48, 6, accent);
        // delta
        let up = i != 1;
        let (dr, dg, db) = if up { hsl_to_rgb(0.38, 0.8, 0.45) } else { hsl_to_rgb(0.0, 0.8, 0.5) };
        fill_rounded_rect(&mut img, cx + 16, content_y + stat_h - 26, cx + 60, content_y + stat_h - 18, 3, Rgba([dr, dg, db, 220]));
        // sparkline
        let sy0 = content_y + stat_h - 34;
        for sx in 0..(stat_w - 32) {
            let n = noise1(sx as f32 * 0.08 + i as f32 * 9.0, seed ^ 0x5EED, 3);
            let yy = sy0 + ((1.0 - n) * 18.0) as i32;
            put(&mut img, cx + 16 + sx, yy, Rgba([accent[0], accent[1], accent[2], 200]));
        }
    }

    // Chart card grande (barras)
    let chart_y = content_y + stat_h + card_gap;
    let chart_h = (h as f32 * 0.34) as i32;
    fill_rounded_rect(&mut img, main_x, chart_y, main_x + main_w * 2 / 3, chart_y + chart_h, 12, card_bg);
    // título del chart
    fill_rounded_rect(&mut img, main_x + 18, chart_y + 14, main_x + 18 + main_w / 5, chart_y + 22, 3, muted);
    // barras animadas
    let bars = 12;
    let plot_x = main_x + 24;
    let plot_w = main_w * 2 / 3 - 48;
    let plot_h = chart_h - 70;
    let plot_y = chart_y + chart_h - 24;
    // eje
    fill_rect(&mut img, plot_x, plot_y, plot_x + plot_w as i32, plot_y + 1, muted);
    let grow = (0.4 + 0.6 * ((t * 0.8).sin() * 0.5 + 0.5)).min(1.0); // animación suave
    for b in 0..bars {
        let bh2 = hash_2d(b as i64, 800, seed);
        let bhgt = (plot_h as f32 * (0.25 + bh2 * 0.6) * grow) as i32;
        let bwid = plot_w / bars as i32 - 8;
        let bx = plot_x + (b * (plot_w / bars as i32)) as i32;
        let (br, bg2, bb) = if b == 5 {
            hsl_to_rgb(ph, ps, pl.max(0.6))
        } else {
            let l = 0.55 - (b as f32 / bars as f32) * 0.15;
            hsl_to_rgb(ph + 0.05, ps * 0.7, l)
        };
        fill_rounded_rect(&mut img, bx, plot_y - bhgt, bx + bwid, plot_y, 4, Rgba([br, bg2, bb, 230]));
    }

    // Line chart card (derecha)
    let line_x = main_x + main_w * 2 / 3 + card_gap;
    let line_w = main_w - main_w * 2 / 3 - card_gap;
    fill_rounded_rect(&mut img, line_x, chart_y, line_x + line_w, chart_y + chart_h, 12, card_bg);
    fill_rounded_rect(&mut img, line_x + 18, chart_y + 14, line_x + 18 + line_w / 3, chart_y + 22, 3, muted);
    // área + línea
    let lx0 = line_x + 16;
    let ly0 = chart_y + chart_h - 30;
    let lw = line_w - 32;
    let lh = chart_h - 80;
    let mut prev_y = 0i32;
    for sx in 0..lw {
        let n = noise1(sx as f32 * 0.05 + 4.0, seed ^ 0x11ED, 4);
        let yy = ly0 - (n * lh as f32 * (0.5 + 0.5 * grow)) as i32;
        if sx > 0 {
            // línea vertical entre puntos
            let step = if yy > prev_y { prev_y..=yy } else { yy..=prev_y };
            for y2 in step {
                put(&mut img, lx0 + sx, y2, Rgba([accent[0], accent[1], accent[2], 220]));
            }
        }
        prev_y = yy;
    }
    // área bajo la curva
    for sx in 0..lw {
        let n = noise1(sx as f32 * 0.05 + 4.0, seed ^ 0x11ED, 4);
        let yy = ly0 - (n * lh as f32 * (0.5 + 0.5 * grow)) as i32;
        for y2 in yy..=ly0 {
            put(&mut img, lx0 + sx, y2, Rgba([accent[0], accent[1], accent[2], 40]));
        }
    }

    // Fila inferior: tabla/lista
    let tbl_y = chart_y + chart_h + card_gap;
    let tbl_h = (h as f32 * 0.16) as i32;
    fill_rounded_rect(&mut img, main_x, tbl_y, main_x + main_w, tbl_y + tbl_h, 12, card_bg);
    for r in 0..4 {
        let ry = tbl_y + 16 + r * ((tbl_h - 24) / 4);
        // avatar dot
        fill_circle_soft(&mut img, (main_x + 30) as f32, (ry + 8) as f32, 8.0,
            (0.5 + r as f32 * 0.1, 0.7, 0.6), (0.5, 0.7, 0.5), 0.7, 0.5, 1.0);
        // dos barras de texto
        let lw1 = (main_w as f32 * (0.3 + hash_2d(r as i64, 900, seed) as f32 * 0.2)) as i32;
        fill_rounded_rect(&mut img, main_x + 52, ry + 4, main_x + 52 + lw1, ry + 11, 3, muted);
        let lw2 = (main_w as f32 * (0.15 + hash_2d(r as i64, 901, seed) as f32 * 0.15)) as i32;
        fill_rounded_rect(&mut img, main_x + 52, ry + 14, main_x + 52 + lw2, ry + 19, 3, muted);
        // badge derecha
        let (br, bg3, bb) = if r % 2 == 0 { hsl_to_rgb(0.38, 0.7, 0.45) } else { hsl_to_rgb(0.02, 0.8, 0.55) };
        fill_rounded_rect(&mut img, main_x + main_w - 90, ry + 4, main_x + main_w - 30, ry + 20, 8, Rgba([br, bg3, bb, 200]));
    }

    img
}

// ============================================================================
// POSTER — composición tipográfica bold
// ============================================================================

fn scene_poster(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let pal = &scene.palette;
    let seed = scene.hash;
    let (ph, ps, pl) = pal.primary;
    let title = sanitize_title(&scene.prompt_truncated);

    // Fondo: bloques diagonales bold
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;
        let band = ((fx * 1.2 + fy * 0.8 + view * 0.02) * 3.0).floor() as i64;
        let (h, s, l) = match band.rem_euclid(4) {
            0 => (ph, ps.max(0.5), pl.max(0.35)),
            1 => (ph + 0.08, ps * 0.8, pl.max(0.30)),
            2 => (0.0, 0.0, 0.08),
            _ => (ph + 0.55, ps * 0.6, pl.max(0.25)),
        };
        let (r, g, b) = hsl_to_rgb(h.fract().abs(), s.clamp(0.0, 1.0), l.clamp(0.02, 0.9));
        *pixel = Rgba([r, g, b, 255]);
    }

    // Halftone dots en esquina (solo donde entra completo)
    let dot_c = hsl_to_rgb(0.0, 0.0, 0.95);
    let dots_x = w.saturating_sub(60) / 18;
    let dots_y = h.saturating_sub(60) / 18;
    for dy in 0..dots_y {
        for dx in 0..dots_x {
            {
                let n = noise1(dx as f32 * 0.4 + dy as f32 * 0.3, seed, 2);
                let r = 1.0 + n * 3.5;
                let cx = (w - 30 - dx * 18) as f32;
                let cy = (h - 30 - dy * 18) as f32;
                for sy in -4i32..=4 {
                    for sx in -4i32..=4 {
                        let d = ((sx * sx + sy * sy) as f32).sqrt();
                        if d < r && cx + sx as f32 >= 0.0 && cy + sy as f32 >= 0.0 {
                            let xi = (cx + sx as f32) as u32;
                            let yi = (cy + sy as f32) as u32;
                            if xi < w && yi < h {
                                img.put_pixel(xi, yi, Rgba([dot_c.0, dot_c.1, dot_c.2, 220]));
                            }
                        }
                    }
                }
            }
        }
    }

    // Título grande centrado (bitmap font escalada)
    let scale: u32 = if h > w { 10 } else { 8 };
    let char_w = 6 * scale;
    let total_w = title.chars().count() as i32 * char_w as i32;
    let tx = ((w as i32 - total_w) / 2).max(10);
    let ty = (h as i32 / 2 - 4 * scale as i32).max(10);
    // sombra
    layer_text_overlay(&title, &mut img, tx + 6, ty + 6, [0, 0, 0, 180], scale);
    layer_text_overlay(&title, &mut img, tx, ty, [255, 255, 255, 255], scale);

    // Subtítulo: primeras palabras del prompt original
    let sub = sanitize_title(&scene.prompt_truncated);
    let sub_scale = 2;
    let sub_w = sub.chars().count() as i32 * 6 * sub_scale as i32;
    layer_text_overlay(
        &sub,
        &mut img,
        ((w as i32 - sub_w) / 2).max(10),
        ty + (7 + 2) * scale as i32 + 14,
        [255, 255, 255, 200],
        sub_scale,
    );

    // Acento: barra + formas
    let bar_y = ty + (7 + 4) * scale as i32 + 20;
    fill_rounded_rect(&mut img, tx, bar_y, tx + total_w.min(w as i32 - tx * 2), bar_y + 6, 3, {
        let (r, g, b) = hsl_to_rgb(0.0, 0.0, 0.98);
        Rgba([r, g, b, 255])
    });
    // círculo outline esquina inferior izquierda
    let ccx = 60.0f32;
    let ccy = h as f32 - 80.0;
    let cr = 34.0f32 + 3.0 * (t * TAU * 0.3).sin();
    for y in (ccy - cr - 2.0) as i32..(ccy + cr + 2.0) as i32 {
        for x in (ccx - cr - 2.0) as i32..(ccx + cr + 2.0) as i32 {
            if x >= 0 && y >= 0 && (x as u32) < w && (y as u32) < h {
                let d = (((x as f32 - ccx).powi(2) + (y as f32 - ccy).powi(2)).sqrt() - cr).abs();
                if d < 2.5 {
                    img.put_pixel(x as u32, y as u32, Rgba([255, 255, 255, 230]));
                }
            }
        }
    }

    // branding footer
    let brand = "BYEBUT STUDIO";
    let bw = brand.chars().count() as i32 * 6;
    layer_text_overlay(brand, &mut img, 14, h as i32 - 22, [255, 255, 255, 160], 1);
    let _ = bw;
    let _ = seed;

    img
}

// ============================================================================
// ABSTRACT RICO — fallback con profundidad (mejor que el pipeline viejo)
// ============================================================================

fn scene_abstract(scene: &SceneGraph, view: f32, t: f32, w: u32, h: u32) -> RgbaImage {
    let mut img: RgbaImage = ImageBuffer::new(w, h);
    let pal = &scene.palette;
    let seed = scene.hash;
    let (bh, bs, bl) = pal.bg;
    let (ph, ps, pl) = pal.primary;
    let (sh, ss, sl) = pal.secondary;

    // Fondo: gradiente + aurora bands
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        let fx = x as f32 / w as f32;
        let fy = y as f32 / h as f32;
        let (fxp, fyp) = project(fx, fy, 0.0, view);
        let l = bl * (0.6 + fy * 0.8);
        let (r, g, b) = hsl_to_rgb(bh, bs, l.clamp(0.02, 0.4));
        *pixel = Rgba([r, g, b, 255]);

        // bandas de aurora
        let band = (fyp * 3.0 + (fxp * 2.0 + t * 0.15).sin() * 0.3).sin();
        if band > 0.6 {
            let a = ((band - 0.6) * 300.0 * scene.palette.plasma_intensity.clamp(0.2, 1.0)) as u8;
            let (ar, ag, ab) = hsl_to_rgb((ph + 0.5).fract(), ps * 0.8, 0.5);
            *pixel = blend_pixel(*pixel, Rgba([ar, ag, ab, a.min(140)]), 1.0);
        }
    }

    // Grid perspectiva (piso synthwave sutil)
    let horizon = h as f32 * 0.55;
    let (gr, gg, gb) = hsl_to_rgb(ph, ps * 0.9, 0.6);
    for y in (horizon as i32)..(h as i32) {
        let k = (y as f32 - horizon) / (h as f32 - horizon);
        let spacing = 4.0 + k * k * 40.0;
        let off = (t * 20.0) % spacing;
        if (y as f32 + off) % spacing < 1.5 {
            for x in 0..w {
                let p = img.get_pixel_mut(x, y as u32);
                *p = blend_pixel(*p, Rgba([gr, gg, gb, 90]), 1.0);
            }
        }
    }
    for i in -10..=10 {
        let x0 = w as f32 * 0.5 + i as f32 * w as f32 * 0.06;
        for y in (horizon as i32)..(h as i32) {
            let k = (y as f32 - horizon) / (h as f32 - horizon);
            let x = x0 + (x0 - w as f32 * 0.5) * k * k * 2.0;
            if x >= 0.0 && x < w as f32 {
                let p = img.get_pixel_mut(x as u32, y as u32);
                *p = blend_pixel(*p, Rgba([gr, gg, gb, 60]), 1.0);
            }
        }
    }

    // Orbes brillantes con órbita
    for i in 0..5 {
        let hs = hash_2d(i as i64, 111, seed);
        let orb_r = 0.08 + hs * 0.15;
        let speed = 0.2 + hs * 0.5;
        let phase = hs * TAU;
        let ox = w as f32 * (0.5 + orb_r * (t * speed + phase).cos());
        let oy = h as f32 * (0.5 + orb_r * 0.7 * (t * speed * 1.3 + phase).sin());
        let or = h as f32 * (0.02 + hash_2d(i as i64, 112, seed) * 0.05);
        let hue = (ph + i as f32 * 0.13 + t * 0.03).fract();
        fill_circle_soft(&mut img, ox, oy, or, (hue, ps, pl), (hue, ps * 0.7, pl * 0.6), pl.max(0.5), pl.max(0.3), 0.9);
        fill_circle_soft(&mut img, ox, oy, or * 2.2, (hue, ps, pl), (hue, 0.0, pl), pl.max(0.5), pl.max(0.2), 0.18);
    }

    // Anillos finos
    for i in 0..3 {
        let cx = w as f32 * (0.2 + hash_2d(i as i64, 113, seed) * 0.6) - view * 10.0;
        let cy = h as f32 * (0.25 + hash_2d(i as i64, 114, seed) * 0.5);
        let r = h as f32 * (0.06 + hash_2d(i as i64, 115, seed) * 0.1);
        let (r8, g8, b8) = hsl_to_rgb(sh, ss, sl);
        let thick = 1.5 + hash_2d(i as i64, 116, seed) * 2.0;
        let rot = t * 0.2 + i as f32;
        for y in (cy - r - 3.0) as i32..(cy + r + 3.0) as i32 {
            for x in (cx - r - 3.0) as i32..(cx + r + 3.0) as i32 {
                if x >= 0 && y >= 0 && (x as u32) < w && (y as u32) < h {
                    let dx = x as f32 - cx;
                    let dy = y as f32 - cy;
                    let rx = dx * rot.cos() - dy * rot.sin();
                    let ry = dx * rot.sin() + dy * rot.cos();
                    let d = ((rx * rx / (r * r) + ry * ry / (r * r * 0.4)).sqrt() - 1.0).abs() * r;
                    if d < thick {
                        img.put_pixel(x as u32, y as u32, Rgba([r8, g8, b8, 160]));
                    }
                }
            }
        }
    }

    // Polvo de estrellas sutil
    for i in 0..200 {
        let hs = hash_2d(i as i64, 117, seed);
        let sx = (hs * 1.3 + t * 0.004 * (i as f32 % 3.0)) % 1.0 * w as f32;
        let sy = hash_2d(i as i64 * 3, 118, seed) * h as f32;
        let xi = sx as i32;
        let yi = sy as i32;
        if xi >= 0 && yi >= 0 && xi < w as i32 && yi < h as i32 {
            let tw = 0.4 + 0.6 * (t * 3.0 + hs * TAU).sin();
            img.put_pixel(xi as u32, yi as u32, Rgba([220, 225, 255, (80.0 * tw) as u8]));
        }
    }

    img
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::sovereign_render_engine::SceneGraph;

    #[test]
    fn detect_ui_archetype() {
        let s = SceneGraph::from_prompt("dashboard de gestion de turnos para clinica");
        assert_eq!(s.archetype, SceneArchetype::Ui);
    }

    #[test]
    fn detect_space_archetype() {
        let s = SceneGraph::from_prompt("galaxy nebula deep space stars");
        assert_eq!(s.archetype, SceneArchetype::Space);
    }

    #[test]
    fn detect_city_archetype() {
        let s = SceneGraph::from_prompt("cyberpunk neon city skyline night");
        assert_eq!(s.archetype, SceneArchetype::City);
    }

    #[test]
    fn detect_ocean_archetype() {
        let s = SceneGraph::from_prompt("ocean waves beach sunset sailboat");
        assert_eq!(s.archetype, SceneArchetype::Ocean);
    }

    #[test]
    fn detect_landscape_archetype() {
        let s = SceneGraph::from_prompt("mountain landscape forest valley sunrise");
        assert_eq!(s.archetype, SceneArchetype::Landscape);
    }

    #[test]
    fn detect_poster_archetype() {
        let s = SceneGraph::from_prompt("poster cover banner promo titulo");
        assert_eq!(s.archetype, SceneArchetype::Poster);
    }

    #[test]
    fn render_scene_produces_valid_image() {
        for prompt in [
            "dashboard app admin panel",
            "space galaxy stars",
            "city skyline night",
            "ocean waves",
            "mountain landscape",
            "poster cover",
            "abstract random noise",
        ] {
            let scene = SceneGraph::from_prompt(prompt);
            let img = render_scene(&scene, scene.archetype, 0.0, 0.5, 64, 64);
            assert_eq!(img.width(), 64);
            assert_eq!(img.height(), 64);
            // imagen no debe ser un color plano (todas las esquinas iguales)
            let p1 = img.get_pixel(0, 0);
            let p2 = img.get_pixel(32, 32);
            assert!(
                p1 != p2 || img.pixels().any(|p| p[0] != p1[0] || p[1] != p1[1] || p[2] != p1[2]),
                "scene for '{}' looks flat",
                prompt
            );
        }
    }

    #[test]
    fn stereo_views_differ() {
        let scene = SceneGraph::from_prompt("mountain landscape forest");
        let left = render_scene(&scene, scene.archetype, -1.0, 0.0, 64, 64);
        let right = render_scene(&scene, scene.archetype, 1.0, 0.0, 64, 64);
        assert_ne!(left, right, "stereo views should differ (parallax)");
    }

    #[test]
    fn sanitize_title_strips_accents() {
        assert_eq!(sanitize_title("Gestión de Turnos — Clínico"), "GESTION DE TURNOS - CLINICO");
        assert!(sanitize_title("áéíóú ñ ü").chars().all(|c| c.is_ascii()));
    }
}
