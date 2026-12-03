//! Backends estadísticos del EnsembleForecaster — métodos reales que
//! votan desde el historial de execution records.
//!
//! El ensemble nació con un solo backend (ml_v1, cold-start hasta 100
//! muestras/dominio). Estos tres completan el repertorio para que el
//! CombinationSearcher tenga combinaciones significativas que explorar:
//!
//!   - `domain_stats`  — media de outcomes reales del dominio.
//!   - `recent_ema`    — EMA (alpha 0.3) de los últimos 20 outcomes.
//!   - `global_stats`  — media global (red de seguridad para dominios
//!     fríos: siempre hay voto, aunque sea débil).
//!
//! Todos son honestos: devuelven None con <MIN_SAMPLES muestras (salvo
//! global_stats que usa el total global) — nunca inventan.
//!
//! Los backends acceden al learning engine de forma perezosa en predict()
//! (no en construcción) para evitar el ciclo de inicialización:
//! learning_engine() → ensemble() → register_backend → learning_engine().

use crate::api::domain_predictors::learning_engine_shared;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::{PredictionContext, PredictorBackend};
use crate::prediction_modules::learning_engine::{
    is_valid_extra_dim, EnsembleMember, PredictionExecutionRecord,
};

const MIN_DOMAIN_SAMPLES: usize = 5;
const MIN_GLOBAL_SAMPLES: usize = 10;
const EMA_WINDOW: usize = 20;
const EMA_ALPHA: f64 = 0.3;

fn member(method: &'static str, impact: f64, cost: f64, time: f64, n: usize) -> EnsembleMember {
    EnsembleMember {
        method_id: method.to_string(),
        predicted_impact: impact,
        predicted_cost: cost,
        predicted_time_hours: time,
        // Confianza crece con muestras pero nunca llega a 1.0 — son
        // estimadores simples, no oráculos.
        confidence: ((n as f64) / 50.0).clamp(0.05, 0.9),
        outcomes: std::collections::BTreeMap::new(),
    }
}

/// Registros del dominio ordenados por executed_at (más viejo → más nuevo).
fn domain_records(domain: DomainType) -> Vec<PredictionExecutionRecord> {
    let mut v: Vec<PredictionExecutionRecord> =
        learning_engine_shared().domain_history(domain);
    v.sort_by_key(|r| r.executed_at);
    v
}

fn all_records() -> Vec<PredictionExecutionRecord> {
    // Ventana reciente (últimos ~5000) en vez del historial completo:
    // las medias/EMA no cambian significativamente y se evita clonar
    // ~30K records en cada predict.
    let mut v: Vec<PredictionExecutionRecord> = learning_engine_shared().recent_history();
    v.sort_by_key(|r| r.executed_at);
    v
}

fn mean_dims(recs: &[&PredictionExecutionRecord]) -> (f64, f64, f64) {
    if recs.is_empty() {
        return (0.0, 0.0, 0.0);
    }
    let n = recs.len() as f64;
    (
        recs.iter().map(|r| r.actual_impact).sum::<f64>() / n,
        recs.iter().map(|r| r.actual_cost).sum::<f64>() / n,
        recs.iter().map(|r| r.actual_time_hours).sum::<f64>() / n,
    )
}

/// Media por dim extra sobre los records que la tienen. Una dim necesita
/// ≥3 outcomes reales para que el estimador sea honesto (debajo, None).
fn extra_mean_dims(recs: &[&PredictionExecutionRecord]) -> std::collections::BTreeMap<String, f64> {
    let mut sums: std::collections::BTreeMap<String, (f64, usize)> =
        std::collections::BTreeMap::new();
    for r in recs {
        for (dim, pair) in &r.outcomes {
            if is_valid_extra_dim(dim) && pair.actual.is_finite() {
                let e = sums.entry(dim.clone()).or_insert((0.0, 0));
                e.0 += pair.actual;
                e.1 += 1;
            }
        }
    }
    sums.into_iter()
        .filter(|(_, (_, n))| *n >= 3)
        .map(|(d, (s, n))| (d, s / n as f64))
        .collect()
}

