//! Bridge module connecting ByeBut's proprietary clean-room `byebut-kernel3d`
//! directly in-process inside `rust-media-sidecar` (zero process spawn, zero GPL, zero GPU).
//! Includes:
//! - Tiered entitlement gating (free vs pro/team/enterprise — value is metered in portions)
//! - In-memory learning telemetry for internal prediction & demand analytics

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use byebut_kernel3d::cutlist::{compute_cutlist, CutListReport};
use byebut_kernel3d::geometry::PrimitiveSpec;
use byebut_kernel3d::quote::{MaterialSpec, QuoteRequest, MATERIALS};
use byebut_kernel3d::{evaluate_and_export, evaluate_quote_only, KernelEvaluation, KernelRequest};
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlanTier {
    Free,
    Pro,
    Team,
    Enterprise,
}

impl PlanTier {
    pub fn from_header(v: Option<&str>) -> Self {
        match v.unwrap_or("free").trim().to_lowercase().as_str() {
            "pro" => Self::Pro,
            "team" => Self::Team,
            "enterprise" => Self::Enterprise,
            _ => Self::Free,
        }
    }

    pub fn allows_format(self, format: &str) -> bool {
        match format.trim().to_lowercase().as_str() {
            "stl" | "obj" | "glb" | "svg" => true,
            // Premium manufacturing formats require paid tier
            "3mf" | "dxf" => !matches!(self, Self::Free),
            _ => false,
        }
    }

    pub fn allows_full_cutlist(self) -> bool {
        !matches!(self, Self::Free)
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Free => "free",
            Self::Pro => "pro",
            Self::Team => "team",
            Self::Enterprise => "enterprise",
        }
    }
}

#[derive(Debug, Default, Clone, Serialize)]
pub struct KernelTelemetrySnapshot {
    pub total_evaluations: u64,
    pub total_quotes: u64,
    pub total_exports: u64,
    pub total_cutlists: u64,
    pub total_quoted_usd: f64,
    pub gated_upgrade_prompts: u64,
    pub by_material: HashMap<String, u64>,
    pub by_format: HashMap<String, u64>,
    pub by_dfm_grade: HashMap<String, u64>,
}

static TELEMETRY: Lazy<Mutex<KernelTelemetrySnapshot>> =
    Lazy::new(|| Mutex::new(KernelTelemetrySnapshot::default()));

fn record_telemetry(eval: &KernelEvaluation, kind: &str) {
    if let Ok(mut t) = TELEMETRY.lock() {
        t.total_evaluations += 1;
        match kind {
            "quote" => t.total_quotes += 1,
            "export" => t.total_exports += 1,
            _ => {}
        }
        if let Some(q) = &eval.quote {
            t.total_quoted_usd = ((t.total_quoted_usd + q.total_retail_usd) * 100.0).round() / 100.0;
            *t.by_material.entry(q.material_id.clone()).or_insert(0) += 1;
        }
        if eval.format != "none" {
            *t.by_format.entry(eval.format.clone()).or_insert(0) += 1;
        }
        *t.by_dfm_grade.entry(eval.dfm.grade.to_string()).or_insert(0) += 1;
    }
}

fn record_gate_hit() {
    if let Ok(mut t) = TELEMETRY.lock() {
        t.gated_upgrade_prompts += 1;
    }
}

pub fn kernel_telemetry_snapshot() -> KernelTelemetrySnapshot {
    TELEMETRY
        .lock()
        .map(|t| t.clone())
        .unwrap_or_default()
}

#[derive(Debug, Deserialize)]
pub struct KernelQuoteRequest {
    #[serde(default = "default_name")]
    pub name: String,
    pub primitive: PrimitiveSpec,
    pub quote: QuoteRequest,
}

#[derive(Debug, Deserialize)]
pub struct KernelCutListRequest {
    pub primitive: PrimitiveSpec,
    #[serde(default = "default_qty")]
    pub quantity: u32,
    #[serde(default)]
    pub sheet_width_mm: Option<f64>,
    #[serde(default)]
    pub sheet_height_mm: Option<f64>,
    #[serde(default)]
    pub kerf_mm: Option<f64>,
}

fn default_qty() -> u32 {
    1
}
fn default_name() -> String {
    "byebut_part".to_string()
}

#[derive(Debug, Serialize)]
pub struct KernelGenerateResponse {
    pub success: bool,
    pub tier: &'static str,
    pub evaluation: KernelEvaluation,
    pub output_path: String,
    pub byte_size: usize,
    pub download_base64: String,
}

