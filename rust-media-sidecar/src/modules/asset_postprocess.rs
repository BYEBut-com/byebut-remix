//! Asset postprocess — pipeline determinista para assets generados.
//!
//! Doctrina asset-forge (docs/ASSET_FORGE.md): todo asset que sale del
//! generador pasa por postproceso determinista ANTES de entrar al engine.
//! Mismo input + mismos parámetros → mismo output binario (PNG encode es
//! determinista). Cero LLM en este módulo: solo píxeles.
//!
//! Ops soportadas (se aplican en orden):
//! - `chroma_key`: fondo verde/magenta → alpha, con tolerancia y despill.
//! - `trim`: recorta bordes 100% transparentes.
//! - `resize`: redimensiona a w×h con fit (exact|contain|cover).
//! - `slice_grid`: corta la imagen en cols×rows celdas iguales y devuelve
//!   cada celda como PNG base64 (sprite sheets / animation grids).
//!
//! Endpoint: `POST /api/v1/media/postprocess`
//!   { "image_base64": "...", "ops": [ {"op":"chroma_key","color":"#00FF00","tolerance":42}, ... ] }

use actix_web::{web, HttpResponse, Responder};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use image::{imageops, DynamicImage, GenericImageView, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct PostprocessRequest {
    /// PNG/JPEG en base64 (con o sin prefijo data:).
    pub image_base64: String,
    #[serde(default)]
    pub ops: Vec<PostOp>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum PostOp {
    ChromaKey {
        /// "#RRGGBB" o "green"|"magenta". Default "#00FF00".
        #[serde(default)]
        color: Option<String>,
        /// Distancia de color máxima para keyear (0-255-ish, euclídea RGB).
        /// Default 60.
        #[serde(default)]
        tolerance: Option<u32>,
        /// Reduce el color del key en píxeles semi-transparentes (spill).
        /// Default true.
        #[serde(default)]
        despill: Option<bool>,
    },
    Trim,
    Resize {
        width: u32,
        height: u32,
        /// "exact" (default) | "contain" | "cover"
        #[serde(default)]
        fit: Option<String>,
    },
    SliceGrid {
        cols: u32,
        rows: u32,
        /// Recorta cada celda con trim antes de devolverla. Default false.
        #[serde(default)]
        trim_cells: Option<bool>,
    },
}

#[derive(Debug, Serialize)]
pub struct PostprocessResponse {
    pub success: bool,
    pub width: u32,
    pub height: u32,
    /// PNG resultante en base64 (sin data:). Null si la op fue slice_grid.
    pub image_base64: Option<String>,
    /// Solo para slice_grid: cada celda como PNG base64.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cells: Option<Vec<String>>,
    pub cells_meta: Option<Vec<CellMeta>>,
    /// Ops aplicadas en orden, para auditoría reproducible.
    pub ops_applied: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct CellMeta {
    pub index: usize,
    pub col: u32,
    pub row: u32,
    pub width: u32,
    pub height: u32,
}

pub async fn postprocess(body: web::Json<PostprocessRequest>) -> impl Responder {
    let req = body.into_inner();
    let b64 = strip_data_url(&req.image_base64);
    let bytes = match B64.decode(b64.trim()) {
        Ok(b) => b,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false, "error": format!("base64 inválido: {e}")
            }));
        }
    };
    let img = match image::load_from_memory(&bytes) {
        Ok(i) => i,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "success": false, "error": format!("imagen inválida: {e}")
            }));
        }
    };

    match run_pipeline(img, &req.ops) {
        Ok(out) => HttpResponse::Ok().json(out),
        Err(e) => HttpResponse::UnprocessableEntity().json(serde_json::json!({
            "success": false, "error": e
        })),
    }
}

