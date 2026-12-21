//! Diseño y evaluación física de SuperARITA por entorno.
//!
//! `DesignSpec` extiende `RobotConfig` ( física QDD base ) con capacidades
//! de misión: impermeabilidad, propulsores, suite de cámaras. Sobre eso,
//! `evaluate_design` calcula peso efectivo bajo gravedad local, peso
//! aparente por flotabilidad, potencia por terreno/modo de locomoción,
//! factibilidad, autonomía y cobertura sensorial.
//!
//! `optimize` hace el barrido continuo de configuraciones que el humano
//! pidió ("calcular todo el tiempo qué es lo mejor"): dado un set de
//! terrenos requeridos y una misión, rankea candidatos —incluidos los que
//! proponga el swarm vía `include_candidates`— por autonomía, margen de
//! estabilidad y penalización de masa/costo.

use crate::environment::{
    submerged_fraction, terrain_spec, water_density, EnvironmentSpec, TerrainId,
};
use crate::physics::{compute_effective_weight_kg, ChassisMaterialId, RobotConfig};
use serde::{Deserialize, Serialize};

const GRAVITY_EARTH: f32 = 9.81;
/// Densidad corporal estimada del robot (kg/m³) para flotabilidad.
/// Estructura hueca + electrónica ≈ entre agua y aluminio macizo.
const BODY_DENSITY_KG_M3: f32 = 1150.0;
/// Factor de arrastre hidrodinámico/terreno ya aplicado en el modelo de
/// potencia; aceleración de nado estimada para telemetría.
const SWIM_SPEED_MPS: f32 = 0.9;
const WALK_SPEED_MPS: f32 = 1.4;
const RUN_SPEED_MPS: f32 = 2.6;

// ── Capacidades del diseño ──────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WaterproofRating {
    /// Sin sellado — solo ambientes secos.
    #[default]
    None,
    /// Sellado de salpicaduras (IP54-like) — vadeo somero tolerado.
    Splash,
    /// Sellado de inmersión (IP68-like, ~2 m) — natación y buceo.
    Submersion,
}

