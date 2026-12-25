//! Calibration suite wiring (pendiente JKL-M del ALLOY_MASTER_PLAN).
//!
//! Consume las primitivas de `rust_shared_modules::common::calibration`
//! (`PredictionLedger` + `BrierIncremental` + `CalibrationBuckets` +
//! `BrierDriftDetector`) sobre los outcomes REALES que ya existen en el
//! flywheel de feedback:
//!
//! - Live: `POST /api/v1/predictions/feedback` con `confidence_pct`
//!   (predicted probability, normalizada a [0,1]) + `was_successful`
//!   (outcome binario) → par (p, y) para Brier/curva/drift.
//! - Rebuild: `prediction_feedback.jsonl` (battery canónica) se parsea
//!   una vez al boot en `load_feedback_state_from_battery` y sus pares
//!   (confidence_pct, was_successful) siembran el estado — sobrevive
//!   restarts sin storage nuevo.
//!
//! Endpoint: `GET /api/v1/predictions/calibration?domain=<opcional>`
//! devuelve `has_data`, Brier score, curva de calibración por buckets y
//! drift reciente-vs-histórico. `has_data:false` cuando no hay outcomes
//! binarios todavía (honesto, nunca inventa métricas).
//!
//! Envs (BYEBUT_*):
//! - `BYEBUT_CALIBRATION_BUCKETS` — buckets de la curva (default 10).
//! - `BYEBUT_CALIBRATION_DRIFT_WINDOW` — ventana reciente del detector
//!   (default 50).
//! - `BYEBUT_CALIBRATION_DRIFT_THRESHOLD` — delta Brier que dispara drift
//!   (default 0.10).

use std::collections::HashMap;

use actix_web::{web, HttpResponse, Responder};
use rust_shared_modules::common::{
    BrierDriftDetector, BrierIncremental, CalibrationBuckets, PredictionLedger,
};
use rust_math_engine::IsotonicCalibrator;
use serde_json::json;

use super::predictions::PredictionState;
use std::sync::Arc;

// ============================================================================
// CONFIG
// ============================================================================

#[derive(Debug, Clone)]
pub struct CalibrationConfig {
    pub n_buckets: usize,
    pub drift_window: usize,
    pub drift_threshold: f64,
    /// Pares (p,y) retenidos por scope para ajuste isotónico (PAVA de
    /// rust-math-engine). Default 2000 — memoria acotada, ventana deslizante.
    pub isotonic_window: usize,
    /// Mínimo de pares para que la calibración isotónica opine.
    pub isotonic_min_samples: usize,
}

impl Default for CalibrationConfig {
    fn default() -> Self {
        Self {
            n_buckets: 10,
            drift_window: 50,
            drift_threshold: 0.10,
            isotonic_window: 2000,
            isotonic_min_samples: 30,
        }
    }
}

impl CalibrationConfig {
    pub fn from_env() -> Self {
        let mut cfg = Self::default();
        if let Ok(v) = std::env::var("BYEBUT_CALIBRATION_BUCKETS") {
            if let Ok(n) = v.trim().parse::<usize>() {
                if n > 0 {
                    cfg.n_buckets = n;
                }
            }
        }
        if let Ok(v) = std::env::var("BYEBUT_CALIBRATION_DRIFT_WINDOW") {
            if let Ok(n) = v.trim().parse::<usize>() {
                if n > 0 {
                    cfg.drift_window = n;
                }
            }
        }
        if let Ok(v) = std::env::var("BYEBUT_CALIBRATION_DRIFT_THRESHOLD") {
            if let Ok(f) = v.trim().parse::<f64>() {
                if f.is_finite() && f >= 0.0 {
                    cfg.drift_threshold = f;
                }
            }
        }
        if let Ok(v) = std::env::var("BYEBUT_CALIBRATION_ISOTONIC_WINDOW") {
            if let Ok(n) = v.trim().parse::<usize>() {
                if n > 0 {
                    cfg.isotonic_window = n;
                }
            }
        }
        cfg
    }
}

// ============================================================================
// ESTADO
// ============================================================================

/// Agregados de calibración para un scope (global o un dominio).
struct CalibrationAgg {
    ledger: PredictionLedger,
    brier: BrierIncremental,
    buckets: CalibrationBuckets,
    drift: BrierDriftDetector,
    /// Pares (p, y) recientes para ajuste isotónico — ventana deslizante
    /// acotada por `cfg.isotonic_window`.
    pairs: std::collections::VecDeque<(f64, bool)>,
}

