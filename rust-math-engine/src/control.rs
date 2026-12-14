//! Controlador PID discreto: u = Kp·e + Ki·∫e·dt + Kd·de/dt.
//! Anti-windup por clamp de integral (opcional) y derivada sobre Δt.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct PidParams {
    pub kp: f64,
    pub ki: f64,
    pub kd: f64,
    /// Clamp del término integral (anti-windup). None = sin clamp.
    pub integral_limit: Option<f64>,
    /// Clamp de salida. None = sin clamp.
    pub output_limit: Option<f64>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct PidState {
    pub integral: f64,
    pub last_error: f64,
    pub last_output: f64,
    /// true después del primer step (derivada inválida en t=0).
    pub initialized: bool,
}

impl PidState {
    pub fn new() -> Self {
        Self { integral: 0.0, last_error: 0.0, last_output: 0.0, initialized: false }
    }
}

impl Default for PidState {
    fn default() -> Self {
        Self::new()
    }
}

/// Un paso del controlador. `measurement` = variable medida, `setpoint` = objetivo.
/// Devuelve la salida y el nuevo estado (el caller persiste el estado entre pasos).
pub fn pid_step(
    params: &PidParams,
    state: &PidState,
    setpoint: f64,
    measurement: f64,
    dt: f64,
) -> Result<(f64, PidState), crate::MathError> {
    if dt <= 0.0 || !dt.is_finite() {
        return Err(crate::MathError::InvalidParams("dt>0 finito"));
    }
    for v in [params.kp, params.ki, params.kd] {
        if !v.is_finite() {
            return Err(crate::MathError::InvalidParams("ganancias finitas"));
        }
    }
    let error = setpoint - measurement;
    let mut integral = state.integral + error * dt;
    if let Some(lim) = params.integral_limit {
        integral = integral.clamp(-lim, lim);
    }
    let derivative = if state.initialized {
        (error - state.last_error) / dt
    } else {
        0.0
    };
    let mut output = params.kp * error + params.ki * integral + params.kd * derivative;
    if let Some(lim) = params.output_limit {
        output = output.clamp(-lim, lim);
    }
    Ok((
        output,
        PidState {
            integral,
            last_error: error,
            last_output: output,
            initialized: true,
        },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p_only_reacts_to_error() {
        let p = PidParams { kp: 2.0, ki: 0.0, kd: 0.0, integral_limit: None, output_limit: None };
        let (u, s) = pid_step(&p, &PidState::new(), 10.0, 7.0, 0.1).unwrap();
        assert!((u - 6.0).abs() < 1e-12);
        assert!(s.initialized);
    }

    #[test]
    fn integral_accumulates() {
        let p = PidParams { kp: 0.0, ki: 1.0, kd: 0.0, integral_limit: None, output_limit: None };
        let (_, s1) = pid_step(&p, &PidState::new(), 1.0, 0.0, 0.5).unwrap();
        let (u2, _) = pid_step(&p, &s1, 1.0, 0.0, 0.5).unwrap();
        // integral = 0.5 + 0.5 = 1.0 → u = Ki*1.0 = 1.0
        assert!((u2 - 1.0).abs() < 1e-12);
    }

    #[test]
    fn anti_windup_clamps() {
        let p = PidParams { kp: 0.0, ki: 10.0, kd: 0.0, integral_limit: Some(0.5), output_limit: None };
        let (_, s1) = pid_step(&p, &PidState::new(), 1.0, 0.0, 1.0).unwrap();
        assert!((s1.integral - 0.5).abs() < 1e-12);
    }

    #[test]
    fn derivative_zero_first_step() {
        let p = PidParams { kp: 0.0, ki: 0.0, kd: 5.0, integral_limit: None, output_limit: None };
        let (u1, s1) = pid_step(&p, &PidState::new(), 1.0, 0.0, 0.1).unwrap();
        assert_eq!(u1, 0.0); // sin historial → derivada 0
        let (u2, _) = pid_step(&p, &s1, 1.0, 0.0, 0.1).unwrap();
        // error sigue 1.0 → de/dt = 0 → u2 = 0? error-last_error=0 → sí 0.
        // Para ver derivada: cambiar medición.
        let (u3, _) = pid_step(&p, &PidState::new(), 1.0, 0.0, 0.1).unwrap();
        let _ = u3;
        let (_, s4) = pid_step(&p, &PidState::new(), 1.0, 0.0, 0.1).unwrap();
        let (u4, _) = pid_step(&p, &s4, 1.0, 0.5, 0.1).unwrap();
        // error: 1.0→0.5, de/dt = (0.5-1.0)/0.1 = -5 → u = 5*(-5) = -25
        assert!((u4 + 25.0).abs() < 1e-9);
        let _ = u2;
    }
}
