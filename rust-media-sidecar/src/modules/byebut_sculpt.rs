//! byebut-sculpt 3D Generation Module — CPU-only text-to-3D engine
//!
//! Wrapper sobre byebut-sculpt (Rust, 4 MB, no GPU, MCP server)
//! Genera meshes 3D desde texto, procedurales, con PBR textures, rigging, animation
//! Exporta a glTF/GLB, OBJ, STL, 3MF, STEP, DXF
//!
//! Binario esperado: rust-media-sidecar/bin/byebut-sculpt.exe (Windows) o byebut-sculpt (Linux/Mac)

use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::Instant;

#[derive(Debug, Deserialize)]
pub struct ByeButSculptRequest {
    pub prompt: String,
    #[serde(default = "default_format")]
    pub format: String, // "glb" | "obj" | "stl" | "3mf" | "step" | "dxf"
    #[serde(default = "default_resolution")]
    pub resolution: String, // "low" | "medium" | "high"
    #[serde(default = "default_scene")]
    pub scene: bool, // multi-part export
    #[serde(default = "default_uv")]
    pub uv: bool, // unwrap UVs
    #[serde(default = "default_material")]
    pub material: Option<String>, // preset material
}

fn default_format() -> String {
    "glb".to_string()
}

fn default_resolution() -> String {
    "medium".to_string()
}

fn default_scene() -> bool {
    false
}

fn default_uv() -> bool {
    true
}

fn default_material() -> Option<String> {
    None
}

#[derive(Debug, Serialize)]
pub struct ByeButSculptResponse {
    pub success: bool,
    pub format: String,
    pub vertex_count: Option<usize>,
    pub face_count: Option<usize>,
    pub output_path: String,
    pub preview_path: Option<String>,
    pub error: Option<String>,
    pub latency_ms: u64,
    pub engine: String,
}

/// Genera 3D asset usando byebut-sculpt (CPU-only, Rust engine)
pub fn generate_3d_asset_byebut(req: &ByeButSculptRequest, output_dir: &str) -> Result<ByeButSculptResponse, String> {
    let start = Instant::now();

    if req.prompt.trim().is_empty() {
        return Err("prompt cannot be empty".to_string());
    }

    // Path al binario byebut-sculpt
    let exe_path = if cfg!(windows) {
        PathBuf::from("bin/byebut-sculpt.exe")
    } else {
        PathBuf::from("bin/byebut-sculpt")
    };

    if !exe_path.exists() {
        return Err(format!("byebut-sculpt binary not found at {:?}", exe_path));
    }

    // Script byebut-sculpt-Pipe procedural desde prompt
    let script = build_byebut_script(req);

    // Nombre de archivo de salida
    let filename = sanitize_filename(&req.prompt);
    let output_path = format!("{}/{}.{}", output_dir, filename, req.format);
    let preview_path = format!("{}/{}_preview.png", output_dir, filename);

    // Construir comando byebut-sculpt
    let mut cmd = Command::new(&exe_path);
    cmd.arg("eval")
        .arg("--strict")
        .arg("--critique");

    if req.scene {
        cmd.arg("--scene");
    }

    cmd.arg("--out")
        .arg(&output_path)
        .arg("--render")
        .arg(&preview_path);

    // Pasar script via stdin
    cmd.arg("-");

    // Ejecutar
    let output = match cmd
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
    {
        Ok(mut child) => {
            // Escribir script en stdin
            if let Some(ref mut stdin) = child.stdin {
                if let Err(e) = stdin.write_all(script.as_bytes()) {
                    return Err(format!("Failed to write script to stdin: {}", e));
                }
            }

            match child.wait_with_output() {
                Ok(o) => o,
                Err(e) => return Err(format!("Failed to wait for byebut-sculpt: {}", e)),
            }
        }
        Err(e) => return Err(format!("Failed to spawn byebut-sculpt: {}", e)),
    };

    let latency_ms = start.elapsed().as_millis() as u64;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("byebut-sculpt failed: {}", stderr));
    }

    // Parsear output para extraer vertex/face count si está disponible
    let stdout = String::from_utf8_lossy(&output.stdout);
    let (vertex_count, face_count) = parse_output_counts(&stdout);

    Ok(ByeButSculptResponse {
        success: true,
        format: req.format.clone(),
        vertex_count,
        face_count,
        output_path,
        preview_path: Some(preview_path),
        error: None,
        latency_ms,
        engine: "byebut-sculpt-rust-cpu".to_string(),
    })
}

