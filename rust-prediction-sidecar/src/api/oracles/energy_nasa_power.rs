//! Oracle: `energy_nasa_power` — radiación solar diaria ALLSKY_SFC_SW_DWN
//! (NASA POWER API v2.10, sin key).
//!
//! Endpoint: `power.larc.nasa.gov/api/temporal/daily/point
//!   ?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude={lon}
//!   &latitude={lat}&start={YYYYMMDD}&end={YYYYMMDD}&format=JSON`
//! → `properties.parameter.ALLSKY_SFC_SW_DWN{"YYYYMMDD": kWh/m²/día}`
//! (fill_value -999 = dato no disponible aún).
//!
//! Diseño ( POWER tiene latencia ~4-6 días — los últimos días vuelven -999):
//!   - predict en T para un sitio: baja los últimos ~14 días, se queda con
//!     los valores válidos (≠ -999). reference_value = media de los últimos
//!     7 días válidos (persistencia como nivel actual).
//!   - target_date = hoy + LEAD_DAYS (default 7) — fecha futura real.
//!   - resolve_at = target_date + RESOLVE_LAG_DAYS (default 7): para
//!     entonces POWER ya publicó el dato.
//!   - resolve: query del día exacto → actual = kWh/m²/día (f64).
//! Es una medición INDEPENDIENTE de `energy_solar_cf` (Open-Meteo) —
//! mismo fenómeno físico, provider distinto: sirve para cross-validation
//! del grid, no solo ground truth aislado.
//!
//! Config: `BYEBUT_ORACLE_POWER_ENABLED`, `BYEBUT_POWER_SITES`
//! ("name:lat:lon;...", default Montevideo + sitios solar_cf),
//! `BYEBUT_POWER_LEAD_DAYS` (7), `BYEBUT_POWER_RESOLVE_LAG_DAYS` (7),
//! `BYEBUT_POWER_MIN_INTERVAL_SECS` (86400).

use std::collections::HashMap;

