//! Backends matemáticos del EnsembleForecaster — primeros consumidores
//! reales de `rust-math-engine` (docs/MATH_PRIMITIVES_ENGINE_SPEC.md).
//!
//!   - `math_trend` — extrapolación lineal por mínimos cuadrados sobre el
//!     historial del dominio. Captura DIRECTION (sube/baja) que mean/EMA
//!     no ven; honestidad vía R² (si el ajuste es malo, no vota).
//!   - `math_bayes` — shrinkage gaussiano empírico: la media del dominio
//!     se contrae hacia la media global según n y varianza. Dominios fríos
//!     reciben predicciones prudentes en vez de medias ruidosas.
//!
//! Misma filosofía que statistical_backends: acceso perezoso al learning
//! engine en predict(), None cuando no hay evidencia suficiente.

use crate::api::domain_predictors::learning_engine_shared;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::{PredictionContext, PredictorBackend};
use crate::prediction_modules::learning_engine::{
    is_valid_extra_dim, EnsembleMember, PredictionExecutionRecord,
};
use rust_math_engine::{bayes_update, least_squares, BayesInput};
use std::collections::BTreeMap;

const MIN_DOMAIN_SAMPLES: usize = 8;
const MIN_GLOBAL_SAMPLES: usize = 30;
/// R² mínimo para que math_trend vote — debajo, la serie no es lineal
/// y extrapolar sería inventar.
const MIN_R2: f64 = 0.3;

fn member(method: &'static str, impact: f64, cost: f64, time: f64, n: usize) -> EnsembleMember {
    EnsembleMember {
        method_id: method.to_string(),
        predicted_impact: impact,
        predicted_cost: cost,
        predicted_time_hours: time,
        confidence: ((n as f64) / 80.0).clamp(0.05, 0.75),
        outcomes: BTreeMap::new(),
    }
}

fn domain_records(domain: DomainType) -> Vec<PredictionExecutionRecord> {
    let mut v: Vec<PredictionExecutionRecord> = learning_engine_shared().domain_history(domain);
    v.sort_by_key(|r| r.executed_at);
    v
}

fn all_records() -> Vec<PredictionExecutionRecord> {
    let mut v: Vec<PredictionExecutionRecord> = learning_engine_shared().recent_history();
    v.sort_by_key(|r| r.executed_at);
    v
}

/// Serie temporal de una dimensión canónica: (índice, valor) por record.
fn dim_series(recs: &[PredictionExecutionRecord], dim: &str) -> Vec<f64> {
    recs.iter()
        .map(|r| match dim {
            "impact" => r.actual_impact,
            "cost" => r.actual_cost,
            "time" => r.actual_time_hours,
            _ => 0.0,
        })
        .collect()
}

// ============================================================================
// math_trend — extrapolación lineal (least_squares del motor)
// ============================================================================

/// Ajusta y = a + b·x sobre los últimos records y predice el siguiente punto.
/// Devuelve None si R² < MIN_R2 o no converge — el trend solo vota cuando
/// la señal lineal es real.
fn trend_predict(values: &[f64]) -> Option<f64> {
    let n = values.len();
    if n < MIN_DOMAIN_SAMPLES {
        return None;
    }
    let xs: Vec<f64> = (0..n).map(|i| i as f64).collect();
    let fit = least_squares(&xs, values, 1).ok()?;
    if fit.r_squared < MIN_R2 {
        return None;
    }
    // Extrapolar un paso adelante: x = n.
    let next = fit.coeffs[0] + fit.coeffs[1] * n as f64;
    if !next.is_finite() {
        return None;
    }
    Some(next.max(0.0))
}

/// Backend `math_trend`: predice impacto/costo/tiempo por tendencia lineal.
pub struct MathTrendBackend;
impl PredictorBackend for MathTrendBackend {
    fn method_id(&self) -> &'static str {
        "math_trend"
    }
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let domain = ctx.domain?;
        let recs = domain_records(domain);
        if recs.len() < MIN_DOMAIN_SAMPLES {
            return None;
        }
        let impact = trend_predict(&dim_series(&recs, "impact"))?;
        let cost = trend_predict(&dim_series(&recs, "cost")).unwrap_or_else(|| {
            recs.iter().map(|r| r.actual_cost).sum::<f64>() / recs.len() as f64
        });
        let time = trend_predict(&dim_series(&recs, "time")).unwrap_or_else(|| {
            recs.iter().map(|r| r.actual_time_hours).sum::<f64>() / recs.len() as f64
        });
        // Confianza modulada por la calidad del ajuste de impact (el driver).
        let mut m = member("math_trend", impact, cost, time, recs.len());
        m.confidence *= 0.8; // tendencia es más riesgosa que la media
        Some(m)
    }
}

