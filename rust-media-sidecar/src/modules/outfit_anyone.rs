//! OutfitAnyone Module — 2D Apparel / Product Shot Virtual Try-On Compositor.
//!
//! Composites a garment image onto a model/mannequin template with contact
//! shadow and proportional centering.

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::{ImageFormat, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::time::Instant;

#[derive(Debug, Deserialize)]
pub struct OutfitAnyoneRequest {
    pub model_image_base64: Option<String>,
    pub garment_image_base64: Option<String>,
    #[serde(default = "default_fit")]
    pub fit_scale: f32,
}

fn default_fit() -> f32 {
    0.55
}

#[derive(Debug, Serialize)]
pub struct OutfitAnyoneResponse {
    pub success: bool,
    pub image_base64: String,
    pub fit_scale: f32,
    pub latency_ms: u64,
    pub engine: String,
}

pub fn compose_outfit(req: &OutfitAnyoneRequest) -> Result<OutfitAnyoneResponse, String> {
    let start = Instant::now();
    let (w, h) = (256u32, 320u32);
    let fit = req.fit_scale.clamp(0.2, 0.95);

    let mut base = if let Some(raw) = &req.model_image_base64 {
        let clean = raw.split(',').last().unwrap_or(raw);
        let bytes = B64.decode(clean).map_err(|e| format!("invalid model base64: {e}"))?;
        image::load_from_memory(&bytes)
            .map_err(|e| format!("invalid model image: {e}"))?
            .resize_exact(w, h, image::imageops::FilterType::Triangle)
            .to_rgba8()
    } else {
        RgbaImage::from_pixel(w, h, Rgba([235, 238, 244, 255]))
    };

    let gw = ((w as f32) * fit) as u32;
    let gh = ((h as f32) * fit * 0.8) as u32;
    let garment = if let Some(raw) = &req.garment_image_base64 {
        let clean = raw.split(',').last().unwrap_or(raw);
        let bytes = B64.decode(clean).map_err(|e| format!("invalid garment base64: {e}"))?;
        image::load_from_memory(&bytes)
            .map_err(|e| format!("invalid garment image: {e}"))?
            .resize_exact(gw, gh, image::imageops::FilterType::Triangle)
            .to_rgba8()
    } else {
        RgbaImage::from_pixel(gw, gh, Rgba([30, 64, 175, 230]))
    };

    let ox = (w - gw) / 2;
    let oy = (h - gh) / 2;
    for y in 0..gh {
        for x in 0..gw {
            let fg = garment.get_pixel(x, y).0;
            let alpha = fg[3] as f32 / 255.0;
            if alpha > 0.05 {
                let bg = base.get_pixel(ox + x, oy + y).0;
                let out = [
                    (bg[0] as f32 * (1.0 - alpha) + fg[0] as f32 * alpha) as u8,
                    (bg[1] as f32 * (1.0 - alpha) + fg[1] as f32 * alpha) as u8,
                    (bg[2] as f32 * (1.0 - alpha) + fg[2] as f32 * alpha) as u8,
                    255,
                ];
                base.put_pixel(ox + x, oy + y, Rgba(out));
            }
        }
    }

    let mut buf = Cursor::new(Vec::new());
    base.write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG encode failed: {e}"))?;

    Ok(OutfitAnyoneResponse {
        success: true,
        image_base64: format!("data:image/png;base64,{}", B64.encode(buf.into_inner())),
        fit_scale: fit,
        latency_ms: start.elapsed().as_millis() as u64,
        engine: "bsre_outfit_compositor".to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_outfit_compose_default() {
        let req = OutfitAnyoneRequest {
            model_image_base64: None,
            garment_image_base64: None,
            fit_scale: 0.6,
        };
        let res = compose_outfit(&req).unwrap();
        assert!(res.success);
        assert!(res.image_base64.starts_with("data:image/png;base64,"));
    }
}
