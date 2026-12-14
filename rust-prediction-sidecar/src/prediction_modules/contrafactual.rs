//! Contrafactuales / nearest-neighbor outcomes (fase C2 de
//! `docs/ORACLE_INTELLIGENCE_SPEC.md`).
//!
//! Para una consulta con features, busca los `PredictionExecutionRecord`
//! más similares del mismo dominio y reporta cómo les fue: "se parece
//! más al caso que salió bien". Matching por distancia euclídea en
//! feature space z-normalizado (media/std calculados sobre los
//! candidatos del dominio — el query no contamina la normalización).
//!
//! NO es causalidad — es analogía honesta: mismos features ≈ mismo
//! régimen. La respuesta declara `n_neighbors` y `mean_distance` para
//! que el consumidor sepa qué tan cerca está realmente el vecindario.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::prediction_modules::learning_engine::PredictionExecutionRecord;

/// Resultado del análisis contrafactual.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContrafactualResult {
    /// Vecinos encontrados (≤ k).
    pub n_neighbors: usize,
    /// Fracción de vecinos con `was_successful` (0-1).
    pub success_rate: f64,
    /// Distancia media al vecindario (z-space; menor = más similar).
    pub mean_distance: f64,
    /// Distancia del vecino más cercano.
    pub nearest_distance: f64,
    /// Features usadas para matchear (intersección query ∩ records).
    pub matched_features: Vec<String>,
    /// true si la muestra es chica (< MIN_NEIGHBORS decente) — el
    /// consumidor debe tratar success_rate como indicio, no prueba.
    pub low_evidence: bool,
}

/// Vecino más cercano con su resultado.
#[derive(Debug, Clone)]
pub struct Neighbor {
    pub distance: f64,
    pub was_successful: bool,
}

const MIN_SHARED_FEATURES: usize = 1;

/// Distancia euclídea normalizada entre dos vectores de features.
/// Solo cuentan keys presentes en AMBOS lados (missing ≠ 0 — un
/// feature ausente no es un feature en cero).
fn feature_distance(
    query: &HashMap<String, f64>,
    record: &HashMap<String, f64>,
    mean: &HashMap<String, f64>,
    std: &HashMap<String, f64>,
    shared: &[String],
) -> Option<f64> {
    if shared.is_empty() {
        return None;
    }
    let mut acc = 0.0;
    for k in shared {
        let (Some(&q), Some(&r)) = (query.get(k), record.get(k)) else {
            continue;
        };
        let (Some(&m), Some(&s)) = (mean.get(k), std.get(k)) else {
            continue;
        };
        if s <= f64::EPSILON {
            continue; // feature constante en el dominio: no discrimina
        }
        let z = (q - m) / s - (r - m) / s;
        acc += z * z;
    }
    // Recomputar n real de features comparables.
    let n = shared
        .iter()
        .filter(|k| {
            query.contains_key(*k)
                && record.contains_key(*k)
                && std.get(*k).copied().unwrap_or(0.0) > f64::EPSILON
                && mean.contains_key(*k)
        })
        .count();
    if n == 0 {
        return None;
    }
    Some((acc / n as f64).sqrt())
}

