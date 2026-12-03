//! Global Oracle Grid — trait + registry + helpers compartidos.
//!
//! Cada oráculo implementa [`Oracle`]: dos fases (predict → pending →
//! resolve) sobre APIs externas gratuitas que devuelven ground truth real.
//! El engine (`api::outcome_oracles`) persiste los pendientes y despacha
//! por `oracle_id`; los oráculos son fail-soft: cualquier error de red o
//! de parseo se loguea y se salta el ciclo, nunca crashea el scheduler.
//!
//! Semántica de escalares (documentada también por oráculo):
//!   - `reference_value`: valor de referencia al predecir (necesario para
//!     computar retornos % en resolve; para oráculos de nivel es el nivel
//!     actual y queda como feature contextual).
//!   - `predicted_impact`: lo que predice el ensemble (mismo espacio
//!     escalar que `actual_impact`).
//!   - `actual_impact`: lo que devuelve la API al resolver.

use std::collections::{BTreeMap, HashMap};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::warn;
use uuid::Uuid;

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::EnsembleMember;

pub mod astro_donki_flares;
pub mod astro_neows;
pub mod binance;
pub mod disasters_pocketworld;
pub mod energy_eia_price;
pub mod energy_solar_cf;
pub mod fx_frankfurter;
pub mod geo_usgs_quakes;
pub mod indices_stooq;
pub mod metals_xau;
pub mod space_swpc_kp;
pub mod weather_openmeteo;

// ============================================================================
// PENDING OUTCOME (persistido por el engine en .agents/state/)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingOutcome {
    pub prediction_id: Uuid,
    /// Etiqueta legible de la instancia, ej "fx_frankfurter:USDJPY".
    /// Registros viejos (pre-grid) tienen "binance_BTCUSDT".
    pub oracle: String,
    /// Id del oráculo en el registry ("fx_frankfurter", "finance_binance_btc"...).
    /// Vacío en registros históricos → se resuelve por `oracle` (legacy).
    #[serde(default)]
    pub oracle_id: String,
    pub domain: DomainType,
    /// Valor/nivel de referencia al momento de predecir.
    pub reference_value: f64,
    /// Triple predicho por el ensemble fusionado.
    pub predicted_impact: f64,
    pub predicted_cost: f64,
    pub predicted_time_hours: f64,
    pub confidence_pct: f64,
    /// Members del ensemble al momento de la predicción (atribución).
    #[serde(default)]
    pub ensemble_members: Vec<EnsembleMember>,
    /// Features numéricas (f64) — clave del dataset ML.
    #[serde(default)]
    pub features: HashMap<String, f64>,
    /// Metadata string por instancia: pair, city, symbol, fechas ISO,
    /// ventanas, neo_id, etc. Backward-compatible (default vacío).
    #[serde(default)]
    pub meta: HashMap<String, String>,
    /// Predicciones del ensemble en dims extra (lcoe_usd_mwh, etc.) —
    /// lo que `FusedPrediction.outcomes` traía al crear el pendiente.
    /// En resolve se cruzan con los actuals del oráculo.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub predicted_outcomes: BTreeMap<String, f64>,
    pub created_at: DateTime<Utc>,
    pub resolve_after: DateTime<Utc>,
    /// Intentos fallidos de resolve — el engine descarta tras N.
    #[serde(default)]
    pub resolve_attempts: u32,
}

/// Spec devuelto por `Oracle::predict`: una predicción pendiente por spec.
#[derive(Debug, Clone)]
pub struct PredictionSpec {
    /// Clave de instancia dentro del oráculo ("USDJPY", "nyc", "XAUUSD"...).
    pub key: String,
    /// Valor de referencia (precio, nivel, conteo actual...).
    pub reference_value: f64,
    /// Features numéricas específicas del oráculo.
    pub features: HashMap<String, f64>,
    /// Metadata string (fechas, pares, ciudades, ventanas...).
    pub meta: HashMap<String, String>,
    /// Override del momento de resolución (ventanas, approach dates...).
    /// None → el engine usa now + oracle.delay_secs().
    pub resolve_at: Option<DateTime<Utc>>,
}

// ============================================================================
// TRAIT
// ============================================================================

