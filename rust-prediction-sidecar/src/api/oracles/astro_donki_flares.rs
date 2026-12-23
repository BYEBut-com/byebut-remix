//! Oracle: `astro_donki_flares` — flares solares M/X por día (NASA DONKI).
//!
//! DEVIATION (2026-11-19): DONKI migró el 2026-09-30 — el viejo
//! `api.nasa.gov/DONKI/FLR` devuelve 404. Nuevo endpoint oficial:
//! `https://ccmc.gsfc.nasa.gov/DONKI-API/get/FLR?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`
//! → array de flare objects con `classType` ("C2.3","M2.0","X1.5"...).
//! NO requiere api_key (verificado en vivo).
//!
//! Scalar: **cantidad de flares clase M o X en el día target UTC**
//! (classType[0] ∈ {'M','X'}; C y menores no cuentan).
//!   - predict en T: target_date = mañana UTC (día completo futuro).
//!     reference_value = flares M/X contados HOY hasta ahora (contexto).
//!   - predicted_impact = cantidad esperada de M/X en target_date.
//!   - resolve_at = target_date + 1 día + 6h buffer (DONKI cataloga con
//!     delay; el día target debe haber cerrado).
//!   - resolve: query DONKI start=end=target_date → count.
//! DomainType::Astronomy. Sin rate-limit de DEMO_KEY (endpoint CCMC).
//!
//! Config: `BYEBUT_ORACLE_DONKI_ENABLED`, `BYEBUT_ORACLE_DONKI_DELAY_SECS`
//! (fallback; default ~30h), `BYEBUT_ORACLE_DONKI_MIN_INTERVAL_SECS`
//! (default 43200), `BYEBUT_ORACLE_DONKI_CLASSES` (default "MX").

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, meta_get, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DONKI_BASE: &str = "https://ccmc.gsfc.nasa.gov/DONKI-API/get";

pub struct AstroDonkiFlares;

/// Cuenta flares cuya classType empieza con alguna de las clases dadas
/// (default "MX" → M y X). Parsea array DONKI → f64 count.
pub fn count_class_flares(body: &serde_json::Value, classes: &str) -> Result<f64, String> {
    let arr = body.as_array().ok_or("donki: expected array")?;
    let wanted: Vec<char> = classes
        .chars()
        .filter(|c| c.is_ascii_alphabetic())
        .collect();
    let mut count = 0f64;
    for flare in arr {
        let Some(ct) = flare.get("classType").and_then(|c| c.as_str()) else {
            continue;
        };
        let first = ct.chars().next().unwrap_or(' ');
        if wanted.contains(&first) {
            count += 1.0;
        }
    }
    Ok(count)
}

fn flr_url(date: &str) -> String {
    format!("{}/FLR?startDate={}&endDate={}", DONKI_BASE, date, date)
}

async fn count_flares_for(date: &str) -> Result<f64, String> {
    let body = http_get_json(&flr_url(date)).await?;
    count_class_flares(&body, &env_string("BYEBUT_ORACLE_DONKI_CLASSES", "MX"))
}

fn today_utc() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

fn shift_days(date: &str, days: i64) -> String {
    NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map(|d| (d + Duration::days(days)).format("%Y-%m-%d").to_string())
        .unwrap_or_else(|_| date.to_string())
}

#[async_trait::async_trait]
impl Oracle for AstroDonkiFlares {
    fn id(&self) -> &'static str {
        "astro_donki_flares"
    }
    fn domain(&self) -> DomainType {
        DomainType::Astronomy
    }
    fn env_key(&self) -> &'static str {
        "DONKI"
    }
    fn delay_secs(&self) -> i64 {
        // target = mañana; resolve = pasado mañana + 6h ≈ 30h+ desde ahora.
        env_i64("BYEBUT_ORACLE_DONKI_DELAY_SECS", 129600)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_DONKI_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let target = shift_days(&today_utc(), 1);
        // Contexto: M/X flares de HOY hasta ahora.
        let today_count = count_flares_for(&today_utc()).await.unwrap_or(-1.0);
        let mut features = HashMap::new();
        features.insert("today_mx_so_far".to_string(), today_count.max(0.0));
        features.insert("target_is_tomorrow".to_string(), 1.0);
        let mut meta = HashMap::new();
        meta.insert("target_date".to_string(), target.clone());
        // resolve_at: target_date 23:59 UTC + 6h buffer.
        let resolve_at = NaiveDate::parse_from_str(&target, "%Y-%m-%d")
            .ok()
            .and_then(|d| d.and_hms_opt(23, 59, 59))
            .map(|n| n.and_utc() + Duration::hours(6));
        vec![PredictionSpec {
            key: format!("mx_flares_{}", target),
            reference_value: today_count.max(0.0),
            features,
            meta,
            resolve_at,
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let target = meta_get(pending, "target_date")
            .ok_or("donki: missing meta.target_date")?
            .to_string();
        count_flares_for(&target).await
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Flares M/X del día: baseline persistencia = conteo de hoy.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_m_and_x_only() {
        let body = serde_json::json!([
            {"flrID":"1","classType":"C2.3"},
            {"flrID":"2","classType":"M2.0"},
            {"flrID":"3","classType":"X1.5"},
            {"flrID":"4","classType":"M5.1"},
            {"flrID":"5"} // sin classType → ignorado
        ]);
        assert_eq!(count_class_flares(&body, "MX").unwrap(), 3.0);
        assert_eq!(count_class_flares(&body, "X").unwrap(), 1.0);
    }

    #[test]
    fn rejects_non_array() {
        assert!(count_class_flares(&serde_json::json!({}), "MX").is_err());
    }

    #[test]
    fn date_shift() {
        assert_eq!(shift_days("2026-11-19", 1), "2026-11-20");
        assert_eq!(shift_days("2026-11-30", 1), "2026-12-01");
    }
}