impl CalibrationAgg {
    fn new(cfg: &CalibrationConfig) -> Self {
        Self {
            ledger: PredictionLedger::new(),
            brier: BrierIncremental::new(),
            buckets: CalibrationBuckets::new(cfg.n_buckets),
            drift: BrierDriftDetector::new(cfg.drift_window, cfg.drift_threshold),
            pairs: std::collections::VecDeque::new(),
        }
    }

    fn record(&mut self, p: f64, observed: bool, window: usize) {
        // Ledger assert-ea rango; el caller ya clampea pero doble-check
        // defensivo: un p fuera de [0,1] no es una probabilidad válida.
        if !p.is_finite() || !(0.0..=1.0).contains(&p) {
            return;
        }
        self.ledger.record(p, observed);
        self.brier.update(p, observed);
        self.buckets.record(p, observed);
        self.drift.record(p, observed);
        if self.pairs.len() >= window {
            self.pairs.pop_front();
        }
        self.pairs.push_back((p, observed));
    }

    /// Calibrador isotónico ajustado sobre los pares retenidos.
    /// `None` si no hay suficientes muestras (`cfg.isotonic_min_samples`).
    fn isotonic(&self, cfg: &CalibrationConfig) -> Option<IsotonicCalibrator> {
        if self.pairs.len() < cfg.isotonic_min_samples {
            return None;
        }
        let pairs: Vec<(f64, bool)> = self.pairs.iter().copied().collect();
        IsotonicCalibrator::fit(&pairs).ok()
    }

    fn snapshot(&self, cfg: &CalibrationConfig) -> serde_json::Value {
        let n = self.brier.count();
        let curve: Vec<serde_json::Value> = self
            .buckets
            .curve()
            .into_iter()
            .map(|(mean_p, mean_y, count)| {
                json!({
                    "mean_predicted": mean_p,
                    "mean_observed": mean_y,
                    "count": count,
                })
            })
            .collect();
        // Bloque isotónico (rust-math-engine PAVA): solo si hay suficientes
        // pares; reporta Brier in-sample del mapeo ajustado — diagnóstico,
        // no garantía out-of-sample.
        let isotonic = self.isotonic(cfg).map(|cal| {
            json!({
                "available": true,
                "samples": cal.fit_samples,
                "fit_brier": cal.fit_brier,
                "min_samples_required": cfg.isotonic_min_samples,
            })
        });
        json!({
            "has_data": n > 0,
            "samples": n,
            "brier_score": self.brier.score(),
            "calibration_curve": curve,
            "isotonic": isotonic,
            "drift": {
                "window": cfg.drift_window,
                "threshold": cfg.drift_threshold,
                "recent_vs_historical": self.drift.drift(),
                "is_drifting": self.drift.is_drifting(),
            },
        })
    }
}

/// Estado de calibración global + desglose por dominio.
/// Vive en `PredictionState` (Arc<RwLock>), se siembra desde la battery
/// al boot y crece con cada feedback binario.
pub struct CalibrationState {
    cfg: CalibrationConfig,
    global: CalibrationAgg,
    by_domain: HashMap<String, CalibrationAgg>,
}

impl Default for CalibrationState {
    fn default() -> Self {
        Self::new()
    }
}

impl CalibrationState {
    pub fn new() -> Self {
        Self::with_config(CalibrationConfig::from_env())
    }

    pub fn with_config(cfg: CalibrationConfig) -> Self {
        Self {
            global: CalibrationAgg::new(&cfg),
            cfg,
            by_domain: HashMap::new(),
        }
    }

    /// Registra un par (p = probabilidad predicha, observed = outcome).
    /// `domain` opcional alimenta el desglose por dominio.
    pub fn record(&mut self, p: f64, observed: bool, domain: Option<&str>) {
        let window = self.cfg.isotonic_window;
        self.global.record(p, observed, window);
        if let Some(d) = domain.map(str::trim).filter(|d| !d.is_empty()) {
            self.by_domain
                .entry(d.to_string())
                .or_insert_with(|| CalibrationAgg::new(&self.cfg))
                .record(p, observed, window);
        }
    }

    /// Probabilidad calibrada vía isotónica PAVA para `p` en el scope
    /// (global si `domain=None`, dominio específico si existe).
    /// `None` = sin datos suficientes — el caller usa la p cruda.
    pub fn calibrate(&self, p: f64, domain: Option<&str>) -> Option<f64> {
        let agg = self.agg_for(domain)?;
        agg.isotonic(&self.cfg).map(|cal| cal.predict(p))
    }