impl WaterproofRating {
    /// ¿Tolera estar dentro de la columna de agua?
    pub fn allows_submersion(self) -> bool {
        matches!(self, WaterproofRating::Submersion)
    }
    /// ¿Tolera vadeo con agua hasta la cintura?
    pub fn allows_wading(self) -> bool {
        !matches!(self, WaterproofRating::None)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CameraPosition {
    /// Cámara frontal (visor/cara).
    FrontChin,
    /// Cámara trasera en la nuca — visión hacia atrás sin girar el cuerpo.
    RearNeck,
    /// Flanco izquierdo.
    LeftFlank,
    /// Flanco derecho.
    RightFlank,
    /// Domo cenital 360°.
    TopDome,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CameraSpec {
    pub position: CameraPosition,
    pub fov_deg: f32,
}

/// Modos de locomoción evaluables por entorno (independiente de
/// `SimulationAction` — que gobierna las animaciones Bevy del gemelo).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Gait {
    Idle,
    Walk,
    Run,
    Jump,
    Climb,
    Swim,
    Dive,
    /// Propulsión por propulsores (thrusters) — agua o boost limitado.
    Boost,
}

// ── DesignSpec ──────────────────────────────────────────────────────────

/// Perfil de diseño completo: física base + capacidades de misión.
/// `Default` = configuración actual de ARITA (bípedo humanoide terrestre).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesignSpec {
    // — RobotConfig (mismos campos, mismos nombres) —
    pub height_m: f32,
    pub base_weight_kg: f32,
    pub com_offset_m: f32,
    pub chassis_material: ChassisMaterialId,
    pub qdd_peak_torque_nm: f32,
    pub gear_ratio: f32,
    pub foc_frequency_hz: f32,
    pub battery_capacity_wh: f32,
    pub battery_charge_pct: f32,
    pub eco_mode: bool,
    // — Capacidades —
    #[serde(default)]
    pub waterproof_rating: WaterproofRating,
    #[serde(default)]
    pub thrusters: bool,
    #[serde(default)]
    pub camera_suite: Vec<CameraSpec>,
}

impl Default for DesignSpec {
    fn default() -> Self {
        let base = RobotConfig::default();
        Self {
            height_m: base.height_m,
            base_weight_kg: base.base_weight_kg,
            com_offset_m: base.com_offset_m,
            chassis_material: base.chassis_material,
            qdd_peak_torque_nm: base.qdd_peak_torque_nm,
            gear_ratio: base.gear_ratio,
            foc_frequency_hz: base.foc_frequency_hz,
            battery_capacity_wh: base.battery_capacity_wh,
            battery_charge_pct: base.battery_charge_pct,
            eco_mode: base.eco_mode,
            waterproof_rating: WaterproofRating::None,
            thrusters: false,
            camera_suite: vec![CameraSpec {
                position: CameraPosition::FrontChin,
                fov_deg: 90.0,
            }],
        }
    }
}

impl From<&RobotConfig> for DesignSpec {
    fn from(c: &RobotConfig) -> Self {
        Self {
            height_m: c.height_m,
            base_weight_kg: c.base_weight_kg,
            com_offset_m: c.com_offset_m,
            chassis_material: c.chassis_material,
            qdd_peak_torque_nm: c.qdd_peak_torque_nm,
            gear_ratio: c.gear_ratio,
            foc_frequency_hz: c.foc_frequency_hz,
            battery_capacity_wh: c.battery_capacity_wh,
            battery_charge_pct: c.battery_charge_pct,
            eco_mode: c.eco_mode,
            ..Default::default()
        }
    }
}

impl From<&DesignSpec> for RobotConfig {
    fn from(d: &DesignSpec) -> Self {
        Self {
            height_m: d.height_m,
            base_weight_kg: d.base_weight_kg,
            com_offset_m: d.com_offset_m,
            chassis_material: d.chassis_material,
            qdd_peak_torque_nm: d.qdd_peak_torque_nm,
            gear_ratio: d.gear_ratio,
            foc_frequency_hz: d.foc_frequency_hz,
            battery_capacity_wh: d.battery_capacity_wh,
            battery_charge_pct: d.battery_charge_pct,
            eco_mode: d.eco_mode,
        }
    }
}

// ── Evaluación por entorno ──────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GaitEvaluation {
    pub gait: Gait,
    pub feasible: bool,
    /// Potencia estimada en W para este modo en este entorno.
    pub power_w: f32,
    /// Velocidad de crucero estimada (m/s).
    pub speed_mps: f32,
    /// Margen de estabilidad 0..1 (agujero de balance del terreno).
    pub stability_margin: f32,
    pub blockers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SensorSuiteEval {
    /// Suma de campos de visión (grados) — aproximación de cobertura.
    pub fov_coverage_deg: f32,
    /// ¿Hay cobertura trasera? (RearNeck o TopDome la dan).
    pub rear_coverage: bool,
    /// ¿Anillo completo? (TopDome 360°).
    pub omnidirectional: bool,
    /// Ancho de banda estimado de streaming (Mbps) a 1080p30 por cámara.
    pub est_bandwidth_mbps: f32,
    pub blind_spot_risk: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvironmentEvaluation {
    pub design_name: Option<String>,
    pub environment: EnvironmentSpec,
    pub gait: Gait,
    pub medium: String,
    /// Masa efectiva (kg) — ya con material/altura/batería.
    pub mass_kg: f32,
    /// Peso real bajo gravedad local (N).
    pub weight_n: f32,
    /// Peso aparente en agua (N) — 0-ish si la flotabilidad casi lo anula.
    pub apparent_weight_n: Option<f32>,
    /// Potencia instantánea estimada del gait pedido (W).
    pub power_w: f32,
    /// Velocidad de crucero estimada del gait en este entorno (m/s).
    pub speed_mps: f32,
    /// Autonomía estimada al 100% de carga con esta potencia (min).
    pub autonomy_min_at_full: f32,
    /// Margen de torque de rodilla estimado (factor de seguridad vs pico QDD).
    pub knee_safety_factor: f32,
    pub feasible: bool,
    pub blockers: Vec<String>,
    /// Todos los gaits evaluados — el "razonamiento" de qué modo conviene.
    pub gait_options: Vec<GaitEvaluation>,
    pub sensors: SensorSuiteEval,
    pub warnings: Vec<String>,
}

/// Potencia base en reposo — misma fórmula que `compute_telemetry`.
fn idle_power_w(robot: &RobotConfig, mass_kg: f32) -> f32 {
    let foc_overhead_w = (robot.foc_frequency_hz / 1000.0) * 11.5;
    let eco = if robot.eco_mode { 0.74 } else { 1.0 };
    (46.0 + foc_overhead_w + mass_kg * 0.34) * eco
}

/// Multiplicador de potencia por gait sobre la base de locomoción.
fn gait_power_multiplier(gait: Gait) -> f32 {
    match gait {
        Gait::Idle => 1.0,
        Gait::Walk => 3.1,
        Gait::Run => 5.4,
        Gait::Jump => 6.2,
        Gait::Climb => 4.8,
        Gait::Swim => 3.6,
        Gait::Dive => 5.0,
        Gait::Boost => 7.5,
    }
}

fn gait_speed(gait: Gait) -> f32 {
    match gait {
        Gait::Idle => 0.0,
        Gait::Walk => WALK_SPEED_MPS,
        Gait::Run => RUN_SPEED_MPS,
        Gait::Jump => 0.0,
        Gait::Climb => 0.5,
        Gait::Swim => SWIM_SPEED_MPS,
        Gait::Dive => SWIM_SPEED_MPS * 0.6,
        Gait::Boost => 3.5,
    }
}

/// ¿El diseño puede usar este gait en este entorno? Devuelve blockers.
fn gait_blockers(design: &DesignSpec, env: &EnvironmentSpec, gait: Gait) -> Vec<String> {
    let spec = terrain_spec(env.terrain);
    let mut blockers = Vec::new();
    let water = spec.is_water;
    let submerged = submerged_fraction(env);

    match gait {
        Gait::Swim | Gait::Dive => {
            if !water {
                blockers.push("no hay columna de agua — nadar no aplica".into());
            }
            // Requisito de sellado según fracción sumergida real:
            // vadeo parcial (ShallowWater) → Splash alcanza; columna
            // completa (Underwater o depth ≥ ~0.7 m) → Submersion.
            if design.waterproof_rating == WaterproofRating::None {
                blockers.push("waterproof_rating=none — electrónica sin sellar".into());
            } else if submerged > 0.6 && !design.waterproof_rating.allows_submersion() {
                blockers.push(
                    "sumersión profunda requiere waterproof_rating=submersion".into(),
                );
            } else if gait == Gait::Dive && submerged < 0.5 {
                blockers.push("buceo requiere columna de agua (depth ≥ ~0.6 m)".into());
            }
        }
        Gait::Boost => {
            if !design.thrusters {
                blockers.push("sin propulsores (thrusters=false)".into());
            }
            if water && design.waterproof_rating == WaterproofRating::None {
                blockers.push("propulsores en agua exigen sellado (waterproof)".into());
            }
        }
        Gait::Climb => {
            if water {
                blockers.push("escalada no aplica en medio acuático".into());
            } else if spec.grip < 0.6 {
                blockers.push(format!("agarre insuficiente en {}", spec.label));
            }
        }
        Gait::Jump => {
            if water {
                blockers.push("salto no aplica en medio acuático (usar swim/dive)".into());
            } else if spec.stability_factor < 0.55 {
                blockers.push(format!(
                    "estabilidad marginal en {} para salto",
                    spec.label
                ));
            }
        }
        Gait::Run => {
            if water {
                blockers.push("correr no aplica en agua (vadeo lento o nado)".into());
            } else if spec.speed_factor < 0.5 {
                blockers.push(format!("velocidad limitada en {}", spec.label));
            }
        }
        Gait::Walk | Gait::Idle => {
            if water && !design.waterproof_rating.allows_wading() {
                blockers.push("vadeo requiere waterproof_rating ≥ splash".into());
            }
        }
    }
    blockers
}

/// Margen de estabilidad estático 0..1: razón semiancho-de-apoyo / altura
/// del COM (dimensionalmente consistente), normalizada a ~0.12 (referencia
/// bípedo humanoide) y modulada por el factor de estabilidad del terreno.
fn stability_margin(design: &DesignSpec, env: &EnvironmentSpec) -> f32 {
    let spec = terrain_spec(env.terrain);
    let com = (design.height_m * 0.545 + design.com_offset_m).max(0.3);
    let stance_half = design.height_m * 0.08;
    let normalized = (stance_half / com) / 0.12;
    (normalized.clamp(0.0, 1.0) * spec.stability_factor).clamp(0.0, 1.0)
}

/// Evalúa un diseño en un entorno para un gait pedido.
pub fn evaluate_design(
    design: &DesignSpec,
    env: &EnvironmentSpec,
    gait: Gait,
    design_name: Option<String>,
) -> EnvironmentEvaluation {
    let robot = RobotConfig::from(design);
    let mass_kg = compute_effective_weight_kg(&robot);
    let weight_n = mass_kg * env.gravity_mps2;

    // Flotabilidad: peso aparente = peso real × (1 − ρagua/ρcuerpo) si sumergido.
    let apparent_weight_n = if submerged_fraction(env) > 0.0 {
        let rho_w = water_density(env.temperature_c);
        let buoyancy = (rho_w / BODY_DENSITY_KG_M3).min(0.95);
        Some(weight_n * (1.0 - buoyancy * submerged_fraction(env)))
    } else {
        None
    };

    let spec = terrain_spec(env.terrain);
    let mut blockers = gait_blockers(design, env, gait);

    // Potencia: base idle × multiplicador gait × resistencia de terreno.
    // En agua el arrastre hidrodinámico domina: factor extra por sumersión.
    let mut terrain_power = 1.0 + spec.sinkage_resistance;
    if spec.is_water {
        terrain_power *= 1.0 + submerged_fraction(env) * 0.8;
    }
    if design.thrusters && matches!(gait, Gait::Swim | Gait::Dive | Gait::Boost) {
        terrain_power *= 0.65; // propulsores asisten la propulsión acuática
    }
    if gait == Gait::Boost {
        // Los thrusters consumen directo del pack: +40% del peso en watts.
        terrain_power += (weight_n * 0.4 / 9.81).max(0.0) / 100.0;
    }
    // La locomoción trabaja contra la gravedad local: en Luna cuesta menos,
    // en Júpiter más. Se aplica al componente de acción (idle queda fijo).
    let gravity_factor = 0.35 + 0.65 * (env.gravity_mps2 / GRAVITY_EARTH).clamp(0.1, 3.0);
    let power_w = idle_power_w(&robot, mass_kg)
        * gait_power_multiplier(gait)
        * terrain_power
        * gravity_factor;

    // Margen de torque de rodilla: demanda ≈ peso de soporte × palanca
    // efectiva (~0.18 m para bípedo) × resistencia del terreno × factor gait.
    // En agua se usa el peso APARENTE (flotabilidad) — ahí está la ventaja
    // real de un anfibio: casi no pelear contra la gravedad.
    let support_n = apparent_weight_n.unwrap_or(weight_n);
    let gait_torque_factor = match gait {
        Gait::Idle => 0.3,
        Gait::Walk => 1.0,
        Gait::Run => 1.4,
        Gait::Jump => 1.6,
        Gait::Climb => 1.2,
        Gait::Swim => 0.8,
        Gait::Dive => 0.7,
        Gait::Boost => 0.5,
    };
    let knee_demand_nm =
        support_n * 0.18 * (1.0 + spec.sinkage_resistance) * gait_torque_factor;
    let knee_safety_factor = if knee_demand_nm > 0.0 {
        design.qdd_peak_torque_nm / knee_demand_nm
    } else {
        f32::INFINITY
    };
    if knee_safety_factor < 1.0 && !spec.is_water {
        blockers.push(format!(
            "torque insuficiente para {} (safety {:.2})",
            spec.label,
            knee_safety_factor
        ));
    }

    let available_wh = design.battery_capacity_wh * (design.battery_charge_pct / 100.0);
    let autonomy_min_at_full = if power_w > 0.0 {
        available_wh / power_w * 60.0
    } else {
        0.0
    };

    // Velocidad efectiva = nominal × factor del terreno (agua → swim speed).
    let speed_mps = if spec.is_water {
        match gait {
            Gait::Swim => SWIM_SPEED_MPS * if design.thrusters { 1.4 } else { 1.0 },
            Gait::Dive => SWIM_SPEED_MPS * 0.6,
            Gait::Boost => 3.5,
            _ => SWIM_SPEED_MPS * 0.4, // vadeo
        }
    } else {
        gait_speed(gait) * spec.speed_factor
    };

    // Razonamiento: todos los gaits posibles en este entorno.
    let gait_options: Vec<GaitEvaluation> = [
        Gait::Idle,
        Gait::Walk,
        Gait::Run,
        Gait::Jump,
        Gait::Climb,
        Gait::Swim,
        Gait::Dive,
        Gait::Boost,
    ]
    .into_iter()
    .map(|g| {
        let bl = gait_blockers(design, env, g);
        let terr_p = if spec.is_water {
            1.0 + submerged_fraction(env) * 0.8
        } else {
            1.0 + spec.sinkage_resistance
        };
        GaitEvaluation {
            gait: g,
            feasible: bl.is_empty(),
            power_w: idle_power_w(&robot, mass_kg)
                * gait_power_multiplier(g)
                * terr_p
                * gravity_factor,
            speed_mps: if spec.is_water {
                match g {
                    Gait::Swim => SWIM_SPEED_MPS,
                    Gait::Dive => SWIM_SPEED_MPS * 0.6,
                    Gait::Boost => 3.5,
                    _ => SWIM_SPEED_MPS * 0.4,
                }
            } else {
                gait_speed(g) * spec.speed_factor
            },
            stability_margin: stability_margin(design, env),
            blockers: bl,
        }
    })
    .collect();

    let mut warnings = Vec::new();
    if spec.sinkage_resistance > 0.25 {
        warnings.push(format!(
            "{}: hundimiento alto — considerar distribución de peso o orugas",
            spec.label
        ));
    }
    if spec.is_water && design.waterproof_rating == WaterproofRating::Submersion {
        warnings.push("sumersión activa: verificar sellos cada 50 h de operación".into());
    }
    if env.gravity_mps2 < GRAVITY_EARTH * 0.5 {
        warnings.push(format!(
            "gravedad {:.2} m/s² ({}× Tierra): saltos más altos, caídas más lentas, patinaje al frenar",
            env.gravity_mps2,
            env.gravity_mps2 / GRAVITY_EARTH
        ));
    } else if env.gravity_mps2 > GRAVITY_EARTH * 1.2 {
        warnings.push(format!(
            "gravedad {:.2} m/s² ({:.1}× Tierra): torque y estructura al límite — revisar margen",
            env.gravity_mps2,
            env.gravity_mps2 / GRAVITY_EARTH
        ));
    }
    if knee_safety_factor.is_finite() && knee_safety_factor < 1.5 {
        warnings.push(format!(
            "margen de rodilla bajo ({:.2}× pico QDD)",
            knee_safety_factor
        ));
    }

    EnvironmentEvaluation {
        design_name,
        environment: env.clone(),
        gait,
        medium: if spec.is_water { "water".into() } else { "surface".into() },
        mass_kg: (mass_kg * 100.0).round() / 100.0,
        weight_n: (weight_n * 100.0).round() / 100.0,
        apparent_weight_n: apparent_weight_n.map(|w| (w * 100.0).round() / 100.0),
        power_w: (power_w * 100.0).round() / 100.0,
        speed_mps: (speed_mps * 100.0).round() / 100.0,
        autonomy_min_at_full: (autonomy_min_at_full * 100.0).round() / 100.0,
        knee_safety_factor: if knee_safety_factor.is_finite() {
            (knee_safety_factor * 100.0).round() / 100.0
        } else {
            -1.0 // -1 = infinito (sin demanda)
        },
        feasible: blockers.is_empty(),
        blockers,
        gait_options,
        sensors: eval_sensors(design),
        warnings,
    }
}

fn eval_sensors(design: &DesignSpec) -> SensorSuiteEval {
    let fov_coverage_deg: f32 = design.camera_suite.iter().map(|c| c.fov_deg).sum();
    let rear = design
        .camera_suite
        .iter()
        .any(|c| matches!(c.position, CameraPosition::RearNeck | CameraPosition::TopDome));
    let omni = design
        .camera_suite
        .iter()
        .any(|c| c.position == CameraPosition::TopDome && c.fov_deg >= 300.0);
    // 1080p30 H.264 ≈ ~4 Mbps por cámara (estimación conservadora).
    let est_bandwidth_mbps = design.camera_suite.len() as f32 * 4.0;
    let blind_spot_risk = if omni {
        "mínimo — domo 360°".into()
    } else if rear {
        "bajo — cobertura frontal + trasera".into()
    } else if design.camera_suite.is_empty() {
        "total — sin cámaras".into()
    } else {
        "alto — solo visión frontal, punto ciego trasero".into()
    };
    SensorSuiteEval {
        fov_coverage_deg,
        rear_coverage: rear,
        omnidirectional: omni,
        est_bandwidth_mbps,
        blind_spot_risk,
    }
}

// ── Optimizador de diseño ───────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Objective {
    /// Maximizar autonomía en el terreno más exigente.
    Autonomy,
    /// Exigir viabilidad en TODOS los terrenos; desempata autonomía.
    AllTerrain,
    /// Balance autonomía + estabilidad + penalización de masa.
    #[default]
    Balanced,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizeRequest {
    /// Terrenos que el diseño debe cubrir (vacío = hard_floor solo).
    #[serde(default)]
    pub required_terrains: Vec<TerrainId>,
    /// Gait representativo de la misión (default Walk).
    #[serde(default = "default_gait")]
    pub mission_gait: Gait,
    #[serde(default)]
    pub objective: Objective,
    /// Variantes propuestas por el swarm u otro agente — se rankean junto
    /// a las generadas por el grid. Si una es inviable en algún terreno
    /// requerido, se reporta con sus blockers.
    #[serde(default)]
    pub include_candidates: Vec<DesignSpec>,
    /// Nombre opcional para los candidatos externos.
    #[serde(default)]
    pub candidate_names: Vec<String>,
}

fn default_gait() -> Gait {
    Gait::Walk
}

impl Default for OptimizeRequest {
    fn default() -> Self {
        Self {
            required_terrains: vec![TerrainId::HardFloor],
            mission_gait: Gait::Walk,
            objective: Objective::Balanced,
            include_candidates: vec![],
            candidate_names: vec![],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScoredDesign {
    pub rank: usize,
    pub name: String,
    pub design: DesignSpec,
    pub score: f32,
    /// Viable en TODOS los terrenos requeridos.
    pub all_terrain_feasible: bool,
    /// Peor autonomía entre los terrenos requeridos (min).
    pub worst_autonomy_min: f32,
    /// Peor margen de estabilidad entre terrenos.
    pub worst_stability: f32,
    /// Terrenos donde NO es viable (vacío = ninguno).
    pub infeasible_terrains: Vec<String>,
    /// Razón corta del ranking (español).
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizeResponse {
    pub request: OptimizeRequest,
    pub evaluated: usize,
    pub feasible_count: usize,
    pub winner: Option<ScoredDesign>,
    pub results: Vec<ScoredDesign>,
    pub generated_at: String,
}

/// Grid de diseño: producto acotado (~4.4k candidatos) — evaluable en ms.
fn grid_candidates() -> Vec<DesignSpec> {
    let heights = [1.45_f32, 1.65, 1.85];
    let weights = [45.0_f32, 62.0, 82.0];
    let materials = [
        ChassisMaterialId::Aluminum7075,
        ChassisMaterialId::Titanium,
        ChassisMaterialId::Carbon,
    ];
    let torques = [110.0_f32, 145.0, 195.0];
    let gears = [6.5_f32, 7.5, 9.0];
    let batteries = [1600.0_f32, 2200.0, 3000.0];
    let waterproof = [
        WaterproofRating::None,
        WaterproofRating::Splash,
        WaterproofRating::Submersion,
    ];
    let thrusters_opts = [false, true];
    // Suite de cámaras: la opción "exploración" incluye nuca + 360.
    let suites = vec![
        vec![CameraSpec {
            position: CameraPosition::FrontChin,
            fov_deg: 90.0,
        }],
        vec![
            CameraSpec {
                position: CameraPosition::FrontChin,
                fov_deg: 90.0,
            },
            CameraSpec {
                position: CameraPosition::RearNeck,
                fov_deg: 100.0,
            },
        ],
        vec![CameraSpec {
            position: CameraPosition::TopDome,
            fov_deg: 360.0,
        }],
    ];

    let mut out = Vec::with_capacity(20_000);
    for &h in &heights {
        for &w in &weights {
            for &m in &materials {
                for &t in &torques {
                    for &g in &gears {
                        for &b in &batteries {
                            for &wp in &waterproof {
                                for &th in &thrusters_opts {
                                    for suite in &suites {
                                        out.push(DesignSpec {
                                            height_m: h,
                                            base_weight_kg: w,
                                            com_offset_m: 0.0,
                                            chassis_material: m,
                                            qdd_peak_torque_nm: t,
                                            gear_ratio: g,
                                            foc_frequency_hz: 2000.0,
                                            battery_capacity_wh: b,
                                            battery_charge_pct: 100.0,
                                            eco_mode: false,
                                            waterproof_rating: wp,
                                            thrusters: th,
                                            camera_suite: suite.clone(),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

/// Score 0..1 por objetivo. Mayores = mejor.
fn score_candidate(
    scored_metrics: &(f32, f32, f32, f32), // (worst_autonomy, worst_stability, mass, torque_density)
    objective: Objective,
) -> f32 {
    let (autonomy, stability, mass, _td) = *scored_metrics;
    // Normalización referencial (no estadística — rangos del dominio).
    let aut_n = (autonomy / 240.0).min(1.0); // 240 min ≈ turno largo
    let stab_n = stability;
    let mass_penalty = (mass / 90.0).min(1.0); // 90 kg ≈ techo bípedo ágil
    match objective {
        Objective::Autonomy => aut_n * 0.8 + stab_n * 0.2,
        Objective::AllTerrain => aut_n * 0.5 + stab_n * 0.5,
        Objective::Balanced => aut_n * 0.45 + stab_n * 0.3 + (1.0 - mass_penalty) * 0.25,
    }
}

fn rationale_for(
    eval_summary: &EnvironmentEvaluation,
    objective: Objective,
    any_water: bool,
) -> String {
    let mut parts = Vec::new();
    parts.push(format!(
        "autonomía mín {:.0} min",
        eval_summary.autonomy_min_at_full
    ));
    parts.push(format!("masa {:.1} kg", eval_summary.mass_kg));
    parts.push(format!(
        "sumersión: {}",
        if any_water { "requerida" } else { "no requerida" }
    ));
    let _ = objective;
    parts.join(" · ")
}

/// Barrido de configuraciones + candidatos externos → ranking.
pub fn optimize(req: &OptimizeRequest) -> OptimizeResponse {
    let terrains = if req.required_terrains.is_empty() {
        vec![TerrainId::HardFloor]
    } else {
        req.required_terrains.clone()
    };

    // Candidatos: grid interno + propuestas externas (swarm).
    let mut candidates: Vec<(String, DesignSpec)> = grid_candidates()
        .into_iter()
        .enumerate()
        .map(|(i, d)| (format!("grid-{i:05}"), d))
        .collect();
    let mut external_names = std::collections::HashSet::new();
    for (i, d) in req.include_candidates.iter().enumerate() {
        let name = req
            .candidate_names
            .get(i)
            .cloned()
            .unwrap_or_else(|| format!("external-{i}"));
        external_names.insert(name.clone());
        candidates.push((name, d.clone()));
    }

    let mut scored: Vec<ScoredDesign> = Vec::with_capacity(candidates.len());
    let mut feasible_count = 0usize;

    for (name, design) in &candidates {
        let mut worst_autonomy = f32::MAX;
        let mut worst_stability = f32::MAX;
        let mut all_feasible = true;
        let mut infeasible = Vec::new();
        let mut first_eval: Option<EnvironmentEvaluation> = None;

        for t in &terrains {
            let env = EnvironmentSpec {
                terrain: *t,
                gravity_mps2: 9.81,
                water_depth_m: if t.is_water() { 2.0 } else { 0.0 },
                temperature_c: None,
            };
            // Gait efectivo: en agua usar Swim/Dive según sumersión.
            let gait = if t.is_water() {
                if *t == TerrainId::Underwater {
                    Gait::Dive
                } else {
                    Gait::Swim
                }
            } else {
                req.mission_gait
            };
            let ev = evaluate_design(design, &env, gait, None);
            if first_eval.is_none() {
                first_eval = Some(ev.clone());
            }
            worst_autonomy = worst_autonomy.min(ev.autonomy_min_at_full);
            // Estabilidad del gait pedido en cada terreno:
            let stab = ev
                .gait_options
                .iter()
                .find(|g| g.gait == gait)
                .map(|g| g.stability_margin)
                .unwrap_or(0.0);
            worst_stability = worst_stability.min(stab);
            if !ev.feasible {
                all_feasible = false;
                infeasible.push(terrain_spec(*t).label.to_string());
            }
        }
        if all_feasible {
            feasible_count += 1;
        }
        let mass = first_eval.as_ref().map(|e| e.mass_kg).unwrap_or(0.0);
        let robot = RobotConfig::from(design);
        let td_mass = compute_effective_weight_kg(&robot);
        let torque_density = (design.qdd_peak_torque_nm * 12.0) / td_mass.max(1.0);

        let score = if all_feasible {
            score_candidate(
                &(worst_autonomy, worst_stability, mass, torque_density),
                req.objective,
            )
        } else {
            // Inviable: score bajo pero no cero — permite comparar "qué tan lejos".
            score_candidate(
                &(worst_autonomy.min(30.0), worst_stability, mass, torque_density),
                req.objective,
            ) * 0.1
        };

        let rationale = match first_eval.as_ref() {
            Some(ev) => {
                let any_water = terrains.iter().any(|t| t.is_water());
                let mut r = rationale_for(ev, req.objective, any_water);
                if !infeasible.is_empty() {
                    r.push_str(&format!(" · inviable en: {}", infeasible.join(", ")));
                }
                r
            }
            None => "sin evaluación".into(),
        };

        scored.push(ScoredDesign {
            rank: 0,
            name: name.clone(),
            design: design.clone(),
            score: (score * 10000.0).round() / 10000.0,
            all_terrain_feasible: all_feasible,
            worst_autonomy_min: (worst_autonomy * 100.0).round() / 100.0,
            worst_stability: (worst_stability * 1000.0).round() / 1000.0,
            infeasible_terrains: infeasible,
            rationale,
        });
    }

    // Ordenar: viables primero por score, inviables al final.
    scored.sort_by(|a, b| {
        b.all_terrain_feasible
            .cmp(&a.all_terrain_feasible)
            .then(b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal))
    });
    for (i, s) in scored.iter_mut().enumerate() {
        s.rank = i + 1;
    }
    // Respuesta acotada: top 25 global + TODOS los candidatos externos
    // (el swarm necesita ver el rank de sus propuestas aunque queden lejos).
    let mut results: Vec<ScoredDesign> = Vec::new();
    let mut externals: Vec<ScoredDesign> = Vec::new();
    for s in scored {
        if external_names.contains(&s.name) {
            externals.push(s);
        } else if results.len() < 25 {
            results.push(s);
        }
    }
    results.extend(externals);
    let winner = results.iter().find(|r| r.all_terrain_feasible).cloned();

    OptimizeResponse {
        request: req.clone(),
        evaluated: candidates.len(),
        feasible_count,
        winner,
        results,
        generated_at: chrono::Utc::now().to_rfc3339(),
    }
}

// ── Tests ───────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn env(terrain: TerrainId) -> EnvironmentSpec {
        EnvironmentSpec {
            terrain,
            gravity_mps2: 9.81,
            water_depth_m: if terrain.is_water() { 2.0 } else { 0.0 },
            temperature_c: None,
        }
    }

    #[test]
    fn default_design_is_land_robot() {
        let d = DesignSpec::default();
        assert_eq!(d.waterproof_rating, WaterproofRating::None);
        assert!(!d.thrusters);
        assert!(d.camera_suite.iter().any(|c| c.position == CameraPosition::FrontChin));
    }

    #[test]
    fn land_robot_cannot_swim() {
        let d = DesignSpec::default();
        let ev = evaluate_design(&d, &env(TerrainId::Underwater), Gait::Swim, None);
        assert!(!ev.feasible);
        assert!(ev.blockers.iter().any(|b| b.contains("waterproof")));
    }

    #[test]
    fn submersion_design_swims_and_dives() {
        let mut d = DesignSpec::default();
        d.waterproof_rating = WaterproofRating::Submersion;
        d.thrusters = true;
        for g in [Gait::Swim, Gait::Dive, Gait::Boost] {
            let ev = evaluate_design(&d, &env(TerrainId::Underwater), g, None);
            assert!(ev.feasible, "gait {g:?} debería ser viable: {:?}", ev.blockers);
        }
    }

    #[test]
    fn splash_only_blocks_dive() {
        let mut d = DesignSpec::default();
        d.waterproof_rating = WaterproofRating::Splash;
        let dive = evaluate_design(&d, &env(TerrainId::Underwater), Gait::Dive, None);
        assert!(!dive.feasible);
        let swim = evaluate_design(&d, &env(TerrainId::Underwater), Gait::Swim, None);
        // Splash no habilita columna completa — nadar sumergido tampoco.
        assert!(!swim.feasible);
    }

    #[test]
    fn low_gravity_reduces_weight_and_torque_demand() {
        let d = DesignSpec::default();
        let mut moon = env(TerrainId::HardFloor);
        moon.gravity_mps2 = 1.62;
        let earth = evaluate_design(&d, &env(TerrainId::HardFloor), Gait::Walk, None);
        let lunar = evaluate_design(&d, &moon, Gait::Walk, None);
        assert!(lunar.weight_n < earth.weight_n);
        assert!(lunar.power_w < earth.power_w);
    }

    #[test]
    fn sand_costs_more_than_floor() {
        let d = DesignSpec::default();
        let floor = evaluate_design(&d, &env(TerrainId::HardFloor), Gait::Walk, None);
        let sand = evaluate_design(&d, &env(TerrainId::Sand), Gait::Walk, None);
        assert!(sand.power_w > floor.power_w);
        assert!(sand.autonomy_min_at_full < floor.autonomy_min_at_full);
    }

    #[test]
    fn optimize_finds_amphibious_winner_for_water_terrain() {
        let req = OptimizeRequest {
            required_terrains: vec![TerrainId::HardFloor, TerrainId::Underwater],
            mission_gait: Gait::Walk,
            objective: Objective::AllTerrain,
            include_candidates: vec![],
            candidate_names: vec![],
        };
        let res = optimize(&req);
        assert!(res.evaluated > 1000);
        let winner = res.winner.expect("debe haber un ganador viable");
        assert!(winner.all_terrain_feasible);
        assert!(winner.design.waterproof_rating.allows_submersion());
    }

    #[test]
    fn optimize_scores_external_candidates() {
        let mut external = DesignSpec::default();
        external.waterproof_rating = WaterproofRating::Submersion;
        external.thrusters = true;
        external.battery_capacity_wh = 3000.0;
        let req = OptimizeRequest {
            required_terrains: vec![TerrainId::Underwater],
            mission_gait: Gait::Walk,
            objective: Objective::Autonomy,
            include_candidates: vec![external],
            candidate_names: vec!["swarm-amphibian-01".into()],
        };
        let res = optimize(&req);
        let ext = res
            .results
            .iter()
            .find(|r| r.name == "swarm-amphibian-01")
            .expect("el candidato externo debe aparecer rankeado");
        assert!(ext.all_terrain_feasible);
    }

    #[test]
    fn stability_margin_differentiates_terrain() {
        let d = DesignSpec::default();
        let floor = evaluate_design(&d, &env(TerrainId::HardFloor), Gait::Walk, None);
        let sand = evaluate_design(&d, &env(TerrainId::Sand), Gait::Walk, None);
        let floor_stab = floor
            .gait_options
            .iter()
            .find(|g| g.gait == Gait::Walk)
            .unwrap()
            .stability_margin;
        let sand_stab = sand
            .gait_options
            .iter()
            .find(|g| g.gait == Gait::Walk)
            .unwrap()
            .stability_margin;
        assert!(floor_stab > 0.9);
        assert!(sand_stab < floor_stab);
        assert!(sand_stab > 0.5);
    }

    #[test]
    fn rear_camera_counts_as_rear_coverage() {
        let mut d = DesignSpec::default();
        d.camera_suite.push(CameraSpec {
            position: CameraPosition::RearNeck,
            fov_deg: 100.0,
        });
        let s = eval_sensors(&d);
        assert!(s.rear_coverage);
        assert!(!s.omnidirectional);
        let mut omni = DesignSpec::default();
        omni.camera_suite = vec![CameraSpec {
            position: CameraPosition::TopDome,
            fov_deg: 360.0,
        }];
        assert!(eval_sensors(&omni).omnidirectional);
    }
}
