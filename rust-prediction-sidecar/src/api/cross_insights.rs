//! Cross-insights del oráculo (fase C del ORACLE_INTELLIGENCE_SPEC):
//! correlaciones entre dominios (C1) y contrafactuales k-NN (C2).
//!
//! Ambos son batch/lookup sobre `learning_engine_shared()` — la misma
//! fuente de `PredictionExecutionRecord`s que alimenta métricas y el
//! ensemble. Nada de estado nuevo: si no hay historia, la respuesta lo
//! declara (`insufficient_evidence`) en vez de inventar.

use actix_web::{web, HttpResponse};
use serde::Deserialize;
use serde_json::json;

use crate::api::domain_predictors::learning_engine_shared;
use crate::prediction_modules::contrafactual::knn_contrafactual;
use crate::prediction_modules::correlation_miner::mine_correlations;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::{
    is_valid_extra_dim, is_core_dim, PredictionExecutionRecord,
};

const DEFAULT_DIM: &str = "impact";
const DEFAULT_MAX_LAG_DAYS: i64 = 14;
const DEFAULT_MIN_PAIRS: usize = 10;
const DEFAULT_TOP: usize = 10;
const DEFAULT_K: usize = 5;
const MIN_NEIGHBORS: usize = 3;

fn valid_dim(dim: &str) -> bool {
    is_core_dim(dim) || is_valid_extra_dim(dim)
}

#[derive(Debug, Deserialize)]
pub struct CorrelationsQuery {
    /// Dimensión de outcome a correlacionar ("impact" default).
    pub dim: Option<String>,
    /// Ventana de rezago en días (default 14).
    pub max_lag: Option<i64>,
    /// Mínimo de días solapados por par (default 10 — debajo es ruido).
    pub min_pairs: Option<usize>,
    /// Máximo de resultados (default 10).
    pub top: Option<usize>,
}

/// GET /api/v1/predictions/correlations — top correlaciones cruzadas
/// entre dominios para una dimensión de outcome.
pub async fn get_cross_correlations(
    query: web::Query<CorrelationsQuery>,
) -> HttpResponse {
    let dim = query.dim.clone().unwrap_or_else(|| DEFAULT_DIM.to_string());
    if !valid_dim(&dim) {
        return HttpResponse::BadRequest().json(json!({
            "error": format!("dim inválida: {}", dim),
            "hint": "usar impact|cost|time_hours o una dim extra registrada"
        }));
    }
    let max_lag = query.max_lag.unwrap_or(DEFAULT_MAX_LAG_DAYS).clamp(0, 90);
    let min_pairs = query.min_pairs.unwrap_or(DEFAULT_MIN_PAIRS).max(3);
    let top = query.top.unwrap_or(DEFAULT_TOP).clamp(1, 100);

    let records = learning_engine_shared().get_execution_history();
    let correlations = mine_correlations(&records, &dim, max_lag, min_pairs);
    let total_pairs = correlations.len();
    let top_results: Vec<_> = correlations.into_iter().take(top).collect();

    HttpResponse::Ok().json(json!({
        "dim": dim,
        "max_lag_days": max_lag,
        "min_pairs": min_pairs,
        "execution_records": records.len(),
        "pairs_tested": total_pairs,
        "correlations": top_results,
        "note": "Pearson sobre medias diarias del outcome real; lag>0 = domain_b reacciona después de domain_a. p_value_approx es normal-approx — tratar como filtro, no prueba formal. Sin datos suficientes → lista vacía (honesto)."
    }))
}

#[derive(Debug, Deserialize)]
pub struct ContrafactualBody {
    /// Dominio DomainType ("Technology", "Finance", ...).
    pub domain: String,
    /// Dimensión de outcome a evaluar ("impact" default).
    pub dim: Option<String>,
    /// Features de la consulta (mismas keys que producers:
    /// complexity, hour, sample_count...).
    pub features: std::collections::HashMap<String, f64>,
    /// Tamaño del vecindario (default 5).
    pub k: Option<usize>,
}

/// POST /api/v1/predictions/contrafactual — k-NN sobre outcomes
/// históricos del dominio: cómo les fue a los casos más similares.
pub async fn post_contrafactual(body: web::Json<ContrafactualBody>) -> HttpResponse {
    let domain = match serde_json::from_value::<DomainType>(json!(body.domain)) {
        Ok(d) => d,
        Err(_) => {
            return HttpResponse::BadRequest().json(json!({
                "error": format!("dominio inválido: {}", body.domain),
                "hint": "usar un DomainType válido (Technology, Finance, Energy...)"
            }));
        }
    };
    let dim = body.dim.clone().unwrap_or_else(|| DEFAULT_DIM.to_string());
    if !valid_dim(&dim) {
        return HttpResponse::BadRequest().json(json!({
            "error": format!("dim inválida: {}", dim)
        }));
    }
    if body.features.is_empty() {
        return HttpResponse::BadRequest().json(json!({
            "error": "features vacío — se necesita al menos una feature para matchear"
        }));
    }
    let k = body.k.unwrap_or(DEFAULT_K).clamp(1, 50);

    let records = learning_engine_shared().get_execution_history();
    let domain_records: Vec<&PredictionExecutionRecord> = records
        .iter()
        .filter(|r| r.domain == domain)
        .collect();

    match knn_contrafactual(&domain_records, &body.features, &dim, k, MIN_NEIGHBORS) {
        Some(res) => HttpResponse::Ok().json(json!({
            "domain": body.domain,
            "dim": dim,
            "domain_records": domain_records.len(),
            "contrafactual": res,
        })),
        None => HttpResponse::Ok().json(json!({
            "domain": body.domain,
            "dim": dim,
            "domain_records": domain_records.len(),
            "status": "insufficient_evidence",
            "note": "pocos vecinos con features compartidas y outcome real — no hay base para analogía honesta"
        })),
    }
}
