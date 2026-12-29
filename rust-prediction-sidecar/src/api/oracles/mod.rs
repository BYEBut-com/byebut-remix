//! Global Oracle Grid — trait + registry + helpers compartidos.
//!
//! Cada oráculo implementa [`Oracle`]: dos fases (predict → pending →
//! resolve) sobre APIs externas gratuitas que devuelven ground truth real.
//! El engine (`api::outcome_oracles`) persiste los pendientes y despacha
//! por `oracle_id`; los oráculos son fail-soft: cualquier error de red o
//! de parseo se loguea y se salta el ciclo, nunca crashea el scheduler.
//!
//! Semántica de escalares (contrato vigente):
//!   - `reference_value`: valor de referencia al predecir (necesario para
//!     computar retornos % en resolve; para oráculos de nivel es el nivel
//!     actual y queda como feature contextual).
//!   - El scalar de `resolve()` NO es `impact`: es la métrica propia del
//!     oráculo (retorno %, downloads, días a EOL, delta °C...). El engine
//!     lo registra en `outcomes[scalar_dim]` con su baseline de
//!     `scalar_prediction` — el triple legacy queda en centinela 0/0.
//!   - `actual_impact`: ya no lo escriben los oráculos (era la fuente de
//!     scalars crudos — npm downloads ~48M — envenenando la dim impact).

use std::collections::{BTreeMap, HashMap};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::warn;
use uuid::Uuid;

use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::{
    is_valid_extra_dim, EnsembleMember,
};

pub mod astro_donki_flares;
pub mod astro_neows;
pub mod bcu_uyu;
pub mod binance;
pub mod code_crates_downloads;
pub mod code_gharchive_pulse;
pub mod code_github_activity;
pub mod code_github_commits;
pub mod code_github_repos;
pub mod code_hackernews;
pub mod code_npm_downloads;
pub mod code_stackexchange;
pub mod disasters_pocketworld;
pub mod energy_eia_price;
pub mod energy_nasa_power;
pub mod energy_solar_cf;
pub mod env_airquality_pm25;
pub mod finance_binance_breadth;
pub mod finance_binance_funding;
pub mod finance_coingecko;
pub mod fx_frankfurter;
pub mod geo_usgs_quakes;
pub mod indices_stooq;
pub mod metals_xau;
pub mod space_swpc_kp;
pub mod tech_endoflife;
pub mod uy_indicators;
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

    /// Dim nombrada donde el engine registra el scalar de `resolve()`.
    /// Default: `oracle_{id}_{key}` saneado a snake_case válido — una dim
    /// por INSTANCIA (BTCUSDT ≠ ETHUSDT, EUR ≠ JPY). `None` = el oráculo
    /// no produce scalar registrable (cae al path legacy del triple).
    fn scalar_dim(&self, pending: &PendingOutcome) -> Option<String> {
        let key = pending
            .meta
            .get("oracle_key")
            .cloned()
            .or_else(|| {
                pending
                    .oracle
                    .split(':')
                    .nth(1)
                    .map(str::to_string)
            })
            .unwrap_or_default();
        let raw = if key.is_empty() {
            format!("oracle_{}", self.id())
        } else {
            format!("oracle_{}_{}", self.id(), key)
        };
        let dim = sanitize_dim_name(&raw);
        if is_valid_extra_dim(&dim) {
            Some(dim)
        } else {
            None
        }
    }

    /// Predicción baseline del scalar EN EL MISMO ESPACIO que `resolve()`.
    /// Se registra como par (predicted, actual) en `scalar_dim` y compite
    /// como member `oracle_persist_{id}` del ensemble. `None` = sin
    /// baseline → el engine usa el path legacy del triple para no perder
    /// el outcome. Cada oráculo declara el suyo: 0.0 para retornos %
    /// ("el precio no se mueve"), `reference_value` para métricas de
    /// nivel (persistencia), 0.0 para deltas.
    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        None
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
            Box::new(crate::api::oracles::energy_nasa_power::EnergyNasaPower),
            Box::new(crate::api::oracles::env_airquality_pm25::EnvAirqualityPm25),
            Box::new(crate::api::oracles::finance_coingecko::FinanceCoingecko),
            Box::new(crate::api::oracles::code_npm_downloads::CodeNpmDownloads),
            Box::new(crate::api::oracles::code_crates_downloads::CodeCratesDownloads),
            Box::new(crate::api::oracles::code_github_repos::CodeGithubRepos),
            Box::new(crate::api::oracles::code_github_commits::CodeGithubCommits),
            Box::new(crate::api::oracles::code_github_activity::CodeGithubActivity),
            Box::new(crate::api::oracles::code_gharchive_pulse::CodeGharchivePulse),
            Box::new(crate::api::oracles::code_stackexchange::CodeStackexchange),
            Box::new(crate::api::oracles::code_hackernews::CodeHackernews),
            Box::new(crate::api::oracles::tech_endoflife::TechEndoflife),
            // UY local — primer oráculo de datos nacionales (BCU vía
            // espejo datosuruguay.com). AL FINAL: no corre oracle_codes
            // de los existentes (convención del grid).
            Box::new(crate::api::oracles::bcu_uyu::BcuUyuFx),
            // Resto de indicadores UY (INE/BCU vía datosuruguay.com).
            // AL FINAL del registry — no corre oracle_codes viejos.
            Box::new(crate::api::oracles::uy_indicators::UyIneInflation),
            Box::new(crate::api::oracles::uy_indicators::UyIneLabor),
            Box::new(crate::api::oracles::uy_indicators::UyBcuTpm),
            Box::new(crate::api::oracles::uy_indicators::UyBcuGdp),
            // Spike Binance breadth (amplitud mercado spot USDT top-N).
            // AL FINAL: no corre oracle_codes de los existentes.
            Box::new(crate::api::oracles::finance_binance_breadth::FinanceBinanceBreadth),
            // Binance futures funding rate (USDⓈ-M perpetual, BTCUSDT).
            // AL FINAL: no corre oracle_codes de los existentes.
            Box::new(crate::api::oracles::finance_binance_funding::FinanceBinanceFunding),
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

