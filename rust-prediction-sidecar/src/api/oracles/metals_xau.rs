//! Oracle: `metals_xau` — spot metals vía xaus.com (sin key, ~60s cache).
//!
//! Endpoint: `https://xaus.com/api/v1/spot?currency=usd`
//! → `{"xau":{"price":3727.05,...}, "silver_usd_oz":45.055, ...}`
//!
//! Scalar: **retorno % intradía** igual que binance:
//! `actual = (price_now - reference) / reference * 100` (USD/troy oz).
//! Instancias: `XAUUSD` (oro) siempre; `XAGUSD` (plata) si el endpoint
//! expone `silver_usd_oz`. reference_value = spot al predecir.
//! DomainType::Finance. Delay default 3600s.
//!
//! Config: `BYEBUT_ORACLE_METALS_ENABLED`, `BYEBUT_ORACLE_METALS_DELAY_SECS`,
//! `BYEBUT_ORACLE_METALS_MIN_INTERVAL_SECS` (default 3600).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, http_get_json, pct_return, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const SPOT_URL: &str = "https://xaus.com/api/v1/spot?currency=usd";

pub struct MetalsXau;

/// Precios spot parseados: clave "XAUUSD"/"XAGUSD" → USD por onza troy.
pub fn parse_spot(body: &serde_json::Value) -> Result<HashMap<String, f64>, String> {
    let mut out = HashMap::new();
    if let Some(p) = body
        .get("xau")
        .and_then(|x| x.get("price"))
        .and_then(|p| p.as_f64())
    {
        out.insert("XAUUSD".to_string(), p);
    }
    // Fallback: campo raíz spot_usd_oz si falta xau.price.
    if !out.contains_key("XAUUSD") {
        if let Some(p) = body.get("spot_usd_oz").and_then(|p| p.as_f64()) {
            out.insert("XAUUSD".to_string(), p);
        }
    }
    if let Some(p) = body.get("silver_usd_oz").and_then(|p| p.as_f64()) {
        out.insert("XAGUSD".to_string(), p);
    }
    if out.is_empty() {
        return Err("xaus: no metal prices in response".to_string());
    }
    Ok(out)
}

async fn fetch_spot() -> Result<HashMap<String, f64>, String> {
    let body = http_get_json(SPOT_URL).await?;
    parse_spot(&body)
}

#[async_trait::async_trait]
impl Oracle for MetalsXau {
    fn id(&self) -> &'static str {
        "metals_xau"
    }
    fn domain(&self) -> DomainType {
        DomainType::Finance
    }
    fn env_key(&self) -> &'static str {
        "METALS"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_METALS_DELAY_SECS", 3600)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_METALS_MIN_INTERVAL_SECS").unwrap_or(3600))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let prices = match fetch_spot().await {
            Ok(p) => p,
            Err(e) => {
                warn_skip(self.id(), "xaus spot fetch", &e);
                return Vec::new();
            }
        };
        prices
            .into_iter()
            .map(|(symbol, price)| {
                let mut features = HashMap::new();
                features.insert("reference_price".to_string(), price);
                let mut meta = HashMap::new();
                meta.insert("symbol".to_string(), symbol.clone());
                meta.insert("unit".to_string(), "USD_per_troy_oz".to_string());
                PredictionSpec {
                    key: symbol,
                    reference_value: price,
                    features,
                    meta,
                    resolve_at: None,
                }
            })
            .collect()
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let symbol = pending
            .meta
            .get("symbol")
            .cloned()
            .unwrap_or_else(|| "XAUUSD".to_string());
        let prices = fetch_spot().await?;
        let current = *prices
            .get(&symbol)
            .ok_or_else(|| format!("metals: {} not in spot response", symbol))?;
        pct_return(pending.reference_value, current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "metal no se mueve" = 0% retorno.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_xau_and_xag() {
        let body = serde_json::json!({
            "xau": {"price": 3727.05, "currency": "USD"},
            "silver_usd_oz": 45.055,
            "gold_silver_ratio": 82.72
        });
        let m = parse_spot(&body).unwrap();
        assert_eq!(m["XAUUSD"], 3727.05);
        assert_eq!(m["XAGUSD"], 45.055);
    }

    #[test]
    fn fallback_spot_usd_oz() {
        let body = serde_json::json!({"spot_usd_oz": 3700.0});
        let m = parse_spot(&body).unwrap();
        assert_eq!(m["XAUUSD"], 3700.0);
        assert!(!m.contains_key("XAGUSD"));
    }

    #[test]
    fn empty_body_errors() {
        assert!(parse_spot(&serde_json::json!({})).is_err());
    }
}
