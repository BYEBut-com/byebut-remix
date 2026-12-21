//! Catálogo de terrenos y medios para SuperARITA.
//!
//! Modelo de terreno: resistencia a la locomoción (sinkage), agarre y medio
//! (superficie vs columna de agua). La gravedad NO es del terreno: es un
//! parámetro del entorno (`EnvironmentSpec::gravity_mps2`) — mismo terreno,
//! física distinta en Luna (1.62) que en Tierra (9.81) o Júpiter (24.79).
//!
//! Todos los coeficientes son estimaciones de primer orden para gemelo
//! digital y comparación de diseños — no sustituyen un modelo multibody.

use serde::{Deserialize, Serialize};

/// Terrenos soportados. `ShallowWater` = vadeo (agua hasta ~rodilla/cadera);
/// `Underwater` = columna de agua (natación/immersión completa).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TerrainId {
    HardFloor,
    PackedDirt,
    Sand,
    Rock,
    Snow,
    Mud,
    ShallowWater,
    Underwater,
}

impl TerrainId {
    pub const ALL: [TerrainId; 8] = [
        TerrainId::HardFloor,
        TerrainId::PackedDirt,
        TerrainId::Sand,
        TerrainId::Rock,
        TerrainId::Snow,
        TerrainId::Mud,
        TerrainId::ShallowWater,
        TerrainId::Underwater,
    ];

    pub fn is_water(self) -> bool {
        matches!(self, TerrainId::ShallowWater | TerrainId::Underwater)
    }
}

/// Parámetros físicos del terreno (coordenadas adimensionales 0..1 salvo notas).
#[derive(Debug, Clone, Copy)]
pub struct TerrainSpec {
    pub id: TerrainId,
    pub label: &'static str,
    /// Coeficiente de fricción superficial — afecta agarre y frenado.
    pub friction: f32,
    /// Resistencia extra a la locomoción por hundimiento/deformación (0..1).
    pub sinkage_resistance: f32,
    /// Agarre disponible para escalada/precisión (0..1).
    pub grip: f32,
    /// Factor de estabilidad del apoyo (arena/nieve reduce el polígono útil).
    pub stability_factor: f32,
    /// Velocidad de crucero estimada sobre este terreno (fracción de la nominal).
    pub speed_factor: f32,
    pub is_water: bool,
    pub notes: &'static str,
}

pub fn terrain_spec(id: TerrainId) -> TerrainSpec {
    match id {
        TerrainId::HardFloor => TerrainSpec {
            id,
            label: "Piso duro",
            friction: 1.0,
            sinkage_resistance: 0.0,
            grip: 1.0,
            stability_factor: 1.0,
            speed_factor: 1.0,
            is_water: false,
            notes: "Referencia nominal — sin pérdidas por deformación.",
        },
        TerrainId::PackedDirt => TerrainSpec {
            id,
            label: "Tierra compacta",
            friction: 0.9,
            sinkage_resistance: 0.05,
            grip: 0.95,
            stability_factor: 0.95,
            speed_factor: 0.95,
            is_water: false,
            notes: "Leve resistencia; terreno rural/forestal típico.",
        },
        TerrainId::Sand => TerrainSpec {
            id,
            label: "Arena",
            friction: 0.7,
            sinkage_resistance: 0.35,
            grip: 0.7,
            stability_factor: 0.7,
            speed_factor: 0.6,
            is_water: false,
            notes: "Hundimiento alto: +35% potencia de locomoción, agarre y estabilidad reducidos.",
        },
        TerrainId::Rock => TerrainSpec {
            id,
            label: "Roca / terreno irregular",
            friction: 0.85,
            sinkage_resistance: 0.08,
            grip: 0.8,
            stability_factor: 0.8,
            speed_factor: 0.75,
            is_water: false,
            notes: "Sin hundimiento pero irregular: exige control de balance activo.",
        },
        TerrainId::Snow => TerrainSpec {
            id,
            label: "Nieve",
            friction: 0.6,
            sinkage_resistance: 0.3,
            grip: 0.65,
            stability_factor: 0.6,
            speed_factor: 0.55,
            is_water: false,
            notes: "Similar a arena: hundimiento + baja tracción. Margen de vuelco crítico.",
        },
        TerrainId::Mud => TerrainSpec {
            id,
            label: "Barro",
            friction: 0.5,
            sinkage_resistance: 0.5,
            grip: 0.5,
            stability_factor: 0.55,
            speed_factor: 0.45,
            is_water: false,
            notes: "Peor terreno terrestre: máxima resistencia y mínimo agarre.",
        },
        TerrainId::ShallowWater => TerrainSpec {
            id,
            label: "Agua somera (vadeo)",
            friction: 0.4,
            sinkage_resistance: 0.2,
            grip: 0.4,
            stability_factor: 0.6,
            speed_factor: 0.5,
            is_water: true,
            notes: "Correr en orilla/ola ≠ caminar: resistencia hidrodinámica + fondo inestable.",
        },
        TerrainId::Underwater => TerrainSpec {
            id,
            label: "Bajo el agua (sumergido)",
            friction: 0.3,
            sinkage_resistance: 0.0,
            grip: 0.3,
            stability_factor: 0.9,
            speed_factor: 0.4,
            is_water: true,
            notes: "Gravedad aparente reducida por flotabilidad; dominante: arrastre viscoso.",
        },
    }
}

/// Gravedades de referencia (m/s²) para `gravity_mps2`.
pub const GRAVITY_PRESETS: &[(&str, f32)] = &[
    ("moon", 1.62),
    ("mars", 3.71),
    ("earth", 9.81),
    ("venus", 8.87),
    ("jupiter", 24.79),
];

/// Entorno de evaluación: terreno + campo gravitatorio + columna de agua.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvironmentSpec {
    pub terrain: TerrainId,
    /// Aceleración gravitatoria local (m/s²). Default 9.81 (Tierra).
    #[serde(default = "default_gravity")]
    pub gravity_mps2: f32,
    /// Profundidad de agua en metros (solo terrenos `is_water`; 0 = sin columna).
    #[serde(default)]
    pub water_depth_m: f32,
    /// Temperatura ambiente (°C) — afecta densidad del agua y electrónica.
    #[serde(default)]
    pub temperature_c: Option<f32>,
}

fn default_gravity() -> f32 {
    9.81
}

impl Default for EnvironmentSpec {
    fn default() -> Self {
        Self {
            terrain: TerrainId::HardFloor,
            gravity_mps2: 9.81,
            water_depth_m: 0.0,
            temperature_c: None,
        }
    }
}

/// Fracción sumergida del cuerpo (0 = en superficie, 1 = columna completa).
/// `ShallowWater` con poca profundidad = vadeo parcial; `Underwater` = 1.
pub fn submerged_fraction(env: &EnvironmentSpec) -> f32 {
    if !env.terrain.is_water() {
        return 0.0;
    }
    if env.terrain == TerrainId::Underwater {
        return 1.0;
    }
    // Vadeo: hasta ~1.2 m de columna; más profundo se acerca a sumergido.
    (env.water_depth_m / 1.2).clamp(0.15, 1.0)
}

/// Densidad del agua (kg/m³) según temperatura ( freshwater simplificado ).
pub fn water_density(temperature_c: Option<f32>) -> f32 {
    match temperature_c {
        Some(t) if t <= 0.0 => 1000.0,
        Some(t) if t >= 30.0 => 995.7,
        Some(t) => 1000.0 - (t - 4.0).abs() * 0.15,
        None => 998.2,
    }
}
