//! DISTILL SCORER — gate de calidad para destilación de conocimiento.
//!
//! El predictor decide QUÉ conocimiento merece entrar a la battery
//! canónica (`.agents/training/canonical/self_generated/*.jsonl`) antes de
//! gastar tokens de LLM en redactarlo. Score 0..1 con decisión:
//!
//!   >= 0.65 → "distill"  (escribir records)
//!   >= 0.45 → "review"   (revisar manualmente)
//! > <  0.45 → "skip"     (no destilar — ruido)
//!
//! Componentes del score:
//!   - domain_prior (30%): accuracy histórica del dominio en
//!     prediction_feedback.jsonl (exacto → prefijo → global).
//!   - verification (20%): ¿declara cómo se verificó? (disco/runtime).
//!   - grounding (15%): fracción de `files` declarados que EXISTEN en disco.
//!   - confidence (15%): confianza declarada por el agente.
//!   - quality (20%): densidad del summary (largo óptimo 200–1200 chars).
//!
//! Endpoints:
//!   - POST /api/v1/predictions/distill/score
//!   - GET  /api/v1/predictions/distill/status
//!
//! El índice de dominios se construye lazy desde prediction_feedback.jsonl
//! (~39MB, una sola pasada) y se revalida por mtime — nunca bloquea el
//! arranque del sidecar.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::SystemTime;

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::json;

const FEEDBACK_REL: &str =
    ".agents/training/canonical/self_generated/prediction_feedback.jsonl";

// ============================================================================
// REQUEST / RESPONSE
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct DistillScoreRequest {
    /// Dominio battery-style: "gamedev:casino_engine", "research:x", etc.
    domain: String,
    /// La pregunta que otro agente haría (no un título).
    query: String,
    /// Conocimiento autocontenido destilado.
    summary: String,
    #[serde(default)]
    files: Vec<String>,
    #[serde(default)]
    verification: Option<String>,
    #[serde(default)]
    confidence: Option<f64>,
}

// ============================================================================
// ÍNDICE DE DOMINIOS (prediction_feedback.jsonl → stats por dominio)
// ============================================================================

#[derive(Debug, Default, Clone)]
struct DomStat {
    sum_acc: f64,
    count: u64,
    successes: u64,
}

impl DomStat {
    fn mean_acc(&self) -> f64 {
        if self.count == 0 {
            0.0
        } else {
            self.sum_acc / self.count as f64
        }
    }
    fn success_rate(&self) -> f64 {
        if self.count == 0 {
            0.0
        } else {
            self.successes as f64 / self.count as f64
        }
    }
}

#[derive(Debug, Default, Clone)]
struct DomainIndex {
    /// Clave exacta (metadata.domain del feedback, ej. "selfplay:timing").
    exact: HashMap<String, DomStat>,
    /// Prefijo top-level agregado ("selfplay", "gamedev", "research"...).
    prefix: HashMap<String, DomStat>,
    /// Global.
    global: DomStat,
    built_at_millis: u64,
    feedback_path: PathBuf,
    feedback_mtime: Option<SystemTime>,
    parse_errors: u64,
}

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn index_store() -> &'static Mutex<Option<DomainIndex>> {
    static STORE: OnceLock<Mutex<Option<DomainIndex>>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(None))
}

fn build_index(path: &PathBuf) -> DomainIndex {
    let mut idx = DomainIndex {
        exact: HashMap::new(),
        prefix: HashMap::new(),
        global: DomStat::default(),
        built_at_millis: now_millis(),
        feedback_path: path.clone(),
        feedback_mtime: std::fs::metadata(path).and_then(|m| m.modified()).ok(),
        parse_errors: 0,
    };
    let Ok(content) = std::fs::read_to_string(path) else {
        return idx;
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            idx.parse_errors += 1;
            continue;
        };
        // feedback_accuracy es la señal de calidad del dominio.
        let acc = v
            .pointer("/expected_output/feedback_accuracy")
            .and_then(|x| x.as_f64());
        let Some(acc) = acc else { continue };
        let was_ok = v
            .pointer("/expected_output/was_successful")
            .and_then(|x| x.as_bool())
            .unwrap_or(acc >= 0.5);
        let domain = v
            .pointer("/metadata/domain")
            .and_then(|x| x.as_str())
            .or_else(|| v.get("domain").and_then(|x| x.as_str()))
            .unwrap_or("unknown")
            .to_string();
        let prefix = domain
            .split(':')
            .next()
            .unwrap_or(domain.as_str())
            .to_string();
        let e = idx.exact.entry(domain.clone()).or_default();
        e.sum_acc += acc;
        e.count += 1;
        if was_ok {
            e.successes += 1;
        }
        let p = idx.prefix.entry(prefix).or_default();
        p.sum_acc += acc;
        p.count += 1;
        if was_ok {
            p.successes += 1;
        }
        idx.global.sum_acc += acc;
        idx.global.count += 1;
        if was_ok {
            idx.global.successes += 1;
        }
    }
    idx
}

/// Devuelve el índice, rebuilando solo si el archivo cambió (mtime).
fn get_index() -> DomainIndex {
    let path = repo_root().join(FEEDBACK_REL);
    let mtime = std::fs::metadata(&path).and_then(|m| m.modified()).ok();
    let mut guard = index_store().lock().unwrap_or_else(|e| e.into_inner());
    let stale = guard.as_ref().is_none_or(|idx| {
        idx.feedback_mtime != mtime || idx.feedback_path != path
    });
    if stale {
        *guard = Some(build_index(&path));
    }
    guard.as_ref().cloned().unwrap_or_else(|| build_index(&path))
}

// ============================================================================
// SCORING
// ============================================================================