    /// Siembra desde pares (domain, p, y) reconstruidos de la battery.
    pub fn from_pairs(pairs: &[(String, f64, bool)]) -> Self {
        let mut st = Self::new();
        for (domain, p, y) in pairs {
            st.record(*p, *y, Some(domain));
        }
        st
    }

    fn agg_for<'a>(&'a self, domain: Option<&str>) -> Option<&'a CalibrationAgg> {
        match domain.map(str::trim).filter(|d| !d.is_empty()) {
            Some(d) => self.by_domain.get(d),
            None => Some(&self.global),
        }
    }

    /// Snapshot para `GET /calibration`. `domain=None` → global.
    /// Dominio sin datos → `has_data:false` honesto (no cae al global).
    pub fn snapshot(&self, domain: Option<&str>) -> serde_json::Value {
        let mut out = match self.agg_for(domain) {
            Some(agg) => agg.snapshot(&self.cfg),
            None => json!({
                "has_data": false,
                "samples": 0,
                "brier_score": null,
                "calibration_curve": [],
                "isotonic": null,
                "drift": {
                    "window": self.cfg.drift_window,
                    "threshold": self.cfg.drift_threshold,
                    "recent_vs_historical": null,
                    "is_drifting": false,
                },
            }),
        };
        if let Some(obj) = out.as_object_mut() {
            obj.insert("domain".to_string(), json!(domain.unwrap_or("*")));
        }
        out
    }

    /// Top-N dominios por volumen de outcomes (para el resumen global).
    pub fn domain_summaries(&self, limit: usize) -> Vec<serde_json::Value> {
        let mut v: Vec<(&String, &CalibrationAgg)> = self.by_domain.iter().collect();
        v.sort_by(|a, b| b.1.brier.count().cmp(&a.1.brier.count()));
        v.into_iter()
            .take(limit)
            .map(|(d, agg)| {
                json!({
                    "domain": d,
                    "samples": agg.brier.count(),
                    "brier_score": agg.brier.score(),
                })
            })
            .collect()
    }

    pub fn total_samples(&self) -> u64 {
        self.global.brier.count()
    }

    pub fn domain_count(&self) -> usize {
        self.by_domain.len()
    }
}

// ============================================================================
// BRIDGE → EnsembleForecaster (fase A1, ORACLE_INTELLIGENCE_SPEC)
// ============================================================================

/// Adaptador `Arc<RwLock<CalibrationState>>` → `ConfidenceCalibrator`
/// del ensemble. Resolución de scope: dominio específico si tiene datos
/// isotónicos suficientes; si no, scope global; si tampoco, `None` (el
/// ensemble conserva la confidence cruda — honesto, nunca inventa).
pub struct StateCalibrator(pub Arc<std::sync::RwLock<CalibrationState>>);

impl crate::prediction_modules::ensemble_forecaster::ConfidenceCalibrator
    for StateCalibrator
{
    fn calibrate(&self, p: f64, domain: Option<&str>) -> Option<(f64, &'static str)> {
        let cal = self.0.read().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(q) = cal.calibrate(p, domain) {
            return Some((q, "domain"));
        }
        cal.calibrate(p, None).map(|q| (q, "global"))
    }
}

// ============================================================================
// HANDLER
// ============================================================================

/// GET /api/v1/predictions/calibration?domain=<opcional>
/// Curva de calibración + Brier + drift desde los outcomes persistidos
/// (battery rebuild + feedback live). Sin datos → `has_data:false`.
/// Registrada en `configure_predictions_with_state` ANTES de
/// `/api/v1/predictions/{id}` para que "calibration" no matchee el path param.
pub(crate) async fn calibration_handler(
    query: web::Query<CalibrationQuery>,
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let cal = state
        .calibration
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let domain = query
        .domain
        .as_deref()
        .map(str::trim)
        .filter(|d| !d.is_empty());
    let mut body = cal.snapshot(domain);
    if domain.is_none() {
        if let Some(obj) = body.as_object_mut() {
            obj.insert("top_domains".to_string(), json!(cal.domain_summaries(20)));
            obj.insert("domains_tracked".to_string(), json!(cal.domain_count()));
        }
    }
    body["engine"] = json!("calibration-suite");
    body["source"] =
        json!("prediction_feedback.jsonl (battery rebuild) + POST /predictions/feedback live");
    HttpResponse::Ok().json(body)
}

