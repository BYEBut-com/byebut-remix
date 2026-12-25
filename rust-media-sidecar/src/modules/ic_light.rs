//! IC-Light Module — Deterministic 2D Relighting & Recolouring engine.
//!
//! Applies directional studio lighting (left, right, top, rim) and color
//! temperature shifts to an input image or procedural canvas.

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::{ImageFormat, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::time::Instant;

#[derive(Debug, Deserialize)]
pub struct IcLightRequest {
    pub image_base64: Option<String>,
    #[serde(default = "default_direction")]
    pub light_direction: String, // "left" | "right" | "top" | "rim"
    #[serde(default = "default_intensity")]
    pub intensity: f32,
    #[serde(default = "default_tint")]
    pub tint_rgb: [u8; 3],
}

fn default_direction() -> String {
    "left".to_string()
}
fn default_intensity() -> f32 {
    0.75
}
fn default_tint() -> [u8; 3] {
    [255, 220, 180]
}

#[derive(Debug, Serialize)]
pub struct IcLightResponse {
    pub success: bool,
    pub image_base64: String,
    pub light_direction: String,
    pub latency_ms: u64,
    pub engine: String,
}

pub fn apply_relighting(req: &IcLightRequest) -> Result<IcLightResponse, String> {
    let start = Instant::now();
    let intensity = req.intensity.clamp(0.0, 2.0);

    let mut img = if let Some(raw) = &req.image_base64 {
        let clean = raw.split(',').last().unwrap_or(raw);
        let bytes = B64.decode(clean).map_err(|e| format!("invalid base64: {e}"))?;
        image::load_from_memory(&bytes)
            .map_err(|e| format!("invalid image: {e}"))?
            .to_rgba8()
    } else {
        RgbaImage::from_pixel(256, 256, Rgba([60, 70, 90, 255]))
    };

    let (w, h) = (img.width(), img.height());
    let dir = req.light_direction.to_lowercase();

    for y in 0..h {
        for x in 0..w {
            let nx = x as f32 / w.max(1) as f32;
            let ny = y as f32 / h.max(1) as f32;
            let falloff = match dir.as_str() {
                "right" => nx,
                "top" => 1.0 - ny,
                "rim" => ((nx - 0.5).abs() * 2.0).clamp(0.0, 1.0),
                _ => 1.0 - nx, // left
            };
            let factor = falloff * intensity * 0.6;
            let p = img.get_pixel(x, y).0;
            let r = (p[0] as f32 + req.tint_rgb[0] as f32 * factor).clamp(0.0, 255.0) as u8;
            let g = (p[1] as f32 + req.tint_rgb[1] as f32 * factor).clamp(0.0, 255.0) as u8;
            let b = (p[2] as f32 + req.tint_rgb[2] as f32 * factor).clamp(0.0, 255.0) as u8;
            img.put_pixel(x, y, Rgba([r, g, b, p[3]]));
        }
    }

    let mut buf = Cursor::new(Vec::new());
    img.write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG encode failed: {e}"))?;

    Ok(IcLightResponse {
        success: true,
        image_base64: format!("data:image/png;base64,{}", B64.encode(buf.into_inner())),
        light_direction: dir,
        latency_ms: start.elapsed().as_millis() as u64,
        engine: "bsre_ic_light_2d".to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ic_light_default() {
        let req = IcLightRequest {
            image_base64: None,
            light_direction: "rim".to_string(),
            intensity: 0.8,
            tint_rgb: [255, 200, 150],
        };
        let res = apply_relighting(&req).unwrap();
        assert!(res.success);
        assert_eq!(res.light_direction, "rim");
    }
}
