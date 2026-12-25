//! Inpainting/Outpainting Module
//! Edición de imágenes: inpainting (reparar áreas) y outpainting (extender límites)
//! Bridge a subprocess Python (diffusers + Stable Diffusion inpainting)

use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct InpaintingRequest {
    pub input_image: String, // base64 o URL
    pub mask: String, // base64 PNG (blanco=inpaint, negro=conservar)
    pub prompt: String,
    pub negative_prompt: String,
    pub grow_mask_by: u32,
    pub strength: f32, // 0.0 - 1.0
    pub steps: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OutpaintingRequest {
    pub input_image: String, // base64 o URL
    pub outpaint_direction: String, // "left", "right", "top", "bottom", "all"
    pub prompt: String,
    pub negative_prompt: String,
    pub pad_pixels: u32,
    pub steps: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct InpaintingResponse {
    pub result_image: String, // base64 PNG
    pub model_used: String,
    pub latency_ms: u64,
}

/// Aplica inpainting (bridge a Python diffusers)
pub fn apply_inpainting(req: &InpaintingRequest) -> Result<InpaintingResponse, String> {
    let start = std::time::Instant::now();

    let output = Command::new("python3")
        .arg("scripts/media/inpainting.py")
        .arg("--input")
        .arg(&req.input_image)
        .arg("--mask")
        .arg(&req.mask)
        .arg("--prompt")
        .arg(&req.prompt)
        .arg("--negative-prompt")
        .arg(&req.negative_prompt)
        .arg("--grow-mask-by")
        .arg(req.grow_mask_by.to_string())
        .arg("--strength")
        .arg(req.strength.to_string())
        .arg("--steps")
        .arg(req.steps.to_string())
        .output();

    match output {
        Ok(output) => {
            if output.status.success() {
                let result_str = String::from_utf8_lossy(&output.stdout);
                match serde_json::from_str::<InpaintingResponse>(&result_str) {
                    Ok(mut response) => {
                        response.latency_ms = start.elapsed().as_millis() as u64;
                        Ok(response)
                    }
                    Err(e) => Err(format!("Failed to parse Python output: {}", e)),
                }
            } else {
                let err_str = String::from_utf8_lossy(&output.stderr);
                Err(format!("Python script failed: {}", err_str))
            }
        }
        Err(e) => Err(format!("Failed to execute Python: {}", e)),
    }
}

/// Aplica outpainting (bridge a Python diffusers)
pub fn apply_outpainting(req: &OutpaintingRequest) -> Result<InpaintingResponse, String> {
    let start = std::time::Instant::now();

    let output = Command::new("python3")
        .arg("scripts/media/outpainting.py")
        .arg("--input")
        .arg(&req.input_image)
        .arg("--direction")
        .arg(&req.outpaint_direction)
        .arg("--prompt")
        .arg(&req.prompt)
        .arg("--negative-prompt")
        .arg(&req.negative_prompt)
        .arg("--pad-pixels")
        .arg(req.pad_pixels.to_string())
        .arg("--steps")
        .arg(req.steps.to_string())
        .output();

    match output {
        Ok(output) => {
            if output.status.success() {
                let result_str = String::from_utf8_lossy(&output.stdout);
                match serde_json::from_str::<InpaintingResponse>(&result_str) {
                    Ok(mut response) => {
                        response.latency_ms = start.elapsed().as_millis() as u64;
                        Ok(response)
                    }
                    Err(e) => Err(format!("Failed to parse Python output: {}", e)),
                }
            } else {
                let err_str = String::from_utf8_lossy(&output.stderr);
                Err(format!("Python script failed: {}", err_str))
            }
        }
        Err(e) => Err(format!("Failed to execute Python: {}", e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_directions() {
        assert_eq!(["left", "right", "top", "bottom", "all"]
                   .contains(&"left"), true);
    }
}
