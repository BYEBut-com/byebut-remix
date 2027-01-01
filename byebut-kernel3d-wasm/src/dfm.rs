//! Design for Manufacturing (DFM) & 3D Printability verification engine.
//! Evaluates geometry against real FDM / SLA / Laser / CNC bed sizes and tolerances.

use crate::geometry::PrimitiveSpec;
use crate::metrics::MeshMetrics;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProcessTolerance {
    /// Standard FDM 3D printing (±0.30 mm clearance, min wall 1.2 mm)
    Fdm,
    /// SLA / Resin 3D printing (±0.05 mm clearance, min wall 0.6 mm)
    Sla,
    /// Laser cutting (±0.10 mm kerf)
    Laser,
    /// CNC routing / milling (±0.15 mm)
    Cnc,
}

impl Default for ProcessTolerance {
    fn default() -> Self {
        Self::Fdm
    }
}

impl ProcessTolerance {
    pub fn clearance_mm(self) -> f64 {
        match self {
            Self::Fdm => 0.30,
            Self::Sla => 0.05,
            Self::Laser => 0.10,
            Self::Cnc => 0.15,
        }
    }

    pub fn min_wall_mm(self) -> f64 {
        match self {
            Self::Fdm => 1.2,
            Self::Sla => 0.6,
            Self::Laser => 1.5,
            Self::Cnc => 2.0,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Fdm => "FDM (±0.30 mm)",
            Self::Sla => "Resina SLA (±0.05 mm)",
            Self::Laser => "Corte Láser (±0.10 mm)",
            Self::Cnc => "CNC (±0.15 mm)",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BedFit {
    pub printer: &'static str,
    pub bed_mm: [f64; 3],
    pub fits: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DfmCheckItem {
    pub code: &'static str,
    pub status: &'static str, // "ok" | "warn" | "fail"
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DfmReport {
    pub score: u8,
    pub grade: &'static str, // "verde" | "amarillo" | "rojo"
    pub process: ProcessTolerance,
    pub process_label: &'static str,
    pub recommended_clearance_mm: f64,
    pub bed_fits: Vec<BedFit>,
    pub checks: Vec<DfmCheckItem>,
}

/// Runs deterministic DFM & printability checks on a mesh and its parametric spec.
pub fn analyze_dfm(
    spec: &PrimitiveSpec,
    metrics: &MeshMetrics,
    process: ProcessTolerance,
) -> DfmReport {
    let mut checks = Vec::new();
    let mut score: i32 = 100;

    // 1. Watertightness / manifold check (critical for slicers & CAM)
    if metrics.is_watertight {
        checks.push(DfmCheckItem {
            code: "WATERTIGHT",
            status: "ok",
            message: "Malla cerrada y manifold (lista para slicer/CAM).".to_string(),
        });
    } else {
        score -= 50;
        checks.push(DfmCheckItem {
            code: "WATERTIGHT",
            status: "fail",
            message: format!(
                "Malla no cerrada: {} aristas abiertas, {} no-manifold.",
                metrics.open_edges, metrics.non_manifold_edges
            ),
        });
    }

    // 2. Minimum wall / feature thickness check
    let min_req = process.min_wall_mm();
    if let PrimitiveSpec::HollowBox { wall_thickness, .. } = spec {
        if *wall_thickness < min_req {
            score -= 25;
            checks.push(DfmCheckItem {
                code: "MIN_WALL",
                status: "warn",
                message: format!(
                    "Pared de {:.1} mm menor al mínimo recomendado ({:.1} mm) para {}.",
                    wall_thickness,
                    min_req,
                    process.label()
                ),
            });
        } else {
            checks.push(DfmCheckItem {
                code: "MIN_WALL",
                status: "ok",
                message: format!("Espesor de pared {:.1} mm OK para {}.", wall_thickness, process.label()),
            });
        }
    } else {
        let min_dim = metrics.bbox_size_mm[0]
            .min(metrics.bbox_size_mm[1])
            .min(metrics.bbox_size_mm[2]);
        if min_dim < min_req {
            score -= 20;
            checks.push(DfmCheckItem {
                code: "MIN_DIM",
                status: "warn",
                message: format!("Dimensión mínima {:.2} mm menor al recomendado {:.1} mm.", min_dim, min_req),
            });
        } else {
            checks.push(DfmCheckItem {
                code: "MIN_DIM",
                status: "ok",
                message: format!("Dimensión mínima {:.1} mm adecuada.", min_dim),
            });
        }
    }

    // 3. Bed-fit check (standard 3D printers in UY/global)
    let [sx, sy, sz] = metrics.bbox_size_mm;
    let bed_defs: [(&'static str, [f64; 3]); 3] = [
        ("Ender / Prusa MK4 (220×220×250)", [220.0, 220.0, 250.0]),
        ("Bambu X1/P1/A1 (256×256×256)", [256.0, 256.0, 256.0]),
        ("Gran formato (300×300×350)", [300.0, 300.0, 350.0]),
    ];
    let bed_fits: Vec<BedFit> = bed_defs
        .iter()
        .map(|(name, b)| BedFit {
            printer: name,
            bed_mm: *b,
            fits: sx <= b[0] && sy <= b[1] && sz <= b[2],
        })
        .collect();

    if matches!(process, ProcessTolerance::Fdm | ProcessTolerance::Sla) {
        if !bed_fits[2].fits {
            score -= 15;
            checks.push(DfmCheckItem {
                code: "BED_FIT",
                status: "warn",
                message: format!(
                    "Pieza ({:.0}×{:.0}×{:.0} mm) supera camas de 300 mm; dividir o usar CNC/carpintería.",
                    sx, sy, sz
                ),
            });
        } else if bed_fits[1].fits {
            checks.push(DfmCheckItem {
                code: "BED_FIT",
                status: "ok",
                message: "Entra completa en cama Bambu 256×256×256 mm.".to_string(),
            });
        } else {
            checks.push(DfmCheckItem {
                code: "BED_FIT",
                status: "ok",
                message: "Requiere impresora gran formato (300×300×350 mm).".to_string(),
            });
        }
    }

    // 4. Stability / tipping aspect ratio check
    let base_min = sx.min(sy).max(0.1);
    let aspect = sz / base_min;
    if aspect > 4.0 && matches!(process, ProcessTolerance::Fdm | ProcessTolerance::Sla) {
        score -= 10;
        checks.push(DfmCheckItem {
            code: "STABILITY",
            status: "warn",
            message: format!("Relación altura/base {:.1}:1 alta; usar brim o imprimir acostada.", aspect),
        });
    } else {
        checks.push(DfmCheckItem {
            code: "STABILITY",
            status: "ok",
            message: format!("Relación altura/base {:.1}:1 estable.", aspect),
        });
    }

    let final_score = score.clamp(0, 100) as u8;
    let grade = if final_score >= 85 {
        "verde"
    } else if final_score >= 60 {
        "amarillo"
    } else {
        "rojo"
    };

    DfmReport {
        score: final_score,
        grade,
        process,
        process_label: process.label(),
        recommended_clearance_mm: process.clearance_mm(),
        bed_fits,
        checks,
    }
}
