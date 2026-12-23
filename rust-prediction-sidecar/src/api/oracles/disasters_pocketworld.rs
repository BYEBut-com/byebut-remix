//! Oracle: `disasters_pocketworld` — agregador PocketWorld (sin key, CORS).
//!
//! Endpoints (verificados 2026-11-19):
//!   - `/api/volcanoes` → `{"volcanoes":[{...}], ...}`
//!   - `/api/storms`    → `{"storms":[{...}], "count":N, ...}`
//!   - `/api/wildfires` → `{"fires":[{...}], ...}`
//!
//! Scalar: **cantidad de eventos activos en la categoría** (f64).
//!   - predict: actual count del snapshot actual → reference_value.
//!   - predicted_impact = cantidad esperada dentro de ~24h.
//!   - resolve tras delay (default 86400s): re-fetch mismo endpoint →
//!     actual = count en ese momento.
//!   - Una spec por categoría por generación (3 specs/generación).
//! DomainType::Environment.
//!
//! Config: `BYEBUT_ORACLE_DISASTERS_ENABLED`,
//! `BYEBUT_ORACLE_DISASTERS_DELAY_SECS`, `BYEBUT_ORACLE_DISASTERS_MIN_INTERVAL_SECS`
//! (default 43200), `BYEBUT_POCKETWORLD_BASE` (default https://pocketworld.org).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://pocketworld.org";

pub struct DisastersPocketworld;

/// Categorías soportadas: (key, path, campo del array en la respuesta).
const CATEGORIES: &[(&str, &str, &str)] = &[
    ("volcanoes", "/api/volcanoes", "volcanoes"),
    ("storms", "/api/storms", "storms"),
    ("wildfires", "/api/wildfires", "fires"),
];

fn base() -> String {
    env_string("BYEBUT_POCKETWORLD_BASE", DEFAULT_BASE)
}

/// Cuenta eventos de una categoría desde el JSON de PocketWorld.
/// Tolera `count` explícito (storms) y arrays (`volcanoes`, `fires`).
pub fn count_category(body: &serde_json::Value, array_field: &str) -> Result<f64, String> {
    // Forma 1: array del campo categoría (volcanoes / storms / fires).
    if let Some(arr) = body.get(array_field).and_then(|a| a.as_array()) {
        return Ok(arr.len() as f64);
    }
    // Forma 2: count raíz sin array útil.
    if let Some(n) = body.get("count").and_then(|c| c.as_u64()) {
        return Ok(n as f64);
    }
    Err(format!(
        "pocketworld: missing '{}' array/count",
        array_field
    ))
}

async fn fetch_count(category_key: &str) -> Result<f64, String> {
    let cat = CATEGORIES
        .iter()
        .find(|(k, _, _)| *k == category_key)
        .ok_or_else(|| format!("pocketworld: unknown category {}", category_key))?;
    let url = format!("{}{}", base(), cat.1);
    let body = http_get_json(&url).await?;
    count_category(&body, cat.2)
}

#[async_trait::async_trait]
impl Oracle for DisastersPocketworld {
    fn id(&self) -> &'static str {
        "disasters_pocketworld"
    }
    fn domain(&self) -> DomainType {
        DomainType::Environment
    }
    fn env_key(&self) -> &'static str {
        "DISASTERS"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_DISASTERS_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_DISASTERS_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let mut specs = Vec::new();
        for (key, path, field) in CATEGORIES {
            let url = format!("{}{}", base(), path);
            let body = match http_get_json(&url).await {
                Ok(b) => b,
                Err(e) => {
                    warn_skip(self.id(), &format!("pocketworld {} fetch", key), &e);
                    continue; // fail-soft por categoría
                }
            };
            let count = match count_category(&body, field) {
                Ok(c) => c,
                Err(e) => {
                    warn_skip(self.id(), &format!("pocketworld {} parse", key), &e);
                    continue;
                }
            };
            let mut features = HashMap::new();
            features.insert("active_count_now".to_string(), count);
            let mut meta = HashMap::new();
            meta.insert("category".to_string(), key.to_string());
            meta.insert("endpoint".to_string(), path.to_string());
            specs.push(PredictionSpec {
                key: key.to_string(),
                reference_value: count,
                features,
                meta,
                resolve_at: None,
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let category = pending
            .meta
            .get("category")
            .cloned()
            .ok_or("pocketworld: missing meta.category")?;
        fetch_count(&category).await
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Desastres activos: baseline persistencia = conteo al predecir.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_volcanoes_array() {
        let body = serde_json::json!({
            "volcanoes":[{"id":"1"},{"id":"2"},{"id":"3"}]
        });
        assert_eq!(count_category(&body, "volcanoes").unwrap(), 3.0);
    }

    #[test]
    fn counts_storms_array_preferred() {
        let body = serde_json::json!({
            "storms":[{"id":"a"},{"id":"b"}],
            "count": 2
        });
        assert_eq!(count_category(&body, "storms").unwrap(), 2.0);
    }

    #[test]
    fn falls_back_to_count_field() {
        let body = serde_json::json!({"count": 7});
        assert_eq!(count_category(&body, "storms").unwrap(), 7.0);
    }

    #[test]
    fn counts_wildfires_fires_key() {
        let body = serde_json::json!({"fires":[{"id":"f1"}]});
        assert_eq!(count_category(&body, "fires").unwrap(), 1.0);
    }
}