fn run_pipeline(img: DynamicImage, ops: &[PostOp]) -> Result<PostprocessResponse, String> {
    let mut cur = img;
    let mut applied = Vec::new();
    let mut cells_out: Option<(Vec<String>, Vec<CellMeta>)> = None;

    for op in ops {
        match op {
            PostOp::ChromaKey {
                color,
                tolerance,
                despill,
            } => {
                let key = parse_color(color.as_deref().unwrap_or("#00FF00"))?;
                let tol = tolerance.unwrap_or(60).min(441) as i32; // max dist RGB ~441
                let do_despill = despill.unwrap_or(true);
                cur = DynamicImage::ImageRgba8(chroma_key(&cur.to_rgba8(), key, tol, do_despill));
                applied.push(format!("chroma_key:{:?}/tol{}", key, tol));
            }
            PostOp::Trim => {
                cur = DynamicImage::ImageRgba8(trim_alpha(&cur.to_rgba8()));
                applied.push("trim".to_string());
            }
            PostOp::Resize { width, height, fit } => {
                let (w, h) = (*width, *height);
                if w == 0 || h == 0 {
                    return Err("resize width/height deben ser > 0".into());
                }
                cur = resize_fit(&cur, w, h, fit.as_deref().unwrap_or("exact"))?;
                applied.push(format!(
                    "resize:{}x{}:{}",
                    w,
                    h,
                    fit.as_deref().unwrap_or("exact")
                ));
            }
            PostOp::SliceGrid {
                cols,
                rows,
                trim_cells,
            } => {
                if *cols == 0 || *rows == 0 {
                    return Err("slice_grid cols/rows deben ser > 0".into());
                }
                let (cells, meta) =
                    slice_grid(&cur.to_rgba8(), *cols, *rows, trim_cells.unwrap_or(false))?;
                cells_out = Some((cells, meta));
                applied.push(format!("slice_grid:{}x{}", cols, rows));
                // slice_grid es terminal: devuelve las celdas, no sigue.
                break;
            }
        }
    }

    let (w, h) = cur.dimensions();
    if let Some((cells, meta)) = cells_out {
        return Ok(PostprocessResponse {
            success: true,
            width: w,
            height: h,
            image_base64: None,
            cells: Some(cells),
            cells_meta: Some(meta),
            ops_applied: applied,
        });
    }
    let mut buf = Vec::new();
    cur.write_to(&mut std::io::Cursor::new(&mut buf), image::ImageFormat::Png)
        .map_err(|e| format!("encode png: {e}"))?;
    Ok(PostprocessResponse {
        success: true,
        width: w,
        height: h,
        image_base64: Some(B64.encode(&buf)),
        cells: None,
        cells_meta: None,
        ops_applied: applied,
    })
}

// ── Ops deterministas ─────────────────────────────────────────────────────

/// Chroma key: distancia euclídea RGB al color key. Alpha = clamp(dist-tol).
/// Despill: en píxeles con alpha parcial, clampea el canal dominante del key.
fn chroma_key(img: &RgbaImage, key: [u8; 3], tol: i32, despill: bool) -> RgbaImage {
    let (w, h) = img.dimensions();
    let mut out = RgbaImage::new(w, h);
    let tol2 = tol * tol;
    for (x, y, p) in img.enumerate_pixels() {
        let dr = p[0] as i32 - key[0] as i32;
        let dg = p[1] as i32 - key[1] as i32;
        let db = p[2] as i32 - key[2] as i32;
        let d2 = dr * dr + dg * dg + db * db;
        if d2 <= tol2 {
            out.put_pixel(x, y, Rgba([0, 0, 0, 0]));
            continue;
        }
        let mut np = *p;
        if despill {
            // Si el key es verde: baja G hacia max(R,B). Magenta: baja R,B hacia G.
            let kr = key[0] as i32;
            let kg = key[1] as i32;
            let kb = key[2] as i32;
            let dominance = [kr, kg, kb]
                .iter()
                .enumerate()
                .max_by_key(|(_, v)| **v)
                .map(|(i, _)| i)
                .unwrap_or(0);
            // despeckle simple: si un canal domina en el key y el pixel lo tiene alto, clampear
            if dominance == 1 && p[1] as i32 > p[0] as i32 + 20 && p[1] as i32 > p[2] as i32 + 20 {
                np[1] = p[0].max(p[2]);
            } else if dominance != 1 {
                let others_max = if dominance == 0 {
                    p[1].max(p[2])
                } else {
                    p[0].max(p[1])
                };
                let dominated = if dominance == 0 { p[0] } else { p[2] };
                if dominated as i32 > others_max as i32 + 20 {
                    if dominance == 0 {
                        np[0] = others_max;
                    } else {
                        np[2] = others_max;
                    }
                }
            }
        }
        // Alpha proporcional a qué tan lejos está del key (suaviza bordes).
        let dist = (d2 as f64).sqrt() as i32;
        let alpha = ((dist - tol) * 255 / (441 - tol).max(1)).clamp(0, 255) as u8;
        np[3] = np[3].min(alpha.max(200)); // conserva alpha original si es menor
        out.put_pixel(x, y, np);
    }
    out
}

