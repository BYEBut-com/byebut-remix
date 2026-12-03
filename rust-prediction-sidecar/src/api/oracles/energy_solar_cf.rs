use crate::api::oracles::{
    env_i64, env_string, env_u64, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;
use chrono::{Duration, Utc};
use std::collections::HashMap;

/// Oráculo para el factor de capacidad solar (Capacity Factor) utilizando Open-Meteo.
///
/// Este oráculo consulta pronósticos y datos históricos de radiación solar de onda corta
/// para estimar y verificar el factor de capacidad de plantas solares fotovoltaicas
/// en ubicaciones geográficas configuradas.
///
/// Honestidad: el CF se deriva de irradiancia (Open-Meteo devuelve
/// MJ/m²/día; CF = MJ/86.4, equivalente a Wh/24000 STC) — es un proxy
/// medido que ignora temperatura, suciedad y tracking.
/// Sirve como ground truth relativo para comparar contra el pronóstico,
/// no como engineering-grade LCOE.
pub struct EnergySolarCf;

/// CF desde irradiancia media diaria.
///
/// UNIDADES (bug real verificado contra la API): Open-Meteo
/// `shortwave_radiation_sum` devuelve **MJ/m²/día**, NO Wh/m².
/// CF = irradiancia_Wh / 24000 Wh/m²/día (1000 W/m² STC × 24 h)
///    = MJ × 277.78 Wh/MJ / 24000 = **MJ / 86.4**.
/// Sin esta conversión el CF salía ~0.0015 (basura); con ella da
/// ~0.32-0.38 en los sitios de prueba — valores solar realistas.
fn cf_from_mean_radiation_mj(mean_mj_per_m2_day: f64) -> f64 {
    (mean_mj_per_m2_day / 86.4).clamp(0.0, 1.0)
}

/// Media del array `shortwave_radiation_sum` → CF. `None` si vacío.
fn cf_from_radiation_array(arr: &[serde_json::Value]) -> Option<f64> {
    if arr.is_empty() {
        return None;
    }
    let count = arr.len() as f64;
    let mean_mj: f64 = arr.iter().filter_map(|x| x.as_f64()).sum::<f64>() / count;
    Some(cf_from_mean_radiation_mj(mean_mj))
}

#[async_trait::async_trait]
impl Oracle for EnergySolarCf {
    fn id(&self) -> &'static str {
        "energy_solar_cf"
    }

    fn domain(&self) -> DomainType {
        DomainType::EnergySystems
    }

    fn env_key(&self) -> &'static str {
        "ENERGY_SOLAR_CF"
    }

    fn delay_secs(&self) -> i64 {
        env_i64("ENERGY_SOLAR_CF_DELAY_SECS", 259200) // Por defecto 3 días
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_u64("BYEBUT_SOLAR_CF_MIN_INTERVAL", 86400)) // Por defecto 1 día
    }

    fn outcome_dims(&self) -> &'static [&'static str] {
        &["capacity_factor"]
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let locations_env = env_string(
            "BYEBUT_SOLAR_CF_LOCATIONS",
            "puerto_madryn_ar:-42.77:-65.04;san_juan_ar:-31.54:-68.52;atacama_cl:-23.0:-68.0",
        );

        let forecast_days = env_u64("BYEBUT_SOLAR_CF_FORECAST_DAYS", 3);
        let now = Utc::now();
        let mut specs = Vec::new();

        for entry in locations_env.split(';') {
            let parts: Vec<&str> = entry.split(':').collect();
            if parts.len() != 3 {
                continue;
            }

            let name = parts[0].trim();
            let lat = parts[1].trim();
            let lon = parts[2].trim();

            let url = format!(
                "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&daily=shortwave_radiation_sum&forecast_days={}&timezone=auto",
                lat, lon, forecast_days
            );

            let json_resp = match http_get_json(&url).await {
                Ok(val) => val,
                Err(err) => {
                    warn_skip(self.id(), name, &err);
                    continue;
                }
            };

            let radiation_sum_opt = json_resp
                .get("daily")
                .and_then(|d| d.get("shortwave_radiation_sum"))
                .and_then(|v| v.as_array());

            if let Some(radiation_arr) = radiation_sum_opt {
                if radiation_arr.is_empty() {
                    continue;
                }

                // Open-Meteo devuelve MJ/m²/día (NO Wh/m²) — la
                // conversión MJ→CF vive en cf_from_radiation_array.
                if let Some(cf) = cf_from_radiation_array(radiation_arr) {

                    let start_date = now.format("%Y-%m-%d").to_string();
                    let end_date = (now + Duration::days(forecast_days as i64))
                        .format("%Y-%m-%d")
                        .to_string();

                    let mut features = HashMap::new();
                    features.insert("capacity_factor".to_string(), cf);
                    features.insert("capacity_mw".to_string(), 10.0);

                    let mut meta = HashMap::new();
                    meta.insert("site".to_string(), name.to_string());
                    meta.insert("lat".to_string(), lat.to_string());
                    meta.insert("lon".to_string(), lon.to_string());
                    meta.insert("start_date".to_string(), start_date);
                    meta.insert("end_date".to_string(), end_date);

                    let resolve_at = Some(now + Duration::days(forecast_days as i64 + 1));

                    specs.push(PredictionSpec {
                        key: format!("solar_cf_{}", name),
                        reference_value: cf,
                        features,
                        meta,
                        resolve_at,
                    });
                }
            }
        }

        specs
    }

    async fn resolve(&self, p: &PendingOutcome) -> Result<f64, String> {
        let lat = meta_get(p, "lat").ok_or("Falta metadato lat en la predicción")?;
        let lon = meta_get(p, "lon").ok_or("Falta metadato lon en la predicción")?;

        let forecast_days = env_u64("BYEBUT_SOLAR_CF_FORECAST_DAYS", 3);
        let fallback_start = p.created_at.format("%Y-%m-%d").to_string();
        let fallback_end = (p.created_at + Duration::days(forecast_days as i64))
            .format("%Y-%m-%d")
            .to_string();

        let start_date = meta_get(p, "start_date").unwrap_or(&fallback_start);
        let end_date = meta_get(p, "end_date").unwrap_or(&fallback_end);

        let url = format!(
            "https://archive-api.open-meteo.com/v1/archive?latitude={}&longitude={}&start_date={}&end_date={}&daily=shortwave_radiation_sum&timezone=auto",
            lat, lon, start_date, end_date
        );

        let json_resp = http_get_json(&url).await?;

        let radiation_sum_opt = json_resp
            .get("daily")
            .and_then(|d| d.get("shortwave_radiation_sum"))
            .and_then(|v| v.as_array());

        if let Some(radiation_arr) = radiation_sum_opt {
            if radiation_arr.is_empty() {
                return Err("Array de radiación histórica vacío en Open-Meteo archive".to_string());
            }

            if let Some(cf) = cf_from_radiation_array(radiation_arr) {
                return Ok(cf);
            }
        }

        Err("No se pudo extraer shortwave_radiation_sum de la API histórica".to_string())
    }

    async fn resolve_outcomes(&self, p: &PendingOutcome) -> Result<HashMap<String, f64>, String> {
        let cf = self.resolve(p).await?;
        let mut outcomes = HashMap::new();
        outcomes.insert("capacity_factor".to_string(), cf);
        Ok(outcomes)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Documenta el bug de unidades: Open-Meteo `shortwave_radiation_sum`
    /// es MJ/m²/día. CF = MJ/86.4 (equivale a irradiancia_Wh / 24000 Wh/m²/día
    /// STC, con 1 MJ = 277.78 Wh). Sin la conversión, un día típico
    /// (~28 MJ/m²) daba CF ≈ 0.0013 — basura; con ella da ~0.32, realista.
    #[test]
    fn cf_conversion_documents_mj_per_m2() {
        // Día típico solar ~28 MJ/m² → CF ≈ 0.324 (rango observado live).
        let cf_typical = cf_from_mean_radiation_mj(28.0);
        assert!((cf_typical - 28.0 / 86.4).abs() < 1e-9);
        assert!((cf_typical - 0.324).abs() < 0.001);

        // 86.4 MJ/m²/día → CF 1.0 (tope del clamp)
        assert!((cf_from_mean_radiation_mj(86.4) - 1.0).abs() < 1e-9);
        // 43.2 MJ → CF 0.5
        assert!((cf_from_mean_radiation_mj(43.2) - 0.5).abs() < 1e-9);

        // Regresión del bug: si alguien "simplifica" a Wh/24000 sin
        // convertir MJ→Wh, este valor del pending real (San Juan CF
        // 0.319 → ~27.6 MJ/m²/día) delata el error.
        let cf_sanjuan = cf_from_mean_radiation_mj(27.6);
        assert!((cf_sanjuan - 0.319).abs() < 0.001);
    }

    #[test]
    fn cf_array_empty_and_values() {
        assert!(cf_from_radiation_array(&[]).is_none());
        let arr = vec![json!(27.0), json!(28.0), json!(29.0)];
        // mean = 28 MJ → CF ≈ 0.324
        let cf = cf_from_radiation_array(&arr).unwrap();
        assert!((cf - 28.0 / 86.4).abs() < 1e-9);
        // Clamp superior: radiación absurda no pasa de 1.0
        let huge = vec![json!(500.0)];
        assert_eq!(cf_from_radiation_array(&huge), Some(1.0));
    }
}
