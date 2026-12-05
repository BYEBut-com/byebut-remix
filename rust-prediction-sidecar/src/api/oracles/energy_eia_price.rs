//! Oráculo de precio eléctrico retail (EIA) — ground truth para la dim
//! `energy_price_usd_mwh` en `DomainType::EnergySystems`.
//!
//! Fuente: EIA API v2 `electricity/retail-sales` (api.eia.gov — key
//! gratuita en https://www.eia.gov/opendata/, env `BYEBUT_EIA_API_KEY`).
//! Sin key → `predict()` devuelve vacío: no-op honesto, nunca inventa.
//!
//! UNIDADES (verificadas contra la doc de EIA v2): el campo `price`
//! viene en **cents/kWh** → USD/MWh = cents × 10
//! (1 ¢/kWh = 0.01 USD/kWh = 10 USD/MWh). Un error de unidad acá
//! envenena la dim `energy_price_usd_mwh` del learning engine.
//!
//! HONESTIDAD DE MERCADO: es precio RETAIL (incluye distribución y
//! cargos), NO PPA mayorista — sirve como benchmark de orden de
//! magnitud y señal de tendencia, no como precio de contrato.
//!
//! Semántica de resolve: el scalar `resolve()` devuelve el retorno %
//! vs `reference_value` (convención de oráculos de precio — viaja a la
//! dim `impact`); `resolve_outcomes()` devuelve el nivel absoluto en
//! USD/MWh para la dim propia `energy_price_usd_mwh`.

use crate::api::oracles::{
    env_i64, env_string, env_u64, http_get_json, meta_get, pct_return, warn_skip, Oracle,
    PendingOutcome, PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;
use std::collections::HashMap;

/// Una instancia por estado en `BYEBUT_EIA_PRICE_STATES`
/// (default "CA;TX;FL" — formato estado;estado;estado).
pub struct EnergyEiaPrice;

fn states() -> Vec<String> {
    env_string("BYEBUT_EIA_PRICE_STATES", "CA;TX;FL")
        .split(';')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// Último precio retail publicado del estado → (USD/MWh, period "YYYY-MM").
/// Fail-soft: Err en red, sin key o sin filas con price>0.
async fn latest_price_usd_mwh(state: &str) -> Result<(f64, String), String> {
    let key = env_string("BYEBUT_EIA_API_KEY", "");
    if key.trim().is_empty() {
        return Err("BYEBUT_EIA_API_KEY no configurada".to_string());
    }
    let url = format!(
        "https://api.eia.gov/v2/electricity/retail-sales/data/?api_key={key}\
         &frequency=monthly&data[0]=price&facets[stateid]={state}\
         &length=2&sort[0][column]=period&sort[0][direction]=desc"
    );
    let json = http_get_json(&url).await?;
    let rows = json
        .get("response")
        .and_then(|r| r.get("data"))
        .and_then(|d| d.as_array())
        .ok_or_else(|| "EIA: response.data ausente".to_string())?;
    for row in rows {
        let cents = row.get("price").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let period = row
            .get("period")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if cents > 0.0 {
            return Ok((cents * 10.0, period));
        }
    }
    Err(format!("EIA {state}: sin filas con price>0"))
}

#[async_trait::async_trait]
impl Oracle for EnergyEiaPrice {
    fn id(&self) -> &'static str {
        "energy_eia_price"
    }

    fn domain(&self) -> DomainType {
        DomainType::EnergySystems
    }

    fn env_key(&self) -> &'static str {
        "ENERGY_EIA_PRICE"
    }

    fn delay_secs(&self) -> i64 {
        // La serie es mensual → resolve a ~30 días.
        env_i64("ENERGY_EIA_PRICE_DELAY_SECS", 2_592_000)
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_u64("BYEBUT_EIA_PRICE_MIN_INTERVAL", 86_400))
    }

    fn outcome_dims(&self) -> &'static [&'static str] {
        &["energy_price_usd_mwh"]
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let mut specs = Vec::new();
        for state in states() {
            match latest_price_usd_mwh(&state).await {
                Ok((price, period)) => {
                    let mut features = HashMap::new();
                    // El precio actual ES el feature — el baseline de
                    // persistencia de EnergyBackend lo devuelve como
                    // `predicted` de la dim energy_price_usd_mwh.
                    features.insert("energy_price_usd_mwh".to_string(), price);

                    let mut meta = HashMap::new();
                    meta.insert("state".to_string(), state.clone());
                    meta.insert("period".to_string(), period);

                    specs.push(PredictionSpec {
                        key: format!("eia_price_{state}"),
                        reference_value: price,
                        features,
                        meta,
                        resolve_at: None,
                    });
                }
                Err(err) => warn_skip(self.id(), &state, &err),
            }
        }
        specs
    }

    async fn resolve(&self, p: &PendingOutcome) -> Result<f64, String> {
        let state = meta_get(p, "state").ok_or("Falta meta state en el pendiente")?;
        let (price, _period) = latest_price_usd_mwh(state).await?;
        pct_return(p.reference_value, price)
    }

    async fn resolve_outcomes(&self, p: &PendingOutcome) -> Result<HashMap<String, f64>, String> {
        let state = meta_get(p, "state").ok_or("Falta meta state en el pendiente")?;
        let (price, _period) = latest_price_usd_mwh(state).await?;
        let mut outcomes = HashMap::new();
        outcomes.insert("energy_price_usd_mwh".to_string(), price);
        Ok(outcomes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn states_parse_default() {
        // Sin BYEBUT_EIA_PRICE_STATES en el entorno de test → default.
        assert_eq!(
            states(),
            vec!["CA".to_string(), "TX".to_string(), "FL".to_string()]
        );
    }
}
