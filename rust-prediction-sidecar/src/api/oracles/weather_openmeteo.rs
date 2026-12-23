//! Oracle: `weather_openmeteo` — grilla global de 9 ciudades (Open-Meteo).
//!
//! Endpoint forecast (multi-location en UNA llamada):
//! `api.open-meteo.com/v1/forecast?latitude={csv}&longitude={csv}
//!  &daily=temperature_2m_max&timezone=auto&forecast_days=3`
//! → array por ubicación con `daily.time[]` + `daily.temperature_2m_max[]`.
//!
//! Scalar: **delta de temperatura máxima en °C** =
//! `actual = max_real(target_date) - reference` donde:
//!   - reference_value = max forecast del día 0 ("hoy" al predecir).
//!   - target_date = día 1 ("mañana") — guardado en meta.target_date.
//!   - "max_real" se obtiene de `archive-api.open-meteo.com/v1/archive`
//!     (dato observado/reanálisis del día target); fallback: forecast
//!     re-fetch con start/end_date=target_date si archive falla.
//! DomainType::Environment. Delay default 86400s.
//!
//! Config: `BYEBUT_ORACLE_WEATHER_ENABLED`, `BYEBUT_ORACLE_WEATHER_DELAY_SECS`,
//! `BYEBUT_ORACLE_WEATHER_MIN_INTERVAL_SECS`,
//! `BYEBUT_ORACLE_WEATHER_CITIES` = "name|lat|lon;name|lat|lon;..."
//! (default: NYC, London, Tokyo, São Paulo, Cape Town, Sydney, Dubai,
//! CDMX, Montevideo — Uruguay incluido como 9na ciudad).

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const FORECAST_URL: &str = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_URL: &str = "https://archive-api.open-meteo.com/v1/archive";

pub struct WeatherOpenMeteo;

/// Ciudad de la grilla: nombre, lat, lon.
#[derive(Debug, Clone)]
pub struct City {
    pub name: String,
    pub lat: f64,
    pub lon: f64,
}

pub fn default_cities() -> Vec<City> {
    vec![
        City {
            name: "nyc".into(),
            lat: 40.71,
            lon: -74.00,
        },
        City {
            name: "london".into(),
            lat: 51.50,
            lon: -0.12,
        },
        City {
            name: "tokyo".into(),
            lat: 35.68,
            lon: 139.69,
        },
        City {
            name: "sao_paulo".into(),
            lat: -23.55,
            lon: -46.63,
        },
        City {
            name: "cape_town".into(),
            lat: -33.92,
            lon: 18.42,
        },
        City {
            name: "sydney".into(),
            lat: -33.86,
            lon: 151.20,
        },
        City {
            name: "dubai".into(),
            lat: 25.20,
            lon: 55.27,
        },
        City {
            name: "cdmx".into(),
            lat: 19.43,
            lon: -99.13,
        },
        City {
            name: "montevideo".into(),
            lat: -34.90,
            lon: -56.16,
        },
    ]
}

/// Parsea `BYEBUT_ORACLE_WEATHER_CITIES`: "name|lat|lon;name|lat|lon;..."
pub fn parse_cities_spec(spec: &str) -> Vec<City> {
    spec.split(';')
        .filter_map(|entry| {
            let mut parts = entry.split('|');
            let name = parts.next()?.trim().to_lowercase();
            let lat: f64 = parts.next()?.trim().parse().ok()?;
            let lon: f64 = parts.next()?.trim().parse().ok()?;
            if name.is_empty() {
                return None;
            }
            Some(City { name, lat, lon })
        })
        .collect()
}

pub fn cities() -> Vec<City> {
    let spec = env_string("BYEBUT_ORACLE_WEATHER_CITIES", "");
    if spec.trim().is_empty() {
        default_cities()
    } else {
        parse_cities_spec(&spec)
    }
}

/// Extrae (today_max, times, max_values) de UN bloque de ubicación del
/// forecast multi-location. Índices alineados por `daily.time`.
pub fn parse_forecast_location(
    block: &serde_json::Value,
) -> Result<(f64, Vec<String>, Vec<f64>), String> {
    let daily = block.get("daily").ok_or("open-meteo: missing daily")?;
    let times: Vec<String> = daily
        .get("time")
        .and_then(|t| t.as_array())
        .ok_or("open-meteo: missing daily.time")?
        .iter()
        .filter_map(|v| v.as_str().map(|s| s.to_string()))
        .collect();
    let temps: Vec<f64> = daily
        .get("temperature_2m_max")
        .and_then(|t| t.as_array())
        .ok_or("open-meteo: missing daily.temperature_2m_max")?
        .iter()
        .filter_map(|v| v.as_f64())
        .collect();
    if times.len() < 2 || temps.len() < 2 {
        return Err("open-meteo: forecast needs >=2 days".to_string());
    }
    Ok((temps[0], times, temps))
}

async fn fetch_forecast_grid() -> Result<Vec<(City, f64, Vec<String>, Vec<f64>)>, String> {
    let cs = cities();
    let lats: Vec<String> = cs.iter().map(|c| c.lat.to_string()).collect();
    let lons: Vec<String> = cs.iter().map(|c| c.lon.to_string()).collect();
    let url = format!(
        "{}?latitude={}&longitude={}&daily=temperature_2m_max&timezone=auto&forecast_days=3",
        FORECAST_URL,
        lats.join(","),
        lons.join(",")
    );
    let body = http_get_json(&url).await?;
    let arr = body.as_array().ok_or("open-meteo: expected array")?;
    if arr.len() != cs.len() {
        return Err(format!(
            "open-meteo: {} locations requested, {} returned",
            cs.len(),
            arr.len()
        ));
    }
    let mut out = Vec::new();
    for (city, block) in cs.into_iter().zip(arr.iter()) {
        let (today_max, times, temps) = parse_forecast_location(block)?;
        out.push((city, today_max, times, temps));
    }
    Ok(out)
}

