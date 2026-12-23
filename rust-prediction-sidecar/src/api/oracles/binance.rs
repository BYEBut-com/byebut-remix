//! Oracle: Binance BTC/USDT (legacy, pre-grid).
//!
//! Scalar: retorno % del precio en la ventana predict→resolve
//! (`actual = (price_now - reference) / reference * 100`).
//! reference_value = precio spot al predecir. DomainType::Finance.
//! Registros históricos tienen `oracle="binance_BTCUSDT"` sin oracle_id —
//! `matches_legacy` los sigue resolviendo.

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_string, http_get_json, pct_return, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const BINANCE_TICKER_URL: &str = "https://api.binance.com/api/v3/ticker/price";

pub struct BinanceBtc;

fn symbol() -> String {
    env_string("BYEBUT_BINANCE_SYMBOL", "BTCUSDT")
}

/// Delay default histórico: 900s (15min), global `BYEBUT_ORACLE_DELAY_SECS`.
pub async fn binance_price(sym: &str) -> Result<f64, String> {
    let url = format!("{}?symbol={}", BINANCE_TICKER_URL, sym);
    let body = http_get_json(&url).await?;
    body.get("price")
        .and_then(|p| p.as_str())
        .and_then(|s| s.parse::<f64>().ok())
        .ok_or_else(|| "binance: missing price".to_string())
}

#[async_trait::async_trait]
impl Oracle for BinanceBtc {
    fn id(&self) -> &'static str {
        "finance_binance_btc"
    }
    fn domain(&self) -> DomainType {
        DomainType::Finance
    }
    fn env_key(&self) -> &'static str {
        "BINANCE"
    }
    fn delay_secs(&self) -> i64 {
        // Compat: el delay histórico venía de BYEBUT_ORACLE_DELAY_SECS.
        std::env::var("BYEBUT_ORACLE_BINANCE_DELAY_SECS")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .or_else(|| {
                std::env::var("BYEBUT_ORACLE_DELAY_SECS")
                    .ok()
                    .and_then(|v| v.parse::<i64>().ok())
            })
            .unwrap_or(900)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        // Comportamiento histórico: una predicción por ciclo del scheduler.
        None
    }
    fn matches_legacy(&self, oracle_label: &str) -> bool {
        oracle_label.starts_with("binance_")
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let sym = symbol();
        let price = match binance_price(&sym).await {
            Ok(p) => p,
            Err(e) => {
                warn_skip(self.id(), "binance price fetch", &e);
                return Vec::new();
            }
        };
        let mut features = HashMap::new();
        features.insert("reference_price".to_string(), price);
        features.insert("oracle_kind".to_string(), 1.0); // binance (legado)
        let mut meta = HashMap::new();
        meta.insert("symbol".to_string(), sym.clone());
        meta.insert("venue".to_string(), "binance".to_string());
        vec![PredictionSpec {
            key: sym,
            reference_value: price,
            features,
            meta,
            resolve_at: None,
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let sym = pending.meta.get("symbol").cloned().unwrap_or_else(symbol);
        let current = binance_price(&sym).await?;
        pct_return(pending.reference_value, current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "precio no se mueve" = 0% retorno (espacio pct_return).
        Some(0.0)
    }
}

/// Delay global histórico (usado por el engine como fallback informativo).
pub fn legacy_delay_secs() -> i64 {
    env_i64("BYEBUT_ORACLE_DELAY_SECS", 900)
}
