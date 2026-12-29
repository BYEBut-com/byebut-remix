//! Oracle: `finance_binance_funding` — funding rate de futuros USDⓈ‑M de Binance.
//!
//! Endpoint: `GET {base}/fapi/v1/premiumIndex?symbol={SYM}`
//! ```json
//! {"symbol":"BTCUSDT","markPrice":"30000.0","lastFundingRate":"0.0001",...}
//! ```
//! `lastFundingRate` es una fracción (0.0001 = 0.01 % por período de 8 h).
//! El *scalar* es el nivel en %: `funding_pct = lastFundingRate * 100`.
//!
//! Configuración vía variables de entorno:
//! - `BYEBUT_BINANCE_FUNDING_BASE` (default `https://fapi.binance.com`)
//! - `BYEBUT_BINANCE_FUNDING_SYMBOL` (default `BTCUSDT`)
//! - `BYEBUT_ORACLE_BINANCE_FUNDING_DELAY_SECS` (default 14400 s)
//! - `BYEBUT_ORACLE_BINANCE_FUNDING_MIN_INTERVAL_SECS` (default 14400 s)
//!
//! El oracle genera una única `PredictionSpec` con:
//! - `key = "funding_rate"`
//! - `reference_value = funding_pct` (valor al predecir)
//! - `features` incluye `funding_pct` y opcionalmente `mark_price`
//! - `meta` contiene `venue`, `symbol` y `product`.
//!
//! `resolve()` vuelve a consultar Binance y devuelve el `funding_pct` actual.
//! `scalar_prediction()` devuelve el valor persistido (`reference_value`).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://fapi.binance.com";

pub struct FinanceBinanceFunding;

/// URL base configurable vía `BYEBUT_BINANCE_FUNDING_BASE`.
fn base() -> String {
    env_string("BYEBUT_BINANCE_FUNDING_BASE", DEFAULT_BASE)
}

/// Símbolo negociado configurable vía `BYEBUT_BINANCE_FUNDING_SYMBOL`.
fn symbol() -> String {
    env_string("BYEBUT_BINANCE_FUNDING_SYMBOL", "BTCUSDT")
}

/// Parseo puro de la respuesta JSON de Binance.
/// Devuelve `(funding_pct, mark_price_opt)`.
fn parse_funding(body: &serde_json::Value) -> Result<(f64, Option<f64>), String> {
    // `lastFundingRate` es obligatoria.
    let rate_str = body
        .get("lastFundingRate")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing lastFundingRate".to_string())?;
    let rate = rate_str
        .parse::<f64>()
        .map_err(|e| format!("invalid lastFundingRate: {e}"))?;
    let funding_pct = rate * 100.0;

    // `markPrice` es opcional, pero útil como feature.
    let mark_price = body
        .get("markPrice")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<f64>().ok());

    Ok((funding_pct, mark_price))
}

/// Obtiene el funding actual (en %) y el mark price opcional.
async fn fetch_funding() -> Result<(f64, Option<f64>), String> {
    let url = format!("{}/fapi/v1/premiumIndex?symbol={}", base(), symbol());
    let body = http_get_json(&url).await?;
    parse_funding(&body)
}

#[async_trait::async_trait]
impl Oracle for FinanceBinanceFunding {
    fn id(&self) -> &'static str {
        "finance_binance_funding"
    }

    fn domain(&self) -> DomainType {
        DomainType::Finance
    }

    fn env_key(&self) -> &'static str {
        "BINANCE_FUNDING"
    }

    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_BINANCE_FUNDING_DELAY_SECS", 14400)
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(
            env_opt_u64("BYEBUT_ORACLE_BINANCE_FUNDING_MIN_INTERVAL_SECS")
                .unwrap_or(14400),
        )
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let (funding_pct, mark_price) = match fetch_funding().await {
            Ok(v) => v,
            Err(e) => {
                warn_skip(self.id(), "binance funding fetch", &e);
                return Vec::new();
            }
        };

        let mut features = HashMap::new();
        features.insert("funding_pct".to_string(), funding_pct);
        if let Some(mp) = mark_price {
            features.insert("mark_price".to_string(), mp);
        }
        // Tipo de oracle arbitrario, útil para depuración.
        features.insert("oracle_kind".to_string(), 4.0);

        let mut meta = HashMap::new();
        meta.insert("venue".to_string(), "binance_futures".to_string());
        meta.insert("symbol".to_string(), symbol());
        meta.insert("product".to_string(), "usd_m_perpetual".to_string());

        vec![PredictionSpec {
            key: "funding_rate".to_string(),
            reference_value: funding_pct,
            features,
            meta,
            resolve_at: None,
        }]
    }

    async fn resolve(&self, _pending: &PendingOutcome) -> Result<f64, String> {
        let (funding_pct, _) = fetch_funding().await?;
        Ok(funding_pct)
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Métrica de nivel: persistimos el valor al predecir.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::env;

    #[test]
    fn parse_funding_success() {
        let body = json!({
            "symbol": "BTCUSDT",
            "lastFundingRate": "0.0001",
            "markPrice": "30000.5"
        });
        let (pct, mp) = parse_funding(&body).expect("parse should succeed");
        assert!((pct - 0.01).abs() < 1e-12);
        assert_eq!(mp, Some(30000.5));
    }

    #[test]
    fn parse_funding_missing_rate() {
        let body = json!({
            "symbol": "BTCUSDT",
            "markPrice": "30000.5"
        });
        let err = parse_funding(&body).unwrap_err();
        assert_eq!(err, "missing lastFundingRate");
    }

    #[test]
    fn env_symbol_override() {
        env::set_var("BYEBUT_BINANCE_FUNDING_SYMBOL", "ETHUSDT");
        assert_eq!(symbol(), "ETHUSDT");
        // Clean up to avoid side‑effects for other tests.
        env::remove_var("BYEBUT_BINANCE_FUNDING_SYMBOL");
    }

    #[tokio::test]
    async fn fetch_funding_handles_error() {
        // Simular un endpoint que devuelve un JSON sin `lastFundingRate`.
        // Usamos una URL que apunta a un host local que no existe; la llamada fallará.
        // En este caso, simplemente verificamos que el error se propaga.
        // (No queremos hacer peticiones reales en tests unitarios).
        let original_base = env::var("BYEBUT_BINANCE_FUNDING_BASE").ok();
        env::set_var("BYEBUT_BINANCE_FUNDING_BASE", "http://127.0.0.1:12345");
        let result = fetch_funding().await;
        assert!(result.is_err());
        if let Some(old) = original_base {
            env::set_var("BYEBUT_BINANCE_FUNDING_BASE", old);
        } else {
            env::remove_var("BYEBUT_BINANCE_FUNDING_BASE");
        }
    }
}