#[async_trait::async_trait]
pub trait Oracle: Send + Sync {
    /// Id estable en el registry, ej "fx_frankfurter".
    fn id(&self) -> &'static str;
    fn domain(&self) -> DomainType;
    /// Flag on/off: `BYEBUT_ORACLE_{ENVKEY}_ENABLED` (default on).
    fn env_key(&self) -> &'static str;
    /// Delay default predict→resolve en segundos.
    fn delay_secs(&self) -> i64;
    /// Intervalo mínimo entre generaciones de pendientes (None = cada ciclo).
    fn min_create_interval_secs(&self) -> Option<u64>;

    fn enabled(&self) -> bool {
        env_flag(&format!("BYEBUT_ORACLE_{}_ENABLED", self.env_key()))
    }

    /// Fase A: produce 0..N specs. Fail-soft: error → warn + vec vacío.
    async fn predict(&self) -> Vec<PredictionSpec>;

    /// Fase B: resuelve UN pendiente maduro → scalar actual (espacio
    /// `actual_impact`). El engine lo registra SOLO en la dim impact —
    /// cost/time_hours quedan sin outcome (0/0) porque el oráculo no
    /// mide esas dims. Err → el engine conserva el pendiente.
    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String>;

    /// Dimensiones de outcome extra que este oráculo resuelve
    /// (nombres snake_case, ≠ impact/cost/time_hours). Default: ninguna —
    /// los oráculos existentes solo producen el scalar del triple.
    fn outcome_dims(&self) -> &'static [&'static str] {
        &[]
    }

    /// Fase B extendida: resuelve los outcomes nombrados → mapa
    /// dim → valor real. Solo se invoca si `outcome_dims()` no está
    /// vacío. Default: mapa vacío (oráculos legacy no la implementan).
    async fn resolve_outcomes(
        &self,
        _pending: &PendingOutcome,
    ) -> Result<HashMap<String, f64>, String> {
        Ok(HashMap::new())
    }

    /// Matching legacy: registros viejos sin `oracle_id` (ej "binance_BTCUSDT").
    fn matches_legacy(&self, oracle_label: &str) -> bool {
        let _ = oracle_label;
        false
    }
}

// ============================================================================
// REGISTRY
// ============================================================================

pub fn registry() -> &'static Vec<Box<dyn Oracle>> {
    static REG: OnceLock<Vec<Box<dyn Oracle>>> = OnceLock::new();
    REG.get_or_init(|| {
        vec![
            Box::new(crate::api::oracles::binance::BinanceBtc),
            Box::new(crate::api::oracles::fx_frankfurter::FxFrankfurter),
            Box::new(crate::api::oracles::weather_openmeteo::WeatherOpenMeteo),
            Box::new(crate::api::oracles::metals_xau::MetalsXau),
            Box::new(crate::api::oracles::geo_usgs_quakes::GeoUsgsQuakes),
            Box::new(crate::api::oracles::astro_neows::AstroNeows),
            Box::new(crate::api::oracles::indices_stooq::IndicesStooq),
            Box::new(crate::api::oracles::space_swpc_kp::SpaceSwpcKp),
            Box::new(crate::api::oracles::astro_donki_flares::AstroDonkiFlares),
            Box::new(crate::api::oracles::disasters_pocketworld::DisastersPocketworld),
            Box::new(crate::api::oracles::energy_eia_price::EnergyEiaPrice),
            Box::new(crate::api::oracles::energy_solar_cf::EnergySolarCf),
        ]
    })
}

/// Código numérico estable por oráculo (1-based, orden del registry).
/// `features` es HashMap<String,f64> → el id string no entra; se expone
/// `features["oracle"] = code` y el mapa id→code en /oracles/status.
pub fn oracle_code(id: &str) -> f64 {
    registry()
        .iter()
        .position(|o| o.id() == id)
        .map(|i| (i + 1) as f64)
        .unwrap_or(0.0)
}

/// Encuentra el oráculo que resuelve un pendiente (oracle_id nuevo o
/// label legacy como "binance_BTCUSDT").
pub fn find_oracle(p: &PendingOutcome) -> Option<&'static dyn Oracle> {
    if !p.oracle_id.is_empty() {
        if let Some(o) = registry().iter().find(|o| o.id() == p.oracle_id) {
            return Some(o.as_ref());
        }
    }
    registry()
        .iter()
        .find(|o| o.matches_legacy(&p.oracle))
        .map(|o| o.as_ref())
}

pub fn oracle_label(id: &str, key: &str) -> String {
    format!("{}:{}", id, key)
}