// ============================================================================
// math_bayes — shrinkage gaussiano (bayes_update GaussianShrink)
// ============================================================================

/// Predice una dimensión contrayendo la media del dominio hacia la media
/// global según evidencia. Prior = N(global_mean, global_var), datos =
/// outcomes del dominio.
fn bayes_dim(domain_vals: &[f64], global_vals: &[f64]) -> Option<f64> {
    if domain_vals.len() < MIN_DOMAIN_SAMPLES || global_vals.len() < MIN_GLOBAL_SAMPLES {
        return None;
    }
    let g_mean = global_vals.iter().sum::<f64>() / global_vals.len() as f64;
    let g_var = global_vals
        .iter()
        .map(|v| (v - g_mean).powi(2))
        .sum::<f64>()
        / global_vals.len() as f64;
    if g_var <= 0.0 {
        return None;
    }
    let out = bayes_update(&BayesInput::GaussianShrink {
        prior_mean: g_mean,
        prior_var: g_var.max(1e-9),
        observations: domain_vals.to_vec(),
    })
    .ok()?;
    // params = (posterior_mean, posterior_var); usamos la media.
    Some(out.params?.0.max(0.0))
}

/// Outcomes extra de una dimensión nombrada en records del dominio.
fn extra_dim_values(
    recs: &[&PredictionExecutionRecord],
    dim: &str,
) -> Vec<f64> {
    recs.iter()
        .filter_map(|r| r.outcomes.get(dim).map(|p| p.actual))
        .filter(|v| v.is_finite())
        .collect()
}

/// Backend `math_bayes`: shrinkage por dimensión canónica + extras.
pub struct MathBayesBackend;
impl PredictorBackend for MathBayesBackend {
    fn method_id(&self) -> &'static str {
        "math_bayes"
    }
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let domain = ctx.domain?;
        let recs = domain_records(domain);
        if recs.len() < MIN_DOMAIN_SAMPLES {
            return None;
        }
        let all = all_records();
        let all_refs: Vec<&PredictionExecutionRecord> = all.iter().collect();
        let d_refs: Vec<&PredictionExecutionRecord> = recs.iter().collect();

        let dims = ["impact", "cost", "time"];
        let mut preds = Vec::with_capacity(3);
        for d in dims {
            let dv = dim_series(&recs, d);
            let gv = dim_series(&all, d);
            preds.push(bayes_dim(&dv, &gv).unwrap_or_else(|| {
                dv.iter().sum::<f64>() / dv.len() as f64
            }));
        }
        let mut m = member("math_bayes", preds[0], preds[1], preds[2], recs.len());
        // Dims extra: shrinkage por dim si hay ≥5 outcomes del dominio.
        let mut dims_seen: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
        for r in &d_refs {
            for (dim, pair) in &r.outcomes {
                if is_valid_extra_dim(dim) && pair.actual.is_finite() {
                    dims_seen.insert(dim.clone());
                }
            }
        }
        for dim in dims_seen {
            let dv = extra_dim_values(&d_refs, &dim);
            let gv = extra_dim_values(&all_refs, &dim);
            if let Some(v) = bayes_dim(&dv, &gv) {
                m.outcomes.insert(dim, v);
            }
        }
        Some(m)
    }
}

/// Registra los backends del motor matemático. Llamar junto a
/// `register_statistical_backends` en la init del forecaster.
pub fn register_math_backends(
    forecaster: &crate::prediction_modules::ensemble_forecaster::EnsembleForecaster,
) {
    forecaster.register_backend(std::sync::Arc::new(MathTrendBackend));
    forecaster.register_backend(std::sync::Arc::new(MathBayesBackend));
}
