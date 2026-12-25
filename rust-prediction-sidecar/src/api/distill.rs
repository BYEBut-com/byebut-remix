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
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::json;

const FEEDBACK_REL: &str = ".agents/training/canonical/self_generated/prediction_feedback.jsonl";

fn is_selfplay_domain(domain: &str) -> bool {
    domain.starts_with("selfplay:") || domain.starts_with("prediction:feedback:selfplay:")
}

fn index_min_interval() -> Duration {
    let secs = std::env::var("DISTILL_INDEX_MIN_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(60);
    Duration::from_secs(secs)
}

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
    // Campos opcionales del loop de destilación masivo (staging externo):
    /// Fecha de publicación ISO-8601/YYYY-MM-DD para recencia.
    #[serde(default)]
    published_at: Option<String>,
    /// Credibilidad normalizada 0..1 (stars/velocity, SE score, HN pts, citas).
    #[serde(default)]
    credibility_score: Option<f64>,
    /// Densidad técnica normalizada 0..1 (código/benchmarks vs fluff).
    #[serde(default)]
    technical_density: Option<f64>,
    /// Licencia identificada y compatible con síntesis atribuida.
    #[serde(default)]
    license_ok: Option<bool>,
    /// Dominio evergreen (exento de decay temporal).
    #[serde(default)]
    evergreen: Option<bool>,
}

// ============================================================================
// ÍNDICE DE DOMINIOS (prediction_feedback.jsonl → stats por dominio, incremental)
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
    /// Clave exacta (metadata.domain del feedback, excluyendo selfplay:*).
    exact: HashMap<String, DomStat>,
    /// Prefijo top-level agregado ("gamedev", "research"...).
    prefix: HashMap<String, DomStat>,
    /// Global (sin selfplay:*).
    global: DomStat,
    /// Filas selfplay:* ignoradas para no contaminar priors.
    selfplay_skipped: u64,
    built_at_millis: u64,
    last_checked: Option<Instant>,
    indexed_offset: u64,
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

