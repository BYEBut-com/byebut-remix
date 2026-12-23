//! Oráculos UY — indicadores económicos locales (fase C4 extendida de
//! `docs/ORACLE_INTELLIGENCE_SPEC.md`).
//!
//! Fuente única: `https://datosuruguay.com/api/v1/<indicator>` — API
//! JSON pública que espeja organismos uruguayos (BCU, INE), licencia
//! CC-BY-4.0, cache 15min, rate-limit 20req/10s + 300req/h. Misma forma
//! de respuesta que `bcu_uyu`: `{"data":[{"date","series","value"}],
//! "meta":{"last_updated",...}}` ordenada desc por fecha — la primera
//! aparición de cada `series` es la más reciente.
//!
//! Scalar (convención del grid): retorno % del nivel entre predict y
//! resolve — `pct_return(reference, actual)`. Para series que son
//! TASAS (desempleo, TPM) el retorno % del nivel es una métrica
//! consistente aunque no sea "puntos porcentuales" — declarado en
//! `meta.unit` para que el consumidor lo sepa.
//!
//! Oráculos:
//! - `uy_ine_inflation` — IPC (INE): annual_12m_total_country,
//!   monthly_total_country (env BYEBUT_ORACLE_UYINFL_SERIES).
//! - `uy_ine_labor` — mercado laboral (INE): unemployment_rate,
//!   employment_rate, activity_rate.
//! - `uy_bcu_tpm` — tasa de política monetaria (BCU): rate.
//! - `uy_bcu_gdp` — PIB nominal (BCU, quarterly): nominal.
//!
//! DGI/Agesic/datos.gub.uy/MercadoPago: N/A honesto — no exponen
//! series de indicadores machine-readable con este patrón (DGI y
//! Agesic publican datasets/documentos, no feeds de indicadores;
//! Mercado Pago no tiene API pública de actividad). Declarado en la
//! spec, no simulado.

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, log_resolve_err, meta_get, pct_return,
    warn_skip, Oracle, PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const API_BASE: &str = "https://datosuruguay.com/api/v1/";

/// Último punto por serie: (value, date del punto, last_updated meta).
#[derive(Debug, Clone)]
pub struct SeriesPoint {
    pub value: f64,
    pub date: String,
    pub last_updated: String,
}

/// GET genérico del patrón datosuruguay → mapa series→último punto.
pub async fn fetch_latest_series(path: &str) -> Result<HashMap<String, SeriesPoint>, String> {
    let body = http_get_json(&format!("{}{}?limit=200", API_BASE, path)).await?;
    parse_latest_series(&body)
}

/// Parsea `{data:[{date,series,value}],meta:{last_updated}}` → último
/// punto por serie (primera aparición = más reciente, orden desc).
pub fn parse_latest_series(
    body: &serde_json::Value,
) -> Result<HashMap<String, SeriesPoint>, String> {
    let data = body
        .get("data")
        .and_then(|d| d.as_array())
        .ok_or("uy indicator: missing data array")?;
    let last_updated = body
        .pointer("/meta/last_updated")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let mut out: HashMap<String, SeriesPoint> = HashMap::new();
    for row in data {
        let series = row
            .get("series")
            .and_then(|s| s.as_str())
            .ok_or("uy indicator: row missing series")?;
        let value = row
            .get("value")
            .and_then(|v| v.as_f64())
            .ok_or("uy indicator: row missing value")?;
        let date = row
            .get("date")
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .to_string();
        out.entry(series.to_string()).or_insert(SeriesPoint {
            value,
            date,
            last_updated: last_updated.clone(),
        });
    }
    if out.is_empty() {
        return Err("uy indicator: empty series".to_string());
    }
    Ok(out)
}

/// Config por oráculo: path del endpoint + series a trackear + delays.
struct UyOracleSpec {
    id: &'static str,
    env_key: &'static str,
    path: &'static str,
    domain: DomainType,
    /// env var con la lista de series (default).
    series_env: &'static str,
    series_default: &'static str,
    delay_default: i64,
    min_interval_default: u64,
}

