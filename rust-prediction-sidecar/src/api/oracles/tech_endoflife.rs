//! Oracle: `tech_endoflife` — radar de obsolescencia de tecnología
//! (endoflife.date API, gratis sin key).
//!
//! Endpoint: `endoflife.date/api/{product}.json` → array de ciclos
//! `{cycle, releaseDate, eol, latest, latestReleaseDate, lts}` ordenado
//! del más nuevo al más viejo.
//!
//! Scalar: **días hasta el EOL del ciclo vigente** (el ciclo más nuevo
//! con `eol` fecha futura). Es un oráculo de calendario: el drift
//! predict→resolve es casi determinístico (-30d), PERO el valor real
//! aparece cuando un producto libera ciclo nuevo o mueve fechas EOL —
//! ahí el actual se desvía del predict y el ensemble aprende qué tan
//! volátiles son los ciclos de cada tecnología.
//!   - predict: reference_value = days_to_eol del ciclo vigente.
//!   - resolve_at = now + 30d.
//!   - resolve: days_to_eol recalculado → actual.
//! DomainType::SoftwareEngineering — insumo directo del tech radar:
//! qué tecnologías están por morir y cuándo.
//!
//! Config: `BYEBUT_ORACLE_ENDOF_LIFE_ENABLED`, `BYEBUT_EOL_PRODUCTS`
//! ("rust,nodejs,python,postgresql,kubernetes,django"),
//! `BYEBUT_EOL_WINDOW_SECS` (2592000), `BYEBUT_EOL_MIN_INTERVAL_SECS`
//! (86400).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const EOL_API: &str = "https://endoflife.date/api";

pub struct TechEndoflife;

fn window_secs() -> i64 {
    env_i64("BYEBUT_EOL_WINDOW_SECS", 2592000)
}

fn products() -> Vec<String> {
    env_string(
        "BYEBUT_EOL_PRODUCTS",
        "rust,nodejs,python,postgresql,kubernetes,django",
    )
    .split(',')
    .map(|s| s.trim().to_lowercase())
    .filter(|s| !s.is_empty())
    .collect()
}

/// Días hasta el EOL del ciclo vigente + metadata del ciclo.
/// Devuelve None si todos los ciclos están EOL o sin fecha.
pub async fn fetch_days_to_eol(product: &str) -> Result<(f64, String, bool, f64), String> {
    let url = format!("{}/{}.json", EOL_API, product);
    let body = http_get_json(&url).await?;
    let cycles = body.as_array().ok_or("endoflife: not array")?;
    let today = chrono::Utc::now().date_naive();

    for cycle in cycles {
        let eol = cycle.get("eol").and_then(|e| e.as_str());
        let Some(eol) = eol else { continue }; // eol:false = vigente sin fecha
        let Ok(eol_date) = chrono::NaiveDate::parse_from_str(eol, "%Y-%m-%d") else {
            continue;
        };
        let days = (eol_date - today).num_days();
        if days > 0 {
            // Ciclo vigente: el primero con EOL futuro (la API ordena
            // del más nuevo al más viejo).
            let cycle_name = cycle
                .get("cycle")
                .and_then(|c| c.as_str())
                .unwrap_or("?")
                .to_string();
            let lts = cycle.get("lts").and_then(|l| l.as_bool()).unwrap_or(false);
            // Días desde el último release de ese ciclo.
            let age_days = cycle
                .get("latestReleaseDate")
                .and_then(|d| d.as_str())
                .and_then(|d| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").ok())
                .map(|d| (today - d).num_days() as f64)
                .unwrap_or(0.0);
            return Ok((days as f64, cycle_name, lts, age_days));
        }
    }
    Err(format!("endoflife: {} sin ciclo vigente", product))
}

#[async_trait::async_trait]
impl Oracle for TechEndoflife {
    fn id(&self) -> &'static str {
        "tech_endoflife"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "ENDOF_LIFE"
    }

    fn delay_secs(&self) -> i64 {
        window_secs()
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_EOL_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let win = window_secs();
        let mut specs = Vec::new();
        for product in products() {
            let (days_to_eol, cycle, lts, age_days) = match fetch_days_to_eol(&product).await {
                Ok(m) => m,
                Err(e) => {
                    warn_skip(self.id(), &format!("endoflife fetch {}", product), &e);
                    continue;
                }
            };
            let mut features = HashMap::new();
            features.insert("days_to_eol".to_string(), days_to_eol);
            features.insert("days_since_release".to_string(), age_days);
            features.insert("is_lts".to_string(), if lts { 1.0 } else { 0.0 });
            features.insert("window_days".to_string(), (win / 86400) as f64);

            let mut meta = HashMap::new();
            meta.insert("product".to_string(), product.clone());
            meta.insert("cycle".to_string(), cycle);

            specs.push(PredictionSpec {
                key: format!("eol_{}", product),
                reference_value: days_to_eol,
                features,
                meta,
                resolve_at: Some(chrono::Utc::now() + chrono::Duration::seconds(win)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let product = pending
            .meta
            .get("product")
            .cloned()
            .ok_or("endoflife: missing meta.product")?;
        let (days_now, _, _, _) = fetch_days_to_eol(&product).await?;
        Ok(days_now)
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Días a EOL: baseline persistencia = días al predecir (el reloj
        // corre ~1 día/día; la ventana es corta).
        Some(pending.reference_value)
    }
}