fn ingest_feedback_bytes(idx: &mut DomainIndex, bytes: &[u8]) {
    let Ok(content) = std::str::from_utf8(bytes) else {
        idx.parse_errors += 1;
        return;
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
        let domain = v
            .pointer("/metadata/domain")
            .and_then(|x| x.as_str())
            .or_else(|| v.get("domain").and_then(|x| x.as_str()))
            .unwrap_or("unknown")
            .to_string();
        if is_selfplay_domain(&domain) {
            idx.selfplay_skipped += 1;
            continue;
        }
        let Some(acc) = v
            .pointer("/expected_output/feedback_accuracy")
            .and_then(|x| x.as_f64())
        else {
            continue;
        };
        let was_ok = v
            .pointer("/expected_output/was_successful")
            .and_then(|x| x.as_bool())
            .unwrap_or(acc >= 0.5);
        let prefix = domain
            .split(':')
            .next()
            .unwrap_or(domain.as_str())
            .to_string();
        let e = idx.exact.entry(domain).or_default();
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
}

fn build_index(path: &PathBuf) -> DomainIndex {
    let mut idx = DomainIndex {
        exact: HashMap::new(),
        prefix: HashMap::new(),
        global: DomStat::default(),
        selfplay_skipped: 0,
        built_at_millis: now_millis(),
        last_checked: Some(Instant::now()),
        indexed_offset: 0,
        feedback_path: path.clone(),
        feedback_mtime: std::fs::metadata(path).and_then(|m| m.modified()).ok(),
        parse_errors: 0,
    };
    let Ok(bytes) = std::fs::read(path) else {
        return idx;
    };
    let consumed = bytes
        .iter()
        .rposition(|b| *b == b'\n')
        .map(|pos| pos + 1)
        .unwrap_or(0);
    if consumed > 0 {
        ingest_feedback_bytes(&mut idx, &bytes[..consumed]);
        idx.indexed_offset = consumed as u64;
    }
    idx
}

/// Actualización incremental append-only desde `indexed_offset` — evita
/// re-leer 87MB cada vez que cambia mtime de `prediction_feedback.jsonl`.
fn refresh_index_incremental(idx: &mut DomainIndex, path: &PathBuf) {
    let Ok(meta) = std::fs::metadata(path) else {
        return;
    };
    let disk_len = meta.len();
    let mtime = meta.modified().ok();
    idx.last_checked = Some(Instant::now());

    // Archivo truncado/rotado o distinto path → rebuild limpio.
    if idx.feedback_path != *path || disk_len < idx.indexed_offset {
        *idx = build_index(path);
        return;
    }
    if disk_len == idx.indexed_offset {
        if mtime != idx.feedback_mtime {
            *idx = build_index(path);
        }
        return;
    }
    let Ok(mut f) = std::fs::File::open(path) else {
        return;
    };
    if f.seek(SeekFrom::Start(idx.indexed_offset)).is_err() {
        return;
    }
    let mut tail = Vec::new();
    if f.read_to_end(&mut tail).is_err() {
        return;
    }
    let Some(last_nl) = tail.iter().rposition(|b| *b == b'\n') else {
        return;
    };
    let consumed = last_nl + 1;
    ingest_feedback_bytes(idx, &tail[..consumed]);
    idx.indexed_offset += consumed as u64;
    idx.feedback_mtime = mtime;
    idx.built_at_millis = now_millis();
}

/// Devuelve el índice con cooldown (`DISTILL_INDEX_MIN_INTERVAL_SECS`, default 60s)
/// + lectura incremental por byte-offset.
fn get_index() -> DomainIndex {
    let path = repo_root().join(FEEDBACK_REL);
    let min_interval = index_min_interval();
    let mut guard = index_store().lock().unwrap_or_else(|e| e.into_inner());
    match guard.as_mut() {
        None => {
            let idx = build_index(&path);
            let out = idx.clone();
            *guard = Some(idx);
            out
        }
        Some(idx) => {
            let due = idx
                .last_checked
                .map(|t| t.elapsed() >= min_interval)
                .unwrap_or(true);
            if due {
                refresh_index_incremental(idx, &path);
            }
            idx.clone()
        }
    }
}

fn recency_score(published_at: Option<&str>, evergreen: bool) -> f64 {
    if evergreen {
        return 1.0;
    }
    let Some(raw) = published_at.map(str::trim).filter(|s| !s.is_empty()) else {
        return 0.5;
    };
    let parsed = chrono::DateTime::parse_from_rfc3339(raw)
        .map(|dt| dt.with_timezone(&chrono::Utc))
        .ok()
        .or_else(|| {
            chrono::NaiveDate::parse_from_str(&raw[..raw.len().min(10)], "%Y-%m-%d")
                .ok()
                .and_then(|d| d.and_hms_opt(0, 0, 0))
                .map(|dt| dt.and_utc())
        });
    let Some(dt) = parsed else {
        return 0.5;
    };
    let age_days = (chrono::Utc::now() - dt).num_days().max(0) as f64;
    if age_days <= 90.0 {
        1.0
    } else if age_days <= 180.0 {
        0.85
    } else if age_days <= 365.0 {
        0.65
    } else if age_days <= 730.0 {
        0.35
    } else {
        0.15
    }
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
    (
        existing as f64 / files.iter().take(12).count().max(1) as f64,
        checked,
    )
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

    let has_external = req.published_at.is_some()
        || req.credibility_score.is_some()
        || req.technical_density.is_some()
        || req.license_ok.is_some();

    let (score, mode, breakdown, weights) = if has_external {
        let credibility = req.credibility_score.unwrap_or(0.5).clamp(0.0, 1.0);
        let recency = recency_score(req.published_at.as_deref(), req.evergreen.unwrap_or(false));
        let tech_density = req.technical_density.unwrap_or(quality).clamp(0.0, 1.0);
        let license = match req.license_ok {
            Some(true) => 1.0,
            Some(false) => 0.0,
            None => 0.5,
        };
        let verif_ext = if verif { 1.0 } else { ground };
        let relevance = (0.5 * prior + 0.5 * quality).clamp(0.0, 1.0);
        let s = (0.20 * relevance
            + 0.20 * credibility
            + 0.15 * recency
            + 0.20 * tech_density
            + 0.15 * verif_ext
            + 0.10 * license)
            .clamp(0.0, 1.0);
        (
            s,
            "external_6_criteria",
            json!({
                "relevance": (relevance * 1000.0).round() / 1000.0,
                "credibility": (credibility * 1000.0).round() / 1000.0,
                "recency": (recency * 1000.0).round() / 1000.0,
                "technical_density": (tech_density * 1000.0).round() / 1000.0,
                "verifiability": (verif_ext * 1000.0).round() / 1000.0,
                "license_ok": license,
                "domain_prior": (prior * 1000.0).round() / 1000.0,
                "grounding": (ground * 1000.0).round() / 1000.0,
            }),
            json!({
                "relevance": 0.20,
                "credibility": 0.20,
                "recency": 0.15,
                "technical_density": 0.20,
                "verifiability": 0.15,
                "license_ok": 0.10,
            }),
        )
    } else {
        let s = (0.30 * prior + 0.20 * verif_score + 0.15 * ground + 0.15 * conf + 0.20 * quality)
            .clamp(0.0, 1.0);
        (
            s,
            "internal_5_criteria",
            json!({
                "domain_prior": (prior * 1000.0).round() / 1000.0,
                "verification": verif_score,
                "grounding": (ground * 1000.0).round() / 1000.0,
                "confidence": conf,
                "quality": quality,
            }),
            json!({
                "domain_prior": 0.30,
                "verification": 0.20,
                "grounding": 0.15,
                "confidence": 0.15,
                "quality": 0.20,
            }),
        )
    };

    let decision = if score >= 0.65 {
        "distill"
    } else if score >= 0.45 {
        "review"
    } else {
        "skip"
    };

    json!({
        "engine": "distill-scorer",
        "mode": mode,
        "score": (score * 1000.0).round() / 1000.0,
        "decision": decision,
        "thresholds": {"distill": 0.65, "review": 0.45},
        "breakdown": breakdown,
        "weights": weights,
        "domain_stats": domain_stats,
        "files_checked": files_checked,
        "index": {
            "feedback_file": FEEDBACK_REL,
            "domains_tracked": idx.exact.len(),
            "selfplay_skipped": idx.selfplay_skipped,
            "indexed_offset": idx.indexed_offset,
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
        "selfplay_skipped": idx.selfplay_skipped,
        "indexed_offset": idx.indexed_offset,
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
            published_at: None,
            credibility_score: None,
            technical_density: None,
            license_ok: None,
            evergreen: None,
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
            published_at: None,
            credibility_score: None,
            technical_density: None,
            license_ok: None,
            evergreen: None,
        };
        let out = score(&req);
        assert_eq!(out["decision"].as_str().unwrap(), "skip");
    }

    #[test]
    fn scoring_external_rewards_recent_credible_licensed() {
        let req = DistillScoreRequest {
            domain: "ai_ml".into(),
            query: "¿Cómo mejorar recall en RAG híbrido con FTS5?".into(),
            summary: "Bench FTS5 + BM25 + domain WHERE reduce latencia y mejora recall.".repeat(6),
            files: vec![],
            verification: Some("openalex doi verified".into()),
            confidence: Some(0.6),
            published_at: Some(chrono::Utc::now().to_rfc3339()),
            credibility_score: Some(0.9),
            technical_density: Some(0.85),
            license_ok: Some(true),
            evergreen: Some(false),
        };
        let out = score(&req);
        assert_eq!(out["mode"].as_str().unwrap(), "external_6_criteria");
        assert_eq!(out["decision"].as_str().unwrap(), "distill");
    }

    #[test]
    fn selfplay_prefix_is_excluded() {
        assert!(is_selfplay_domain("selfplay:timing"));
        assert!(is_selfplay_domain("prediction:feedback:selfplay:timing"));
        assert!(!is_selfplay_domain("vertical:carbon"));
    }
}
