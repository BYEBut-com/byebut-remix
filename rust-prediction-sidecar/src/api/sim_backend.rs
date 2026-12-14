//! SimInfraBackend — backend del ensemble que entiende features de
//! simulación UniverseSim (`sim_*`, inyectadas por
//! `api::simulations::universe_features`).
//!
//! Por qué existe: sin él, `consult_ensemble` devolvía FusedPredictions
//! idénticos entre ramas — los backends genéricos (domain_stats, ml_v1,
//! math_*) no leen features `sim_*` y votan lo mismo en todas las
//! realidades. Este backend convierte las métricas medidas del mundo
//! simulado en votos del ensemble:
//!
//! - **Triple**: solo `impact` = degradación esperada del servicio
//!   (0-100%, `100*(1-success_rate)`). `cost`/`time_hours` quedan en 0.0
//!   → se abstienen del voto (convención `voted_predictions`: solo vota
//!   >0) — la simulación no estima costo/tiempo de dominio, inventarlo
//!   sería deshonesto.
//! - **Outcomes (dims extra)**: la señal discriminante real —
//!   `sim_task_success_rate`, `sim_task_failure_rate`, `sim_tasks_limbo`,
//!   `sim_node_availability`, `sim_drop_rate`, `sim_violations`,
//!   `sim_recovery_ticks_max`. Nadie más las emite → la fusión por dim
//!   las toma de este método puro, sin dilución.
//!
//! `predict` devuelve `None` si el contexto no trae `sim_delivered_events`
//! → costo cero en predicciones normales (un HashMap lookup).
//!
//! Confianza 0.75: la simulación es determinista (medición exacta del
//! MODELO), pero la fidelidad modelo↔realidad no está calibrada — no es
//! 0.95+ porque el resultado es tan bueno como las leyes configuradas.

use std::collections::BTreeMap;

use crate::prediction_modules::ensemble_forecaster::{PredictionContext, PredictorBackend};
use crate::prediction_modules::learning_engine::{is_valid_extra_dim, EnsembleMember};

pub struct SimInfraBackend;

impl PredictorBackend for SimInfraBackend {
    fn method_id(&self) -> &'static str {
        "sim_infra_v1"
    }

    fn predict(&self, ctx: &PredictionContext) -> Option<EnsembleMember> {
        let f = &ctx.features;
        // Marker: solo contextos de escenario simulado traen esta feature.
        f.get("sim_delivered_events")?;

        let get = |k: &str| f.get(k).copied().unwrap_or(0.0);
        let delivered = get("sim_delivered_events");
        let dropped = get("sim_dropped_events");
        let throttled = get("sim_throttled_events");
        let violations = get("sim_violations");
        let submitted = get("sim_tasks_submitted");
        let completed = get("sim_tasks_completed");
        let failed = get("sim_tasks_failed");
        let limbo = get("sim_tasks_limbo");
        let nodes_up = get("sim_nodes_up");
        let nodes_total = get("sim_nodes_total");
        let crashed = get("sim_sidecars_crashed");

        let total_ev = delivered + dropped + throttled;
        let drop_rate = if total_ev > 0.0 { dropped / total_ev } else { 0.0 };
        let denom = if submitted > 0.0 { submitted } else { 1.0 };
        // success_rate=0 cuando no hubo tasks entregadas al gateway
        // (saturation: los submits murieron en la ley, no en la entidad).
        let success_rate = if submitted > 0.0 {
            completed / denom
        } else {
            0.0
        };
        let degradation_pct = (1.0 - success_rate) * 100.0;

        let mut outcomes: BTreeMap<String, f64> = BTreeMap::new();
        let mut put = |dim: &str, v: f64| {
            if is_valid_extra_dim(dim) && v.is_finite() {
                outcomes.insert(dim.to_string(), v);
            }
        };
        // Tasks solo si el mundo simulado las modela (blob infra parseado).
        if submitted > 0.0 || completed > 0.0 || failed > 0.0 {
            put("sim_task_success_rate", success_rate);
            put("sim_task_failure_rate", (failed + limbo) / denom);
            put("sim_tasks_limbo", limbo);
            put("sim_tasks_submitted", submitted);
        }
        if nodes_total > 0.0 {
            put("sim_node_availability", nodes_up / nodes_total);
            put("sim_sidecars_crashed", crashed);
        }
        put("sim_drop_rate", drop_rate);
        put("sim_violations", violations);
        if let Some(rt) = f.get("sim_recovery_ticks_max") {
            if *rt > 0.0 {
                put("sim_recovery_ticks_max", *rt);
            }
        }

        Some(EnsembleMember {
            method_id: self.method_id().to_string(),
            predicted_impact: degradation_pct,
            predicted_cost: 0.0, // abstención honesta: la sim no estima costo
            predicted_time_hours: 0.0, // abstención honesta: idem tiempo
            confidence: 0.75,
            outcomes,
        })
    }
}