/// Cliente reqwest compartido — antes se construía uno por request
/// (TCP/TLS handshake nuevo en cada llamada a providers externos).
fn oracle_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_millis(10_000))
            .user_agent("byebut-prediction-sidecar/0.1 (outcome-oracles)")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

/// Cap de concurrencia hacia providers externos — los oráculos corren en
/// paralelo dentro del ciclo y martilleaban APIs gratuitas (NASA 30/h,
/// Stooq sin rate-limit documentado, DatosUruguay 300/h).
fn oracle_semaphore() -> &'static tokio::sync::Semaphore {
    static SEM: OnceLock<tokio::sync::Semaphore> = OnceLock::new();
    SEM.get_or_init(|| tokio::sync::Semaphore::new(5))
}

/// `Retry-After` header (delta-seconds) → duración, cap 60s. HTTP-date no
/// se parsea: los providers del grid usan delta-seconds o nada.
pub fn retry_after_delay(headers: &reqwest::header::HeaderMap) -> Option<Duration> {
    headers
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<u64>().ok())
        .map(|secs| Duration::from_secs(secs).min(Duration::from_secs(60)))
}

/// Status retryable del grid: 429 (rate-limit) y 5xx transitorios.
fn is_retryable_status(status: reqwest::StatusCode) -> bool {
    status.as_u16() == 429 || status.is_server_error()
}

/// GET → JSON. Err en timeout, status no-2xx o body no-JSON.
pub async fn http_get_json(url: &str) -> Result<serde_json::Value, String> {
    let text = http_get_text(url).await?;
    serde_json::from_str(&text).map_err(|e| format!("json parse: {} — body: {:.200}", e, text))
}

/// GET → texto. Err en timeout o status no-2xx.
///
/// Resiliencia: semaphore(5) + hasta 2 reintentos en 429/5xx honrando
/// `Retry-After` (cap 5s por espera — fail-soft: si el provider pide más,
/// el error lo reporta y el caller skipea el ciclo).
pub async fn http_get_text(url: &str) -> Result<String, String> {
    let mut last_err = String::new();
    for attempt in 0..3u32 {
        let _permit = oracle_semaphore()
            .acquire()
            .await
            .map_err(|e| format!("oracle semaphore: {}", e))?;
        let resp = match oracle_client().get(url).send().await {
            Ok(r) => r,
            Err(e) => {
                last_err = format!("net: {}", e);
                if attempt < 2 {
                    tokio::time::sleep(Duration::from_millis(400 * 2u64.pow(attempt))).await;
                    continue;
                }
                return Err(last_err);
            }
        };
        let status = resp.status();
        if is_retryable_status(status) && attempt < 2 {
            let delay = retry_after_delay(resp.headers())
                .unwrap_or_else(|| Duration::from_millis(400 * 2u64.pow(attempt)))
                .min(Duration::from_secs(5));
            tokio::time::sleep(delay).await;
            continue;
        }
        let text = resp.text().await.map_err(|e| e.to_string())?;
        if !status.is_success() {
            return Err(format!("http {} — body: {:.200}", status, text));
        }
        return Ok(text);
    }
    Err(last_err)
}

