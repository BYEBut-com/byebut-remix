//! Oracle: `finance_binance_breadth` — amplitud del mercado spot de Binance.
//!
//! Endpoint: `GET {base}/api/v3/ticker/24hr` (sin `symbols` → todos los
//! pares en UNA llamada, array de ~2000 objetos con `priceChangePercent`
//! y `quoteVolume` como strings).
//!
//! Scalar: **nivel** 0–100 — % de los TOP_N pares `*USDT` (por
//! `quoteVolume`) con `priceChangePercent > 0` en 24h. NO es retorno %:
//! es una métrica de nivel, mismo patrón que oráculos de nivel existentes.
//! `reference_value` = breadth al predecir; `resolve()` devuelve el
//! breadth actual absoluto. `scalar_prediction` = persistencia
//! (`reference_value`) — baseline "el breadth no se movió".
//!
//! Filtros de universo: solo símbolos con sufijo `USDT`, excluyendo
//! tokensapalancados (BTCUPUSDT, BTCDOWNUSDT, *BULL*USDT, *BEAR*USDT).
//! reference_value = breadth al predecir. DomainType::Finance.
//!
//! Config: `BYEBUT_ORACLE_BINANCE_BREADTH_ENABLED` (env_key),
//! `BYEBUT_ORACLE_BINANCE_BREADTH_DELAY_SECS` (default 3600),
//! `BYEBUT_ORACLE_BINANCE_BREADTH_MIN_INTERVAL_SECS` (default 3600),
//! `BYEBUT_BINANCE_BREADTH_TOP_N` (default 100),
//! `BYEBUT_BINANCE_BREADTH_BASE` (default https://api.binance.com).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://api.binance.com";

pub struct FinanceBinanceBreadth;

fn base() -> String {
    env_string("BYEBUT_BINANCE_BREADTH_BASE", DEFAULT_BASE)
}

fn top_n() -> usize {
    env_opt_u64("BYEBUT_BINANCE_BREADTH_TOP_N")
        .map(|v| v as usize)
        .unwrap_or(100)
        .max(1)
}

/// Par elegible para el universo breadth: sufijo USDT y no token apalancado.
fn is_eligible_symbol(symbol: &str) -> bool {
    if !symbol.ends_with("USDT") {
        return false;
    }
    // Tokens apalancados/bull-bear de Binance: BTCUPUSDT, BTCDOWNUSDT,
    // BTCBULLUSDT, BTCBEARUSDT, y variantes con sufijo antes de USDT.
    let upper = symbol.to_ascii_uppercase();
    !(upper.contains("UPUSDT")
        || upper.contains("DOWNUSDT")
        || upper.contains("BULLUSDT")
        || upper.contains("BEARUSDT"))
}

/// Ticker 24hr mínimo necesario para el cálculo.
#[derive(Debug, Clone)]
pub struct Ticker24h {
    pub symbol: String,
    pub price_change_pct: f64,
    pub quote_volume: f64,
}

/// Parsea el array de `/api/v3/ticker/24hr` → tickers elegibles.
/// Fail-soft por fila: un ticker malformado se salta, no aborta.
pub fn parse_tickers_24h(body: &serde_json::Value) -> Vec<Ticker24h> {
    let Some(arr) = body.as_array() else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|t| {
            let symbol = t.get("symbol")?.as_str()?.to_string();
            if !is_eligible_symbol(&symbol) {
                return None;
            }
            let price_change_pct = t
                .get("priceChangePercent")
                .and_then(|v| v.as_str().or_else(|| v.as_f64().map(|_| "")))
                .and_then(|s| {
                    if s.is_empty() {
                        t.get("priceChangePercent")?.as_f64()
                    } else {
                        s.parse::<f64>().ok()
                    }
                })?;
            let quote_volume = t
                .get("quoteVolume")
                .and_then(|v| v.as_str().map(|s| s.parse::<f64>().ok()).flatten())
                .unwrap_or(0.0);
            Some(Ticker24h {
                symbol,
                price_change_pct,
                quote_volume,
            })
        })
        .collect()
}

