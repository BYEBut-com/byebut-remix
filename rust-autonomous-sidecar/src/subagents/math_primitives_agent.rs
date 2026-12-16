//! MathPrimitivesAgent — expone las primitivas de `rust-math-engine` como
//! tools del swarm (`math_*` task_types). Read-only, determinístico.
//!
//! Spec: docs/MATH_PRIMITIVES_ENGINE_SPEC.md §3-§4.
//! Las primitivas con closures en Rust (`integrate`, `genetic`) se exponen
//! vía builtin nombrados — nunca expression eval (prohibido en v1).

use crate::subagents::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use rust_math_engine as math;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;

use math::BigIntOp;

pub struct MathPrimitivesAgent;

impl MathPrimitivesAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for MathPrimitivesAgent {
    fn default() -> Self {
        Self::new()
    }
}

// ── Helpers de parsing ────────────────────────────────────────────────

fn params(task: &Task) -> &HashMap<String, Value> {
    &task.parameters
}

fn get_f64(p: &HashMap<String, Value>, key: &str, default: f64) -> Result<f64, String> {
    match p.get(key) {
        None => Ok(default),
        Some(v) => v
            .as_f64()
            .ok_or_else(|| format!("parameter '{key}' debe ser número")),
    }
}

fn get_u64(p: &HashMap<String, Value>, key: &str, default: u64) -> Result<u64, String> {
    match p.get(key) {
        None => Ok(default),
        Some(v) => v
            .as_u64()
            .ok_or_else(|| format!("parameter '{key}' debe ser entero")),
    }
}

fn get_vec_f64(p: &HashMap<String, Value>, key: &str) -> Result<Vec<f64>, String> {
    p.get(key)
        .ok_or_else(|| format!("parameter '{key}' requerido (array de números)"))?
        .as_array()
        .ok_or_else(|| format!("parameter '{key}' debe ser array"))?
        .iter()
        .map(|v| {
            v.as_f64()
                .ok_or_else(|| format!("'{key}' contiene no-números"))
        })
        .collect()
}

fn get_seed(p: &HashMap<String, Value>) -> u64 {
    p.get("seed").and_then(|v| v.as_u64()).unwrap_or(42)
}

fn parse<T: for<'de> Deserialize<'de>>(p: &HashMap<String, Value>, key: &str) -> Result<T, String> {
    let v = p
        .get(key)
        .ok_or_else(|| format!("parameter '{key}' requerido"))?;
    serde_json::from_value(v.clone()).map_err(|e| format!("'{key}' inválido: {e}"))
}

fn math_err(e: math::MathError) -> String {
    e.to_string()
}

// ── Fuerzas builtin para math_integrate ───────────────────────────────

/// Fuerza builtin por nombre. `state` = [x,y,z], `t` = tiempo.
fn builtin_force(spec: &Value) -> Result<Arc<math::physics::ForceFn>, String> {
    let kind = spec
        .get("kind")
        .and_then(|v| v.as_str())
        .unwrap_or("gravity")
        .to_string();
    match kind.as_str() {
        "gravity" => {
            let g = spec.get("g").and_then(|v| v.as_f64()).unwrap_or(9.8);
            let idx = match spec.get("axis").and_then(|v| v.as_str()).unwrap_or("y") {
                "x" => 0usize,
                "z" => 2usize,
                _ => 1usize,
            };
            Ok(Arc::new(move |_s: &[f64], _t: f64| {
                let mut a = vec![0.0; 3];
                a[idx] = -g;
                a
            }))
        }
        "spring" => {
            // Oscilador armónico: a = -k·x (dim 1 soportada; generaliza a primer componente)
            let k = spec.get("k").and_then(|v| v.as_f64()).unwrap_or(1.0);
            Ok(Arc::new(move |s: &[f64], _t: f64| {
                vec![-k * s.first().copied().unwrap_or(0.0)]
            }))
        }
        "constant" => {
            let acc = get_vec_f64_from_value(spec.get("acceleration").cloned().unwrap_or(json!([0.0])))?;
            Ok(Arc::new(move |_s: &[f64], _t: f64| acc.clone()))
        }
        other => Err(format!("force builtin desconocido: '{other}' (gravity|spring|constant)")),
    }
}