#[derive(Debug, serde::Deserialize)]
pub struct CalibrationQuery {
    /// Dominio opcional (ej. "gamedev", "global"). Sin param → global.
    pub domain: Option<String>,
}

// ============================================================================
// SELF-CALIBRATING CONFIDENCE — anchor del informe en L1
// ============================================================================
//
// A8 del catálogo de innovaciones: el modelo PUBLICA su propio error.
// `GET /calibration` ya expone Brier/curva/drift por dominio; este endpoint
// toma ese snapshot, lo hashea (SHA-256) y lo ancla en ByeBut Chain L1
// (`POST :8080/api/v1/blockchain-l1/anchor`, kind=`calibration_report`,
// ref_id = hash del payload → dedup natural por contenido).
//
// A diferencia del anchor de factcheck (fire-and-forget), acá se espera la
// respuesta de la L1 (timeout 8s) y se devuelve `anchored` + la respuesta
// cruda — el claim "nuestro error es X" solo es verificable si el anclaje
// realmente ocurrió; si la chain está caída se reporta honestamente.
//
// Verificación pública posterior:
//   GET :3102/api/v1/blockchain-l1/anchor/calibration_report/{ref_id}
//   GET :3102/api/v1/blockchain-l1/anchor/verify/{hash}
//   /verify/calibration_report/{ref_id} (página landing)

/// POST /api/v1/predictions/calibration/anchor
/// Ancla el snapshot de calibración global en la L1 y devuelve el hash.
pub(crate) async fn calibration_anchor_handler(
    state: web::Data<Arc<PredictionState>>,
) -> impl Responder {
    let cal = state
        .calibration
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    // Snapshot global + top dominios (payload acotado para la L1).
    let mut snapshot = cal.snapshot(None);
    if let Some(obj) = snapshot.as_object_mut() {
        obj.insert("top_domains".to_string(), json!(cal.domain_summaries(20)));
        obj.insert("domains_tracked".to_string(), json!(cal.domain_count()));
        // NO incluir timestamp en el payload: el ref_id=sha256(payload)
        // deduplica por contenido — un anchored_at haría cada anchor
        // único aunque el informe sea idéntico. La L1 ya estampa
        // created_at en la attestation.
    }
    snapshot["engine"] = json!("calibration-suite");

    let payload_bytes = serde_json::to_vec(&snapshot).unwrap_or_default();
    let ref_id = {
        use sha2::{Digest, Sha256};
        format!("{:x}", Sha256::digest(&payload_bytes))
    };

    let base =
        std::env::var("BYEBUT_CHAIN_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    rust_shared_modules::power::ensure_url(&base).await;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!("{}/api/v1/blockchain-l1/anchor", base);
    let mut req = client.post(&url).json(&serde_json::json!({
        "kind": "calibration_report",
        "ref_id": ref_id,
        "payload": snapshot.clone(),
    }));
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path());
    }

    match req.send().await {
        Ok(resp) => {
            let status = resp.status();
            let anchor_resp = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
            if status.is_success() {
                save_anchor_pointer(&anchor_resp, &ref_id);
            }
            HttpResponse::Ok().json(json!({
                "anchored": status.is_success(),
                "kind": "calibration_report",
                "ref_id": ref_id,
                "chain_status": status.as_u16(),
                "anchor_response": anchor_resp,
                "verify_url": format!("/api/v1/blockchain-l1/anchor/calibration_report/{}", ref_id),
                "snapshot": {
                    "samples": snapshot["samples"],
                    "brier_score": snapshot["brier_score"],
                    "domains_tracked": snapshot["domains_tracked"],
                    "is_drifting": snapshot["drift"]["is_drifting"],
                },
            }))
        }
        Err(e) => HttpResponse::Ok().json(json!({
            "anchored": false,
            "kind": "calibration_report",
            "ref_id": ref_id,
            "error": format!("chain_unreachable: {}", e),
            "snapshot": {
                "samples": snapshot["samples"],
                "brier_score": snapshot["brier_score"],
                "domains_tracked": snapshot["domains_tracked"],
            },
        })),
    }
}

// ============================================================================
// LATEST ANCHORED REPORT — lectura pública del último anclaje
// ============================================================================
//
// `GET /calibration/latest` responde "¿cuál es el último informe de
// calibración que publicamos y está probado on-chain?". La L1 no tiene
// endpoint "latest by kind", así que el sidecar persiste un puntero
// (`.agents/state/calibration_anchor_latest.json`) cada vez que un anchor
// sale OK, y este handler lo cruza contra la L1 en cada llamada — la
// chain sigue siendo la fuente de verdad; el archivo solo guarda el
// `ref_id` para poder preguntarle.

