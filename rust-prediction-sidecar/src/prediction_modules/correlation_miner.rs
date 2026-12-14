//! Correlaciones cruzadas entre dominios (fase C1 de
//! `docs/ORACLE_INTELLIGENCE_SPEC.md`).
//!
//! Minería batch sobre `PredictionExecutionRecord`s persistidos: para
//! cada par de dominios y cada lag en días, correlación de Pearson
//! entre las series diarias del outcome real de una dimensión
//! ("impact", "cost", ...). "Cuando X pasa en energía, Y se mueve en
//! fintech con lag k" — detectable solo con historia, nunca online.
//!
//! Honestidad: cada resultado declara `n_pairs` y `p_value_approx`.
//! Pares con n < min_pairs NO se reportan — mejor silencio que una
//! correlación espuria de 4 puntos.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::prediction_modules::learning_engine::PredictionExecutionRecord;

/// Días desde epoch de un timestamp (bucket diario UTC).
fn day_bucket(ts: chrono::DateTime<chrono::Utc>) -> i64 {
    ts.timestamp() / 86_400
}

/// Serie diaria por dominio: media del outcome real de `dim` por día.
/// Registros sin outcome real en `dim` (`outcome_actual` → None) no
/// aportan — el centinela "sin outcome" queda afuera.
pub fn daily_series(
    records: &[PredictionExecutionRecord],
    dim: &str,
) -> BTreeMap<String, BTreeMap<i64, f64>> {
    // (domain, day) → (sum, n)
    let mut acc: BTreeMap<(String, i64), (f64, u32)> = BTreeMap::new();
    for r in records {
        let Some(actual) = r.outcome_actual(dim) else {
            continue;
        };
        if !actual.is_finite() {
            continue;
        }
        let domain = serde_json::to_value(r.domain)
            .ok()
            .and_then(|v| v.as_str().map(String::from))
            .unwrap_or_else(|| format!("{:?}", r.domain));
        let day = day_bucket(r.executed_at);
        let e = acc.entry((domain, day)).or_insert((0.0, 0));
        e.0 += actual;
        e.1 += 1;
    }
    let mut out: BTreeMap<String, BTreeMap<i64, f64>> = BTreeMap::new();
    for ((domain, day), (sum, n)) in acc {
        out.entry(domain)
            .or_default()
            .insert(day, sum / n as f64);
    }
    out
}

/// Correlación cruzada significativa entre dos dominios.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossCorrelation {
    pub domain_a: String,
    pub domain_b: String,
    pub dim: String,
    /// Lag en días: positivo = B se mueve DESPUÉS de A (B_{t+lag} vs A_t).
    pub lag_days: i64,
    pub pearson_r: f64,
    /// Pares (día, valor) usados — honestidad de muestra.
    pub n_pairs: usize,
    /// p-value aproximado (normal sobre el estadístico t de Pearson).
    pub p_value_approx: f64,
}