fn get_vec_f64_from_value(v: Value) -> Result<Vec<f64>, String> {
    v.as_array()
        .ok_or_else(|| "acceleration debe ser array".to_string())?
        .iter()
        .map(|x| x.as_f64().ok_or_else(|| "acceleration no-números".to_string()))
        .collect()
}

// ── Fitness builtin para math_genetic ─────────────────────────────────

fn builtin_fitness(spec: &Value) -> Result<Box<dyn Fn(&[f64]) -> f64 + Send + Sync>, String> {
    let kind = spec
        .get("kind")
        .and_then(|v| v.as_str())
        .unwrap_or("sphere_neg")
        .to_string();
    match kind.as_str() {
        // fitness = -sum(x²): óptimo en el origen
        "sphere_neg" => Ok(Box::new(|g: &[f64]| -g.iter().map(|v| v * v).sum::<f64>())),
        // fitness = -rastrigin (multimodal, óptimo en origen)
        "rastrigin_neg" => Ok(Box::new(|g: &[f64]| {
            const A: f64 = 10.0;
            let n = g.len() as f64;
            -(A * n + g.iter().map(|&x| x * x - A * (2.0 * std::f64::consts::PI * x).cos()).sum::<f64>())
        })),
        // fitness = -||g - target||² (target en spec.target)
        "target_neg" => {
            let target: Vec<f64> = spec
                .get("target")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|x| x.as_f64()).collect())
                .ok_or_else(|| "fitness target_neg requiere 'target' array".to_string())?;
            Ok(Box::new(move |g: &[f64]| {
                -g.iter()
                    .zip(target.iter())
                    .map(|(x, t)| (x - t).powi(2))
                    .sum::<f64>()
            }))
        }
        other => Err(format!("fitness builtin desconocido: '{other}' (sphere_neg|rastrigin_neg|target_neg)")),
    }
}

// ── Dispatch ──────────────────────────────────────────────────────────

