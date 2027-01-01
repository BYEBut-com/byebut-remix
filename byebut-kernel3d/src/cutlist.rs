//! Sheet-goods cut-list generator & shelf-packing nesting optimizer.
//! Tailored for carpentry/melamina (2750×1830 mm standard board) and flat packaging.

use crate::geometry::PrimitiveSpec;
use serde::{Deserialize, Serialize};

/// Standard Melamina / MDF board in Uruguay & LatAm (mm).
pub const DEFAULT_SHEET_W_MM: f64 = 2750.0;
pub const DEFAULT_SHEET_H_MM: f64 = 1830.0;
/// Default saw kerf between cuts (mm).
pub const DEFAULT_KERF_MM: f64 = 4.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CutPanel {
    pub label: String,
    pub width_mm: f64,
    pub height_mm: f64,
    pub thickness_mm: f64,
    pub quantity: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlacedPanel {
    pub label: String,
    pub sheet_index: usize,
    pub x_mm: f64,
    pub y_mm: f64,
    pub width_mm: f64,
    pub height_mm: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CutListReport {
    pub sheet_width_mm: f64,
    pub sheet_height_mm: f64,
    pub kerf_mm: f64,
    pub panels: Vec<CutPanel>,
    pub sheets_required: usize,
    pub used_area_m2: f64,
    pub total_sheet_area_m2: f64,
    pub utilization_pct: f64,
    pub waste_pct: f64,
    pub placements: Vec<PlacedPanel>,
    pub csv: String,
}

/// Generates a cut list + 2D shelf-packed nesting plan for a parametric spec.
pub fn compute_cutlist(
    spec: &PrimitiveSpec,
    quantity: u32,
    sheet_w_mm: Option<f64>,
    sheet_h_mm: Option<f64>,
    kerf_mm: Option<f64>,
) -> CutListReport {
    let sw = sheet_w_mm.filter(|v| *v > 100.0).unwrap_or(DEFAULT_SHEET_W_MM);
    let sh = sheet_h_mm.filter(|v| *v > 100.0).unwrap_or(DEFAULT_SHEET_H_MM);
    let kerf = kerf_mm.filter(|v| *v >= 0.0).unwrap_or(DEFAULT_KERF_MM);
    let qty = quantity.max(1);

    let panels = match spec {
        PrimitiveSpec::HollowBox {
            width,
            depth,
            height,
            wall_thickness,
        } => vec![
            CutPanel {
                label: "Base".into(),
                width_mm: round1(*width),
                height_mm: round1(*depth),
                thickness_mm: round1(*wall_thickness),
                quantity: qty,
            },
            CutPanel {
                label: "Frente / Fondo".into(),
                width_mm: round1(*width),
                height_mm: round1(*height),
                thickness_mm: round1(*wall_thickness),
                quantity: qty * 2,
            },
            CutPanel {
                label: "Lateral".into(),
                width_mm: round1((*depth - wall_thickness * 2.0).max(1.0)),
                height_mm: round1(*height),
                thickness_mm: round1(*wall_thickness),
                quantity: qty * 2,
            },
        ],
        PrimitiveSpec::Box3d { width, depth, height } => vec![
            CutPanel {
                label: "Cara XY (Sup/Inf)".into(),
                width_mm: round1(*width),
                height_mm: round1(*depth),
                thickness_mm: 18.0,
                quantity: qty * 2,
            },
            CutPanel {
                label: "Cara XZ (Frente/Fondo)".into(),
                width_mm: round1(*width),
                height_mm: round1(*height),
                thickness_mm: 18.0,
                quantity: qty * 2,
            },
            CutPanel {
                label: "Cara YZ (Laterales)".into(),
                width_mm: round1(*depth),
                height_mm: round1(*height),
                thickness_mm: 18.0,
                quantity: qty * 2,
            },
        ],
        _ => vec![CutPanel {
            label: "Blank / Bruto".into(),
            width_mm: 100.0,
            height_mm: 100.0,
            thickness_mm: 18.0,
            quantity: qty,
        }],
    };

    // Expand individual pieces and sort descending by height for better shelf packing.
    let mut items: Vec<(String, f64, f64)> = Vec::new();
    for p in &panels {
        for _ in 0..p.quantity {
            // Rotate if it helps fit on sheet width
            let (pw, ph) = if p.width_mm > sw && p.height_mm <= sw {
                (p.height_mm, p.width_mm)
            } else {
                (p.width_mm, p.height_mm)
            };
            items.push((p.label.clone(), pw, ph));
        }
    }
    items.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal));

    let mut placements = Vec::with_capacity(items.len());
    let mut sheet_idx = 0usize;
    let mut cur_x = 0.0_f64;
    let mut cur_y = 0.0_f64;
    let mut shelf_h = 0.0_f64;
    let mut used_area_mm2 = 0.0_f64;

    for (label, pw, ph) in items {
        used_area_mm2 += pw * ph;
        if cur_x + pw > sw && cur_x > 0.0 {
            cur_x = 0.0;
            cur_y += shelf_h + kerf;
            shelf_h = 0.0;
        }
        if cur_y + ph > sh && (cur_x > 0.0 || cur_y > 0.0) {
            sheet_idx += 1;
            cur_x = 0.0;
            cur_y = 0.0;
            shelf_h = 0.0;
        }
        placements.push(PlacedPanel {
            label,
            sheet_index: sheet_idx,
            x_mm: round1(cur_x),
            y_mm: round1(cur_y),
            width_mm: round1(pw),
            height_mm: round1(ph),
        });
        cur_x += pw + kerf;
        shelf_h = shelf_h.max(ph);
    }

    let sheets_required = if placements.is_empty() { 0 } else { sheet_idx + 1 };
    let used_m2 = used_area_mm2 / 1_000_000.0;
    let total_m2 = (sheets_required as f64) * (sw * sh) / 1_000_000.0;
    let util_pct = if total_m2 > 0.0 {
        ((used_m2 / total_m2) * 100.0).min(100.0)
    } else {
        0.0
    };

    let mut csv = String::from("label,width_mm,height_mm,thickness_mm,quantity\n");
    for p in &panels {
        csv.push_str(&format!(
            "{},{:.1},{:.1},{:.1},{}\n",
            p.label, p.width_mm, p.height_mm, p.thickness_mm, p.quantity
        ));
    }

    CutListReport {
        sheet_width_mm: sw,
        sheet_height_mm: sh,
        kerf_mm: kerf,
        panels,
        sheets_required,
        used_area_m2: round3(used_m2),
        total_sheet_area_m2: round3(total_m2),
        utilization_pct: round1(util_pct),
        waste_pct: round1((100.0 - util_pct).max(0.0)),
        placements,
        csv,
    }
}

#[inline]
fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}
#[inline]
fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}