/// CDF normal estándar (Abramowitz & Stegun 7.1.26, |ε| < 7.5e-8).
fn normal_cdf(x: f64) -> f64 {
    let t = 1.0 / (1.0 + 0.2316419 * x.abs());
    let d = 0.3989422804014327 * (-x * x / 2.0).exp();
    let p = d
        * t
        * (0.319381530
            + t * (-0.356563782
                + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    if x > 0.0 {
        1.0 - p
    } else {
        p
    }
}

/// p-value two-sided aproximado para correlación de Pearson.
fn pearson_p_value(r: f64, n: usize) -> f64 {
    if n < 4 {
        return 1.0;
    }
    // r=±1 exacto → p≈0; clamp evita división por cero en (1-r²).
    let r = r.clamp(-0.999999, 0.999999);
    let t = r * ((n - 2) as f64 / (1.0 - r * r)).sqrt();
    // t con n-2 grados de libertad ≈ normal para n no chico.
    2.0 * (1.0 - normal_cdf(t.abs()))
}

/// Mina las mejores correlaciones cruzadas para una dimensión.
///
/// `max_lag_days`: ventana de rezago en días (default razonable 14 —
///covers weekly/monthly cycles). `min_pairs`: mínimo de días
/// solapados para considerar el par (default 10 — debajo de eso el
/// coeficiente es ruido).
pub fn mine_correlations(
    records: &[PredictionExecutionRecord],
    dim: &str,
    max_lag_days: i64,
    min_pairs: usize,
) -> Vec<CrossCorrelation> {
    let series = daily_series(records, dim);
    let domains: Vec<&String> = series.keys().collect();
    let mut out = Vec::new();

    for i in 0..domains.len() {
        for j in (i + 1)..domains.len() {
            let a = &series[domains[i].as_str()];
            let b = &series[domains[j].as_str()];
            let mut best: Option<CrossCorrelation> = None;
            for lag in -max_lag_days..=max_lag_days {
                // Pares: A[d] con B[d+lag] — lag>0 = B reacciona después.
                let mut xs = Vec::new();
                let mut ys = Vec::new();
                for (d, &va) in a {
                    if let Some(&vb) = b.get(&(d + lag)) {
                        xs.push(va);
                        ys.push(vb);
                    }
                }
                if xs.len() < min_pairs {
                    continue;
                }
                let Ok(r) = rust_math_engine::stats::pearson(&xs, &ys) else {
                    continue;
                };
                let cand = CrossCorrelation {
                    domain_a: domains[i].clone(),
                    domain_b: domains[j].clone(),
                    dim: dim.to_string(),
                    lag_days: lag,
                    pearson_r: r,
                    n_pairs: xs.len(),
                    p_value_approx: pearson_p_value(r, xs.len()),
                };
                if best
                    .as_ref()
                    .map(|b0| cand.pearson_r.abs() > b0.pearson_r.abs())
                    .unwrap_or(true)
                {
                    best = Some(cand);
                }
            }
            if let Some(c) = best {
                out.push(c);
            }
        }
    }

    out.sort_by(|x, y| {
        y.pearson_r
            .abs()
            .partial_cmp(&x.pearson_r.abs())
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::domain_type::DomainType;
    use chrono::{TimeZone, Utc};

    fn record(domain: DomainType, day: i64, actual: f64) -> PredictionExecutionRecord {
        let mut r = PredictionExecutionRecord {
            prediction_id: uuid::Uuid::new_v4(),
            domain,
            predicted_impact: 1.0,
            actual_impact: actual,
            predicted_cost: 0.0,
            actual_cost: 0.0,
            predicted_time_hours: 0.0,
            actual_time_hours: 0.0,
            confidence_pct: 50.0,
            was_successful: true,
            executed_at: Utc.timestamp_opt(day * 86_400, 0).unwrap(),
            method_id: Some("ensemble".to_string()),
            features: Default::default(),
            ensemble_members: vec![],
            outcomes: Default::default(),
        };
        // predicted_cost=0 && actual_cost=0 → "sin outcome" en cost;
        // impact con actual!=0 o predicted>0 cuenta.
        r.predicted_impact = 1.0;
        r
    }

    #[test]
    fn detects_lagged_correlation() {
        // B sigue a A con lag +2 días: B[t+2] = A[t].
        let mut records = Vec::new();
        for d in 0..30 {
            let a = (d as f64 * 0.7).sin();
            records.push(record(DomainType::Environment, d, a));
            records.push(record(DomainType::Finance, d + 2, a));
        }
        let cors = mine_correlations(&records, "impact", 5, 8);
        assert!(!cors.is_empty());
        let top = &cors[0];
        assert_eq!(top.domain_a, "Environment");
        assert_eq!(top.domain_b, "Finance");
        assert_eq!(top.lag_days, 2); // B reacciona 2 días DESPUÉS de A
        assert!(top.pearson_r.abs() > 0.95);
        assert!(top.p_value_approx < 0.05);
    }

    #[test]
    fn no_correlation_on_independent_series() {
        let mut records = Vec::new();
        for d in 0..30 {
            records.push(record(DomainType::Environment, d, (d as f64).sin()));
            records.push(record(DomainType::Finance, d, (d as f64 * 1.7).cos() * 3.0));
        }
        let cors = mine_correlations(&records, "impact", 5, 10);
        for c in &cors {
            assert!(c.p_value_approx > 0.01, "falso positivo: {:?}", c);
        }
    }

    #[test]
    fn respects_min_pairs() {
        let mut records = Vec::new();
        for d in 0..5 {
            records.push(record(DomainType::Environment, d, d as f64));
            records.push(record(DomainType::Finance, d, d as f64));
        }
        // 5 días solapados < min_pairs=10 → sin resultados.
        assert!(mine_correlations(&records, "impact", 3, 10).is_empty());
        assert_eq!(mine_correlations(&records, "impact", 3, 3).len(), 1);
    }
}
