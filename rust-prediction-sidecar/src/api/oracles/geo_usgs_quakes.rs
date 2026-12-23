//! Oracle: `geo_usgs_quakes` — sismos M≥4.5 (USGS FDSN, sin key).
//!
//! Endpoint: `earthquake.usgs.gov/fdsnws/event/1/query?format=geojson
//!   &starttime={ISO}&endtime={ISO}&minmagnitude=4.5&limit=20000`
//! → FeatureCollection; `features.len()` = cantidad de eventos.
//!
//! Diseño de ventana (elegido: ventana futura explícita):
//!   - predict en T: ventana W = [T, T+24h] guardada en meta.start_iso /
//!     meta.end_iso. reference_value = conteo M≥4.5 de las 24h TRAILING
//!     ([T-24h, T]) — nivel actual como contexto.
//!   - predicted_impact = cantidad de sismos M≥4.5 esperada en W.
//!   - resolve_at = fin de W + 6h de buffer (los eventos tardíos de USGS
//!     tardan en incorporarse al catálogo).
//!   - resolve: query exacto de W → actual = conteo (f64).
//! DomainType::Geography. Ventana diaria → min interval default 86400s.
//!
//! Config: `BYEBUT_ORACLE_QUAKES_ENABLED`, `BYEBUT_ORACLE_QUAKES_DELAY_SECS`
//! (fallback si no hay resolve_at; default 108000), `BYEBUT_ORACLE_QUAKES_MIN_INTERVAL_SECS`,
//! `BYEBUT_ORACLE_QUAKES_MINMAG` (default 4.5), `BYEBUT_ORACLE_QUAKES_WINDOW_HOURS` (24).

use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};

use crate::api::oracles::{
    env_f64_or, env_i64, env_opt_u64, http_get_json, meta_get, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const FDSN_URL: &str = "https://earthquake.usgs.gov/fdsnws/event/1/query";

pub struct GeoUsgsQuakes;

fn minmag() -> f64 {
    env_f64_or("BYEBUT_ORACLE_QUAKES_MINMAG", 4.5)
}
fn window_hours() -> i64 {
    env_i64("BYEBUT_ORACLE_QUAKES_WINDOW_HOURS", 24)
}

/// URL FDSN para una ventana. `limit=20000` para no truncar el conteo.
pub fn fdsn_url(start: DateTime<Utc>, end: DateTime<Utc>, min_magnitude: f64) -> String {
    format!(
        "{}?format=geojson&starttime={}&endtime={}&minmagnitude={}&limit=20000&orderby=time",
        FDSN_URL,
        start.format("%Y-%m-%dT%H:%M:%S"),
        end.format("%Y-%m-%dT%H:%M:%S"),
        min_magnitude
    )
}

/// Cuenta eventos M≥minmag en la ventana. Fail-soft vía Err.
pub async fn count_quakes(
    start: DateTime<Utc>,
    end: DateTime<Utc>,
    min_magnitude: f64,
) -> Result<f64, String> {
    let body = http_get_json(&fdsn_url(start, end, min_magnitude)).await?;
    Ok(count_features(&body)? as f64)
}

/// Parsea FeatureCollection → cantidad de features (eventos).
pub fn count_features(body: &serde_json::Value) -> Result<usize, String> {
    body.get("features")
        .and_then(|f| f.as_array())
        .map(|a| a.len())
        .ok_or_else(|| "usgs: missing features array".to_string())
}

fn parse_iso(s: &str) -> Result<DateTime<Utc>, String> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .or_else(|_| {
            chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S").map(|n| n.and_utc())
        })
        .map_err(|e| format!("usgs: bad iso '{}': {}", s, e))
}

#[async_trait::async_trait]
impl Oracle for GeoUsgsQuakes {
    fn id(&self) -> &'static str {
        "geo_usgs_quakes"
    }
    fn domain(&self) -> DomainType {
        DomainType::Geography
    }
    fn env_key(&self) -> &'static str {
        "QUAKES"
    }
    fn delay_secs(&self) -> i64 {
        // Ventana 24h + buffer 6h = 30h hasta resolve_at explícito.
        env_i64(
            "BYEBUT_ORACLE_QUAKES_DELAY_SECS",
            (window_hours() + 6) * 3600,
        )
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_QUAKES_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let now = Utc::now();
        let win_h = window_hours();
        let window_start = now;
        let window_end = now + Duration::hours(win_h);
        let mag = minmag();

        // Conteo trailing 24h como nivel de referencia (contexto, no label).
        let trailing = count_quakes(now - Duration::hours(24), now, mag)
            .await
            .unwrap_or(-1.0); // -1 = no disponible, no bloquea la predicción

        let mut features = HashMap::new();
        features.insert("min_magnitude".to_string(), mag);
        features.insert("window_hours".to_string(), win_h as f64);
        features.insert("trailing_24h_count".to_string(), trailing.max(0.0));

        let mut meta = HashMap::new();
        meta.insert("start_iso".to_string(), window_start.to_rfc3339());
        meta.insert("end_iso".to_string(), window_end.to_rfc3339());
        meta.insert("min_magnitude".to_string(), mag.to_string());

        vec![PredictionSpec {
            key: "global_m4p5_24h".to_string(),
            reference_value: trailing.max(0.0),
            features,
            meta,
            // Fin de ventana + 6h para que USGS termine de catalogar.
            resolve_at: Some(window_end + Duration::hours(6)),
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let start_s = meta_get(pending, "start_iso").ok_or("quakes: missing start_iso")?;
        let end_s = meta_get(pending, "end_iso").ok_or("quakes: missing end_iso")?;
        let start = parse_iso(start_s)?;
        let end = parse_iso(end_s)?;
        let mag = meta_get(pending, "min_magnitude")
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(4.5);
        count_quakes(start, end, mag).await
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Conteo de sismos: baseline persistencia = conteo trailing 24h.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_features() {
        let body = serde_json::json!({
            "type":"FeatureCollection",
            "features":[{"type":"Feature"},{"type":"Feature"},{"type":"Feature"}]
        });
        assert_eq!(count_features(&body).unwrap(), 3);
    }

    #[test]
    fn rejects_missing_features() {
        assert!(count_features(&serde_json::json!({})).is_err());
    }

    #[test]
    fn builds_fdsn_url() {
        let u = fdsn_url(
            DateTime::parse_from_rfc3339("2026-11-19T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            DateTime::parse_from_rfc3339("2026-11-20T00:00:00Z")
                .unwrap()
                .with_timezone(&Utc),
            4.5,
        );
        assert!(u.contains("format=geojson"));
        assert!(u.contains("minmagnitude=4.5"));
        assert!(u.contains("limit=20000"));
    }

    #[test]
    fn parses_iso_both_formats() {
        assert!(parse_iso("2026-11-19T00:00:00Z").is_ok());
        assert!(parse_iso("2026-11-19T00:00:00").is_ok());
    }
}