/// GET → bytes crudos (para payloads binarios como .json.gz de GH Archive).
/// Mismo client+semáforo que http_get_text; un solo intento por status
/// (el retry de 429/5xx aplica solo a texto — fail-soft igual).
pub async fn http_get_bytes(url: &str) -> Result<Vec<u8>, String> {
    let _permit = oracle_semaphore()
        .acquire()
        .await
        .map_err(|e| format!("oracle semaphore: {}", e))?;
    let resp = oracle_client()
        .get(url)
        .send()
        .await
        .map_err(|e| format!("net: {}", e))?;
    let status = resp.status();
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("http {} — {} bytes", status, bytes.len()));
    }
    Ok(bytes.to_vec())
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
        .unwrap_or_else(|_| oracle_client().clone());
    let _permit = oracle_semaphore()
        .acquire()
        .await
        .map_err(|e| format!("oracle semaphore: {}", e))?;
    let resp = match client.get(&url).send().await {
        Ok(r) => r,
        Err(e) => return Err(format!("nasa net: {}", e)),
    };
    let status = resp.status();
    if status.as_u16() == 429 || status.as_u16() == 403 {
        // DEMO_KEY: 30/h compartida — cooldown para no martillear.
        // Si el provider manda Retry-After se respeta (cap 1h); si no,
        // fallback al cooldown fijo de 1h.
        let cooldown = retry_after_delay(resp.headers())
            .unwrap_or_else(|| Duration::from_secs(3600))
            .min(Duration::from_secs(3600));
        if let Ok(mut g) = NASA_COOLDOWN_UNTIL.lock() {
            *g = Some(Instant::now() + cooldown);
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

/// Normaliza un nombre crudo a dim snake_case válida (`is_valid_extra_dim`):
/// lowercase, `[a-z0-9_]`, sin guiones/dobles underscores, ≤64 chars.
/// Si el saneado supera 64 chars se trunca con sufijo hash FNV-1a del raw
/// para no colisionar dos keys largas distintas.
pub fn sanitize_dim_name(raw: &str) -> String {
    let mut s = String::with_capacity(raw.len().min(80));
    let mut last_sep = true; // evita '_' inicial
    for b in raw.bytes() {
        let c = if b.is_ascii_uppercase() {
            (b + 32) as char
        } else {
            b as char
        };
        if c.is_ascii_lowercase() || c.is_ascii_digit() {
            s.push(c);
            last_sep = false;
        } else if !last_sep {
            s.push('_');
            last_sep = true;
        }
    }
    while s.ends_with('_') {
        s.pop();
    }
    if s.is_empty() {
        return "oracle_scalar".to_string();
    }
    if s.len() <= 64 {
        return s;
    }
    // Truncado: sufijo hash FNV-1a del raw para no colisionar keys largas.
    let mut h: u64 = 0xcbf29ce484222325;
    for b in raw.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    let suffix = format!("_{:08x}", (h & 0xffff_ffff) as u32);
    let keep = 64usize.saturating_sub(suffix.len());
    s.truncate(keep);
    while s.ends_with('_') {
        s.pop();
    }
    s.push_str(&suffix);
    s
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_dim_name_basic() {
        assert_eq!(sanitize_dim_name("oracle_binance_BTCUSDT"), "oracle_binance_btcusdt");
        assert_eq!(sanitize_dim_name("fx_frankfurter:EUR"), "fx_frankfurter_eur");
        assert_eq!(sanitize_dim_name("owner/repo-name"), "owner_repo_name");
        assert_eq!(sanitize_dim_name("@scope/pkg"), "scope_pkg");
        assert_eq!(sanitize_dim_name("---"), "oracle_scalar");
        assert_eq!(sanitize_dim_name(""), "oracle_scalar");
    }

    #[test]
    fn sanitize_dim_name_truncates_with_hash() {
        let long_key = "a".repeat(80);
        let dim = sanitize_dim_name(&format!("oracle_x_{}", long_key));
        assert!(dim.len() <= 64);
        assert!(is_valid_extra_dim(&dim));
        // Dos keys largas distintas no deben colisionar.
        let dim2 = sanitize_dim_name(&format!("oracle_x_{}", "b".repeat(80)));
        assert_ne!(dim, dim2);
    }

    #[test]
    fn sanitize_dim_name_never_core_dim() {
        // Aunque el raw contenga "impact", el prefijo oracle_ lo salva.
        let dim = sanitize_dim_name("oracle_impact_x");
        assert!(is_valid_extra_dim(&dim));
    }
}