fn series_list(spec: &UyOracleSpec) -> Vec<String> {
    env_string(spec.series_env, spec.series_default)
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// predict/resolve genéricos: una PredictionSpec por serie configurada.
async fn predict_series(spec: &UyOracleSpec) -> Vec<PredictionSpec> {
    let rates = match fetch_latest_series(spec.path).await {
        Ok(r) => r,
        Err(e) => {
            warn_skip(spec.id, "uy indicator fetch", &e);
            return Vec::new();
        }
    };
    series_list(spec)
        .into_iter()
        .filter_map(|s| {
            let p = rates.get(&s)?;
            let mut features = HashMap::new();
            features.insert("reference_value".to_string(), p.value);
            let mut meta = HashMap::new();
            meta.insert("series".to_string(), s.clone());
            meta.insert("point_date".to_string(), p.date.clone());
            meta.insert("freshness".to_string(), p.last_updated.clone());
            Some(PredictionSpec {
                key: s,
                reference_value: p.value,
                features,
                meta,
                resolve_at: None,
            })
        })
        .collect()
}

async fn resolve_series(spec: &UyOracleSpec, pending: &PendingOutcome) -> Result<f64, String> {
    let series = meta_get(pending, "series")
        .map(|s| s.to_string())
        .ok_or_else(|| format!("{}: missing meta.series", spec.id))?;
    let rates = fetch_latest_series(spec.path).await.inspect_err(|e| {
        log_resolve_err(spec.id, pending, e);
    })?;
    let current = rates
        .get(&series)
        .ok_or_else(|| format!("{}: series {} not in response", spec.id, series))?;
    pct_return(pending.reference_value, current.value)
}

macro_rules! uy_oracle {
    ($name:ident, $spec:expr) => {
        pub struct $name;
        #[async_trait::async_trait]
        impl Oracle for $name {
            fn id(&self) -> &'static str {
                $spec.id
            }
            fn domain(&self) -> DomainType {
                $spec.domain
            }
            fn env_key(&self) -> &'static str {
                $spec.env_key
            }
            fn delay_secs(&self) -> i64 {
                env_i64(
                    &format!("BYEBUT_ORACLE_{}_DELAY_SECS", $spec.env_key),
                    $spec.delay_default,
                )
            }
            fn min_create_interval_secs(&self) -> Option<u64> {
                Some(
                    env_opt_u64(&format!(
                        "BYEBUT_ORACLE_{}_MIN_INTERVAL_SECS",
                        $spec.env_key
                    ))
                    .unwrap_or($spec.min_interval_default),
                )
            }
            async fn predict(&self) -> Vec<PredictionSpec> {
                predict_series(&$spec).await
            }
            async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
                resolve_series(&$spec, pending).await
            }
            fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
                // Baseline "indicador no se mueve" = 0% retorno.
                Some(0.0)
            }
        }
    };
}

const INFLATION: UyOracleSpec = UyOracleSpec {
    id: "uy_ine_inflation",
    env_key: "UYINFL",
    path: "inflation",
    domain: DomainType::Economics,
    series_env: "BYEBUT_ORACLE_UYINFL_SERIES",
    series_default: "annual_12m_total_country,monthly_total_country",
    delay_default: 2_592_000,      // 30 días — dato mensual
    min_interval_default: 1_296_000, // ~15 días
};

const LABOR: UyOracleSpec = UyOracleSpec {
    id: "uy_ine_labor",
    env_key: "UYLABOR",
    path: "labor-statistics",
    domain: DomainType::Economics,
    series_env: "BYEBUT_ORACLE_UYLABOR_SERIES",
    series_default: "unemployment_rate,employment_rate,activity_rate",
    delay_default: 2_592_000,        // 30 días — dato mensual
    min_interval_default: 1_296_000,
};

const TPM: UyOracleSpec = UyOracleSpec {
    id: "uy_bcu_tpm",
    env_key: "UYTPM",
    path: "monetary-policy-rate",
    domain: DomainType::Economics,
    series_env: "BYEBUT_ORACLE_UYTPM_SERIES",
    series_default: "rate",
    delay_default: 2_592_000,   // 30 días — decisión irregular del COPOM
    min_interval_default: 604_800, // 7 días
};

const GDP: UyOracleSpec = UyOracleSpec {
    id: "uy_bcu_gdp",
    env_key: "UYGDP",
    path: "gdp",
    domain: DomainType::Economics,
    series_env: "BYEBUT_ORACLE_UYGDP_SERIES",
    // Solo `nominal` (UYU millones, siempre >0 → pct_return válido).
    // `annual_12m` puede ser negativo → pct_return no aplica.
    series_default: "nominal",
    delay_default: 10_368_000,     // 120 días — dato trimestral
    min_interval_default: 5_184_000, // ~60 días
};

uy_oracle!(UyIneInflation, INFLATION);
uy_oracle!(UyIneLabor, LABOR);
uy_oracle!(UyBcuTpm, TPM);
uy_oracle!(UyBcuGdp, GDP);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_latest_per_series_with_dates() {
        let body = serde_json::json!({
            "data": [
                {"date":"2026-10-01","series":"unemployment_rate","value":6.5},
                {"date":"2026-10-01","series":"employment_rate","value":59.8},
                {"date":"2026-09-01","series":"unemployment_rate","value":7.1},
            ],
            "meta": {"last_updated":"2026-10-15","source":"INE"}
        });
        let s = parse_latest_series(&body).unwrap();
        assert_eq!(s["unemployment_rate"].value, 6.5); // más reciente gana
        assert_eq!(s["unemployment_rate"].date, "2026-10-01");
        assert_eq!(s["unemployment_rate"].last_updated, "2026-10-15");
        assert_eq!(s["employment_rate"].value, 59.8);
    }

    #[test]
    fn rejects_empty() {
        assert!(parse_latest_series(&serde_json::json!({"data":[]})).is_err());
    }
}
