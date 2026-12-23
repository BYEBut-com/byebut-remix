//! Oracle: `finance_coingecko` — retornos % de crypto majors en USD
//! (CoinGecko public API, sin key, ~5-30 req/min según IP).
//!
//! Endpoint: `api.coingecko.com/api/v3/simple/price
//!   ?ids={ids}&vs_currencies=usd`
//! → `{"ethereum":{"usd":1426.94}, ...}`
//!
//! Scalar: retorno % precio en la ventana predict→resolve
//! (`actual = (price_now - reference) / reference * 100`), mismo
//! espacio que `finance_binance_btc` — el ensemble aprende retornos
//! crypto cross-venue.
//!
//! Diseño: una spec por activo por generación. Delay default 6h
//! (CoinGecko rate-limit por IP compartida — no martillear).
//! reference_value = precio spot al predecir.
//! DomainType::Finance.
//!
//! Config: `BYEBUT_ORACLE_COINGECKO_ENABLED`, `BYEBUT_COINGECKO_IDS`
//! (default "ethereum,solana"), `BYEBUT_COINGECKO_DELAY_SECS` (21600),
//! `BYEBUT_COINGECKO_MIN_INTERVAL_SECS` (21600), `BYEBUT_COINGECKO_BASE`.

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, pct_return, warn_skip, Oracle,
    PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://api.coingecko.com/api/v3";

pub struct FinanceCoingecko;

fn base() -> String {
    env_string("BYEBUT_COINGECKO_BASE", DEFAULT_BASE)
}

fn ids() -> Vec<String> {
    env_string("BYEBUT_COINGECKO_IDS", "ethereum,solana")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// GET simple/price para los ids dados → mapa id→precio USD.
pub async fn fetch_prices(asset_ids: &[String]) -> Result<HashMap<String, f64>, String> {
    let joined = asset_ids.join(",");
    let url = format!("{}/simple/price?ids={}&vs_currencies=usd", base(), joined);
    let body = http_get_json(&url).await?;
    let mut out = HashMap::new();
    let Some(obj) = body.as_object() else {
        return Err("coingecko: response is not an object".to_string());
    };
    for (id, entry) in obj {
        if let Some(p) = entry.get("usd").and_then(|v| v.as_f64()) {
            if p.is_finite() && p > 0.0 {
                out.insert(id.clone(), p);
            }
        }
    }
    Ok(out)
}

#[async_trait::async_trait]
impl Oracle for FinanceCoingecko {
    fn id(&self) -> &'static str {
        "finance_coingecko"
    }

    fn domain(&self) -> DomainType {
        DomainType::Finance
    }

    fn env_key(&self) -> &'static str {
        "COINGECKO"
    }

    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_COINGECKO_DELAY_SECS", 21600)
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_COINGECKO_MIN_INTERVAL_SECS").unwrap_or(21600))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let asset_ids = ids();
        if asset_ids.is_empty() {
            return Vec::new();
        }
        let prices = match fetch_prices(&asset_ids).await {
            Ok(p) => p,
            Err(e) => {
                warn_skip(self.id(), "coingecko price fetch", &e);
                return Vec::new();
            }
        };
        let mut specs = Vec::new();
        for id in &asset_ids {
            let Some(price) = prices.get(id).copied() else {
                continue;
            };
            let mut features = HashMap::new();
            features.insert("reference_price".to_string(), price);
            features.insert("oracle_kind".to_string(), 2.0); // coingecko
            let mut meta = HashMap::new();
            meta.insert("asset".to_string(), id.clone());
            meta.insert("venue".to_string(), "coingecko".to_string());
            specs.push(PredictionSpec {
                key: id.clone(),
                reference_value: price,
                features,
                meta,
                resolve_at: None,
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let asset = pending
            .meta
            .get("asset")
            .cloned()
            .ok_or("coingecko: missing meta.asset")?;
        let prices = fetch_prices(&[asset.clone()]).await?;
        let current = prices
            .get(&asset)
            .copied()
            .ok_or_else(|| format!("coingecko: no price for {}", asset))?;
        pct_return(pending.reference_value, current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "precio no se mueve" = 0% retorno.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_price_map() {
        let body = serde_json::json!({
            "ethereum": {"usd": 1426.94},
            "solana": {"usd": 137.5}
        });
        let obj = body.as_object().unwrap();
        let mut out = HashMap::new();
        for (id, entry) in obj {
            if let Some(p) = entry.get("usd").and_then(|v| v.as_f64()) {
                out.insert(id.clone(), p);
            }
        }
        assert_eq!(out.get("ethereum"), Some(&1426.94));
        assert_eq!(out.get("solana"), Some(&137.5));
    }
}
