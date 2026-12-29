//! byebut-sculpt FEM — análisis estructural estático (port de sculta-fem v0.6.0)
//!
//! Wrapper sobre el crate `byebut-sculpt-fem`: elementos H8 + solver PCG
//! matrix-free. Devuelve tensiones von Mises, deflexión y factor de seguridad.

use serde::Deserialize;
use std::path::Path;
use byebut_sculpt_core::import::import_mesh_bytes;
use byebut_sculpt_fem::{list_materials, solve_static_fem, FemOptions};

const ALLOWED_MESH_EXTS: &[&str] = &["stl", "glb", "obj", "3mf"];

#[derive(Debug, Deserialize)]
pub struct FemCheckRequest {
    /// Path al mesh (.stl/.glb/.obj/.3mf) relativo al cwd del sidecar o absoluto.
    pub path: String,
    /// Resto de opciones FEM con los mismos defaults que el crate
    /// (material, fixed, load_face, force_n, max_grid_cells, etc.).
    #[serde(flatten)]
    pub options: FemOptions,
}

/// POST /byebut-fem/materials — materiales isótropas built-in.
pub fn fem_materials() -> serde_json::Value {
    serde_json::to_value(list_materials()).unwrap_or(serde_json::Value::Null)
}

/// POST /byebut-fem/check — corre el solver estático sobre un mesh en disco.
pub fn fem_check(req: &FemCheckRequest) -> Result<serde_json::Value, String> {
    let path = Path::new(&req.path);
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !ALLOWED_MESH_EXTS.contains(&ext.as_str()) {
        return Err(format!("unsupported mesh extension '.{ext}' (allowed: {ALLOWED_MESH_EXTS:?})"));
    }
    let canonical = path
        .canonicalize()
        .map_err(|e| format!("cannot resolve mesh path '{}': {e}", req.path))?;
    if !canonical.is_file() {
        return Err(format!("mesh file not found: {}", canonical.display()));
    }
    let bytes = std::fs::read(&canonical)
        .map_err(|e| format!("failed to read {}: {e}", canonical.display()))?;
    let mesh = import_mesh_bytes(&bytes, &ext)
        .map_err(|e| format!("mesh import failed: {e}"))?;
    let report = solve_static_fem(&mesh, &req.options).map_err(|e| e.to_string())?;
    Ok(serde_json::to_value(report).unwrap_or(serde_json::Value::Null))
}
