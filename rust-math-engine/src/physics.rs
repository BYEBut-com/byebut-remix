//! Cinemática: integración Euler/Velocity-Verlet + álgebra vectorial 3D.

use crate::error::{limits, MathError};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Vector3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl Vector3 {
    pub fn new(x: f64, y: f64, z: f64) -> Self {
        Self { x, y, z }
    }
    pub fn add(self, o: Self) -> Self {
        Self::new(self.x + o.x, self.y + o.y, self.z + o.z)
    }
    pub fn scale(self, s: f64) -> Self {
        Self::new(self.x * s, self.y * s, self.z * s)
    }
}

pub fn vec_dot(a: &Vector3, b: &Vector3) -> f64 {
    a.x * b.x + a.y * b.y + a.z * b.z
}

pub fn vec_cross(a: &Vector3, b: &Vector3) -> Vector3 {
    Vector3::new(
        a.y * b.z - a.z * b.y,
        a.z * b.x - a.x * b.z,
        a.x * b.y - a.y * b.x,
    )
}

pub fn vec_norm(a: &Vector3) -> f64 {
    vec_dot(a, a).sqrt()
}

/// Fuerza en función del estado y tiempo. El caller la define — el motor no
/// hardcodea física de ningún vertical.
pub type ForceFn = dyn Fn(&[f64], f64) -> Vec<f64> + Send + Sync;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Integrator {
    /// x(t+dt) = x + v·dt + ½·a·dt² ; v(t+dt) = v + a·dt  (a evaluada al inicio)
    Euler,
    /// Velocity Verlet: más estable energéticamente para osciladores.
    VelocityVerlet,
}

#[derive(Debug, Clone, Serialize)]
pub struct TrajectoryResult {
    pub positions: Vec<Vec<f64>>,
    pub velocities: Vec<Vec<f64>>,
    pub steps: usize,
    /// Drift de energía cinética+potencial estimado si se provee PE; con solo
    /// fuerzas devuelve cambio relativo de energía cinética (diagnóstico).
    pub kinetic_energy_end: f64,
    pub kinetic_energy_start: f64,
}

fn kinetic(v: &[f64], mass: f64) -> f64 {
    0.5 * mass * v.iter().map(|x| x * x).sum::<f64>()
}

/// Integra un sistema con `force(state, t) -> aceleración·? ` — convenio:
/// `force` devuelve ACELERACIÓN (f/m ya aplicada por el caller) para no
/// acoplar el motor a unidades de masa.
pub fn integrate(
    pos0: &[f64],
    vel0: &[f64],
    force: &ForceFn,
    dt: f64,
    steps: usize,
    mass: f64,
    method: Integrator,
) -> Result<TrajectoryResult, MathError> {
    let dim = pos0.len();
    if dim == 0 || vel0.len() != dim {
        return Err(MathError::InvalidLength("pos0/vel0 deben tener mismo largo >0"));
    }
    if steps > limits::MAX_TRAJECTORY_STEPS {
        return Err(MathError::LimitExceeded { detail: format!("steps={steps}") });
    }
    if dt <= 0.0 || !dt.is_finite() || mass <= 0.0 {
        return Err(MathError::InvalidParams("dt>0 finito, mass>0"));
    }

    let mut pos = pos0.to_vec();
    let mut vel = vel0.to_vec();
    let mut positions = Vec::with_capacity(steps + 1);
    let mut velocities = Vec::with_capacity(steps + 1);
    positions.push(pos.clone());
    velocities.push(vel.clone());

    let ke_start = kinetic(&vel, mass);

    for step in 0..steps {
        let t = step as f64 * dt;
        match method {
            Integrator::Euler => {
                let acc = force(&pos, t);
                for i in 0..dim {
                    pos[i] += vel[i] * dt + 0.5 * acc[i] * dt * dt;
                    vel[i] += acc[i] * dt;
                }
            }
            Integrator::VelocityVerlet => {
                let a0 = force(&pos, t);
                for i in 0..dim {
                    pos[i] += vel[i] * dt + 0.5 * a0[i] * dt * dt;
                }
                let a1 = force(&pos, t + dt);
                for i in 0..dim {
                    vel[i] += 0.5 * (a0[i] + a1[i]) * dt;
                }
            }
        }
        positions.push(pos.clone());
        velocities.push(vel.clone());
    }

    let ke_end = kinetic(&vel, mass);
    Ok(TrajectoryResult {
        positions,
        velocities,
        steps,
        kinetic_energy_end: ke_end,
        kinetic_energy_start: ke_start,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    #[test]
    fn vector_ops() {
        let a = Vector3::new(1.0, 2.0, 3.0);
        let b = Vector3::new(4.0, -5.0, 6.0);
        assert!((vec_dot(&a, &b) - 12.0).abs() < 1e-12);
        let c = vec_cross(&a, &b);
        assert!((c.x - 27.0).abs() < 1e-12);
        assert!((c.y - 6.0).abs() < 1e-12);
        assert!((c.z + 13.0).abs() < 1e-12);
        assert!((vec_norm(&a) - 14.0f64.sqrt()).abs() < 1e-12);
    }

    #[test]
    fn free_fall_euler() {
        // g = -9.8 en y, desde y=0 sin velocidad, 1s
        let force: Arc<ForceFn> = Arc::new(|_s: &[f64], _t: f64| vec![0.0, -9.8, 0.0]);
        let r = integrate(&[0.0, 0.0, 0.0], &[0.0, 0.0, 0.0], &*force, 0.01, 100, 1.0, Integrator::Euler).unwrap();
        let y_end = r.positions.last().unwrap()[1];
        // y = -4.9 ≈ -4.9 (exacto para euler con a constante? no: -0.5*g*t² = -4.9)
        assert!((y_end + 4.9).abs() < 0.05);
    }

    #[test]
    fn harmonic_oscillator_verlet_stable() {
        // oscilador armónico: a = -x, x0=1, v0=0 → período 2π
        let force: Arc<ForceFn> = Arc::new(|s: &[f64], _t: f64| vec![-s[0]]);
        let r = integrate(&[1.0], &[0.0], &*force, 0.01, 628, 1.0, Integrator::VelocityVerlet).unwrap();
        let x_end = r.positions.last().unwrap()[0];
        // tras ~1 período x≈1
        assert!((x_end - 1.0).abs() < 0.05);
    }

    #[test]
    fn rejects_bad_input() {
        let force: Arc<ForceFn> = Arc::new(|_s: &[f64], _t: f64| vec![0.0]);
        assert!(integrate(&[], &[0.0], &*force, 0.1, 10, 1.0, Integrator::Euler).is_err());
        assert!(integrate(&[0.0], &[0.0], &*force, 0.0, 10, 1.0, Integrator::Euler).is_err());
    }
}