// ============================================================================
// ENV HELPERS
// ============================================================================

pub fn env_flag(key: &str) -> bool {
    std::env::var(key)
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

pub fn env_i64(key: &str, default: i64) -> i64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(default)
}

pub fn env_u64(key: &str, default: u64) -> u64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(default)
}

pub fn env_opt_u64(key: &str) -> Option<u64> {
    std::env::var(key).ok().and_then(|v| v.parse::<u64>().ok())
}

pub fn env_f64_or(key: &str, default: f64) -> f64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(default)
}

pub fn env_string(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}

// ============================================================================
// HTTP HELPERS (fail-soft)
// ============================================================================

/// GET → JSON. Err en timeout, status no-2xx o body no-JSON.
pub async fn http_get_json(url: &str) -> Result<serde_json::Value, String> {
    let text = http_get_text(url).await?;
    serde_json::from_str(&text).map_err(|e| format!("json parse: {} — body: {:.200}", e, text))
}

/// GET → texto. Err en timeout o status no-2xx.
pub async fn http_get_text(url: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(10_000))
        .user_agent("byebut-prediction-sidecar/0.1 (outcome-oracles)")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.get(url).send().await.map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("http {} — body: {:.200}", status, text));
    }
    Ok(text)
}

// ============================================================================
// NASA DEMO_KEY client (NeoWs) — rate-limit budget compartido
// ============================================================================

static NASA_COOLDOWN_UNTIL: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);

/// GET a api.nasa.gov con api_key (default DEMO_KEY, override
/// `BYEBUT_NASA_API_KEY`). Fail-soft: 429 → cooldown 1h y Err; cualquier
/// error → Err. El caller decide skip del ciclo.
pub async fn nasa_get(path_and_query: &str) -> Result<serde_json::Value, String> {
    {
        let guard = NASA_COOLDOWN_UNTIL.lock().unwrap();
        if let Some(until) = *guard {
            if Instant::now() < until {
                return Err("nasa: cooldown activo por rate-limit previo".to_string());
            }
        }
    }
    let key = env_string("BYEBUT_NASA_API_KEY", "DEMO_KEY");
    let sep = if path_and_query.contains('?') {
        '&'
    } else {
        '?'
    };
    let url = format!(
        "https://api.nasa.gov{}{}api_key={}",
        path_and_query, sep, key
    );
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(15_000))
        .user_agent("byebut-prediction-sidecar/0.1 (outcome-oracles)")
        .build()
        .map_err(|e| e.to_string())?;
    let resp = match client.get(&url).send().await {
        Ok(r) => r,
        Err(e) => return Err(format!("nasa net: {}", e)),
    };
    let status = resp.status();
    if status.as_u16() == 429 || status.as_u16() == 403 {
        // DEMO_KEY: 30/h compartida — cooldown para no martillear.
        if let Ok(mut g) = NASA_COOLDOWN_UNTIL.lock() {
            *g = Some(Instant::now() + Duration::from_secs(3600));
        }
        return Err(format!("nasa rate-limited http {}", status));
    }
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("nasa http {} — body: {:.200}", status, text));
    }
    serde_json::from_str(&text).map_err(|e| format!("nasa json: {} — {:.200}", e, text))
}

// ============================================================================
// Helpers comunes de features/meta
// ============================================================================

/// Par genérico de retornos % usado por oráculos de precio (FX, metales,
/// índices, binance): actual = (nuevo - ref) / ref * 100.
pub fn pct_return(reference: f64, current: f64) -> Result<f64, String> {
    if reference <= 0.0 {
        return Err("reference <= 0".to_string());
    }
    Ok((current - reference) / reference * 100.0)
}

pub fn meta_get<'a>(p: &'a PendingOutcome, key: &str) -> Option<&'a str> {
    p.meta.get(key).map(|s| s.as_str())
}

pub fn warn_skip(oracle_id: &str, what: &str, err: &str) {
    warn!("[Oracle:{}] {} failed: {} — skip", oracle_id, what, err);
}

/// Log de resolución fallida con contador de attempts (el engine decide).
pub fn log_resolve_err(id: &str, p: &PendingOutcome, err: &str) {
    warn!(
        "[Oracle:{}] resolve failed (attempt {}): {} — pendiente conservado",
        id,
        p.resolve_attempts + 1,
        err
    );
}
