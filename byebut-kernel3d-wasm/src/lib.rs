//! ByeBut Kernel 3D — Clean-room proprietary geometry, integrity, provenance & quoting engine.
//!
//! Copyright (c) ByeBut. All rights reserved.
//! License: LicenseRef-ByeBut-Commercial (ZERO GPL dependencies, zero GPU, WASM-ready).

pub mod cutlist;
pub mod dfm;
pub mod export;
pub mod geometry;
pub mod metrics;
pub mod quote;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

use crate::dfm::{analyze_dfm, DfmReport, ProcessTolerance};
use crate::export::{export_3mf, export_dxf_2d, export_glb, export_obj, export_stl_binary, export_svg_blueprint};
use crate::geometry::{build_primitive, PrimitiveSpec, TriMesh};
use crate::metrics::{analyze_mesh, MeshMetrics};
use crate::quote::{compute_quote, QuoteEstimate, QuoteRequest};
use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KernelRequest {
    #[serde(default = "default_name")]
    pub name: String,
    pub primitive: PrimitiveSpec,
    /// Optional export format: "glb" | "stl" | "obj" | "dxf" | "svg"
    #[serde(default = "default_format")]
    pub format: String,
    /// Reject non-manifold / non-watertight meshes when true.
    #[serde(default = "default_true")]
    pub strict: bool,
    /// Optional RGBA color (0.0..=1.0) for GLB PBR material.
    #[serde(default = "default_rgba")]
    pub color_rgba: [f32; 4],
    #[serde(default)]
    pub metallic: f32,
    #[serde(default = "default_roughness")]
    pub roughness: f32,
    /// Optional manufacturing quote parameters.
    #[serde(default)]
    pub quote: Option<QuoteRequest>,
    /// Optional manufacturing process for DFM/printability report.
    #[serde(default)]
    pub process: ProcessTolerance,
}