use chrono::{Datelike, Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, meta_get, warn_skip, Oracle,
    PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const POWER_URL: &str = "https://power.larc.nasa.gov/api/temporal/daily/point";
const FILL_VALUE: f64 = -999.0;

pub struct EnergyNasaPower;

fn lead_days() -> i64 {
    env_i64("BYEBUT_POWER_LEAD_DAYS", 7)
}
fn resolve_lag_days() -> i64 {
    env_i64("BYEBUT_POWER_RESOLVE_LAG_DAYS", 7)
}

/// URL POWER para una ventana de fechas `YYYYMMDD`.
pub fn power_url(lat: &str, lon: &str, start_yyyymmdd: &str, end_yyyymmdd: &str) -> String {
    format!(
        "{}?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude={}&latitude={}&start={}&end={}&format=JSON",
        POWER_URL, lon, lat, start_yyyymmdd, end_yyyymmdd
    )
}

/// Extrae el mapa fecha→valor del parámetro; filtra fill values.
/// Devuelve Vec<(yyyymmdd, kwh_m2_day)> ordenado por fecha.
pub fn parse_power_series(body: &serde_json::Value) -> Result<Vec<(String, f64)>, String> {
    let param = body
        .get("properties")
        .and_then(|p| p.get("parameter"))
        .and_then(|p| p.get("ALLSKY_SFC_SW_DWN"))
        .and_then(|p| p.as_object())
        .ok_or_else(|| "power: missing ALLSKY_SFC_SW_DWN parameter".to_string())?;
    let mut out: Vec<(String, f64)> = param
        .iter()
        .filter_map(|(d, v)| {
            v.as_f64()
                .filter(|x| x.is_finite() && *x != FILL_VALUE)
                .map(|x| (d.clone(), x))
        })
        .collect();
    out.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(out)
}

/// Fetch serie diaria de ~ventana días terminando en `end`.
async fn fetch_series(lat: &str, lon: &str, days_back: i64) -> Result<Vec<(String, f64)>, String> {
    let end = Utc::now().date_naive();
    let start = end - Duration::days(days_back);
    let url = power_url(
        lat,
        lon,
        &start.format("%Y%m%d").to_string(),
        &end.format("%Y%m%d").to_string(),
    );
    let body = http_get_json(&url).await?;
    parse_power_series(&body)
}

/// Valor del día exacto `YYYYMMDD` (None si -999 / ausente).
pub async fn fetch_day(lat: &str, lon: &str, yyyymmdd: &str) -> Result<Option<f64>, String> {
    let url = power_url(lat, lon, yyyymmdd, yyyymmdd);
    let body = http_get_json(&url).await?;
    Ok(parse_power_series(&body)?
        .into_iter()
        .find(|(d, _)| d == yyyymmdd)
        .map(|(_, v)| v))
}

#[async_trait::async_trait]
impl Oracle for EnergyNasaPower {
    fn id(&self) -> &'static str {
        "energy_nasa_power"
    }

    fn domain(&self) -> DomainType {
        DomainType::EnergySystems
    }

    fn env_key(&self) -> &'static str {
        "POWER"
    }

    fn delay_secs(&self) -> i64 {
        // Fallback si no hay resolve_at; el spec siempre trae resolve_at.
        (lead_days() + resolve_lag_days()) * 86400
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_POWER_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let sites_env = env_string(
            "BYEBUT_POWER_SITES",
            "mvd_uy:-34.9:-56.16;madryn_ar:-42.77:-65.04;san_juan_ar:-31.54:-68.52;atacama_cl:-23.0:-68.0",
        );
        let lead = lead_days();
        let lag = resolve_lag_days();
        let now = Utc::now();
        let target = now.date_naive() + Duration::days(lead);
        let target_str = target.format("%Y%m%d").to_string();
        let mut specs = Vec::new();

        for entry in sites_env.split(';') {
            let parts: Vec<&str> = entry.split(':').collect();
            if parts.len() != 3 {
                continue;
            }
            let name = parts[0].trim();
            let lat = parts[1].trim();
            let lon = parts[2].trim();

            let series = match fetch_series(lat, lon, 21).await {
                Ok(s) => s,
                Err(e) => {
                    warn_skip(self.id(), &format!("power fetch {}", name), &e);
                    continue;
                }
            };
            if series.is_empty() {
                continue;
            }

            // Media de los últimos 7 días válidos como nivel de referencia.
            let tail: Vec<f64> = series.iter().rev().take(7).map(|(_, v)| *v).collect();
            let reference = tail.iter().sum::<f64>() / tail.len() as f64;

            let mut features = HashMap::new();
            features.insert("reference_daily_kwh_m2".to_string(), reference);
            features.insert("lead_days".to_string(), lead as f64);
            features.insert("month".to_string(), target.month() as f64);
            if tail.len() >= 2 {
                let mean = reference;
                let var = tail.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / tail.len() as f64;
                features.insert("recent_std".to_string(), var.sqrt());
            }

            let mut meta = HashMap::new();
            meta.insert("site".to_string(), name.to_string());
            meta.insert("lat".to_string(), lat.to_string());
            meta.insert("lon".to_string(), lon.to_string());
            meta.insert("target_date".to_string(), target_str.clone());

            specs.push(PredictionSpec {
                key: format!("power_{}", name),
                reference_value: reference,
                features,
                meta,
                // target + lag de publicación POWER (~4-6d) + buffer.
                resolve_at: Some(
                    target.and_hms_opt(0, 0, 0)
                        .map(|d| {
                            chrono::DateTime::<Utc>::from_naive_utc_and_offset(d, Utc)
                                + Duration::days(lag + 2)
                        })
                        .unwrap_or_else(|| now + Duration::days(lead + lag + 2)),
                ),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let lat = meta_get(pending, "lat").ok_or("power: missing meta.lat")?;
        let lon = meta_get(pending, "lon").ok_or("power: missing meta.lon")?;
        let target = meta_get(pending, "target_date")
            .ok_or("power: missing meta.target_date")?;
        // Validar formato YYYYMMDD antes de pegarlo a la URL.
        NaiveDate::parse_from_str(target, "%Y%m%d")
            .map_err(|e| format!("power: bad target_date '{}': {}", target, e))?;
        match fetch_day(lat, lon, target).await? {
            Some(v) => Ok(v),
            None => Err(format!("power: {} aún no publicado (-999)", target)),
        }
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Irradiancia del día: baseline = media de días recientes.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_series_and_filters_fill() {
        let body = json!({
            "properties": {"parameter": {"ALLSKY_SFC_SW_DWN": {
                "20261201": 1.98, "20261202": 6.85, "20261203": -999.0, "20261204": 8.1
            }}}
        });
        let s = parse_power_series(&body).unwrap();
        assert_eq!(s.len(), 3);
        assert_eq!(s[0], ("20261201".to_string(), 1.98));
        assert_eq!(s[2], ("20261204".to_string(), 8.1));
    }

    #[test]
    fn rejects_missing_parameter() {
        assert!(parse_power_series(&json!({})).is_err());
    }

    #[test]
    fn builds_url() {
        let u = power_url("-34.9", "-56.16", "20261201", "20261207");
        assert!(u.contains("ALLSKY_SFC_SW_DWN"));
        assert!(u.contains("longitude=-56.16"));
        assert!(u.contains("start=20261201"));
        assert!(u.contains("format=JSON"));
    }
}
