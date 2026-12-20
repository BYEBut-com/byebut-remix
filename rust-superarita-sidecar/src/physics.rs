//! Módulo de física robótica QDD para SuperARITA.
//!
//! Portado desde `src/robotics/physics.ts` del proyecto TypeScript original.
//! Implementa el modelo de peso efectivo, centro de masa, telemetría en vivo,
//! y tests de salto/escapada con factores de seguridad.

use serde::{Deserialize, Serialize};
use std::fmt;

const GRAVITY: f32 = 9.81;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChassisMaterialId {
    Aluminum7075,
    Titanium,
    Carbon,
}

impl ChassisMaterialId {
    pub fn density_factor(&self) -> f32 {
        match self {
            Self::Aluminum7075 => 0.94,
            Self::Titanium => 1.0,
            Self::Carbon => 0.78,
        }
    }

    pub fn stiffness_gpa(&self) -> f32 {
        match self {
            Self::Aluminum7075 => 71.7,
            Self::Titanium => 113.8,
            Self::Carbon => 165.0,
        }
    }

    pub fn thermal_dissipation(&self) -> f32 {
        match self {
            Self::Aluminum7075 => 1.18,
            Self::Titanium => 0.96,
            Self::Carbon => 0.86,
        }
    }
}

impl fmt::Display for ChassisMaterialId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Aluminum7075 => write!(f, "aluminum7075"),
            Self::Titanium => write!(f, "titanium"),
            Self::Carbon => write!(f, "carbon"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RobotConfig {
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
}

impl Default for RobotConfig {
    fn default() -> Self {
        Self {
            height_m: 1.78,
            base_weight_kg: 62.0,
            com_offset_m: 0.0,
            chassis_material: ChassisMaterialId::Titanium,
            qdd_peak_torque_nm: 145.0,
            gear_ratio: 7.5,
            foc_frequency_hz: 2000.0,
            battery_capacity_wh: 2200.0,
            battery_charge_pct: 86.0,
            eco_mode: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SimulationAction {
    Idle,
    Walk,
    Jump,
    Dance,
    Climb,
    Fall,
    Standup,
    Balance,
    Recover,
    Fault,
}

impl fmt::Display for SimulationAction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Idle => write!(f, "idle"),
            Self::Walk => write!(f, "walk"),
            Self::Jump => write!(f, "jump"),
            Self::Dance => write!(f, "dance"),
            Self::Climb => write!(f, "climb"),
            Self::Fall => write!(f, "fall"),
            Self::Standup => write!(f, "standup"),
            Self::Balance => write!(f, "balance"),
            Self::Recover => write!(f, "recover"),
            Self::Fault => write!(f, "fault"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JointThermal {
    pub id: String,
    pub label: String,
    pub temp_c: f32,
    pub torque_nm: f32,
    pub load_pct: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JumpTestResult {
    pub apex_height_m: f32,
    pub impact_g: f32,
    pub knee_torque_nm: f32,
    pub ankle_torque_nm: f32,
    pub knee_safety_factor: f32,
    pub ankle_safety_factor: f32,
    pub status: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OracleMetrics {
    pub brier_score: f32,
    pub ece: f32,
    pub samples: u64,
    pub drift_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ByeButStackMetrics {
    pub sidecar_p50_ms: f32,
    pub sidecar_sweep_ms: f32,
    pub sidecar_sweep_passed: usize,
    pub sidecar_sweep_total: usize,
    pub sidecar_skew_ms: f32,
    pub health_gate: String,
    pub active_faults: Vec<String>,
    pub oracle: OracleMetrics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComputedTelemetry {
    pub effective_weight_kg: f32,
    pub com_height_m: f32,
    pub com_pct_height: f32,
    pub rotor_torque_nm: f32,
    pub torque_density_nm_kg: f32,
    pub instant_power_w: f32,
    pub idle_power_w: f32,
    pub available_energy_wh: f32,
    pub autonomy_min: f32,
    pub system_load_pct: f32,
    pub joints: Vec<JointThermal>,
    pub max_joint_temp_c: f32,
    pub bye_but: ByeButStackMetrics,
}

fn round2(v: f32) -> f32 {
    (v * 100.0).round() / 100.0
}

fn round4(v: f32) -> f32 {
    (v * 10000.0).round() / 10000.0
}

fn clamp(v: f32, min: f32, max: f32) -> f32 {
    v.max(min).min(max)
}

pub fn compute_effective_weight_kg(config: &RobotConfig) -> f32 {
    let mat = config.chassis_material;
    let structural_share = 0.44;
    let battery_delta_kg = (config.battery_capacity_wh - 2200.0) * 0.0042;
    let height_scale_factor = 0.85 + (config.height_m / 1.78) * 0.15;
    let raw = config.base_weight_kg
        * (1.0 - structural_share + structural_share * mat.density_factor())
        * height_scale_factor
        + battery_delta_kg;
    round2(raw.max(28.0))
}

pub fn compute_center_of_mass_m(config: &RobotConfig) -> f32 {
    let nominal = config.height_m * 0.545;
    let com = nominal + config.com_offset_m;
    round2(clamp(com, config.height_m * 0.42, config.height_m * 0.68))
}

pub fn evaluate_health_gate(faults: &[String]) -> String {
    if faults.is_empty() {
        "HEALTHY".to_string()
    } else {
        "DEGRADED".to_string()
    }
}

pub fn compute_oracle_metrics(faults: &[String], system_load_pct: f32, sample_offset: u64) -> OracleMetrics {
    let degraded = !faults.is_empty();
    let load_factor = clamp(system_load_pct / 100.0, 0.0, 1.0);
    let brier_score = round4(if degraded {
        0.148 + load_factor * 0.042
    } else {
        0.041 + load_factor * 0.018
    });
    let ece = round4(if degraded {
        0.092 + load_factor * 0.031
    } else {
        0.017 + load_factor * 0.009
    });
    let drift_status = if degraded {
        "DRIFT"
    } else if load_factor > 0.78 {
        "WATCH"
    } else {
        "STABLE"
    };

    OracleMetrics {
        brier_score,
        ece,
        samples: 14820 + sample_offset,
        drift_status: drift_status.to_string(),
    }
}

pub fn compute_telemetry(
    config: &RobotConfig,
    action: SimulationAction,
    faults: &[String],
    sample_offset: u64,
) -> ComputedTelemetry {
    let effective_weight_kg = compute_effective_weight_kg(config);
    let com_height_m = compute_center_of_mass_m(config);
    let com_pct_height = ((com_height_m / config.height_m) * 100.0 * 10.0).round() / 10.0;
    let rotor_torque_nm = round2(config.qdd_peak_torque_nm / config.gear_ratio);
    let torque_density_nm_kg = round2((config.qdd_peak_torque_nm * 12.0) / effective_weight_kg);

    let foc_overhead_w = (config.foc_frequency_hz / 1000.0) * 11.5;
    let idle_base_w = 46.0 + foc_overhead_w + effective_weight_kg * 0.34;
    let eco_multiplier = if config.eco_mode { 0.74 } else { 1.0 };

    let (action_multiplier, load_base_pct) = match action {
        SimulationAction::Walk => (3.1 + if config.gear_ratio < 7.0 { 0.25 } else { 0.0 }, 62.0),
        SimulationAction::Jump => (6.2, 92.0),
        SimulationAction::Dance => (2.65, 54.0),
        SimulationAction::Climb => (4.8, 78.0),
        SimulationAction::Fall => (5.5, 88.0),
        SimulationAction::Standup => (3.8, 72.0),
        SimulationAction::Balance => (2.2, 48.0),
        SimulationAction::Recover => (3.4, 65.0),
        SimulationAction::Fault => (0.0, 0.0),
        SimulationAction::Idle => (1.0, 18.0),
    };

    let system_load_pct = clamp(load_base_pct + faults.len() as f32 * 12.0, 0.0, 100.0);
    let instant_power_w = round2(idle_base_w * action_multiplier * eco_multiplier * (1.0 + system_load_pct / 100.0));
    let idle_power_w = round2(idle_base_w * eco_multiplier);
    let available_energy_wh = config.battery_capacity_wh * (config.battery_charge_pct / 100.0);
    let autonomy_min = if instant_power_w > 0.0 {
        round2(available_energy_wh / instant_power_w * 60.0)
    } else {
        0.0
    };

    let joints = vec![
        JointThermal {
            id: "hip_l".to_string(),
            label: "Cadera Izquierda".to_string(),
            temp_c: 32.0 + system_load_pct * 0.18,
            torque_nm: rotor_torque_nm * 0.85,
            load_pct: system_load_pct * 0.9,
        },
        JointThermal {
            id: "knee_l".to_string(),
            label: "Rodilla Izquierda".to_string(),
            temp_c: 34.0 + system_load_pct * 0.22,
            torque_nm: rotor_torque_nm * 1.15,
            load_pct: system_load_pct * 1.1,
        },
        JointThermal {
            id: "ankle_l".to_string(),
            label: "Tobillo Izquierdo".to_string(),
            temp_c: 30.0 + system_load_pct * 0.15,
            torque_nm: rotor_torque_nm * 0.65,
            load_pct: system_load_pct * 0.75,
        },
        JointThermal {
            id: "hip_r".to_string(),
            label: "Cadera Derecha".to_string(),
            temp_c: 32.0 + system_load_pct * 0.18,
            torque_nm: rotor_torque_nm * 0.85,
            load_pct: system_load_pct * 0.9,
        },
        JointThermal {
            id: "knee_r".to_string(),
            label: "Rodilla Derecha".to_string(),
            temp_c: 34.0 + system_load_pct * 0.22,
            torque_nm: rotor_torque_nm * 1.15,
            load_pct: system_load_pct * 1.1,
        },
        JointThermal {
            id: "ankle_r".to_string(),
            label: "Tobillo Derecho".to_string(),
            temp_c: 30.0 + system_load_pct * 0.15,
            torque_nm: rotor_torque_nm * 0.65,
            load_pct: system_load_pct * 0.75,
        },
    ];

    let max_joint_temp_c = joints.iter().map(|j| j.temp_c).fold(0.0, f32::max);

    let bye_but = ByeButStackMetrics {
        sidecar_p50_ms: 2.4,
        sidecar_sweep_ms: 12.8,
        sidecar_sweep_passed: 10,
        sidecar_sweep_total: 10,
        sidecar_skew_ms: 1.2,
        health_gate: evaluate_health_gate(faults),
        active_faults: faults.to_vec(),
        oracle: compute_oracle_metrics(faults, system_load_pct, sample_offset),
    };

    ComputedTelemetry {
        effective_weight_kg,
        com_height_m,
        com_pct_height,
        rotor_torque_nm,
        torque_density_nm_kg,
        instant_power_w,
        idle_power_w,
        available_energy_wh: round2(available_energy_wh),
        autonomy_min,
        system_load_pct,
        joints,
        max_joint_temp_c,
        bye_but,
    }
}

pub fn compute_jump_test(config: &RobotConfig) -> JumpTestResult {
    let mass_kg = compute_effective_weight_kg(config);
    let jump_height_m = 0.35;
    let velocity = (2.0 * GRAVITY * jump_height_m).sqrt();
    let impact_g = 1.0 + velocity / (GRAVITY * 0.1);

    let knee_torque_nm = mass_kg * GRAVITY * 0.45 * impact_g;
    let ankle_torque_nm = mass_kg * GRAVITY * 0.25 * impact_g;

    let knee_safety_factor = config.qdd_peak_torque_nm / knee_torque_nm;
    let ankle_safety_factor = config.qdd_peak_torque_nm / ankle_torque_nm;

    let status = if knee_safety_factor >= 1.2 && ankle_safety_factor >= 1.2 {
        "OPTIMAL"
    } else if knee_safety_factor >= 1.0 && ankle_safety_factor >= 1.0 {
        "CAUTION"
    } else {
        "OVERLOAD"
    };

    JumpTestResult {
        apex_height_m: jump_height_m,
        impact_g,
        knee_torque_nm: round2(knee_torque_nm),
        ankle_torque_nm: round2(ankle_torque_nm),
        knee_safety_factor: round2(knee_safety_factor),
        ankle_safety_factor: round2(ankle_safety_factor),
        status: status.to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

pub fn compute_climb_metrics(config: &RobotConfig) -> (f32, f32) {
    let mass_kg = compute_effective_weight_kg(config);
    let grip_force_n = mass_kg * GRAVITY * 1.5;
    let safety_factor = config.qdd_peak_torque_nm / (grip_force_n / 100.0);
    (round2(grip_force_n), round2(safety_factor))
}
