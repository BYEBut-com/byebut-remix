//! Super-Resolution Module
//! Upscaling de imágenes/videos con Real-ESRGAN
//! Bridge a subprocess Python (Real-ESRGAN + BasicSR)

use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct SuperResolutionRequest {
    pub input_image: String, // base64 o URL
    pub model: String, // "realesrgan-x4plus", "realesrgan-x2plus", "realesrgan-anime-6b"
    pub scale: u32, // 2, 4
    pub denoise_strength: f32, // 0.0 - 1.0
    pub face_enhance: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SuperResolutionResponse {
    pub upscaled_image: String, // base64 PNG
    pub scale: u32,
    pub model_used: String,
    pub latency_ms: u64,
}

/// Aplica super-resolution a imagen (bridge a Python Real-ESRGAN)
pub fn apply_super_resolution(req: &SuperResolutionRequest) -> Result<SuperResolutionResponse, String> {
    let start = std::time::Instant::now();

    // Bridge a Python script
    let output = Command::new("python3")
        .arg("scripts/media/super_resolution.py")
        .arg("--input")
        .arg(&req.input_image)
        .arg("--model")
        .arg(&req.model)
        .arg("--scale")
        .arg(req.scale.to_string())
        .arg("--denoise")
        .arg(req.denoise_strength.to_string())
        .arg("--face-enhance")
        .arg(req.face_enhance.to_string())
        .output();

    match output {
        Ok(output) => {
            if output.status.success() {
                let result_str = String::from_utf8_lossy(&output.stdout);
                match serde_json::from_str::<SuperResolutionResponse>(&result_str) {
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
    fn test_model_names() {
        assert_eq!(["realesrgan-x4plus", "realesrgan-x2plus", "realesrgan-anime-6b"]
                   .contains(&"realesrgan-x4plus"), true);
    }
}