fn anchor_pointer_path() -> std::path::PathBuf {
    crate::api::prometheus_metrics::state_dir().join("calibration_anchor_latest.json")
}

/// Persiste el puntero al último anchor exitoso (best-effort, nunca
/// rompe el handler si el FS falla).
fn save_anchor_pointer(anchor_resp: &serde_json::Value, ref_id: &str) {
    let att = &anchor_resp["attestation"];
    let pointer = json!({
        "kind": "calibration_report",
        "ref_id": ref_id,
        "anchor_id": att["anchor_id"],
        "hash": att["hash"],
        "created_at": att["created_at"],
        "anchored_at": chrono::Utc::now().to_rfc3339(),
    });
    let path = anchor_pointer_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(bytes) = serde_json::to_string_pretty(&pointer) {
        let _ = std::fs::write(&path, bytes);
    }
}

/// GET /api/v1/predictions/calibration/latest
/// Último `calibration_report` anclado en L1, verificado on-chain en cada
/// llamada. Sin anclajes previos → `anchored:false` (honesto). Si la L1
/// no responde → `verified_on_chain:false` + puntero local.
pub(crate) async fn calibration_latest_handler() -> impl Responder {
    let path = anchor_pointer_path();
    let raw = match std::fs::read_to_string(&path) {
        Ok(c) => c,
        Err(_) => {
            return HttpResponse::Ok().json(json!({
                "anchored": false,
                "kind": "calibration_report",
                "note": "no hay calibration_report anclado todavía — POST /api/v1/predictions/calibration/anchor",
            }));
        }
    };
    let pointer: serde_json::Value = serde_json::from_str(&raw).unwrap_or(json!({}));
    let ref_id = pointer["ref_id"].as_str().unwrap_or("").to_string();
    if ref_id.is_empty() {
        return HttpResponse::Ok().json(json!({
            "anchored": false,
            "kind": "calibration_report",
            "note": "puntero de anchor corrupto — re-anclar con POST /calibration/anchor",
        }));
    }

    let base =
        std::env::var("BYEBUT_CHAIN_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    // Sin ensure_url: un GET de lectura no debe despertar la L1 (el wake
    // puede tardar >10s y volar el timeout del caller). El client ya
    // tiene timeout 6s y reporta verified_on_chain:false honesto si la
    // chain no responde. El ensure_url queda solo en /calibration/anchor.

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!(
        "{}/api/v1/blockchain-l1/anchor/calibration_report/{}",
        base, ref_id
    );
    let mut req = client.get(&url);
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "GET", u.path());
    }

    match req.send().await {
        Ok(resp) if resp.status().is_success() => {
            let data = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
            // get_attestations devuelve newest first → [0] es el último.
            let att = &data["attestations"][0];
            if att.is_null() {
                return HttpResponse::Ok().json(json!({
                    "anchored": false,
                    "kind": "calibration_report",
                    "ref_id": ref_id,
                    "note": "la L1 no tiene attestations para este ref_id",
                }));
            }
            HttpResponse::Ok().json(json!({
                "anchored": true,
                "verified_on_chain": true,
                "kind": "calibration_report",
                "ref_id": ref_id,
                "anchor_id": att["anchor_id"],
                "hash": att["hash"],
                "created_at": att["created_at"],
                "finality": att["finality"],
                "report": att["payload"],
                "verify_url": format!("/api/v1/blockchain-l1/anchor/calibration_report/{}", ref_id),
                "verify_hash_url": format!(
                    "/api/v1/blockchain-l1/anchor/verify/{}",
                    att["hash"].as_str().unwrap_or("")
                ),
            }))
        }
        Ok(resp) => HttpResponse::Ok().json(json!({
            "anchored": true,
            "verified_on_chain": false,
            "kind": "calibration_report",
            "ref_id": ref_id,
            "chain_status": resp.status().as_u16(),
            "note": "puntero local existe pero la verificación on-chain falló",
        })),
        Err(e) => HttpResponse::Ok().json(json!({
            "anchored": true,
            "verified_on_chain": false,
            "kind": "calibration_report",
            "ref_id": ref_id,
            "note": format!("chain_unreachable: {}", e),
        })),
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg() -> CalibrationConfig {
        CalibrationConfig {
            n_buckets: 10,
            drift_window: 5,
            drift_threshold: 0.1,
            isotonic_window: 2000,
            isotonic_min_samples: 30,
        }
    }

    #[test]
    fn empty_state_is_honest() {
        let st = CalibrationState::with_config(cfg());
        let snap = st.snapshot(None);
        assert_eq!(snap["has_data"], false);
        assert_eq!(snap["samples"], 0);
        assert!(snap["brier_score"].is_null());
        assert_eq!(snap["calibration_curve"].as_array().unwrap().len(), 0);
    }

    #[test]
    fn records_brier_curve_and_drift() {
        let mut st = CalibrationState::with_config(cfg());
        // 20 perfectos → drift None; luego 5 malos → drift positivo.
        for _ in 0..20 {
            st.record(0.9, true, Some("dom:a"));
        }
        for _ in 0..5 {
            st.record(0.9, false, Some("dom:a"));
        }
        let snap = st.snapshot(Some("dom:a"));
        assert_eq!(snap["has_data"], true);
        assert_eq!(snap["samples"], 25);
        // Brier global incluye los 25.
        let g = st.snapshot(None);
        assert_eq!(g["samples"], 25);
        // Curva: todos los p=0.9 → un solo bucket no vacío.
        let curve = snap["calibration_curve"].as_array().unwrap();
        assert_eq!(curve.len(), 1);
        assert!((curve[0]["mean_predicted"].as_f64().unwrap() - 0.9).abs() < 1e-9);
        // 20/25 observed → mean_observed 0.8.
        assert!((curve[0]["mean_observed"].as_f64().unwrap() - 0.8).abs() < 1e-9);
        // Drift: últimos 5 fueron todos fallos con p=0.9 → Brier reciente
        // (0.9-0)²=0.81 vs histórico bajo → is_drifting true.
        assert_eq!(snap["drift"]["is_drifting"], true);
        // Dominios resumen.
        let doms = st.domain_summaries(10);
        assert_eq!(doms.len(), 1);
        assert_eq!(doms[0]["domain"], "dom:a");
        assert_eq!(doms[0]["samples"], 25);
    }

    #[test]
    fn unknown_domain_returns_empty_not_global() {
        let mut st = CalibrationState::with_config(cfg());
        st.record(0.5, true, Some("dom:a"));
        let snap = st.snapshot(Some("dom:inexistente"));
        assert_eq!(snap["has_data"], false);
        assert_eq!(snap["samples"], 0);
        assert_eq!(snap["domain"], "dom:inexistente");
    }

    #[test]
    fn rejects_invalid_p() {
        let mut st = CalibrationState::with_config(cfg());
        st.record(1.5, true, None); // fuera de rango → ignorado
        st.record(f64::NAN, true, None);
        assert_eq!(st.total_samples(), 0);
    }

    #[test]
    fn from_pairs_seeds_state() {
        let pairs = vec![
            ("d1".to_string(), 0.8, true),
            ("d1".to_string(), 0.3, false),
            ("d2".to_string(), 0.6, true),
        ];
        let st = CalibrationState::from_pairs(&pairs);
        assert_eq!(st.total_samples(), 3);
        assert_eq!(st.domain_count(), 2);
        assert_eq!(st.snapshot(Some("d2"))["samples"], 1);
    }

    #[test]
    fn isotonic_hook_calibrates_overconfident() {
        let mut st = CalibrationState::with_config(cfg());
        // 40 pares con p=0.9 y 50% de éxito → sobreconfiado; la isotónica
        // debe tirar la calibrada hacia ~0.5 una vez hay ≥30 muestras.
        for i in 0..40 {
            st.record(0.9, i % 2 == 0, Some("dom:b"));
        }
        // Antes del umbral no hay calibrador.
        let mut cold = CalibrationState::with_config(cfg());
        for i in 0..10 {
            cold.record(0.9, i % 2 == 0, Some("dom:b"));
        }
        assert!(cold.calibrate(0.9, Some("dom:b")).is_none());
        assert_eq!(cold.snapshot(Some("dom:b"))["isotonic"], serde_json::Value::Null);

        let cal = st.calibrate(0.9, Some("dom:b")).expect("isotonic disponible");
        assert!(cal < 0.7, "calibrada={cal} — debería bajar de 0.9");
        let snap = st.snapshot(Some("dom:b"));
        assert_eq!(snap["isotonic"]["available"], true);
        assert_eq!(snap["isotonic"]["samples"], 40);
        // calibrate sin dominio → scope global (también tiene los 40).
        assert!(st.calibrate(0.9, None).is_some());
    }
}