/// Max real (°C) de `date` para una ciudad: archive primero, forecast
/// (start/end_date) como fallback.
pub async fn fetch_actual_max(city: &City, date: &str) -> Result<f64, String> {
    let arch_url = format!(
        "{}?latitude={}&longitude={}&start_date={}&end_date={}&daily=temperature_2m_max&timezone=auto",
        ARCHIVE_URL, city.lat, city.lon, date, date
    );
    if let Ok(body) = http_get_json(&arch_url).await {
        if let Some(v) = body
            .get("daily")
            .and_then(|d| d.get("temperature_2m_max"))
            .and_then(|t| t.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_f64())
        {
            return Ok(v);
        }
    }
    // Fallback: forecast de un solo día.
    let fc_url = format!(
        "{}?latitude={}&longitude={}&start_date={}&end_date={}&daily=temperature_2m_max&timezone=auto",
        FORECAST_URL, city.lat, city.lon, date, date
    );
    let body = http_get_json(&fc_url).await?;
    body.get("daily")
        .and_then(|d| d.get("temperature_2m_max"))
        .and_then(|t| t.as_array())
        .and_then(|a| a.first())
        .and_then(|v| v.as_f64())
        .ok_or_else(|| "open-meteo: no max temp for target date".to_string())
}

#[async_trait::async_trait]
impl Oracle for WeatherOpenMeteo {
    fn id(&self) -> &'static str {
        "weather_openmeteo"
    }
    fn domain(&self) -> DomainType {
        DomainType::Environment
    }
    fn env_key(&self) -> &'static str {
        "WEATHER"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_WEATHER_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_WEATHER_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let grid = match fetch_forecast_grid().await {
            Ok(g) => g,
            Err(e) => {
                warn_skip(self.id(), "open-meteo forecast fetch", &e);
                return Vec::new();
            }
        };
        grid.into_iter()
            .map(|(city, today_max, times, temps)| {
                // target = día 1 ("mañana"); su forecast actual es feature.
                let target_date = times.get(1).cloned().unwrap_or_default();
                let target_fc = temps.get(1).copied().unwrap_or(0.0);
                let mut features = HashMap::new();
                features.insert("today_max_fc".to_string(), today_max);
                features.insert("target_max_fc".to_string(), target_fc);
                features.insert("lat".to_string(), city.lat);
                features.insert("lon".to_string(), city.lon);
                let mut meta = HashMap::new();
                meta.insert("city".to_string(), city.name.clone());
                meta.insert("target_date".to_string(), target_date.clone());
                meta.insert("lat".to_string(), city.lat.to_string());
                meta.insert("lon".to_string(), city.lon.to_string());
                PredictionSpec {
                    key: city.name,
                    reference_value: today_max,
                    features,
                    meta,
                    resolve_at: None,
                }
            })
            .collect()
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let date = meta_get(pending, "target_date")
            .ok_or("weather: missing meta.target_date")?
            .to_string();
        // Sanity: la fecha target no debería ser futura lejana.
        if let Ok(d) = NaiveDate::parse_from_str(&date, "%Y-%m-%d") {
            if d > Utc::now().naive_utc().date() + Duration::days(2) {
                return Err(format!("weather: target_date {} too far", date));
            }
        }
        let lat: f64 = meta_get(pending, "lat")
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        let lon: f64 = meta_get(pending, "lon")
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        let city = City {
            name: meta_get(pending, "city").unwrap_or("?").to_string(),
            lat,
            lon,
        };
        let actual_max = fetch_actual_max(&city, &date).await?;
        Ok(actual_max - pending.reference_value)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // El scalar es el delta (max real − max pronosticado): baseline
        // "el pronóstico fue exacto" = 0 °C de error.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_multi_location() {
        let body = serde_json::json!([
            {"daily":{"time":["2026-11-19","2026-11-20","2026-11-21"],
                      "temperature_2m_max":[17.3,18.7,15.6]}},
            {"daily":{"time":["2026-11-19","2026-11-20","2026-11-21"],
                      "temperature_2m_max":[21.6,21.9,20.3]}}
        ]);
        let arr = body.as_array().unwrap();
        let (t0, times, temps) = parse_forecast_location(&arr[0]).unwrap();
        assert_eq!(t0, 17.3);
        assert_eq!(times[1], "2026-11-20");
        assert_eq!(temps[1], 18.7);
    }

    #[test]
    fn parses_cities_spec() {
        let cs = parse_cities_spec("test|1.5|-2.5;other|3.0|4.0;bad");
        assert_eq!(cs.len(), 2);
        assert_eq!(cs[0].name, "test");
        assert_eq!(cs[1].lat, 3.0);
        assert_eq!(cs[1].lon, 4.0);
    }

    #[test]
    fn default_grid_has_9_cities_incl_montevideo() {
        let cs = default_cities();
        assert_eq!(cs.len(), 9);
        assert!(cs.iter().any(|c| c.name == "montevideo"));
    }
}
