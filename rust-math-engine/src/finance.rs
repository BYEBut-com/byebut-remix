//! Finanzas: VAN, Kelly, Monte Carlo determinístico.

use crate::error::{limits, MathError};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use crate::rng::standard_normal;
use serde::{Deserialize, Serialize};

/// Valor actual neto: sum(F_t / (1+r)^t) - I0. t en períodos (1-based).
pub fn npv(cashflows: &[f64], rate: f64, initial_investment: f64) -> Result<f64, MathError> {
    if !rate.is_finite() || rate <= -1.0 {
        return Err(MathError::InvalidParams("rate debe ser > -1 finito"));
    }
    // F_t con t=1..n descontado a (1+r)^t, menos inversión inicial.
    let mut v = -initial_investment;
    for (i, cf) in cashflows.iter().enumerate() {
        v += cf / (1.0 + rate).powi((i + 1) as i32);
    }
    Ok(v)
}

/// Criterio de Kelly: f* = (b·p - q)/b, con b=odds netos, p=prob win, q=1-p.
/// Devuelve fracción óptima y half-Kelly (más conservador).
#[derive(Debug, Clone, Serialize)]
pub struct KellyResult {
    pub fraction: f64,
    pub half_kelly: f64,
    pub expected_growth: f64,
    pub warnings: Vec<String>,
}

pub fn kelly(p_win: f64, odds: f64) -> Result<KellyResult, MathError> {
    if !(0.0..=1.0).contains(&p_win) || odds <= 0.0 || !odds.is_finite() {
        return Err(MathError::InvalidParams("p en [0,1], odds>0"));
    }
    let q = 1.0 - p_win;
    let f = (odds * p_win - q) / odds;
    let mut warnings = Vec::new();
    let clamped = if f < 0.0 {
        warnings.push("edge negativo: no apostar (f*=0)".to_string());
        0.0
    } else if f > 1.0 {
        warnings.push("f*>1: apalancamiento extremo, usar con cautela".to_string());
        f
    } else {
        f
    };
    // Growth esperado: G = p·ln(1+f·b) + q·ln(1-f)
    let growth = if clamped > 0.0 {
        p_win * (1.0 + clamped * odds).ln() + q * (1.0 - clamped).ln()
    } else {
        0.0
    };
    Ok(KellyResult {
        fraction: clamped,
        half_kelly: clamped / 2.0,
        expected_growth: growth,
        warnings,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "dist", rename_all = "snake_case")]
pub enum DistSpec {
    Normal { mean: f64, std: f64 },
    Uniform { min: f64, max: f64 },
}

#[derive(Debug, Clone, Serialize)]
pub struct MonteCarloResult {
    pub mean: f64,
    pub std: f64,
    pub p5: f64,
    pub p50: f64,
    pub p95: f64,
    pub samples: usize,
    pub seed: u64,
}

fn percentile(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return f64::NAN;
    }
    let idx = ((sorted.len() - 1) as f64 * q).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

/// Monte Carlo determinístico: n draws de `dist`, estadísticos + percentiles.
/// `seed` obligatoria → mismo input, mismo output bit a bit.
pub fn monte_carlo(dist: &DistSpec, n: usize, seed: u64) -> Result<MonteCarloResult, MathError> {
    if n == 0 || n > limits::MAX_MC_SAMPLES {
        return Err(MathError::LimitExceeded {
            detail: format!("n={n}, rango 1..={}", limits::MAX_MC_SAMPLES),
        });
    }
    let mut rng = StdRng::seed_from_u64(seed);
    let mut samples = Vec::with_capacity(n);
    for _ in 0..n {
        let v = match dist {
            DistSpec::Normal { mean, std } => {
                let (mean, std) = (*mean, *std);
                if std < 0.0 || !mean.is_finite() || !std.is_finite() {
                    return Err(MathError::InvalidParams("normal: mean/std finitos, std>=0"));
                }
                mean + std * standard_normal(&mut rng)
            }
            DistSpec::Uniform { min, max } => {
                let (min, max) = (*min, *max);
                if min >= max || !min.is_finite() || !max.is_finite() {
                    return Err(MathError::InvalidParams("uniform: min<max finitos"));
                }
                rng.gen_range(min..max)
            }
        };
        samples.push(v);
    }
    let mean = samples.iter().sum::<f64>() / n as f64;
    let var = samples.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / n as f64;
    samples.sort_by(|a, b| a.partial_cmp(b).unwrap());
    Ok(MonteCarloResult {
        mean,
        std: var.sqrt(),
        p5: percentile(&samples, 0.05),
        p50: percentile(&samples, 0.50),
        p95: percentile(&samples, 0.95),
        samples: n,
        seed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn npv_known() {
        // I0=100, F=[50,60,70], r=10% → -100 + 50/1.1 + 60/1.21 + 70/1.331
        let v = npv(&[50.0, 60.0, 70.0], 0.10, 100.0).unwrap();
        let expected = -100.0 + 50.0 / 1.1 + 60.0 / 1.21 + 70.0 / 1.331;
        assert!((v - expected).abs() < 1e-9);
    }

    #[test]
    fn kelly_positive_edge() {
        // p=0.6, b=1.0 → f=(0.6-0.4)/1=0.2
        let k = kelly(0.6, 1.0).unwrap();
        assert!((k.fraction - 0.2).abs() < 1e-12);
        assert!((k.half_kelly - 0.1).abs() < 1e-12);
    }

    #[test]
    fn kelly_negative_edge_clamps() {
        let k = kelly(0.4, 1.0).unwrap();
        assert_eq!(k.fraction, 0.0);
        assert!(!k.warnings.is_empty());
    }

    #[test]
    fn montecarlo_deterministic_and_stats() {
        let d = DistSpec::Uniform { min: 0.0, max: 1.0 };
        let a = monte_carlo(&d, 10_000, 42).unwrap();
        let b = monte_carlo(&d, 10_000, 42).unwrap();
        assert_eq!(a.mean, b.mean);
        assert_eq!(a.p50, b.p50);
        // Uniform[0,1]: mean≈0.5, std≈0.289
        assert!((a.mean - 0.5).abs() < 0.02);
        assert!((a.std - 0.2887).abs() < 0.02);
        assert!(a.p5 < a.p50 && a.p50 < a.p95);
    }

    #[test]
    fn montecarlo_normal_seeded() {
        let d = DistSpec::Normal { mean: 100.0, std: 15.0 };
        let a = monte_carlo(&d, 50_000, 7).unwrap();
        let c = monte_carlo(&d, 50_000, 8).unwrap();
        assert!((a.mean - 100.0).abs() < 1.0);
        assert!((a.std - 15.0).abs() < 1.0);
        assert_ne!(a.p50.to_bits(), c.p50.to_bits());
    }

    #[test]
    fn rejects_limits() {
        let d = DistSpec::Uniform { min: 0.0, max: 1.0 };
        assert!(monte_carlo(&d, limits::MAX_MC_SAMPLES + 1, 1).is_err());
        assert!(monte_carlo(&d, 0, 1).is_err());
    }
}