fn domain_prior(idx: &DomainIndex, domain: &str) -> (f64, serde_json::Value) {
    let (stat, key, samples_src) = if let Some(s) = idx.exact.get(domain) {
        (s, domain.to_string(), "exact")
    } else {
        let prefix = domain.split(':').next().unwrap_or(domain);
        if let Some(s) = idx.prefix.get(prefix) {
            (s, prefix.to_string(), "prefix")
        } else if idx.global.count >= 10 {
            (&idx.global, "*".to_string(), "global")
        } else {
            // Sin datos: prior neutro.
            return (
                0.5,
                json!({"key": domain, "samples": 0, "mean_accuracy": null,
                        "success_rate": null, "match": "none"}),
            );
        }
    };
    if stat.count < 5 {
        return (
            0.5,
            json!({"key": key, "samples": stat.count, "mean_accuracy": stat.mean_acc(),
                    "success_rate": stat.success_rate(), "match": samples_src,
                    "note": "few_samples_neutral_prior"}),
        );
    }
    // prior = 60% accuracy media + 40% success rate, clamp 0..1
    let prior = (0.6 * stat.mean_acc() + 0.4 * stat.success_rate()).clamp(0.0, 1.0);
    (
        prior,
        json!({"key": key, "samples": stat.count, "mean_accuracy": stat.mean_acc(),
                "success_rate": stat.success_rate(), "match": samples_src}),
    )
}

fn quality_score(summary: &str, query: &str) -> f64 {
    let s = summary.trim().chars().count();
    let q = query.trim().chars().count();
    if s < 40 || q < 15 {
        return 0.2; // demasiado pobre para destilar
    }
    match s {
        40..=120 => 0.55,
        121..=400 => 0.8,
        401..=1200 => 1.0,
        1201..=2000 => 0.75,
        _ => 0.6, // muellement
    }
}

fn check_files(files: &[String]) -> (f64, Vec<serde_json::Value>) {
    if files.is_empty() {
        return (0.5, vec![]); // neutral: no declara archivos
    }
    let root = repo_root();
    let mut checked = Vec::new();
    let mut existing = 0u64;
    for f in files.iter().take(12) {
        let exists = root.join(f).exists();
        if exists {
            existing += 1;
        }
        checked.push(json!({"path": f, "exists": exists}));
    }
    (existing as f64 / files.iter().take(12).count().max(1) as f64, checked)
}

fn score(req: &DistillScoreRequest) -> serde_json::Value {
    let idx = get_index();
    let (prior, domain_stats) = domain_prior(&idx, req.domain.trim());
    let verif = req
        .verification
        .as_deref()
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false);
    let verif_score = if verif { 1.0 } else { 0.0 };
    let (ground, files_checked) = check_files(&req.files);
    let conf = req.confidence.unwrap_or(0.5).clamp(0.0, 1.0);
    let quality = quality_score(&req.summary, &req.query);

    let score = (0.30 * prior
        + 0.20 * verif_score
        + 0.15 * ground
        + 0.15 * conf
        + 0.20 * quality)
        .clamp(0.0, 1.0);

    let decision = if score >= 0.65 {
        "distill"
    } else if score >= 0.45 {
        "review"
    } else {
        "skip"
    };

    json!({
        "engine": "distill-scorer",
        "score": (score * 1000.0).round() / 1000.0,
        "decision": decision,
        "thresholds": {"distill": 0.65, "review": 0.45},
        "breakdown": {
            "domain_prior": (prior * 1000.0).round() / 1000.0,
            "verification": verif_score,
            "grounding": (ground * 1000.0).round() / 1000.0,
            "confidence": conf,
            "quality": quality,
        },
        "weights": {"domain_prior": 0.30, "verification": 0.20,
                    "grounding": 0.15, "confidence": 0.15, "quality": 0.20},
        "domain_stats": domain_stats,
        "files_checked": files_checked,
        "index": {
            "feedback_file": FEEDBACK_REL,
            "domains_tracked": idx.exact.len(),
            "built_at_millis": idx.built_at_millis,
            "parse_errors": idx.parse_errors,
        },
    })
}

// ============================================================================
// HANDLERS + CONFIGURE
// ============================================================================

async fn score_handler(req: web::Json<DistillScoreRequest>) -> impl Responder {
    HttpResponse::Ok().json(score(&req.into_inner()))
}

async fn status_handler() -> impl Responder {
    let idx = get_index();
    HttpResponse::Ok().json(json!({
        "engine": "distill-scorer",
        "feedback_file": FEEDBACK_REL,
        "domains_tracked": idx.exact.len(),
        "global_samples": idx.global.count,
        "global_mean_accuracy": idx.global.mean_acc(),
        "built_at_millis": idx.built_at_millis,
        "parse_errors": idx.parse_errors,
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/api/v1/predictions/distill/score",
        web::post().to(score_handler),
    )
    .route(
        "/api/v1/predictions/distill/status",
        web::get().to(status_handler),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scoring_rewards_verified_grounded_records() {
        let req = DistillScoreRequest {
            domain: "gamedev:test".into(),
            query: "¿Cómo implementar X de forma determinista?".into(),
            summary: "x".repeat(300),
            files: vec![],
            verification: Some("cargo test OK".into()),
            confidence: Some(0.9),
        };
        let out = score(&req);
        let s = out["score"].as_f64().unwrap();
        assert!(s > 0.45, "score={}", s);
    }

    #[test]
    fn scoring_skips_poor_records() {
        let req = DistillScoreRequest {
            domain: "gamedev:test".into(),
            query: "q".into(),
            summary: "short".into(),
            files: vec![],
            verification: None,
            confidence: None,
        };
        let out = score(&req);
        assert_eq!(out["decision"].as_str().unwrap(), "skip");
    }
}
