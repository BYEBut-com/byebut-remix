//! Oracle: `indices_stooq` — índices/FX EOD (Stooq, sin key).
//!
//! Endpoint documentado: `stooq.com/q/l/?s={symbols}&f=sd2t2ohlcv&h&e=csv`
//! → CSV con una fila por símbolo (Symbol,Date,Time,Open,...,Close,Volume).
//!
//! Scalar: **retorno % diario** = `(close_now - reference) / reference * 100`
//! donde reference = último Close al predecir. Delay default 86400s (EOD).
//! DomainType::Finance.
//!
//! DEVIATION (2026-11-19): el endpoint `/q/l/` devuelve "page does not
//! exist"/HTML desde esta fecha (protección anti-bot / posible migración).
//! El oráculo está implementado y es fail-soft: si Stooq no responde CSV
//! válido, `predict`/`resolve` devuelven Err y el ciclo se salta. Si el
//! endpoint vuelve o se apunta `BYEBUT_ORACLE_STOOQ_BASE` a un mirror,
//! funciona sin cambios. Alternativa histórica `/q/d/l/?s={sym}&i=d`
//! también está detrás de challenge JS.
//!
//! Config: `BYEBUT_ORACLE_STOOQ_ENABLED`, `BYEBUT_ORACLE_STOOQ_DELAY_SECS`,
//! `BYEBUT_ORACLE_STOOQ_MIN_INTERVAL_SECS` (default 43200),
//! `BYEBUT_ORACLE_STOOQ_SYMBOLS` (default "^spx,^ndq,^dji,^nkx,eurusd"),
//! `BYEBUT_ORACLE_STOOQ_BASE` (default "https://stooq.com/q/l/").

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_text, pct_return, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

pub struct IndicesStooq;

fn symbols() -> Vec<String> {
    env_string("BYEBUT_ORACLE_STOOQ_SYMBOLS", "^spx,^ndq,^dji,^nkx,eurusd")
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect()
}

fn base_url() -> String {
    env_string("BYEBUT_ORACLE_STOOQ_BASE", "https://stooq.com/q/l/")
}

/// URL-encode mínimo: `^` → %5E (el resto de símbolos stooq es seguro).
pub fn encode_symbol(sym: &str) -> String {
    sym.replace('^', "%5E")
}

/// Parsea el CSV de Stooq → mapa symbol→close (último close por símbolo).
/// Columnas por header: Symbol,Date,Time,Open,High,Low,Close,Volume.
/// Fila de ejemplo: `^spx,2026-11-19,16:00:00,...,6850.5,...`
/// Detecta no-CSV (HTML del rate-limit) → Err.
pub fn parse_stooq_csv(csv: &str) -> Result<HashMap<String, f64>, String> {
    let mut lines = csv.lines();
    let header = lines.next().ok_or("stooq: empty response")?;
    if header.starts_with('<') || !header.to_lowercase().contains("close") {
        return Err(format!(
            "stooq: non-CSV response (rate limit/moved?): {:.120}",
            header
        ));
    }
    let cols: Vec<String> = header
        .split(',')
        .map(|c| c.trim().trim_matches('"').to_lowercase())
        .collect();
    let sym_idx = cols.iter().position(|c| c == "symbol").unwrap_or(0);
    let close_idx = cols
        .iter()
        .position(|c| c == "close")
        .ok_or("stooq: no Close column")?;
    let mut out: HashMap<String, f64> = HashMap::new();
    for line in lines {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let fields: Vec<&str> = line.split(',').collect();
        if fields.len() <= close_idx.max(sym_idx) {
            continue;
        }
        let sym = fields[sym_idx].trim().trim_matches('"').to_lowercase();
        if let Ok(close) = fields[close_idx].trim().trim_matches('"').parse::<f64>() {
            if close > 0.0 {
                out.insert(sym, close);
            }
        }
    }
    if out.is_empty() {
        return Err("stooq: no rows parsed".to_string());
    }
    Ok(out)
}

async fn fetch_closes() -> Result<HashMap<String, f64>, String> {
    let syms: Vec<String> = symbols().iter().map(|s| encode_symbol(s)).collect();
    let url = format!("{}?s={}&f=sd2t2ohlcv&h&e=csv", base_url(), syms.join(","));
    let csv = http_get_text(&url).await?;
    parse_stooq_csv(&csv)
}

#[async_trait::async_trait]
impl Oracle for IndicesStooq {
    fn id(&self) -> &'static str {
        "indices_stooq"
    }
    fn domain(&self) -> DomainType {
        DomainType::Finance
    }
    fn env_key(&self) -> &'static str {
        "STOOQ"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_STOOQ_DELAY_SECS", 86400)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_STOOQ_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let closes = match fetch_closes().await {
            Ok(c) => c,
            Err(e) => {
                warn_skip(self.id(), "stooq fetch", &e);
                return Vec::new();
            }
        };
        closes
            .into_iter()
            .map(|(symbol, close)| {
                let mut features = HashMap::new();
                features.insert("reference_close".to_string(), close);
                let mut meta = HashMap::new();
                meta.insert("symbol".to_string(), symbol.clone());
                meta.insert("venue".to_string(), "stooq".to_string());
                PredictionSpec {
                    key: symbol.clone(),
                    reference_value: close,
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
            .unwrap_or_else(|| "^spx".to_string());
        let closes = fetch_closes().await?;
        // El CSV devuelve el símbolo tal cual vino en `s=` (case/encoding).
        let current = closes
            .get(&symbol)
            .or_else(|| closes.get(&symbol.to_uppercase()))
            .or_else(|| closes.get(&symbol.replace('%', "")))
            .copied()
            .ok_or_else(|| format!("stooq: symbol {} not in response", symbol))?;
        pct_return(pending.reference_value, current)
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // Baseline "índice no se mueve" = 0% retorno.
        Some(0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_csv_fixture() {
        let csv = "Symbol,Date,Time,Open,High,Low,Close,Volume\n\
                   ^spx,2026-11-19,16:00:00,6800,6860,6790,6850.5,\n\
                   eurusd,2026-11-19,23:59:00,1.16,1.17,1.15,1.165,\n";
        let m = parse_stooq_csv(csv).unwrap();
        assert_eq!(m["^spx"], 6850.5);
        assert_eq!(m["eurusd"], 1.165);
    }

    #[test]
    fn rejects_html_rate_limit() {
        let html =
            "<meta charset=utf-8><title>Stooq</title><center>The page you requested does not exist";
        assert!(parse_stooq_csv(html).is_err());
    }

    #[test]
    fn encodes_caret() {
        assert_eq!(encode_symbol("^spx"), "%5Espx");
        assert_eq!(encode_symbol("eurusd"), "eurusd");
    }
}