/// Construye script byebut-sculpt-Pipe desde prompt
fn build_byebut_script(req: &ByeButSculptRequest) -> String {
    let mut script = String::new();

    // Parsear prompt para extraer keywords básicos
    let prompt_lower = req.prompt.to_lowercase();

    // Determinar forma base basada en keywords
    if prompt_lower.contains("box") || prompt_lower.contains("cube") {
        script.push_str(&format!(
            "shape = box(1.0, 1.0, 1.0) | mat(\"{}\")",
            req.material.as_deref().unwrap_or("plastic")
        ));
    } else if prompt_lower.contains("sphere") || prompt_lower.contains("ball") {
        script.push_str(&format!(
            "shape = sphere(0.5) | mat(\"{}\")",
            req.material.as_deref().unwrap_or("glass")
        ));
    } else if prompt_lower.contains("cylinder") || prompt_lower.contains("tube") {
        script.push_str(&format!(
            "shape = cyl(0.3, 1.0) | mat(\"{}\")",
            req.material.as_deref().unwrap_or("metal")
        ));
    } else {
        // Default: box
        script.push_str(&format!(
            "shape = box(1.0, 1.0, 1.0) | mat(\"{}\")",
            req.material.as_deref().unwrap_or("plastic")
        ));
    }

    // Agregar modifiers basados en keywords
    if prompt_lower.contains("bevel") {
        script.push_str(" | bevel(0.05)");
    }

    if prompt_lower.contains("smooth") {
        script.push_str(" | subsurf(2)");
    }

    // Agregar texture si se pide
    if prompt_lower.contains("texture") || prompt_lower.contains("paint") {
        script.push_str(" | paint(\"noise\")");
    }

    script
}

/// Parsea output de byebut-sculpt para extraer vertex/face count
fn parse_output_counts(output: &str) -> (Option<usize>, Option<usize>) {
    let mut vertex_count = None;
    let mut face_count = None;

    for line in output.lines() {
        if line.contains("V=") {
            if let Some(rest) = line.split("V=").nth(1) {
                if let Some(num_str) = rest.split_whitespace().next() {
                    if let Ok(num) = num_str.parse::<usize>() {
                        vertex_count = Some(num);
                    }
                }
            }
        }
        if line.contains("F=") {
            if let Some(rest) = line.split("F=").nth(1) {
                if let Some(num_str) = rest.split_whitespace().next() {
                    if let Ok(num) = num_str.parse::<usize>() {
                        face_count = Some(num);
                    }
                }
            }
        }
    }

    (vertex_count, face_count)
}

/// Sanitiza prompt para usar como nombre de archivo
fn sanitize_filename(prompt: &str) -> String {
    prompt
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '_' })
        .take(50)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_filename() {
        assert_eq!(sanitize_filename("a test 123"), "a_test_123");
        assert_eq!(sanitize_filename("box/plastic"), "box_plastic");
    }

    #[test]
    fn test_build_byebut_script() {
        let req = ByeButSculptRequest {
            prompt: "a smooth sphere made of glass".to_string(),
            format: "glb".to_string(),
            resolution: "medium".to_string(),
            scene: false,
            uv: true,
            material: Some("glass".to_string()),
        };
        let script = build_byebut_script(&req);
        assert!(script.contains("sphere"));
        assert!(script.contains("glass"));
        assert!(script.contains("smooth"));
    }
}