fn run(task: &Task) -> Result<Value, String> {
    let p = params(task);
    match task.task_type.as_str() {
        "math_optimize_gd" => {
            let objective: math::Objective = parse(p, "objective")?;
            let theta0 = get_vec_f64(p, "theta0")?;
            let lr = get_f64(p, "learning_rate", 0.05)?;
            let max_iter = get_u64(p, "max_iter", 5000)? as usize;
            let tol = get_f64(p, "tol", 1e-9)?;
            let r = math::gradient_descent(&objective, &theta0, lr, max_iter, tol).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_bayes" => {
            let input: math::BayesInput = parse(p, "input")?;
            let r = math::bayes_update(&input).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_least_squares" => {
            let xs = get_vec_f64(p, "xs")?;
            let ys = get_vec_f64(p, "ys")?;
            let degree = get_u64(p, "degree", 1)? as usize;
            let r = math::least_squares(&xs, &ys, degree).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_npv" => {
            let cashflows = get_vec_f64(p, "cashflows")?;
            let rate = get_f64(p, "rate", 0.1)?;
            let i0 = get_f64(p, "initial_investment", 0.0)?;
            let v = math::npv(&cashflows, rate, i0).map_err(math_err)?;
            Ok(json!({ "npv": v }))
        }
        "math_kelly" => {
            let p_win = get_f64(p, "p_win", 0.5)?;
            let odds = get_f64(p, "odds", 1.0)?;
            let r = math::kelly(p_win, odds).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_montecarlo" => {
            let dist: math::DistSpec = parse(p, "dist")?;
            let n = get_u64(p, "n", 10_000)? as usize;
            let seed = get_seed(p);
            let r = math::monte_carlo(&dist, n, seed).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_integrate" => {
            let pos0 = get_vec_f64(p, "pos0")?;
            let vel0 = get_vec_f64(p, "vel0")?;
            let force_spec = p.get("force").cloned().unwrap_or(json!({"kind":"gravity"}));
            let force = builtin_force(&force_spec)?;
            let dt = get_f64(p, "dt", 0.01)?;
            let steps = get_u64(p, "steps", 1000)? as usize;
            let mass = get_f64(p, "mass", 1.0)?;
            let method = match p.get("method").and_then(|v| v.as_str()).unwrap_or("euler") {
                "velocity_verlet" | "verlet" => math::Integrator::VelocityVerlet,
                _ => math::Integrator::Euler,
            };
            let r = math::integrate(&pos0, &vel0, &*force, dt, steps, mass, method).map_err(math_err)?;
            // La trayectoria completa puede ser enorme — devolver resumen + cola.
            let n_pos = r.positions.len();
            let last = r.positions.last().cloned().unwrap_or_default();
            serde_json::to_value(json!({
                "steps": r.steps,
                "points": n_pos,
                "final_position": last,
                "final_velocity": r.velocities.last().cloned().unwrap_or_default(),
                "kinetic_energy_start": r.kinetic_energy_start,
                "kinetic_energy_end": r.kinetic_energy_end,
            })).map_err(|e| e.to_string())
        }
        "math_vector" => {
            let op = p.get("op").and_then(|v| v.as_str()).unwrap_or("dot");
            let a: Vec<f64> = get_vec_f64(p, "a")?;
            let b: Vec<f64> = get_vec_f64(p, "b")?;
            if a.len() != 3 || b.len() != 3 {
                return Err("math_vector requiere vectores de 3 componentes".into());
            }
            let va = math::Vector3::new(a[0], a[1], a[2]);
            let vb = math::Vector3::new(b[0], b[1], b[2]);
            let out = match op {
                "dot" => json!({ "result": math::vec_dot(&va, &vb) }),
                "cross" => {
                    let c = math::vec_cross(&va, &vb);
                    json!({ "result": [c.x, c.y, c.z] })
                }
                "norm_a" => json!({ "result": math::vec_norm(&va) }),
                "norm_b" => json!({ "result": math::vec_norm(&vb) }),
                _ => return Err(format!("op desconocido: '{op}' (dot|cross|norm_a|norm_b)")),
            };
            Ok(out)
        }
        "math_fft" => {
            let signal = get_vec_f64(p, "signal")?;
            let sample_rate = get_f64(p, "sample_rate", 1.0)?;
            let top_k = get_u64(p, "top_k", 5)? as usize;
            let r = math::fft(&signal, sample_rate, top_k).map_err(math_err)?;
            // Devolver top peaks con frecuencia+magnitud (no el espectro entero).
            let peaks: Vec<Value> = r
                .peaks
                .iter()
                .map(|&i| {
                    json!({
                        "bin": i,
                        "frequency_hz": r.frequencies[i],
                        "magnitude": r.magnitudes[i],
                    })
                })
                .collect();
            Ok(json!({
                "n": r.n,
                "top_peaks": peaks,
                "dominant_frequency_hz": r.frequencies[r.peaks.first().copied().unwrap_or(0)],
            }))
        }
        "math_pid" => {
            let params: math::PidParams = parse(p, "params")?;
            let state: math::PidState = p
                .get("state")
                .map(|v| serde_json::from_value(v.clone()))
                .transpose()
                .map_err(|e| e.to_string())?
                .unwrap_or_default();
            let setpoint = get_f64(p, "setpoint", 0.0)?;
            let measurement = get_f64(p, "measurement", 0.0)?;
            let dt = get_f64(p, "dt", 0.1)?;
            let (output, new_state) = math::pid_step(&params, &state, setpoint, measurement, dt)
                .map_err(math_err)?;
            serde_json::to_value(json!({
                "output": output,
                "state": new_state,
            })).map_err(|e| e.to_string())
        }
        "math_kirchhoff" => {
            let node_count = get_u64(p, "node_count", 0)? as usize;
            let edges: Vec<math::CircuitEdge> = parse(p, "edges")?;
            let injections = get_vec_f64(p, "current_injections")?;
            let r = math::solve_circuit(node_count, &edges, &injections).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        "math_genetic" => {
            let config: math::GeneticConfig = parse(p, "config")?;
            let fitness_spec = p.get("fitness").cloned().unwrap_or(json!({"kind":"sphere_neg"}));
            let fitness = builtin_fitness(&fitness_spec)?;
            let r = math::genetic_optimize(&config, |g| fitness(g)).map_err(math_err)?;
            // Recortar history si es muy larga.
            let mut v = serde_json::to_value(r).map_err(|e| e.to_string())?;
            if let Some(h) = v.get_mut("history").and_then(|h| h.as_array_mut()) {
                if h.len() > 500 {
                    *h = h[h.len() - 500..].to_vec();
                }
            }
            Ok(v)
        }
        "math_bigint" => {
            let op: BigIntOp = parse(p, "op")?;
            let r = math::bigint_operation(op).map_err(math_err)?;
            serde_json::to_value(r).map_err(|e| e.to_string())
        }
        other => Err(format!("task_type no soportado: '{other}' — usar prefijo math_*")),
    }
}

#[async_trait]
impl Subagent for MathPrimitivesAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        match run(task) {
            Ok(value) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                value,
                start.elapsed().as_millis() as u64,
            ),
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "MathPrimitivesAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "math_optimize_gd".into(),
            "math_bayes".into(),
            "math_least_squares".into(),
            "math_npv".into(),
            "math_kelly".into(),
            "math_montecarlo".into(),
            "math_integrate".into(),
            "math_vector".into(),
            "math_fft".into(),
            "math_pid".into(),
            "math_kirchhoff".into(),
            "math_genetic".into(),
            "math_bigint".into(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(MathPrimitivesAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::collections::HashMap;

    fn task(task_type: &str, params: Value) -> Task {
        Task {
            task_id: "t".into(),
            task_type: task_type.into(),
            parameters: params.as_object().unwrap().clone().into_iter().collect::<HashMap<_,_>>(),
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    #[tokio::test]
    async fn montecarlo_deterministic() {
        let t = task("math_montecarlo", json!({
            "dist": {"dist": "uniform", "min": 0.0, "max": 1.0},
            "n": 1000, "seed": 42
        }));
        let r1 = MathPrimitivesAgent::new().execute(&t).await;
        let r2 = MathPrimitivesAgent::new().execute(&t).await;
        assert!(r1.success);
        assert_eq!(r1.result["mean"], r2.result["mean"]);
    }

    #[tokio::test]
    async fn npv_and_kelly() {
        let agent = MathPrimitivesAgent::new();
        let t1 = task("math_npv", json!({"cashflows": [50.0,60.0], "rate": 0.1, "initial_investment": 100.0}));
        let r1 = agent.execute(&t1).await;
        assert!(r1.success);
        assert!(r1.result["npv"].as_f64().unwrap() < 0.0);

        let t2 = task("math_kelly", json!({"p_win": 0.6, "odds": 1.0}));
        let r2 = agent.execute(&t2).await;
        assert!((r2.result["fraction"].as_f64().unwrap() - 0.2).abs() < 1e-9);
    }

    #[tokio::test]
    async fn fft_power_of_two_required() {
        let t = task("math_fft", json!({"signal": [1.0,2.0,3.0], "sample_rate": 10.0}));
        let r = MathPrimitivesAgent::new().execute(&t).await;
        assert!(!r.success);
    }

    #[tokio::test]
    async fn genetic_builtin_fitness() {
        let t = task("math_genetic", json!({
            "config": {"gene_dim": 2, "bounds": [-5.0,5.0], "population": 50,
                       "generations": 50, "tournament_size": 3, "mutation_rate": 0.1,
                       "mutation_sigma": 0.1, "seed": 7, "elite_fraction": 0.1},
            "fitness": {"kind": "sphere_neg"}
        }));
        let r = MathPrimitivesAgent::new().execute(&t).await;
        assert!(r.success, "error: {:?}", r.error);
        assert!(r.result["best_fitness"].as_f64().unwrap() > -1.0);
    }
}
