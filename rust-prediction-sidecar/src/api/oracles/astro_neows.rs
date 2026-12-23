//! Oracle: `astro_neows` — acercamiento de NEO más cercano (NASA NeoWs).
//!
//! Endpoint: `api.nasa.gov/neo/rest/v1/feed?start_date={hoy}
//!   &end_date={hoy+7d}&api_key={BYEBUT_NASA_API_KEY|DEMO_KEY}`
//! → `near_earth_objects: {"YYYY-MM-DD": [neo, ...]}`.
//!
//! Scalar: **distancia de miss en distancias lunares** (miss_km / 384400;
//! la API ya expone `miss_distance.lunar` y se usa directo).
//!   - predict: se elige el NEO con MENOR miss lunar en la ventana de 7d.
//!     reference_value = miss lunar estimado hoy (contexto); el ensemble
//!     predice el miss lunar que la API reportará al resolver.
//!   - meta: neo_id, neo_name, approach_date ("YYYY-MM-DD").
//!   - resolve_at = approach_date + 1 día (el approached ya ocurrió; se
//!     re-fetch el feed alrededor de esa fecha y se lee el miss_distance
//!     actualizado del MISMO neo_id — ephemeris refinada = ground truth
//!     honesto del propio oráculo).
//!   - resolve: feed start=approach-1d, end=approach+1d → neo por id →
//!     lunar distance del primer close_approach_data → actual (f64).
//! DomainType::Astronomy. DEMO_KEY fail-soft con cooldown 1h en 429.
//!
//! Config: `BYEBUT_ORACLE_NEOWS_ENABLED`, `BYEBUT_ORACLE_NEOWS_DELAY_SECS`
//! (fallback; default 86400), `BYEBUT_ORACLE_NEOWS_MIN_INTERVAL_SECS`
//! (default 21600), `BYEBUT_NASA_API_KEY` (default DEMO_KEY).

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_i64, env_opt_u64, meta_get, nasa_get, warn_skip, Oracle, PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const FEED_PATH: &str = "/neo/rest/v1/feed";

pub struct AstroNeows;

/// Un NEO candidato: id, nombre, miss lunar, fecha de acercamiento.
#[derive(Debug, Clone)]
pub struct NeoCandidate {
    pub id: String,
    pub name: String,
    pub miss_lunar: f64,
    pub approach_date: String,
}

/// Extrae el PRIMER close_approach_data de un objeto NEO → candidato.
/// Miss distance en unidades lunares (`miss_distance.lunar`).
pub fn neo_candidate(neo: &serde_json::Value) -> Option<NeoCandidate> {
    let id = neo.get("id")?.as_str()?.to_string();
    let name = neo
        .get("name")
        .and_then(|n| n.as_str())
        .unwrap_or("?")
        .to_string();
    let ca = neo.get("close_approach_data")?.as_array()?.first()?;
    let miss_lunar = ca
        .get("miss_distance")?
        .get("lunar")?
        .as_str()?
        .parse::<f64>()
        .ok()?;
    let approach_date = ca.get("close_approach_date")?.as_str()?.to_string();
    Some(NeoCandidate {
        id,
        name,
        miss_lunar,
        approach_date,
    })
}

/// Recorre `near_earth_objects` (mapa fecha→[neos]) y devuelve el candidato
/// con MENOR miss lunar en toda la ventana.
pub fn pick_closest_neo(body: &serde_json::Value) -> Option<NeoCandidate> {
    let neos = body.get("near_earth_objects")?.as_object()?;
    let mut best: Option<NeoCandidate> = None;
    for (_date, list) in neos {
        let Some(arr) = list.as_array() else { continue };
        for neo in arr {
            if let Some(c) = neo_candidate(neo) {
                if best
                    .as_ref()
                    .map(|b| c.miss_lunar < b.miss_lunar)
                    .unwrap_or(true)
                {
                    best = Some(c);
                }
            }
        }
    }
    best
}

/// Miss lunar de un neo_id dentro de una respuesta feed (para resolve).
pub fn miss_lunar_of(body: &serde_json::Value, neo_id: &str) -> Option<f64> {
    let neos = body.get("near_earth_objects")?.as_object()?;
    for (_date, list) in neos {
        let Some(arr) = list.as_array() else { continue };
        for neo in arr {
            if neo.get("id").and_then(|i| i.as_str()) == Some(neo_id) {
                return neo_candidate(neo).map(|c| c.miss_lunar);
            }
        }
    }
    None
}

