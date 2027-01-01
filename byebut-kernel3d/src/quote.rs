//! Commercial manufacturing quote, BOM, and CO2 estimate engine.
//! Supports 3D printing, carpentry/furniture, packaging, and CNC/metal workflows.

use crate::metrics::MeshMetrics;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialSpec {
    pub id: &'static str,
    pub label: &'static str,
    pub category: &'static str,
    /// Density in g/cm^3.
    pub density_g_cm3: f64,
    /// Reference raw material cost in USD/kg.
    pub cost_usd_per_kg: f64,
    /// Embodied carbon estimate in kg CO2e per kg of material.
    pub co2_kg_per_kg: f64,
    /// Typical processing throughput in cm^3/hour.
    pub process_cm3_per_hour: f64,
    /// Reference machine/labor rate in USD/hour.
    pub machine_usd_per_hour: f64,
}

pub const MATERIALS: &[MaterialSpec] = &[
    MaterialSpec {
        id: "pla",
        label: "PLA (Impresión 3D FDM)",
        category: "3d_print",
        density_g_cm3: 1.24,
        cost_usd_per_kg: 22.0,
        co2_kg_per_kg: 2.8,
        process_cm3_per_hour: 18.0,
        machine_usd_per_hour: 1.8,
    },
    MaterialSpec {
        id: "petg",
        label: "PETG (Impresión 3D Técnica)",
        category: "3d_print",
        density_g_cm3: 1.27,
        cost_usd_per_kg: 26.0,
        co2_kg_per_kg: 3.1,
        process_cm3_per_hour: 15.0,
        machine_usd_per_hour: 2.0,
    },
    MaterialSpec {
        id: "abs",
        label: "ABS (Industrial / Repuestos)",
        category: "3d_print",
        density_g_cm3: 1.04,
        cost_usd_per_kg: 28.0,
        co2_kg_per_kg: 3.6,
        process_cm3_per_hour: 14.0,
        machine_usd_per_hour: 2.5,
    },
    MaterialSpec {
        id: "resina",
        label: "Resina UV (Alta Precisión / Joyería / Dental)",
        category: "3d_print",
        density_g_cm3: 1.18,
        cost_usd_per_kg: 65.0,
        co2_kg_per_kg: 4.5,
        process_cm3_per_hour: 22.0,
        machine_usd_per_hour: 4.0,
    },
    MaterialSpec {
        id: "melamina",
        label: "Melamina 18mm (Mueblería / Placards)",
        category: "carpentry",
        density_g_cm3: 0.72,
        cost_usd_per_kg: 1.8,
        co2_kg_per_kg: 0.85,
        process_cm3_per_hour: 900.0,
        machine_usd_per_hour: 14.0,
    },
    MaterialSpec {
        id: "mdf",
        label: "MDF (Carpintería / Corte CNC)",
        category: "carpentry",
        density_g_cm3: 0.75,
        cost_usd_per_kg: 1.3,
        co2_kg_per_kg: 0.75,
        process_cm3_per_hour: 1100.0,
        machine_usd_per_hour: 12.0,
    },
    MaterialSpec {
        id: "pino",
        label: "Madera de Pino",
        category: "carpentry",
        density_g_cm3: 0.55,
        cost_usd_per_kg: 2.2,
        co2_kg_per_kg: 0.45,
        process_cm3_per_hour: 800.0,
        machine_usd_per_hour: 15.0,
    },
    MaterialSpec {
        id: "carton_corrugado",
        label: "Cartón Corrugado (Packaging / Troquelado)",
        category: "packaging",
        density_g_cm3: 0.35,
        cost_usd_per_kg: 1.4,
        co2_kg_per_kg: 0.9,
        process_cm3_per_hour: 2400.0,
        machine_usd_per_hour: 10.0,
    },
    MaterialSpec {
        id: "acero",
        label: "Acero al Carbono (CNC / Chapa)",
        category: "metal",
        density_g_cm3: 7.85,
        cost_usd_per_kg: 3.5,
        co2_kg_per_kg: 2.1,
        process_cm3_per_hour: 45.0,
        machine_usd_per_hour: 38.0,
    },
    MaterialSpec {
        id: "aluminio",
        label: "Aluminio 6061 (CNC / Robótica)",
        category: "metal",
        density_g_cm3: 2.70,
        cost_usd_per_kg: 7.5,
        co2_kg_per_kg: 9.2,
        process_cm3_per_hour: 120.0,
        machine_usd_per_hour: 35.0,
    },
];

pub fn find_material(id: &str) -> &'static MaterialSpec {
    let key = id.trim().to_lowercase();
    MATERIALS
        .iter()
        .find(|m| m.id == key)
        .unwrap_or(&MATERIALS[0])
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuoteRequest {
    pub material: String,
    #[serde(default = "default_quantity")]
    pub quantity: u32,
    /// Infill factor for 3D printing (0.1..=1.0). Ignored/1.0 for solid wood/metal.
    #[serde(default = "default_infill")]
    pub infill_ratio: f64,
    /// Target gross margin ratio (e.g., 0.40 = 40% margin on retail price).
    #[serde(default = "default_margin")]
    pub margin_ratio: f64,
    /// Optional local FX rate (default 40.0 UYU/USD illustrative reference).
    #[serde(default = "default_fx_uyu")]
    pub fx_uyu_per_usd: f64,
}

