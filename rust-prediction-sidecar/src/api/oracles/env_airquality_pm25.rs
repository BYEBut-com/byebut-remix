//! Oracle: `env_airquality_pm25` — PM2.5 diario (Open-Meteo Air Quality API,
//! sin key, modelo CAMS reanalysis/forecast).
//!
//! Endpoint: `air-quality-api.open-meteo.com/v1/air-quality
//!   ?latitude={lat}&longitude={lon}&hourly=pm2_5&past_days={P}&forecast_days={F}`
//! → `hourly.time[]` (ISO horario UTC) + `hourly.pm2_5[]` (μg/m³).
//!
//! Diseño:
//!   - predict en T: fetch past_days=3&forecast_days=3. target_date =
//!     mañana (UTC). reference_value = media diaria de PM2.5 pronosticada
//!     para target (mejor estimación disponible al predecir).
//!   - features: media de los últimos 3 días (past), PM2.5 actual, sitio.
//!   - resolve_at = target + 2 días: para entonces la fecha queda dentro
//!     de `past_days` de un fetch posterior → el valor "resuelto" es la
//!     estimación de reanalysis del modelo, no el forecast — eso es lo
//!     que lo convierte en ground truth medido (modelo-as-observación,
//!     honesto: CAMS no es un sensor de calle).
//!   - resolve: fetch past_days=15 → media horaria del target_date.
//! DomainType::Environment. Una spec por sitio por generación.
//!
//! Config: `BYEBUT_ORACLE_AIRQ_ENABLED`, `BYEBUT_AIRQ_SITES`
//! ("name:lat:lon;...", default Montevideo + BA), `BYEBUT_AIRQ_MIN_INTERVAL_SECS`
//! (43200).

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_opt_u64, env_string, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const AIRQ_URL: &str = "https://air-quality-api.open-meteo.com/v1/air-quality";

pub struct EnvAirqualityPm25;

/// Parsea respuesta hourly → Vec<(fecha_utc, media_diaria_pm25)>.
/// Agrupa las horas por día UTC y promedia las que tienen valor.
pub fn daily_means(body: &serde_json::Value) -> Result<Vec<(NaiveDate, f64)>, String> {
    let hourly = body
        .get("hourly")
        .ok_or_else(|| "airq: missing hourly".to_string())?;
    let times = hourly
        .get("time")
        .and_then(|t| t.as_array())
        .ok_or_else(|| "airq: missing hourly.time".to_string())?;
    let values = hourly
        .get("pm2_5")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "airq: missing hourly.pm2_5".to_string())?;
    if times.len() != values.len() {
        return Err("airq: time/pm2_5 length mismatch".to_string());
    }
    let mut sums: HashMap<NaiveDate, (f64, u32)> = HashMap::new();
    for (t, v) in times.iter().zip(values.iter()) {
        let (Some(ts), Some(val)) = (t.as_str(), v.as_f64()) else {
            continue;
        };
        if !val.is_finite() {
            continue;
        }
        let Ok(ndt) = chrono::NaiveDateTime::parse_from_str(ts, "%Y-%m-%dT%H:%M") else {
            continue;
        };
        let e = sums.entry(ndt.date()).or_insert((0.0, 0));
        e.0 += val;
        e.1 += 1;
    }
    let mut out: Vec<(NaiveDate, f64)> = sums
        .into_iter()
        .filter(|(_, (_, n))| *n > 0)
        .map(|(d, (s, n))| (d, s / n as f64))
        .collect();
    out.sort_by_key(|(d, _)| *d);
    Ok(out)
}

async fn fetch_daily(lat: &str, lon: &str, past: i64, forecast: i64) -> Result<Vec<(NaiveDate, f64)>, String> {
    let url = format!(
        "{}?latitude={}&longitude={}&hourly=pm2_5&past_days={}&forecast_days={}&timezone=GMT",
        AIRQ_URL, lat, lon, past, forecast
    );
    let body = http_get_json(&url).await?;
    daily_means(&body)
}