/// k-NN contrafactual sobre records de UN dominio.
///
/// `records`: candidatos (el caller filtra por dominio — filtrar acá
/// evita acoplar este módulo a DomainType).
/// `query_features`: features de la consulta (mismas keys que usan los
/// producers: complexity, hour, sample_count...).
/// `dim`: dimensión de outcome a evaluar ("impact", "cost"...). Se usa
/// para descartar vecinos sin outcome real en esa dim.
/// `k`: tamaño del vecindario.
/// `min_neighbors`: mínimo para declarar evidencia (default 3).
pub fn knn_contrafactual(
    records: &[&PredictionExecutionRecord],
    query_features: &HashMap<String, f64>,
    dim: &str,
    k: usize,
    min_neighbors: usize,
) -> Option<ContrafactualResult> {
    // Candidatos: con outcome real en dim + al menos un feature shared.
    let candidates: Vec<&PredictionExecutionRecord> = records
        .iter()
        .copied()
        .filter(|r| r.outcome_actual(dim).is_some() && !r.features.is_empty())
        .collect();
    if candidates.is_empty() {
        return None;
    }

    // Universo de features: keys del query que aparecen en ≥1 candidato.
    let mut feature_counts: HashMap<&str, usize> = HashMap::new();
    for r in &candidates {
        for key in r.features.keys() {
            *feature_counts.entry(key.as_str()).or_insert(0) += 1;
        }
    }
    let shared: Vec<String> = query_features
        .keys()
        .filter(|k| feature_counts.contains_key(k.as_str()))
        .cloned()
        .collect();
    if shared.len() < MIN_SHARED_FEATURES {
        return None;
    }

    // Media/std por feature sobre los candidatos (población del dominio).
    let mut mean: HashMap<String, f64> = HashMap::new();
    let mut std: HashMap<String, f64> = HashMap::new();
    for k in &shared {
        let vals: Vec<f64> = candidates
            .iter()
            .filter_map(|r| r.features.get(k).copied())
            .collect();
        if vals.len() < 2 {
            continue;
        }
        let m = vals.iter().sum::<f64>() / vals.len() as f64;
        let v = vals.iter().map(|x| (x - m).powi(2)).sum::<f64>() / vals.len() as f64;
        mean.insert(k.clone(), m);
        std.insert(k.clone(), v.sqrt());
    }
    if mean.is_empty() {
        return None;
    }

    // Vecinos: distancia + resultado. Solo records con was_successful
    // significativo — todos lo tienen (bool), pero filtramos por outcome
    // ya hecho arriba.
    let mut neighbors: Vec<Neighbor> = candidates
        .iter()
        .filter_map(|r| {
            feature_distance(query_features, &r.features, &mean, &std, &shared)
                .map(|d| Neighbor {
                    distance: d,
                    was_successful: r.was_successful,
                })
        })
        .collect();
    neighbors.sort_by(|a, b| a.distance.partial_cmp(&b.distance).unwrap_or(std::cmp::Ordering::Equal));
    neighbors.truncate(k.max(1));

    if neighbors.len() < min_neighbors {
        return None;
    }

    let n = neighbors.len();
    let success = neighbors.iter().filter(|x| x.was_successful).count();
    let mean_dist = neighbors.iter().map(|x| x.distance).sum::<f64>() / n as f64;
    Some(ContrafactualResult {
        n_neighbors: n,
        success_rate: success as f64 / n as f64,
        mean_distance: mean_dist,
        nearest_distance: neighbors[0].distance,
        matched_features: shared,
        low_evidence: n < 5,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::domain_type::DomainType;
    use chrono::Utc;

    fn rec(features: &[(&str, f64)], success: bool) -> PredictionExecutionRecord {
        PredictionExecutionRecord {
            prediction_id: uuid::Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 1.0,
            actual_impact: if success { 1.0 } else { 5.0 },
            predicted_cost: 0.0,
            actual_cost: 0.0,
            predicted_time_hours: 0.0,
            actual_time_hours: 0.0,
            confidence_pct: 50.0,
            was_successful: success,
            executed_at: Utc::now(),
            method_id: None,
            features: features
                .iter()
                .map(|(k, v)| (k.to_string(), *v))
                .collect(),
            ensemble_members: vec![],
            outcomes: Default::default(),
        }
    }

    #[test]
    fn finds_similar_successful_neighbors() {
        // 4 records "parecidos" al query (complexity≈8) que salieron bien,
        // 4 lejanos (complexity≈1) que salieron mal.
        let mut records = Vec::new();
        for i in 0..4 {
            records.push(rec(&[("complexity", 7.5 + i as f64 * 0.1), ("hour", 10.0)], true));
        }
        for i in 0..4 {
            records.push(rec(&[("complexity", 1.0 + i as f64 * 0.1), ("hour", 22.0)], false));
        }
        let refs: Vec<&PredictionExecutionRecord> = records.iter().collect();
        let mut q = HashMap::new();
        q.insert("complexity".to_string(), 8.0);
        q.insert("hour".to_string(), 10.0);

        let res = knn_contrafactual(&refs, &q, "impact", 3, 2).unwrap();
        assert_eq!(res.n_neighbors, 3);
        assert_eq!(res.success_rate, 1.0);
        assert!(res.nearest_distance < res.mean_distance);
        assert!(res.matched_features.contains(&"complexity".to_string()));
    }

    #[test]
    fn returns_none_without_shared_features() {
        let records = vec![rec(&[("other", 1.0)], true)];
        let refs: Vec<&PredictionExecutionRecord> = records.iter().collect();
        let mut q = HashMap::new();
        q.insert("complexity".to_string(), 5.0);
        assert!(knn_contrafactual(&refs, &q, "impact", 3, 2).is_none());
    }

    #[test]
    fn returns_none_below_min_neighbors() {
        let records = vec![rec(&[("complexity", 5.0)], true)];
        let refs: Vec<&PredictionExecutionRecord> = records.iter().collect();
        let mut q = HashMap::new();
        q.insert("complexity".to_string(), 5.0);
        assert!(knn_contrafactual(&refs, &q, "impact", 5, 3).is_none());
    }
}