/// Breadth 0–100: % de los `top_n` por quoteVolume con cambio 24h > 0.
/// Menos tickers que top_n → usa los disponibles. Vacío → 0.0.
pub fn compute_breadth(tickers: &[Ticker24h], top_n: usize) -> f64 {
    if tickers.is_empty() || top_n == 0 {
        return 0.0;
    }
    let mut sorted: Vec<&Ticker24h> = tickers.iter().collect();
    sorted.sort_by(|a, b| {
        b.quote_volume
            .partial_cmp(&a.quote_volume)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let n = top_n.min(sorted.len());
    let up = sorted[..n]
        .iter()
        .filter(|t| t.price_change_pct > 0.0)
        .count();
    (up as f64 / n as f64) * 100.0
}

/// GET ticker/24hr completo → breadth actual.
pub async fn fetch_breadth() -> Result<f64, String> {
    let url = format!("{}/api/v3/ticker/24hr", base());
    let body = http_get_json(&url).await?;
    let tickers = parse_tickers_24h(&body);
    if tickers.is_empty() {
        return Err("binance breadth: no eligible USDT tickers".to_string());
    }
    Ok(compute_breadth(&tickers, top_n()))
}

#[async_trait::async_trait]
impl Oracle for FinanceBinanceBreadth {
    fn id(&self) -> &'static str {
        "finance_binance_breadth"
    }

    fn domain(&self) -> DomainType {
        DomainType::Finance
    }

    fn env_key(&self) -> &'static str {
        "BINANCE_BREADTH"
    }

    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_BINANCE_BREADTH_DELAY_SECS", 3600)
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(
            env_opt_u64("BYEBUT_ORACLE_BINANCE_BREADTH_MIN_INTERVAL_SECS").unwrap_or(3600),
        )
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let n = top_n();
        let breadth = match fetch_breadth().await {
            Ok(b) => b,
            Err(e) => {
                warn_skip(self.id(), "binance 24hr ticker fetch", &e);
                return Vec::new();
            }
        };
        let mut features = HashMap::new();
        features.insert("reference_breadth".to_string(), breadth);
        features.insert("oracle_kind".to_string(), 3.0); // binance breadth
        features.insert("top_n".to_string(), n as f64);
        let mut meta = HashMap::new();
        meta.insert("venue".to_string(), "binance".to_string());
        meta.insert("universe".to_string(), "binance_spot_usdt_topn".to_string());
        meta.insert("top_n".to_string(), n.to_string());
        vec![PredictionSpec {
            key: "market_breadth".to_string(),
            reference_value: breadth,
            features,
            meta,
            resolve_at: None,
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let _ = pending; // breadth es global: no depende de meta por instancia.
        fetch_breadth().await
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Métrica de nivel: baseline de persistencia = nivel al predecir.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ticker(symbol: &str, pct: &str, vol: &str) -> serde_json::Value {
        serde_json::json!({
            "symbol": symbol,
            "priceChangePercent": pct,
            "quoteVolume": vol
        })
    }

    #[test]
    fn parses_and_filters_universe() {
        let body = serde_json::json!([
            ticker("BTCUSDT", "1.5", "1000"),
            ticker("ETHUSDT", "-0.5", "900"),
            ticker("BTCUPUSDT", "9.9", "5000"),   // token apalancado → fuera
            ticker("SOLUSDT", "0.0", "800"),      // pct=0 → no sube
            ticker("EURUSDT", "0.1", "100"),      // no termina en USDT? sí termina — EURUSDT es par fiat/cripto, entra
            ticker("ETHBTC", "5.0", "99999")      // no USDT → fuera
        ]);
        let tickers = parse_tickers_24h(&body);
        let syms: Vec<&str> = tickers.iter().map(|t| t.symbol.as_str()).collect();
        assert!(syms.contains(&"BTCUSDT"));
        assert!(syms.contains(&"ETHUSDT"));
        assert!(syms.contains(&"SOLUSDT"));
        assert!(!syms.contains(&"BTCUPUSDT"));
        assert!(!syms.contains(&"ETHBTC"));
    }

    #[test]
    fn breadth_counts_top_n_by_volume() {
        // 4 tickers, top_n=2 → solo los 2 de mayor quoteVolume cuentan.
        let tickers = vec![
            Ticker24h { symbol: "AAAUSDT".into(), price_change_pct: 5.0, quote_volume: 10.0 },
            Ticker24h { symbol: "BBBUSDT".into(), price_change_pct: -1.0, quote_volume: 400.0 },
            Ticker24h { symbol: "CCCUSDT".into(), price_change_pct: 2.0, quote_volume: 300.0 },
            Ticker24h { symbol: "DDDUSDT".into(), price_change_pct: 9.0, quote_volume: 1.0 },
        ];
        // top 2 por volumen: BBB(-1) y CCC(+2) → 1/2 = 50%
        assert_eq!(compute_breadth(&tickers, 2), 50.0);
        // top 4: AAA+, BBB-, CCC+, DDD+ → 3/4 = 75%
        assert_eq!(compute_breadth(&tickers, 4), 75.0);
    }

    #[test]
    fn breadth_edges() {
        assert_eq!(compute_breadth(&[], 100), 0.0);
        let one = vec![Ticker24h {
            symbol: "X".into(),
            price_change_pct: 1.0,
            quote_volume: 1.0,
        }];
        // top_n > disponibles → usa los disponibles → 100%
        assert_eq!(compute_breadth(&one, 100), 100.0);
        assert_eq!(compute_breadth(&one, 0), 0.0);
    }

    #[test]
    fn non_array_body_yields_empty() {
        assert!(parse_tickers_24h(&serde_json::json!({"code": -1})).is_empty());
    }
}
