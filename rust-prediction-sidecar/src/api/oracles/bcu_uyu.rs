//! Oracle: `uy_bcu_fx` — cotizaciones BCU/USD-UYU y majors (UY local).
//!
//! Fuente: `https://datosuruguay.com/api/v1/exchange-rates` — API JSON
//! pública que espeja las cotizaciones del BCU (Banco Central del
//! Uruguay), `source:"BCU"`, frecuencia diaria, licencia CC-BY-4.0.
//! Respuesta: `{"data":[{"date","series","value"},...],"meta":{...}}`
//! donde `series` ∈ {usd, eur, brl, ars, ...} y `value` = unidades UYU
//! por 1 unidad de la moneda (peso uruguayo por dólar, etc.).
//!
//! Scalar: **retorno % de la cotización** en la ventana predict→resolve:
//! `actual = (rate_now - reference) / reference * 100` — mismo convenio
//! que `fx_frankfurter`. DomainType::Finance. Datos diarios → delay
//! default 86400s.
//!
//! Config: `BYEBUT_ORACLE_UYFX_ENABLED`, `BYEBUT_ORACLE_UYFX_DELAY_SECS`,
//! `BYEBUT_ORACLE_UYFX_MIN_INTERVAL_SECS`, `BYEBUT_ORACLE_UYFX_CURRENCIES`
//! (default "USD,EUR,BRL" — canasta UY típica).
//!
//! Honestidad: la fuente es un espejo de datosuruguay.com (no el BCU
//! directo — el BCU solo expone SOAP). `meta.last_updated` del response
//! se propaga en `meta.freshness` del pending para trazabilidad.

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, log_resolve_err, meta_get, pct_return,
    warn_skip, Oracle, PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const API_URL: &str = "https://datosuruguay.com/api/v1/exchange-rates?limit=500";

pub struct BcuUyuFx;

fn currencies() -> Vec<String> {
    env_string("BYEBUT_ORACLE_UYFX_CURRENCIES", "USD,EUR,BRL")
        .split(',')
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty())
        .collect()
}

/// Parsea la respuesta → mapa CURRENCY → (rate, last_updated).
/// Toma el punto más reciente por serie (la API devuelve desc por fecha).
pub fn parse_rates(body: &serde_json::Value) -> Result<HashMap<String, (f64, String)>, String> {
    let data = body
        .get("data")
        .and_then(|d| d.as_array())
        .ok_or("uyfx: missing data array")?;
    let last_updated = body
        .pointer("/meta/last_updated")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let mut out: HashMap<String, (f64, String)> = HashMap::new();
    for row in data {
        let series = row
            .get("series")
            .and_then(|s| s.as_str())
            .ok_or("uyfx: row missing series")?;
        let value = row
            .get("value")
            .and_then(|v| v.as_f64())
            .ok_or("uyfx: row missing value")?;
        let key = series.to_uppercase();
        // Primera aparición = más reciente (orden desc del API).
        out.entry(key).or_insert((value, last_updated.clone()));
    }
    if out.is_empty() {
        return Err("uyfx: empty rates".to_string());
    }
    Ok(out)
}

pub(crate) async fn fetch_rates() -> Result<HashMap<String, (f64, String)>, String> {
    let body = http_get_json(API_URL).await?;
    parse_rates(&body)
}

#[async_trait::async_trait]
impl Oracle for BcuUyuFx {
    fn id(&self) -> &'static str {
        "uy_bcu_fx"
    }
    fn domain(&self) -> DomainType {
        DomainType::Finance
    }
    fn env_key(&self) -> &'static str {
        "UYFX"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_UYFX_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_UYFX_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let rates = match fetch_rates().await {
            Ok(r) => r,
            Err(e) => {
                warn_skip(self.id(), "uyfx rates fetch", &e);
                return Vec::new();
            }
        };
        currencies()
            .into_iter()
            .filter_map(|cur| {
                let (rate, freshness) = rates.get(&cur)?;
                let mut features = HashMap::new();
                features.insert("reference_rate".to_string(), *rate);
                let mut meta = HashMap::new();
                meta.insert("pair".to_string(), format!("{}UYU", cur));
                meta.insert("base".to_string(), cur.clone());
                meta.insert("quote".to_string(), "UYU".to_string());
                meta.insert("freshness".to_string(), freshness.clone());
                Some(PredictionSpec {
                    key: cur,
                    reference_value: *rate,
                    features,
                    meta,
                    resolve_at: None,
                })
            })
            .collect()
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let cur = meta_get(pending, "base")
            .map(|s| s.to_uppercase())
            .ok_or("uyfx: missing meta.base")?;
        let rates = fetch_rates().await.inspect_err(|e| {
            log_resolve_err(self.id(), pending, e);
        })?;
        let (current, _) = rates
            .get(&cur)
            .ok_or_else(|| format!("uyfx: currency {} not in response", cur))?;
        pct_return(pending.reference_value, *current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "cotización no se mueve" = 0% retorno.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_latest_per_series() {
        let body = serde_json::json!({
            "data": [
                {"date":"2026-12-11","series":"usd","value":41.513},
                {"date":"2026-12-11","series":"eur","value":44.755},
                {"date":"2026-12-10","series":"usd","value":41.540},
            ],
            "meta": {"last_updated":"2026-12-11","source":"BCU"}
        });
        let rates = parse_rates(&body).unwrap();
        assert_eq!(rates["USD"].0, 41.513); // el más reciente gana
        assert_eq!(rates["EUR"].0, 44.755);
        assert_eq!(rates["USD"].1, "2026-12-11");
    }

    #[test]
    fn rejects_missing_data() {
        assert!(parse_rates(&serde_json::json!({"meta":{}})).is_err());
    }

    #[test]
    fn empty_data_errors() {
        assert!(parse_rates(&serde_json::json!({"data":[]})).is_err());
    }
}