fn today() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

fn plus_days(date: &str, days: i64) -> String {
    NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map(|d| (d + Duration::days(days)).format("%Y-%m-%d").to_string())
        .unwrap_or_else(|_| date.to_string())
}

#[async_trait::async_trait]
impl Oracle for AstroNeows {
    fn id(&self) -> &'static str {
        "astro_neows"
    }
    fn domain(&self) -> DomainType {
        DomainType::Astronomy
    }
    fn env_key(&self) -> &'static str {
        "NEOWS"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_NEOWS_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_NEOWS_MIN_INTERVAL_SECS").unwrap_or(21600))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let start = today();
        let end = plus_days(&start, 7);
        let path = format!(
            "{}?start_date={}&end_date={}&detailed=false",
            FEED_PATH, start, end
        );
        let body = match nasa_get(&path).await {
            Ok(b) => b,
            Err(e) => {
                warn_skip(self.id(), "neows feed fetch", &e);
                return Vec::new();
            }
        };
        let Some(neo) = pick_closest_neo(&body) else {
            warn_skip(self.id(), "neows", "no NEO candidates in feed");
            return Vec::new();
        };
        // resolve_at: día del acercamiento + 1 (fecha completa + margen).
        let resolve_at = NaiveDate::parse_from_str(&neo.approach_date, "%Y-%m-%d")
            .ok()
            .map(|d| d.and_hms_opt(12, 0, 0).unwrap().and_utc() + Duration::days(1));
        let mut features = HashMap::new();
        features.insert("miss_lunar_now".to_string(), neo.miss_lunar);
        let mut meta = HashMap::new();
        meta.insert("neo_id".to_string(), neo.id.clone());
        meta.insert("neo_name".to_string(), neo.name.clone());
        meta.insert("approach_date".to_string(), neo.approach_date.clone());
        vec![PredictionSpec {
            key: neo.id,
            reference_value: neo.miss_lunar,
            features,
            meta,
            resolve_at,
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let neo_id = meta_get(pending, "neo_id")
            .ok_or("neows: missing meta.neo_id")?
            .to_string();
        let approach = meta_get(pending, "approach_date")
            .ok_or("neows: missing meta.approach_date")?
            .to_string();
        // Re-fetch ventana alrededor del acercamiento (±1 día).
        let start = plus_days(&approach, -1);
        let end = plus_days(&approach, 1);
        let path = format!(
            "{}?start_date={}&end_date={}&detailed=false",
            FEED_PATH, start, end
        );
        let body = nasa_get(&path).await?;
        miss_lunar_of(&body, &neo_id)
            .ok_or_else(|| format!("neows: neo {} not found near {}", neo_id, approach))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Distancia lunar estimada: baseline persistencia = estimación hoy.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn neo_fixture(id: &str, lunar: &str, date: &str) -> serde_json::Value {
        serde_json::json!({
            "id": id,
            "name": format!("({})", id),
            "close_approach_data": [{
                "close_approach_date": date,
                "miss_distance": {"lunar": lunar, "kilometers": "1000"},
                "orbiting_body": "Earth"
            }]
        })
    }

    #[test]
    fn picks_closest_miss() {
        let body = serde_json::json!({
            "near_earth_objects": {
                "2026-11-20": [neo_fixture("111", "5.0", "2026-11-20")],
                "2026-11-21": [neo_fixture("222", "0.8", "2026-11-21"),
                               neo_fixture("333", "12.0", "2026-11-21")]
            }
        });
        let c = pick_closest_neo(&body).unwrap();
        assert_eq!(c.id, "222");
        assert_eq!(c.miss_lunar, 0.8);
        assert_eq!(c.approach_date, "2026-11-21");
    }

    #[test]
    fn miss_lunar_of_finds_by_id() {
        let body = serde_json::json!({
            "near_earth_objects": {
                "2026-11-21": [neo_fixture("222", "1.5", "2026-11-21")]
            }
        });
        assert_eq!(miss_lunar_of(&body, "222"), Some(1.5));
        assert_eq!(miss_lunar_of(&body, "999"), None);
    }

    #[test]
    fn date_math() {
        assert_eq!(plus_days("2026-11-19", 7), "2026-11-26");
        assert_eq!(plus_days("2026-11-19", -1), "2026-11-18");
    }
}
