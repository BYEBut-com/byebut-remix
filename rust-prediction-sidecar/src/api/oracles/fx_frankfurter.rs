//! Oracle: `fx_frankfurter` — FX reference rates (Frankfurter v2, ECB/BCU).
//!
//! Endpoint: `https://api.frankfurter.dev/v2/rates?base=USD&quotes=...`
//! → `[{"date","base","quote","rate"}, ...]` (una fila por quote).
//!
//! Scalar: **retorno % del tipo de cambio** en la ventana predict→resolve:
//! `actual = (rate_now - reference) / reference * 100` donde rate = unidades
//! de `quote` por 1 USD. reference_value = rate al predecir.
//! DomainType::Finance. Cadencia: datos ~1-2 veces/día → delay default 86400s.
//!
//! Config: `BYEBUT_ORACLE_FX_ENABLED`, `BYEBUT_ORACLE_FX_DELAY_SECS`,
//! `BYEBUT_ORACLE_FX_MIN_INTERVAL_SECS`, `BYEBUT_ORACLE_FX_QUOTES`
//! (default "EUR,JPY,BRL,INR,ZAR,GBP" — economías dev/emergentes globales).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, log_resolve_err, meta_get, pct_return,
    warn_skip, Oracle, PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const V2_URL: &str = "https://api.frankfurter.dev/v2/rates?base=USD&quotes=";

pub struct FxFrankfurter;

fn quotes() -> Vec<String> {
    env_string("BYEBUT_ORACLE_FX_QUOTES", "EUR,JPY,BRL,INR,ZAR,GBP")
        .split(',')
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty())
        .collect()
}

/// Parsea la respuesta v2 → mapa quote→rate. Filas: {date,base,quote,rate}.
pub fn parse_rates_v2(body: &serde_json::Value) -> Result<HashMap<String, f64>, String> {
    let arr = body.as_array().ok_or("frankfurter v2: expected array")?;
    let mut out = HashMap::new();
    for row in arr {
        let quote = row
            .get("quote")
            .and_then(|q| q.as_str())
            .ok_or("frankfurter v2: missing quote")?;
        let rate = row
            .get("rate")
            .and_then(|r| r.as_f64())
            .ok_or("frankfurter v2: missing rate")?;
        out.insert(quote.to_uppercase(), rate);
    }
    if out.is_empty() {
        return Err("frankfurter v2: empty rates".to_string());
    }
    Ok(out)
}

async fn fetch_rates() -> Result<HashMap<String, f64>, String> {
    let q = quotes().join(",");
    let body = http_get_json(&format!("{}{}", V2_URL, q)).await?;
    parse_rates_v2(&body)
}

#[async_trait::async_trait]
impl Oracle for FxFrankfurter {
    fn id(&self) -> &'static str {
        "fx_frankfurter"
    }
    fn domain(&self) -> DomainType {
        DomainType::Finance
    }
    fn env_key(&self) -> &'static str {
        "FX"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_FX_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_FX_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let rates = match fetch_rates().await {
            Ok(r) => r,
            Err(e) => {
                warn_skip(self.id(), "frankfurter rates fetch", &e);
                return Vec::new();
            }
        };
        rates
            .into_iter()
            .map(|(quote, rate)| {
                let mut features = HashMap::new();
                features.insert("reference_rate".to_string(), rate);
                let mut meta = HashMap::new();
                meta.insert("pair".to_string(), format!("USD{}", quote));
                meta.insert("base".to_string(), "USD".to_string());
                meta.insert("quote".to_string(), quote.clone());
                PredictionSpec {
                    key: quote,
                    reference_value: rate,
                    features,
                    meta,
                    resolve_at: None,
                }
            })
            .collect()
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let quote = meta_get(pending, "quote")
            .map(|s| s.to_uppercase())
            .ok_or("fx: missing meta.quote")?;
        let rates = fetch_rates().await.inspect_err(|e| {
            log_resolve_err(self.id(), pending, e);
        })?;
        let current = *rates
            .get(&quote)
            .ok_or_else(|| format!("fx: quote {} not in response", quote))?;
        pct_return(pending.reference_value, current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "tipo de cambio no se mueve" = 0% retorno.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_v2_array() {
        let body = serde_json::json!([
            {"date":"2026-11-19","base":"USD","quote":"EUR","rate":0.91066},
            {"date":"2026-11-19","base":"USD","quote":"JPY","rate":159.48},
        ]);
        let rates = parse_rates_v2(&body).unwrap();
        assert_eq!(rates["EUR"], 0.91066);
        assert_eq!(rates["JPY"], 159.48);
    }

    #[test]
    fn rejects_non_array() {
        assert!(parse_rates_v2(&serde_json::json!({"rates":{}})).is_err());
    }

    #[test]
    fn pct_return_math() {
        assert!((pct_return(100.0, 101.0).unwrap() - 1.0).abs() < 1e-9);
        assert!(pct_return(0.0, 1.0).is_err());
    }
}