/// Bounding box de píxeles no transparentes; crop. Si todo es transparente,
/// devuelve imagen 1x1 transparente (determinista, no panic).
fn trim_alpha(img: &RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    let (mut min_x, mut min_y, mut max_x, mut max_y) = (w, h, 0u32, 0u32);
    let mut found = false;
    for y in 0..h {
        for x in 0..w {
            if img.get_pixel(x, y)[3] > 8 {
                found = true;
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
            }
        }
    }
    if !found {
        return RgbaImage::from_pixel(1, 1, Rgba([0, 0, 0, 0]));
    }
    imageops::crop_imm(img, min_x, min_y, max_x - min_x + 1, max_y - min_y + 1).to_image()
}

fn resize_fit(img: &DynamicImage, w: u32, h: u32, fit: &str) -> Result<DynamicImage, String> {
    let rgba = img.to_rgba8();
    let (sw, sh) = rgba.dimensions();
    let out = match fit {
        "contain" => {
            let scale = (w as f64 / sw as f64).min(h as f64 / sh as f64);
            let nw = ((sw as f64 * scale).round() as u32).max(1);
            let nh = ((sh as f64 * scale).round() as u32).max(1);
            imageops::resize(&rgba, nw, nh, imageops::FilterType::Lanczos3)
        }
        "cover" => {
            let scale = (w as f64 / sw as f64).max(h as f64 / sh as f64);
            let nw = ((sw as f64 * scale).round() as u32).max(1);
            let nh = ((sh as f64 * scale).round() as u32).max(1);
            let big = imageops::resize(&rgba, nw, nh, imageops::FilterType::Lanczos3);
            let (bw, bh) = big.dimensions();
            let x = (bw.saturating_sub(w)) / 2;
            let y = (bh.saturating_sub(h)) / 2;
            imageops::crop_imm(&big, x, y, w.min(bw), h.min(bh)).to_image()
        }
        "exact" => imageops::resize(&rgba, w, h, imageops::FilterType::Lanczos3),
        other => return Err(format!("fit desconocido: {other} (exact|contain|cover)")),
    };
    Ok(DynamicImage::ImageRgba8(out))
}

/// Corta en cols×rows celdas uniformes (sprite sheet). Cada celda se
/// devuelve como PNG base64; con trim_cells se recorta el alpha antes.
fn slice_grid(
    img: &RgbaImage,
    cols: u32,
    rows: u32,
    trim_cells: bool,
) -> Result<(Vec<String>, Vec<CellMeta>), String> {
    let (w, h) = img.dimensions();
    let cw = w / cols;
    let ch = h / rows;
    if cw == 0 || ch == 0 {
        return Err(format!(
            "grid {}x{} excede la imagen {}x{} — celdas de 0px",
            cols, rows, w, h
        ));
    }
    let mut cells = Vec::new();
    let mut meta = Vec::new();
    let mut idx = 0usize;
    for r in 0..rows {
        for c in 0..cols {
            let x = c * cw;
            let y = r * ch;
            let cell = imageops::crop_imm(img, x, y, cw, ch).to_image();
            let cell = if trim_cells { trim_alpha(&cell) } else { cell };
            let (cw2, ch2) = cell.dimensions();
            let mut buf = Vec::new();
            DynamicImage::ImageRgba8(cell)
                .write_to(&mut std::io::Cursor::new(&mut buf), image::ImageFormat::Png)
                .map_err(|e| format!("encode cell {idx}: {e}"))?;
            cells.push(B64.encode(&buf));
            meta.push(CellMeta {
                index: idx,
                col: c,
                row: r,
                width: cw2,
                height: ch2,
            });
            idx += 1;
        }
    }
    Ok((cells, meta))
}

fn parse_color(s: &str) -> Result<[u8; 3], String> {
    let s = s.trim();
    let named = if s.starts_with('#') {
        s
    } else {
        match s.to_lowercase().as_str() {
            "green" | "chroma_green" => "#00FF00",
            "magenta" | "chroma_magenta" | "fuchsia" => "#FF00FF",
            "blue" => "#0000FF",
            other => {
                return Err(format!(
                    "color desconocido: {other} (#RRGGBB|green|magenta|blue)"
                ))
            }
        }
    };
    let hex = named.trim_start_matches('#');
    if hex.len() != 6 {
        return Err(format!("color inválido: {s} — usar #RRGGBB"));
    }
    let r = u8::from_str_radix(&hex[0..2], 16).map_err(|_| "hex inválido".to_string())?;
    let g = u8::from_str_radix(&hex[2..4], 16).map_err(|_| "hex inválido".to_string())?;
    let b = u8::from_str_radix(&hex[4..6], 16).map_err(|_| "hex inválido".to_string())?;
    Ok([r, g, b])
}

fn strip_data_url(s: &str) -> &str {
    if let Some(idx) = s.find("base64,") {
        &s[idx + 7..]
    } else {
        s
    }
}