#[derive(Debug, Serialize)]
pub struct KernelCutListResponse {
    pub success: bool,
    pub tier: &'static str,
    pub full_unlocked: bool,
    pub upgrade_required_for: Option<&'static str>,
    pub cutlist: CutListReport,
}

/// Evaluates a parametric part in-process using `byebut-kernel3d`, enforces tier gating,
/// records internal learning telemetry, writes the artifact, and returns base64 bytes.
pub fn kernel_generate_and_save(
    req: &KernelRequest,
    output_dir: &str,
    tier: PlanTier,
) -> Result<KernelGenerateResponse, String> {
    if !tier.allows_format(&req.format) {
        record_gate_hit();
        return Err(format!(
            "TIER_REQUIRED: El formato .{} requiere plan Pro, Team o Enterprise (actual: {}).",
            req.format.to_uppercase(),
            tier.label()
        ));
    }

    let artifact = evaluate_and_export(req)?;
    record_telemetry(&artifact.evaluation, "export");

    fs::create_dir_all(output_dir).map_err(|e| format!("failed to create {output_dir}: {e}"))?;

    let safe_name: String = req
        .name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .take(64)
        .collect();
    let short_hash = &artifact.evaluation.metrics.geometry_sha256[..12];
    let filename = format!("{safe_name}_{short_hash}.{}", artifact.evaluation.format);
    let output_path = Path::new(output_dir)
        .join(&filename)
        .to_string_lossy()
        .replace('\\', "/");

    fs::write(&output_path, &artifact.bytes)
        .map_err(|e| format!("failed to write {output_path}: {e}"))?;

    Ok(KernelGenerateResponse {
        success: true,
        tier: tier.label(),
        evaluation: artifact.evaluation,
        output_path,
        byte_size: artifact.bytes.len(),
        download_base64: BASE64.encode(&artifact.bytes),
    })
}

/// Instant BOM / manufacturing quote in-process (zero disk I/O) with learning telemetry.
pub fn kernel_quote_instant(req: &KernelQuoteRequest) -> Result<KernelEvaluation, String> {
    let eval = evaluate_quote_only(&req.name, &req.primitive, &req.quote)?;
    record_telemetry(&eval, "quote");
    Ok(eval)
}

/// Computes sheet-goods cut list & nesting. Free tier receives summary; Pro+ receives CSV & coordinates.
pub fn kernel_cutlist(req: &KernelCutListRequest, tier: PlanTier) -> KernelCutListResponse {
    if let Ok(mut t) = TELEMETRY.lock() {
        t.total_cutlists += 1;
    }
    let mut cl = compute_cutlist(
        &req.primitive,
        req.quantity,
        req.sheet_width_mm,
        req.sheet_height_mm,
        req.kerf_mm,
    );
    let full = tier.allows_full_cutlist();
    if !full {
        record_gate_hit();
        cl.csv = "# Requiere plan Pro/Team para exportar CSV de corte.\n".to_string();
        cl.placements.clear();
    }
    KernelCutListResponse {
        success: true,
        tier: tier.label(),
        full_unlocked: full,
        upgrade_required_for: if full { None } else { Some("CSV de escuadradora y mapa de nesting") },
        cutlist: cl,
    }
}

/// Returns the built-in manufacturing material catalog.
pub fn kernel_materials() -> &'static [MaterialSpec] {
    MATERIALS
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quote_instant_computes_packaging_and_carpentry() {
        let req = KernelQuoteRequest {
            name: "placard_modulo".into(),
            primitive: PrimitiveSpec::HollowBox {
                width: 800.0,
                depth: 600.0,
                height: 2000.0,
                wall_thickness: 18.0,
            },
            quote: QuoteRequest {
                material: "melamina".into(),
                quantity: 1,
                infill_ratio: 1.0,
                margin_ratio: 0.45,
                fx_uyu_per_usd: 40.0,
            },
        };
        let eval = kernel_quote_instant(&req).expect("instant quote should succeed");
        assert!(eval.metrics.is_watertight);
        let q = eval.quote.expect("quote present");
        assert!(q.mass_grams_total > 1000.0);
        assert!(q.total_retail_uyu > 0.0);
        assert_eq!(q.volume_tiers.len(), 5);
        assert_eq!(eval.engine, "byebut-kernel3d-v0.1-cleanroom");
    }

    #[test]
    fn tier_gating_locks_3mf_and_dxf_for_free() {
        assert!(!PlanTier::Free.allows_format("3mf"));
        assert!(!PlanTier::Free.allows_format("dxf"));
        assert!(PlanTier::Free.allows_format("stl"));
        assert!(PlanTier::Pro.allows_format("3mf"));
        assert!(PlanTier::Pro.allows_format("dxf"));
    }
}
