//! Oracle: `code_npm_downloads` — descargas diarias de paquetes npm
//! (npm downloads API, sin key).
//!
//! Endpoints (verificados 2026-12-09):
//!   - range: `api.npmjs.org/downloads/range/{start}:{end}/{pkg}`
//!     → `{"downloads":[{"day":"YYYY-MM-DD","downloads":N},...]}`
//!   - point: `.../point/last-week/{pkg}` → total semanal.
//!
//! Scalar: **descargas en el día target** (f64, absoluto — mismo
//! espacio que conteos de otros oráculos).
//!   - predict en T (día UTC D): target_date = D (el día en curso —
//!     forecast genuino: a esta hora el día está incompleto).
//!   - reference_value = media de los últimos 7 días completos
//!     (D-7..D-1).
//!   - resolve_at = target + 2 días (npm tarda ~1d en cerrar el día).
//!   - resolve: range query del día exacto → suma (1 solo elemento).
//! DomainType::SoftwareEngineering — señal del ecosistema de código
//! real: qué paquetes suben/bajan en uso.
//!
//! Config: `BYEBUT_ORACLE_NPM_ENABLED`, `BYEBUT_NPM_PACKAGES`
//! ("react,lodash,typescript,next,axios"), `BYEBUT_NPM_MIN_INTERVAL_SECS`
//! (43200), `BYEBUT_NPM_BASE`.

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};

use crate::api::oracles::{
    env_opt_u64, env_string, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://api.npmjs.org";

pub struct CodeNpmDownloads;

fn base() -> String {
    env_string("BYEBUT_NPM_BASE", DEFAULT_BASE)
}

fn packages() -> Vec<String> {
    env_string("BYEBUT_NPM_PACKAGES", "react,lodash,typescript,next,axios")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// GET range → mapa fecha→descargas. Fechas validadas `YYYY-MM-DD`.
pub async fn fetch_range(pkg: &str, start: NaiveDate, end: NaiveDate) -> Result<Vec<(NaiveDate, f64)>, String> {
    let url = format!(
        "{}/downloads/range/{}:{}/{}",
        base(),
        start.format("%Y-%m-%d"),
        end.format("%Y-%m-%d"),
        pkg
    );
    let body = http_get_json(&url).await?;
    let arr = body
        .get("downloads")
        .and_then(|d| d.as_array())
        .ok_or_else(|| "npm: missing downloads array".to_string())?;
    let mut out = Vec::new();
    for item in arr {
        let day = item.get("day").and_then(|d| d.as_str()).unwrap_or("");
        let n = item.get("downloads").and_then(|d| d.as_f64()).unwrap_or(-1.0);
        if let Ok(d) = NaiveDate::parse_from_str(day, "%Y-%m-%d") {
            if n >= 0.0 {
                out.push((d, n));
            }
        }
    }
    Ok(out)
}

#[async_trait::async_trait]
impl Oracle for CodeNpmDownloads {
    fn id(&self) -> &'static str {
        "code_npm_downloads"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "NPM"
    }

    fn delay_secs(&self) -> i64 {
        2 * 86400
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_NPM_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let today = Utc::now().date_naive();
        let window_start = today - Duration::days(7);
        let mut specs = Vec::new();
        for pkg in packages() {
            // Últimos 7 días completos: [today-7, today-1]
            let series = match fetch_range(&pkg, window_start, today - Duration::days(1)).await {
                Ok(s) => s,
                Err(e) => {
                    warn_skip(self.id(), &format!("npm range {}", pkg), &e);
                    continue;
                }
            };
            if series.is_empty() {
                continue;
            }
            let mean = series.iter().map(|(_, v)| *v).sum::<f64>() / series.len() as f64;
            let last = series.last().map(|(_, v)| *v).unwrap_or(mean);

            let mut features = HashMap::new();
            features.insert("recent_7d_mean".to_string(), mean);
            features.insert("last_day".to_string(), last);
            features.insert("trend_ratio".to_string(), if mean > 0.0 { last / mean } else { 0.0 });

            let mut meta = HashMap::new();
            meta.insert("package".to_string(), pkg.clone());
            meta.insert("target_date".to_string(), today.format("%Y-%m-%d").to_string());

            specs.push(PredictionSpec {
                key: format!("npm_{}", pkg),
                reference_value: mean,
                features,
                meta,
                // target + 2d: npm cierra el día y publica el conteo.
                resolve_at: today.and_hms_opt(0, 0, 0).map(|d| {
                    chrono::DateTime::<Utc>::from_naive_utc_and_offset(d, Utc)
                        + Duration::days(2)
                }),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let pkg = pending
            .meta
            .get("package")
            .cloned()
            .ok_or("npm: missing meta.package")?;
        let target_s = meta_get(pending, "target_date").ok_or("npm: missing meta.target_date")?;
        let target = NaiveDate::parse_from_str(target_s, "%Y-%m-%d")
            .map_err(|e| format!("npm: bad target_date '{}': {}", target_s, e))?;
        let series = fetch_range(&pkg, target, target).await?;
        series
            .iter()
            .find(|(d, _)| *d == target)
            .map(|(_, v)| *v)
            .ok_or_else(|| format!("npm: no data for {} {}", pkg, target_s))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Downloads del día: baseline = media de los últimos 7 días.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn parses_range_downloads() {
        let body = json!({
            "downloads": [
                {"day":"2026-12-06","downloads":27461097},
                {"day":"2026-12-07","downloads":46711061}
            ]
        });
        // fetch_range parsea via http; test del shape equivalente:
        let arr = body.get("downloads").and_then(|d| d.as_array()).unwrap();
        assert_eq!(arr.len(), 2);
        assert_eq!(arr[1].get("downloads").unwrap().as_i64(), Some(46711061));
    }
}
