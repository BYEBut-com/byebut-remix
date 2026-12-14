//! Descenso de gradiente con objetivos builtin (sin expression eval en v1).

use crate::error::{limits, MathError};
use serde::{Deserialize, Serialize};

/// Objetivo builtin. `Quadratic` permite pasar matriz diagonal + vector lineal
/// (suficiente para la mayoría de usos predictivos sin expression eval).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Objective {
    /// f(x) = sum(a_i * x_i^2) + sum(b_i * x_i) + c  (diagonal Hessian)
    Quadratic { a: Vec<f64>, b: Vec<f64>, c: f64 },
    /// Rosenbrock clásico en n dims: sum(100*(x[i+1]-x[i]^2)^2 + (1-x[i])^2)
    Rosenbrock,
    /// Rastrigin: A*n + sum(x_i^2 - A*cos(2*pi*x_i)), A=10
    Rastrigin,
    /// Esfera: sum(x_i^2)
    Sphere,
}

impl Objective {
    fn dim(&self) -> usize {
        match self {
            Objective::Quadratic { a, .. } => a.len(),
            _ => 0, // dimensionalidad la fija theta0
        }
    }

    /// Valor + gradiente analítico.
    pub fn eval_grad(&self, x: &[f64]) -> (f64, Vec<f64>) {
        let n = x.len();
        match self {
            Objective::Quadratic { a, b, c } => {
                let mut g = vec![0.0; n];
                let mut f = *c;
                for i in 0..n {
                    let (ai, bi) = (a.get(i).copied().unwrap_or(0.0), b.get(i).copied().unwrap_or(0.0));
                    f += ai * x[i] * x[i] + bi * x[i];
                    g[i] = 2.0 * ai * x[i] + bi;
                }
                (f, g)
            }
            Objective::Sphere => {
                (x.iter().map(|v| v * v).sum(), x.iter().map(|v| 2.0 * v).collect())
            }
            Objective::Rosenbrock => {
                let mut f = 0.0;
                let mut g = vec![0.0; n];
                for i in 0..n.saturating_sub(1) {
                    let t1 = x[i + 1] - x[i] * x[i];
                    let t2 = 1.0 - x[i];
                    f += 100.0 * t1 * t1 + t2 * t2;
                    g[i] += -400.0 * x[i] * t1 - 2.0 * t2;
                    g[i + 1] += 200.0 * t1;
                }
                (f, g)
            }
            Objective::Rastrigin => {
                const A: f64 = 10.0;
                let mut f = A * n as f64;
                let mut g = vec![0.0; n];
                for i in 0..n {
                    f += x[i] * x[i] - A * (2.0 * std::f64::consts::PI * x[i]).cos();
                    g[i] = 2.0 * x[i] + 2.0 * A * std::f64::consts::PI
                        * (2.0 * std::f64::consts::PI * x[i]).sin();
                }
                (f, g)
            }
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct GradientResult {
    pub theta: Vec<f64>,
    pub loss: f64,
    pub iterations: usize,
    pub converged: bool,
    pub loss_history: Vec<f64>,
}

/// Descenso de gradiente batch con learning rate fijo y tolerancia.
/// Determinístico: mismo input → mismo output.
pub fn gradient_descent(
    objective: &Objective,
    theta0: &[f64],
    learning_rate: f64,
    max_iter: usize,
    tol: f64,
) -> Result<GradientResult, MathError> {
    if theta0.is_empty() {
        return Err(MathError::InvalidLength("theta0 vacío"));
    }
    if objective.dim() != 0 && objective.dim() != theta0.len() {
        return Err(MathError::InvalidParams("dimensión de objetivo != theta0"));
    }
    if learning_rate <= 0.0 || !learning_rate.is_finite() {
        return Err(MathError::InvalidParams("learning_rate debe ser > 0 finito"));
    }
    let max_iter = max_iter.min(limits::MAX_ITER);
    let mut theta = theta0.to_vec();
    let mut loss_history = Vec::with_capacity(max_iter.min(1024));
    let mut last_loss = f64::INFINITY;

    for iter in 0..max_iter {
        let (loss, grad) = objective.eval_grad(&theta);
        if iter % (max_iter / 1024).max(1) == 0 {
            loss_history.push(loss);
        }
        if (last_loss - loss).abs() < tol && iter > 0 {
            return Ok(GradientResult {
                theta,
                loss,
                iterations: iter,
                converged: true,
                loss_history,
            });
        }
        last_loss = loss;
        if !loss.is_finite() {
            return Err(MathError::NoConvergence { max_iter, last_loss });
        }
        for (t, g) in theta.iter_mut().zip(grad.iter()) {
            *t -= learning_rate * g;
        }
    }
    let (loss, _) = objective.eval_grad(&theta);
    loss_history.push(loss);
    if (last_loss - loss).abs() < tol {
        Ok(GradientResult { theta, loss, iterations: max_iter, converged: true, loss_history })
    } else {
        Err(MathError::NoConvergence { max_iter, last_loss: loss })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sphere_converges_to_origin() {
        let obj = Objective::Sphere;
        let r = gradient_descent(&obj, &[3.0, -2.0, 1.0], 0.1, 5000, 1e-10).unwrap();
        assert!(r.converged);
        assert!(r.theta.iter().all(|v| v.abs() < 1e-3));
        assert!(r.loss < 1e-6);
    }

    #[test]
    fn quadratic_known_minimum() {
        // f = 2x^2 + 3y^2 - 4x - 6y + 10 → min en (1, 1), f_min = 10 - 2 - 3 = 5
        let obj = Objective::Quadratic {
            a: vec![2.0, 3.0],
            b: vec![-4.0, -6.0],
            c: 10.0,
        };
        let r = gradient_descent(&obj, &[0.0, 0.0], 0.05, 5000, 1e-12).unwrap();
        assert!((r.theta[0] - 1.0).abs() < 1e-4);
        assert!((r.theta[1] - 1.0).abs() < 1e-4);
        assert!((r.loss - 5.0).abs() < 1e-4);
    }

    #[test]
    fn deterministic_same_seed_path() {
        let obj = Objective::Sphere;
        let a = gradient_descent(&obj, &[1.0, 2.0], 0.1, 100, 1e-12).unwrap();
        let b = gradient_descent(&obj, &[1.0, 2.0], 0.1, 100, 1e-12).unwrap();
        assert_eq!(a.theta, b.theta);
        assert_eq!(a.loss, b.loss);
    }

    #[test]
    fn rejects_bad_params() {
        let obj = Objective::Sphere;
        assert!(gradient_descent(&obj, &[], 0.1, 10, 1e-9).is_err());
        assert!(gradient_descent(&obj, &[1.0], -0.1, 10, 1e-9).is_err());
        let q = Objective::Quadratic { a: vec![1.0], b: vec![0.0], c: 0.0 };
        assert!(gradient_descent(&q, &[1.0, 2.0], 0.1, 10, 1e-9).is_err());
    }
}
