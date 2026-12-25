//! LUTs (Color Grading) Module
//! Aplica LUTs .cube (Adobe/Resolve) a imágenes/videos
//! Bridge a subprocess Python (OpenCV + custom parser .cube)

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct LUTRequest {
    pub input_image: String, // base64 o URL
    pub lut_file: Option<String>, // base64 .cube o ruta predefinida
    pub lut_preset: Option<String>, // "teal-orange", "soft-fujifilm", "cinematic", "vintage"
    pub intensity: f32, // 0.0 = no effect, 1.0 = full LUT
    pub mode: String, // "3d", "1d", "combined"
    pub interpolation: String, // "tetrahedral", "trilinear"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LUTResponse {
    pub graded_image: String, // base64 PNG
    pub lut_used: String,
    pub intensity: f32,
    pub latency_ms: u64,
}

/// Directorio de presets LUTs
fn luts_dir() -> PathBuf {
    std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("luts")
}

/// Aplica LUT a imagen (bridge a Python)
pub fn apply_lut(req: &LUTRequest) -> Result<LUTResponse, String> {
    let start = std::time::Instant::now();

    // Determinar archivo LUT
    let lut_path = if let Some(preset) = &req.lut_preset {
        let preset_path = luts_dir().join(format!("{}.cube", preset));
        if preset_path.exists() {
            preset_path.to_string_lossy().to_string()
        } else {
            return Err(format!("LUT preset not found: {}", preset));
        }
    } else if let Some(lut_file) = &req.lut_file {
        lut_file.clone()
    } else {
        return Err("Either lut_preset or lut_file must be provided".to_string());
    };

    // Bridge a Python script
    let output = Command::new("python3")
        .arg("scripts/media/luts_apply.py")
        .arg("--input")
        .arg(&req.input_image)
        .arg("--lut")
        .arg(&lut_path)
        .arg("--intensity")
        .arg(req.intensity.to_string())
        .arg("--mode")
        .arg(&req.mode)
        .arg("--interpolation")
        .arg(&req.interpolation)
        .output();

    match output {
        Ok(output) => {
            if output.status.success() {
                let result_str = String::from_utf8_lossy(&output.stdout);
                match serde_json::from_str::<LUTResponse>(&result_str) {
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
    fn test_luts_dir() {
        let dir = luts_dir();
        assert!(dir.ends_with("luts"));
    }
}