fn default_quantity() -> u32 {
    1
}
fn default_infill() -> f64 {
    1.0
}
fn default_margin() -> f64 {
    0.45
}
fn default_fx_uyu() -> f64 {
    40.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VolumeTier {
    pub quantity: u32,
    pub discount_pct: f64,
    pub unit_retail_usd: f64,
    pub total_retail_usd: f64,
    pub total_retail_uyu: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuoteEstimate {
    pub material_id: String,
    pub material_label: String,
    pub category: String,
    pub quantity: u32,
    pub effective_volume_cm3_unit: f64,
    pub mass_grams_unit: f64,
    pub mass_grams_total: f64,
    pub machine_time_min_unit: f64,
    pub material_cost_usd_unit: f64,
    pub machine_cost_usd_unit: f64,
    pub unit_cost_usd: f64,
    pub unit_retail_usd: f64,
    pub total_cost_usd: f64,
    pub total_retail_usd: f64,
    pub total_retail_uyu: f64,
    pub co2_grams_total: f64,
    /// Equivalent flat sheet area estimate (m^2) for carpentry/packaging.
    pub flat_sheet_m2_total: f64,
    /// Standard batch pricing breaks (1, 10, 50, 100, 500 units).
    pub volume_tiers: Vec<VolumeTier>,
}

pub fn compute_quote(metrics: &MeshMetrics, req: &QuoteRequest) -> QuoteEstimate {
    let mat = find_material(&req.material);
    let qty = req.quantity.max(1);
    let infill = req.infill_ratio.clamp(0.1, 1.0);
    let margin = req.margin_ratio.clamp(0.0, 0.90);
    let fx = if req.fx_uyu_per_usd.is_finite() && req.fx_uyu_per_usd > 0.0 {
        req.fx_uyu_per_usd
    } else {
        40.0
    };

    let vol_cm3 = metrics.volume_cm3.abs();
    let effective_vol = if mat.category == "3d_print" {
        vol_cm3 * infill
    } else {
        vol_cm3
    };

    let mass_g_unit = effective_vol * mat.density_g_cm3;
    let mass_kg_unit = mass_g_unit / 1000.0;
    let material_cost_unit = mass_kg_unit * mat.cost_usd_per_kg;
    let time_hours_unit = (effective_vol / mat.process_cm3_per_hour).max(0.02);
    let machine_cost_unit = time_hours_unit * mat.machine_usd_per_hour;
    let unit_cost = material_cost_unit + machine_cost_unit;
    let unit_retail = unit_cost / (1.0 - margin).max(0.1);

    let qty_f = qty as f64;
    let total_cost = unit_cost * qty_f;
    let total_retail = unit_retail * qty_f;
    let co2_g_total = mass_kg_unit * qty_f * mat.co2_kg_per_kg * 1000.0;
    let flat_sheet_m2 = (metrics.surface_area_cm2 / 10_000.0) * qty_f;

    let volume_tiers: Vec<VolumeTier> = [(1u32, 0.0_f64), (10, 0.08), (50, 0.16), (100, 0.22), (500, 0.30)]
        .iter()
        .map(|&(tier_qty, disc)| {
            let u = unit_retail * (1.0 - disc);
            let t = u * (tier_qty as f64);
            VolumeTier {
                quantity: tier_qty,
                discount_pct: disc * 100.0,
                unit_retail_usd: round4(u),
                total_retail_usd: round2(t),
                total_retail_uyu: round2(t * fx),
            }
        })
        .collect();

    QuoteEstimate {
        material_id: mat.id.to_string(),
        material_label: mat.label.to_string(),
        category: mat.category.to_string(),
        quantity: qty,
        effective_volume_cm3_unit: round3(effective_vol),
        mass_grams_unit: round2(mass_g_unit),
        mass_grams_total: round2(mass_g_unit * qty_f),
        machine_time_min_unit: round2(time_hours_unit * 60.0),
        material_cost_usd_unit: round4(material_cost_unit),
        machine_cost_usd_unit: round4(machine_cost_unit),
        unit_cost_usd: round4(unit_cost),
        unit_retail_usd: round4(unit_retail),
        total_cost_usd: round2(total_cost),
        total_retail_usd: round2(total_retail),
        total_retail_uyu: round2(total_retail * fx),
        co2_grams_total: round2(co2_g_total),
        flat_sheet_m2_total: round4(flat_sheet_m2),
        volume_tiers,
    }
}

#[inline]
fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}
#[inline]
fn round3(v: f64) -> f64 {
    (v * 1_000.0).round() / 1_000.0
}
#[inline]
fn round4(v: f64) -> f64 {
    (v * 10_000.0).round() / 10_000.0
}
