//! Oracle: `code_crates_downloads` — delta de descargas de crates de
//! Rust en una ventana de 7 días (crates.io API, sin key — requiere
//! User-Agent, que `http_get_json` ya setea).
//!
//! Endpoint: `crates.io/api/v1/crates/{name}`
//! → `crate.downloads` (total histórico) + `crate.recent_downloads`
//!   (últimos ~90 días).
//!
//! Scalar: **descargas ganadas en la ventana predict→resolve**
//! (`actual = total_now - total_at_predict`, delta absoluto).
//! crates.io no expone serie diaria — solo contadores acumulados —
//! así que el label honesto es el delta, no el total.
//!   - predict: 1 spec por crate. reference_value = total actual;
//!     features: total, recent_downloads (ritmo 90d → daily_rate),
//!     max_version.
//!   - resolve_at = now + 7d (`BYEBUT_CRATES_WINDOW_SECS`).
//!   - resolve: re-fetch → actual = downloads_now - reference_value.
//! DomainType::SoftwareEngineering.
//!
//! Config: `BYEBUT_ORACLE_CRATES_ENABLED`, `BYEBUT_CRATES_NAMES`
//! ("tokio,serde,axum,reqwest"), `BYEBUT_CRATES_WINDOW_SECS` (604800),
//! `BYEBUT_CRATES_MIN_INTERVAL_SECS` (86400).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const CRATES_URL: &str = "https://crates.io/api/v1/crates";

pub struct CodeCratesDownloads;

fn window_secs() -> i64 {
    env_i64("BYEBUT_CRATES_WINDOW_SECS", 604800)
}

fn crates_names() -> Vec<String> {
    env_string("BYEBUT_CRATES_NAMES", "tokio,serde,axum,reqwest")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// GET crate → (total_downloads, recent_downloads, max_version).
pub async fn fetch_crate(name: &str) -> Result<(f64, f64, String), String> {
    let url = format!("{}/{}", CRATES_URL, name);
    let body = http_get_json(&url).await?;
    let krate = body
        .get("crate")
        .ok_or_else(|| format!("crates: missing crate object for {}", name))?;
    let total = krate
        .get("downloads")
        .and_then(|d| d.as_f64())
        .ok_or_else(|| "crates: missing downloads".to_string())?;
    let recent = krate
        .get("recent_downloads")
        .and_then(|d| d.as_f64())
        .unwrap_or(0.0);
    let max_version = krate
        .get("max_version")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    Ok((total, recent, max_version))
}

#[async_trait::async_trait]
impl Oracle for CodeCratesDownloads {
    fn id(&self) -> &'static str {
        "code_crates_downloads"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "CRATES"
    }

    fn delay_secs(&self) -> i64 {
        window_secs()
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_CRATES_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let win = window_secs();
        let mut specs = Vec::new();
        for name in crates_names() {
            let (total, recent, max_version) = match fetch_crate(&name).await {
                Ok(t) => t,
                Err(e) => {
                    warn_skip(self.id(), &format!("crates fetch {}", name), &e);
                    continue;
                }
            };
            // recent_downloads ≈ últimos 90 días → daily_rate.
            let daily_rate = recent / 90.0;

            let mut features = HashMap::new();
            features.insert("total_downloads".to_string(), total);
            features.insert("recent_downloads_90d".to_string(), recent);
            features.insert("daily_rate_90d".to_string(), daily_rate);
            features.insert("window_days".to_string(), (win / 86400) as f64);

            let mut meta = HashMap::new();
            meta.insert("crate".to_string(), name.clone());
            meta.insert("max_version".to_string(), max_version);

            specs.push(PredictionSpec {
                key: format!("crate_{}", name),
                reference_value: total,
                features,
                meta,
                resolve_at: Some(chrono::Utc::now() + chrono::Duration::seconds(win)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let name = pending
            .meta
            .get("crate")
            .cloned()
            .ok_or("crates: missing meta.crate")?;
        let reference = pending.reference_value;
        // reference_value = total al predecir → actual = delta de la ventana.
        let (total_now, _, _) = fetch_crate(&name).await?;
        Ok((total_now - reference).max(0.0))
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // El scalar es el delta de downloads en la ventana: baseline
        // "no hubo descargas nuevas" = 0.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_default_7d() {
        // window_secs lee env; sin env → 604800
        std::env::remove_var("BYEBUT_CRATES_WINDOW_SECS");
        assert_eq!(window_secs(), 604800);
    }
}
