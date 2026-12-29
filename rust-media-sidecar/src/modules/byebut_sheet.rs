//! byebut-sculpt Sheet Metal — bend math, unfold DXF y fold STEP (port de sculta-sheet v0.6.0)
//!
//! Wrapper sobre el crate `byebut-sculpt-sheet`: cálculo de bend allowance,
//! flat-pattern R12 DXF por capas y sólido analítico watertight.

use serde::Deserialize;
use std::path::{Path, PathBuf};
use byebut_sculpt_core::export::export_mesh_bytes_with_unit;
use byebut_sculpt_core::Unit;
use byebut_sculpt_sheet::{compute_bend, fold, list_materials, unfold, SheetPart};

/// POST /byebut-sheet/bend — bend allowance/OSSB/BD para una línea de doblez.
#[derive(Debug, Deserialize)]
pub struct SheetBendRequest {
    pub thickness: f64,
    pub inside_radius: f64,
    #[serde(default = "default_angle")]
    pub angle_deg: f64,
    #[serde(default = "default_k")]
    pub k_factor: Option<f64>,
}

fn default_angle() -> f64 {
    90.0
}
fn default_k() -> Option<f64> {
    None
}

/// POST /byebut-sheet/unfold|fold — spec SheetPart JSON + outputs opcionales.
#[derive(Debug, Deserialize)]
pub struct SheetPartRequest {
    pub part: SheetPart,
    /// Nombre de archivo de salida (sin path traversal). unfold → .dxf, fold → .step/.glb.
    #[serde(default)]
    pub out: Option<String>,
}

/// POST /byebut-sheet/materials — materiales de chapa built-in.
pub fn sheet_materials() -> serde_json::Value {
    serde_json::to_value(list_materials()).unwrap_or(serde_json::Value::Null)
}

/// POST /byebut-sheet/bend
pub fn sheet_bend(req: &SheetBendRequest) -> Result<serde_json::Value, String> {
    let k = req.k_factor.unwrap_or(0.42);
    let calc = compute_bend(req.thickness, req.inside_radius, req.angle_deg, k)
        .map_err(|e| e.to_string())?;
    Ok(serde_json::to_value(calc).unwrap_or(serde_json::Value::Null))
}

/// POST /byebut-sheet/unfold — flat pattern + DXF R12 opcional en outputs/byebut_sheet/.
pub fn sheet_unfold(req: &SheetPartRequest) -> Result<serde_json::Value, String> {
    let fp = unfold(&req.part).map_err(|e| e.to_string())?;
    let mut out_path = None;
    if let Some(name) = &req.out {
        let path = safe_output_path(name, "dxf")?;
        std::fs::write(&path, fp.to_r12_dxf())
            .map_err(|e| format!("failed to write {}: {e}", path.display()))?;
        out_path = Some(path.display().to_string());
    }
    Ok(serde_json::json!({
        "pattern": fp,
        "dxf_path": out_path,
    }))
}

/// POST /byebut-sheet/fold — sólido analítico watertight + export .step/.glb opcional.
pub fn sheet_fold(req: &SheetPartRequest) -> Result<serde_json::Value, String> {
    let folded = fold(&req.part).map_err(|e| e.to_string())?;
    let mut out_path = None;
    if let Some(name) = &req.out {
        let path = safe_output_path(name, "")?;
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("step")
            .to_ascii_lowercase();
        if !["step", "stp", "glb", "obj", "stl", "3mf"].contains(&ext.as_str()) {
            return Err(format!("unsupported export extension '.{ext}'"));
        }
        let bytes = export_mesh_bytes_with_unit(&folded.mesh, &ext, Unit::Millimeter)
            .map_err(|e| format!("export failed: {e}"))?;
        std::fs::write(&path, bytes)
            .map_err(|e| format!("failed to write {}: {e}", path.display()))?;
        out_path = Some(path.display().to_string());
    }
    Ok(serde_json::json!({
        "watertight": folded.watertight,
        "volume_mm3": folded.volume_mm3,
        "analytic_cylinders": folded.analytic_cylinders,
        "analytic_planes": folded.analytic_planes,
        "export_path": out_path,
    }))
}

/// Resuelve `name` dentro de outputs/byebut_sheet/ sin permitir path traversal.
fn safe_output_path(name: &str, default_ext: &str) -> Result<PathBuf, String> {
    let file = Path::new(name)
        .file_name()
        .and_then(|f| f.to_str())
        .ok_or_else(|| "invalid output filename".to_string())?;
    if file.contains("..") {
        return Err("output filename must not contain '..'".to_string());
    }
    let dir = PathBuf::from("outputs/byebut_sheet");
    std::fs::create_dir_all(&dir).map_err(|e| format!("failed to create {}: {e}", dir.display()))?;
    let mut path = dir.join(file);
    if path.extension().is_none() && !default_ext.is_empty() {
        path.set_extension(default_ext);
    }
    Ok(path)
}