/// EMA por dim extra sobre los últimos EMA_WINDOW records (los que tienen
/// la dim). Misma filosofía que `ema_dims` pero por dimensión nombrada.
fn extra_ema_dims(
    recs: &[PredictionExecutionRecord],
) -> std::collections::BTreeMap<String, f64> {
    // Por dim: collector de (oldest→newest) limited a EMA_WINDOW.
    let mut per_dim: std::collections::BTreeMap<String, Vec<f64>> =
        std::collections::BTreeMap::new();
    for r in recs.iter().rev().take(EMA_WINDOW) {
        for (dim, pair) in &r.outcomes {
            if is_valid_extra_dim(dim) && pair.actual.is_finite() {
                per_dim.entry(dim.clone()).or_default().push(pair.actual);
            }
        }
    }
    let mut out = std::collections::BTreeMap::new();
    for (dim, vals) in per_dim {
        if vals.len() < 3 {
            continue;
        }
        // vals está newest→oldest; recorrer al revés para el EMA.
        let mut e = 0.0;
        let mut first = true;
        for v in vals.iter().rev() {
            if first {
                e = *v;
                first = false;
            } else {
                e = EMA_ALPHA * v + (1.0 - EMA_ALPHA) * e;
            }
        }
        out.insert(dim, e);
    }
    out
}

fn ema_dims(recs: &[PredictionExecutionRecord]) -> (f64, f64, f64) {
    // EMA sobre los últimos EMA_WINDOW, alpha 0.3 — recientes pesan más.
    let window: Vec<&PredictionExecutionRecord> = recs.iter().rev().take(EMA_WINDOW).collect();
    if window.is_empty() {
        return (0.0, 0.0, 0.0);
    }
    let (mut i, mut c, mut t) = (0.0, 0.0, 0.0);
    let mut first = true;
    // ventana está en orden newest→oldest; recorremos al revés (oldest→newest)
    for r in window.iter().rev() {
        if first {
            i = r.actual_impact;
            c = r.actual_cost;
            t = r.actual_time_hours;
            first = false;
        } else {
            i = EMA_ALPHA * r.actual_impact + (1.0 - EMA_ALPHA) * i;
            c = EMA_ALPHA * r.actual_cost + (1.0 - EMA_ALPHA) * c;
            t = EMA_ALPHA * r.actual_time_hours + (1.0 - EMA_ALPHA) * t;
        }
    }
    (i, c, t)
}

// ============================================================================
// BACKENDS
// ============================================================================

/// Media de outcomes reales del dominio. Método baseline honesto.
pub struct DomainStatsBackend;
impl PredictorBackend for DomainStatsBackend {
    fn method_id(&self) -> &'static str {
        "domain_stats"
    }
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let domain = ctx.domain?;
        let recs = domain_records(domain);
        if recs.len() < MIN_DOMAIN_SAMPLES {
            return None;
        }
        let refs: Vec<&PredictionExecutionRecord> = recs.iter().collect();
        let (i, c, t) = mean_dims(&refs);
        let mut m = member("domain_stats", i, c, t, recs.len());
        m.outcomes = extra_mean_dims(&refs);
        Some(m)
    }
}

/// EMA de los últimos 20 outcomes del dominio — captura drift reciente.
pub struct RecentEmaBackend;
impl PredictorBackend for RecentEmaBackend {
    fn method_id(&self) -> &'static str {
        "recent_ema"
    }
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let domain = ctx.domain?;
        let recs = domain_records(domain);
        if recs.len() < MIN_DOMAIN_SAMPLES {
            return None;
        }
        let (i, c, t) = ema_dims(&recs);
        let mut m = member("recent_ema", i, c, t, recs.len());
        m.outcomes = extra_ema_dims(&recs);
        Some(m)
    }
}

/// Media global de TODOS los dominios — red de seguridad para dominios
/// fríos. Siempre vota (confianza baja por volumen, pero existe).
pub struct GlobalStatsBackend;
impl PredictorBackend for GlobalStatsBackend {
    fn method_id(&self) -> &'static str {
        "global_stats"
    }
    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        // Sin dominio no tiene sentido (el global ya es el fallback).
        ctx.domain?;
        let recs = all_records();
        if recs.len() < MIN_GLOBAL_SAMPLES {
            return None;
        }
        let refs: Vec<&PredictionExecutionRecord> = recs.iter().collect();
        let (i, c, t) = mean_dims(&refs);
        // Confianza cap baja: es el método más débil del repertorio.
        let mut m = member("global_stats", i, c, t, recs.len());
        m.outcomes = extra_mean_dims(&refs);
        m.confidence = (m.confidence * 0.5).min(0.4);
        Some(m)
    }
}

/// Registra los tres backends estadísticos en el forecaster. Llamar una
/// vez desde la capa API (evita ciclos de init: los backends acceden al
/// learning engine perezosamente en predict()).
pub fn register_statistical_backends(
    forecaster: &crate::prediction_modules::ensemble_forecaster::EnsembleForecaster,
) {
    forecaster.register_backend(std::sync::Arc::new(DomainStatsBackend));
    forecaster.register_backend(std::sync::Arc::new(RecentEmaBackend));
    forecaster.register_backend(std::sync::Arc::new(GlobalStatsBackend));
}