fn default_name() -> String {
    "byebut_part".to_string()
}
fn default_format() -> String {
    "glb".to_string()
}
fn default_true() -> bool {
    true
}
fn default_rgba() -> [f32; 4] {
    [0.22, 0.74, 0.97, 1.0]
}
fn default_roughness() -> f32 {
    0.45
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KernelEvaluation {
    pub engine: &'static str,
    pub license: &'static str,
    pub name: String,
    pub format: String,
    pub metrics: MeshMetrics,
    pub dfm: DfmReport,
    pub quote: Option<QuoteEstimate>,
    pub latency_us: u128,
}

pub struct KernelArtifact {
    pub evaluation: KernelEvaluation,
    pub bytes: Vec<u8>,
}

/// Evaluates a parametric request deterministically in-process and produces
/// verified geometry metrics, SHA-256 provenance, optional quote, and export bytes.
pub fn evaluate_and_export(req: &KernelRequest) -> Result<KernelArtifact, String> {
    let start = Instant::now();
    let mesh = build_primitive(&req.name, &req.primitive)?;
    let metrics = analyze_mesh(&mesh);

    if req.strict && !metrics.is_watertight {
        return Err(format!(
            "strict watertightness check failed (open_edges={}, non_manifold={})",
            metrics.open_edges, metrics.non_manifold_edges
        ));
    }

    let format = req.format.trim().to_lowercase();
    let bytes = encode_mesh(&mesh, &format, req)?;
    let dfm = analyze_dfm(&req.primitive, &metrics, req.process);
    let quote = req.quote.as_ref().map(|q| compute_quote(&metrics, q));
    let latency_us = start.elapsed().as_micros();

    Ok(KernelArtifact {
        evaluation: KernelEvaluation {
            engine: "byebut-kernel3d-v0.1-cleanroom",
            license: "LicenseRef-ByeBut-Commercial",
            name: req.name.clone(),
            format,
            metrics,
            dfm,
            quote,
            latency_us,
        },
        bytes,
    })
}

/// Evaluates only metrics + DFM + manufacturing quote (no export bytes allocated).
pub fn evaluate_quote_only(
    name: &str,
    primitive: &PrimitiveSpec,
    quote_req: &QuoteRequest,
) -> Result<KernelEvaluation, String> {
    let start = Instant::now();
    let mesh = build_primitive(name, primitive)?;
    let metrics = analyze_mesh(&mesh);
    let dfm = analyze_dfm(primitive, &metrics, ProcessTolerance::default());
    let quote = compute_quote(&metrics, quote_req);
    Ok(KernelEvaluation {
        engine: "byebut-kernel3d-v0.1-cleanroom",
        license: "LicenseRef-ByeBut-Commercial",
        name: name.to_string(),
        format: "none".to_string(),
        metrics,
        dfm,
        quote: Some(quote),
        latency_us: start.elapsed().as_micros(),
    })
}

fn encode_mesh(mesh: &TriMesh, format: &str, req: &KernelRequest) -> Result<Vec<u8>, String> {
    match format {
        "glb" => Ok(export_glb(mesh, req.color_rgba, req.metallic, req.roughness)),
        "3mf" => Ok(export_3mf(mesh)),
        "stl" => Ok(export_stl_binary(mesh)),
        "obj" => Ok(export_obj(mesh).into_bytes()),
        "dxf" => Ok(export_dxf_2d(mesh).into_bytes()),
        "svg" => Ok(export_svg_blueprint(mesh).into_bytes()),
        other => Err(format!(
            "unsupported export format '{other}'; expected glb, 3mf, stl, obj, dxf, or svg"
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn box_is_watertight_with_exact_volume_and_area() {
        let req = KernelRequest {
            name: "caja_test".into(),
            primitive: PrimitiveSpec::Box3d {
                width: 100.0,
                depth: 50.0,
                height: 20.0,
            },
            format: "glb".into(),
            strict: true,
            color_rgba: default_rgba(),
            metallic: 0.1,
            roughness: 0.4,
            quote: Some(QuoteRequest {
                material: "melamina".into(),
                quantity: 10,
                infill_ratio: 1.0,
                margin_ratio: 0.45,
                fx_uyu_per_usd: 40.0,
            }),
            process: ProcessTolerance::Cnc,
        };
        let art = evaluate_and_export(&req).expect("box should evaluate");
        assert!(art.evaluation.metrics.is_watertight);
        assert!((art.evaluation.metrics.volume_cm3 - 100.0).abs() < 1e-6);
        assert!((art.evaluation.metrics.surface_area_cm2 - 160.0).abs() < 1e-6);
        assert_eq!(&art.bytes[0..4], b"glTF");
        let q = art.evaluation.quote.expect("quote present");
        assert!(q.total_retail_uyu > 0.0);
        assert_eq!(art.evaluation.metrics.geometry_sha256.len(), 64);
    }

    #[test]
    fn hollow_box_exports_stl_and_dxf_watertight() {
        let spec = PrimitiveSpec::HollowBox {
            width: 120.0,
            depth: 80.0,
            height: 40.0,
            wall_thickness: 4.0,
        };
        let mesh = build_primitive("bandeja", &spec).expect("hollow box builds");
        let m = analyze_mesh(&mesh);
        assert!(m.is_watertight, "open={}/nm={}", m.open_edges, m.non_manifold_edges);
        let outer_vol = 120.0 * 80.0 * 40.0;
        let inner_vol = 112.0 * 72.0 * 36.0;
        assert!((m.volume_mm3 - (outer_vol - inner_vol)).abs() < 1e-3);

        let stl = export_stl_binary(&mesh);
        assert_eq!(stl.len(), 84 + mesh.indices.len() * 50);

        let dxf = export_dxf_2d(&mesh);
        assert!(dxf.contains("SECTION") && dxf.contains("EOF"));
    }

    #[test]
    fn cylinder_cone_sphere_torus_gear_all_watertight() {
        let cases = [
            ("cyl", PrimitiveSpec::Cylinder { radius: 15.0, height: 40.0, segments: 24 }),
            ("cone", PrimitiveSpec::Cone { r_base: 20.0, r_tip: 0.0, height: 35.0, segments: 24 }),
            ("sphere", PrimitiveSpec::Sphere { radius: 18.0, stacks: 12, slices: 24 }),
            ("torus", PrimitiveSpec::Torus { r_major: 25.0, r_minor: 6.0, u_seg: 24, v_seg: 12 }),
            ("gear", PrimitiveSpec::Gear { teeth: 16, module_mm: 2.0, height: 8.0, bore_radius: 5.0 }),
        ];
        for (name, spec) in cases {
            let mesh = build_primitive(name, &spec).expect(name);
            let m = analyze_mesh(&mesh);
            assert!(
                m.is_watertight,
                "{name} not watertight: open={} nm={}",
                m.open_edges, m.non_manifold_edges
            );
            assert!(m.volume_mm3 > 0.0, "{name} signed volume should be > 0, got {}", m.volume_mm3);
        }
    }

    #[test]
    fn extruded_polygon_l_bracket_is_watertight() {
        let spec = PrimitiveSpec::ExtrudedPolygon {
            points: vec![
                [0.0, 0.0],
                [60.0, 0.0],
                [60.0, 15.0],
                [15.0, 15.0],
                [15.0, 50.0],
                [0.0, 50.0],
            ],
            height: 10.0,
        };
        let mesh = build_primitive("escuadra_l", &spec).expect("L bracket");
        let m = analyze_mesh(&mesh);
        assert!(m.is_watertight);
        // Area = 60*15 + 15*35 = 900 + 525 = 1425 mm^2 -> vol = 14250 mm^3
        assert!((m.volume_mm3 - 14_250.0).abs() < 1e-3);
        let svg = export_svg_blueprint(&mesh);
        assert!(svg.contains("<svg") && svg.contains("escuadra_l"));
    }

    #[test]
    fn geometry_sha256_is_deterministic() {
        let spec = PrimitiveSpec::Gear {
            teeth: 12,
            module_mm: 1.5,
            height: 6.0,
            bore_radius: 0.0,
        };
        let m1 = analyze_mesh(&build_primitive("g1", &spec).unwrap());
        let m2 = analyze_mesh(&build_primitive("g2", &spec).unwrap());
        assert_eq!(m1.geometry_sha256, m2.geometry_sha256);
    }

    #[test]
    fn export_3mf_is_valid_zip_archive() {
        let mesh = build_primitive(
            "cubo_3mf",
            &PrimitiveSpec::Box3d { width: 40.0, depth: 40.0, height: 40.0 },
        ).unwrap();
        let bytes = export_3mf(&mesh);
        assert_eq!(&bytes[0..4], &[0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04 ZIP header
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("3D/3dmodel.model"));
        assert!(text.contains("[Content_Types].xml"));
    }

    #[test]
    fn dfm_flags_thin_wall_and_validates_bed_fit() {
        let spec = PrimitiveSpec::HollowBox {
            width: 100.0,
            depth: 100.0,
            height: 50.0,
            wall_thickness: 0.8,
        };
        let mesh = build_primitive("thin", &spec).unwrap();
        let m = analyze_mesh(&mesh);
        let report = analyze_dfm(&spec, &m, ProcessTolerance::Fdm);
        assert!(report.score < 100);
        assert!(report.checks.iter().any(|c| c.code == "MIN_WALL" && c.status == "warn"));
        assert!(report.bed_fits[1].fits); // fits Bambu 256mm
    }

    #[test]
    fn cutlist_packs_melamina_wardrobe_into_standard_sheet() {
        let spec = PrimitiveSpec::HollowBox {
            width: 800.0,
            depth: 550.0,
            height: 750.0,
            wall_thickness: 18.0,
        };
        let cl = cutlist::compute_cutlist(&spec, 2, None, None, None);
        assert!(cl.sheets_required >= 1);
        assert!(cl.utilization_pct > 0.0 && cl.utilization_pct <= 100.0);
        assert!(cl.csv.contains("label,width_mm,height_mm,thickness_mm,quantity"));
        assert_eq!(cl.placements.len(), 10); // 2 units * 5 panels each
    }
}