#[async_trait::async_trait]
impl Oracle for EnvAirqualityPm25 {
    fn id(&self) -> &'static str {
        "env_airquality_pm25"
    }

    fn domain(&self) -> DomainType {
        DomainType::Environment
    }

    fn env_key(&self) -> &'static str {
        "AIRQ"
    }

    fn delay_secs(&self) -> i64 {
        3 * 86400
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_AIRQ_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let sites_env = env_string(
            "BYEBUT_AIRQ_SITES",
            "mvd_uy:-34.9:-56.16;bsas_ar:-34.6:-58.38",
        );
        let now = Utc::now();
        let target = now.date_naive() + Duration::days(1);
        let mut specs = Vec::new();

        for entry in sites_env.split(';') {
            let parts: Vec<&str> = entry.split(':').collect();
            if parts.len() != 3 {
                continue;
            }
            let name = parts[0].trim();
            let lat = parts[1].trim();
            let lon = parts[2].trim();

            let daily = match fetch_daily(lat, lon, 3, 3).await {
                Ok(d) => d,
                Err(e) => {
                    warn_skip(self.id(), &format!("airq fetch {}", name), &e);
                    continue;
                }
            };

            // Media de los últimos 3 días (past) como contexto.
            let recent: Vec<f64> = daily
                .iter()
                .filter(|(d, _)| *d < now.date_naive())
                .rev()
                .take(3)
                .map(|(_, v)| *v)
                .collect();
            let recent_mean = if recent.is_empty() {
                0.0
            } else {
                recent.iter().sum::<f64>() / recent.len() as f64
            };

            // Mejor estimación disponible para target (forecast del día).
            let target_val = daily
                .iter()
                .find(|(d, _)| *d == target)
                .map(|(_, v)| *v);
            let Some(reference) = target_val else {
                continue; // target fuera de ventana → skip honesto
            };

            let mut features = HashMap::new();
            features.insert("forecast_pm25_target".to_string(), reference);
            features.insert("recent_3d_mean".to_string(), recent_mean);
            features.insert("site_lat".to_string(), lat.parse().unwrap_or(0.0));
            features.insert("site_lon".to_string(), lon.parse().unwrap_or(0.0));

            let mut meta = HashMap::new();
            meta.insert("site".to_string(), name.to_string());
            meta.insert("lat".to_string(), lat.to_string());
            meta.insert("lon".to_string(), lon.to_string());
            meta.insert("target_date".to_string(), target.format("%Y-%m-%d").to_string());

            specs.push(PredictionSpec {
                key: format!("pm25_{}", name),
                reference_value: reference,
                features,
                meta,
                // target + 2d → la fecha ya está en past_days del próximo fetch.
                resolve_at: target.and_hms_opt(0, 0, 0).map(|d| {
                    chrono::DateTime::<Utc>::from_naive_utc_and_offset(d, Utc)
                        + Duration::days(3)
                }),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let lat = meta_get(pending, "lat").ok_or("airq: missing meta.lat")?;
        let lon = meta_get(pending, "lon").ok_or("airq: missing meta.lon")?;
        let target_s = meta_get(pending, "target_date").ok_or("airq: missing meta.target_date")?;
        let target = NaiveDate::parse_from_str(target_s, "%Y-%m-%d")
            .map_err(|e| format!("airq: bad target_date '{}': {}", target_s, e))?;

        // past_days amplio para garantizar que target_date quedó atrás.
        let daily = fetch_daily(lat, lon, 15, 1).await?;
        daily
            .iter()
            .find(|(d, _)| *d == target)
            .map(|(_, v)| *v)
            .ok_or_else(|| format!("airq: {} fuera de ventana past_days", target_s))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // PM2.5 del día: baseline = pronóstico de media diaria.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn groups_hourly_into_daily_means() {
        let body = json!({
            "hourly": {
                "time": ["2026-12-07T00:00","2026-12-07T12:00","2026-12-08T00:00","2026-12-08T06:00"],
                "pm2_5": [10.0, 20.0, 30.0, 50.0]
            }
        });
        let d = daily_means(&body).unwrap();
        assert_eq!(d.len(), 2);
        assert_eq!(d[0].0, NaiveDate::from_ymd_opt(2026, 12, 7).unwrap());
        assert!((d[0].1 - 15.0).abs() < 1e-9);
        assert!((d[1].1 - 40.0).abs() < 1e-9);
    }

    #[test]
    fn skips_nulls_and_bad_rows() {
        let body = json!({
            "hourly": {
                "time": ["2026-12-07T00:00","2026-12-07T01:00","bad","2026-12-07T02:00"],
                "pm2_5": [10.0, null, 99.0, 30.0]
            }
        });
        let d = daily_means(&body).unwrap();
        assert_eq!(d.len(), 1);
        assert!((d[0].1 - 20.0).abs() < 1e-9);
    }

    #[test]
    fn rejects_missing_hourly() {
        assert!(daily_means(&json!({})).is_err());
    }
}