/// Registra el backend en el forecaster — llamar una vez desde la capa
/// API junto a statistical/math backends.
pub fn register_sim_backend(
    forecaster: &crate::prediction_modules::ensemble_forecaster::EnsembleForecaster,
) {
    forecaster.register_backend(std::sync::Arc::new(SimInfraBackend));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn ctx_with(features: HashMap<String, f64>) -> PredictionContext {
        PredictionContext {
            domain: None,
            features,
            timestamp: None,
        }
    }

    #[test]
    fn returns_none_without_sim_marker() {
        let b = SimInfraBackend;
        assert!(b.predict(&ctx_with(HashMap::new())).is_none());
        let mut f = HashMap::new();
        f.insert("unrelated".into(), 1.0);
        assert!(b.predict(&ctx_with(f)).is_none());
    }

    #[test]
    fn healthy_branch_votes_perfect_scores() {
        let b = SimInfraBackend;
        let mut f = HashMap::new();
        f.insert("sim_delivered_events".into(), 58.0);
        f.insert("sim_dropped_events".into(), 0.0);
        f.insert("sim_throttled_events".into(), 0.0);
        f.insert("sim_violations".into(), 0.0);
        f.insert("sim_tasks_submitted".into(), 19.0);
        f.insert("sim_tasks_completed".into(), 19.0);
        f.insert("sim_tasks_failed".into(), 0.0);
        f.insert("sim_tasks_limbo".into(), 0.0);
        f.insert("sim_nodes_up".into(), 5.0);
        f.insert("sim_nodes_total".into(), 5.0);
        let m = b.predict(&ctx_with(f)).unwrap();
        assert_eq!(m.predicted_impact, 0.0); // sin degradación → abstiene
        assert_eq!(m.outcomes["sim_task_success_rate"], 1.0);
        assert_eq!(m.outcomes["sim_node_availability"], 1.0);
        assert_eq!(m.outcomes["sim_violations"], 0.0);
    }

    #[test]
    fn partition_branch_votes_degradation_and_limbo() {
        let b = SimInfraBackend;
        let mut f = HashMap::new();
        f.insert("sim_delivered_events".into(), 42.0);
        f.insert("sim_dropped_events".into(), 8.0);
        f.insert("sim_throttled_events".into(), 0.0);
        f.insert("sim_violations".into(), 2.0);
        f.insert("sim_tasks_submitted".into(), 19.0);
        f.insert("sim_tasks_completed".into(), 10.0);
        f.insert("sim_tasks_failed".into(), 0.0);
        f.insert("sim_tasks_limbo".into(), 9.0);
        f.insert("sim_nodes_up".into(), 5.0);
        f.insert("sim_nodes_total".into(), 5.0);
        let m = b.predict(&ctx_with(f)).unwrap();
        assert!(m.predicted_impact > 40.0 && m.predicted_impact < 60.0);
        assert!(m.outcomes["sim_task_success_rate"] < 0.6);
        assert!(m.outcomes["sim_tasks_limbo"] > 0.0);
        assert!(m.outcomes["sim_violations"] == 2.0);
    }

    #[test]
    fn saturation_with_zero_submitted_votes_zero_success() {
        let b = SimInfraBackend;
        let mut f = HashMap::new();
        f.insert("sim_delivered_events".into(), 1.0);
        f.insert("sim_dropped_events".into(), 19.0);
        f.insert("sim_throttled_events".into(), 0.0);
        f.insert("sim_violations".into(), 0.0);
        f.insert("sim_tasks_submitted".into(), 0.0);
        f.insert("sim_tasks_completed".into(), 0.0);
        f.insert("sim_tasks_failed".into(), 0.0);
        f.insert("sim_tasks_limbo".into(), 0.0);
        f.insert("sim_nodes_up".into(), 5.0);
        f.insert("sim_nodes_total".into(), 5.0);
        let m = b.predict(&ctx_with(f)).unwrap();
        // Sin tasks entregadas → success 0 → degradación total.
        assert_eq!(m.predicted_impact, 100.0);
        assert_eq!(m.outcomes["sim_drop_rate"], 19.0 / 20.0);
    }
}
