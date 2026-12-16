//! Minimal HTTP API for Patent Forge — the productization surface.
//!
//! `patent-forge serve --port 8095` exposes:
//!   GET  /health                     liveness
//!   POST /api/v1/scan                run the full pipeline (blocking, spawn)
//!   GET  /api/v1/report?dir=<path>   read a previously written
//!                                    patent-report.json
//!
//! No auth by default — bind to localhost or put it behind your gateway.
//! Set PATENT_FORGE_SERVE_KEY to require `X-Forge-Key` on /api/v1/*.

use crate::claims::Jurisdiction;
use crate::report::{run_scan, ScanOptions};
use actix_cors::Cors;
use actix_web::{web, App, HttpRequest, HttpResponse, HttpServer, Responder};
use serde::Deserialize;
use std::path::PathBuf;

#[derive(Deserialize)]
struct ScanRequest {
    /// Repo root to analyze (absolute path).
    path: String,
    #[serde(default)]
    focus: String,
    #[serde(default)]
    jurisdiction: Option<String>,
    #[serde(default)]
    tsa_url: Option<String>,
    #[serde(default)]
    corpus: Option<String>,
    #[serde(default)]
    out: Option<String>,
    #[serde(default)]
    llm: bool,
    #[serde(default)]
    registration_doc: bool,
    #[serde(default)]
    battery: bool,
    #[serde(default)]
    expand_corpus: bool,
    /// Air-gap mode: no ambient egress during the scan.
    #[serde(default)]
    offline: bool,
    /// Base dir for the seal ledger — set when the scanned repo must
    /// stay pristine (default: repo root, writes inside the target).
    #[serde(default)]
    ledger_dir: Option<String>,
}

/// Simple per-IP sliding-window rate limiter for `/api/v1/*`.
/// Scans are expensive (seconds of CPU) — cap at 10 requests/minute/IP.
#[derive(Default)]
pub struct RateLimiter {
    hits: std::sync::Mutex<
        std::collections::HashMap<std::net::IpAddr, std::collections::VecDeque<std::time::Instant>>,
    >,
}

impl RateLimiter {
    const MAX_PER_MIN: usize = 10;

    fn allow(&self, ip: std::net::IpAddr) -> bool {
        let now = std::time::Instant::now();
        let window = std::time::Duration::from_secs(60);
        let mut map = self.hits.lock().unwrap();
        let q = map.entry(ip).or_default();
        while q
            .front()
            .map(|t| now.duration_since(*t) > window)
            .unwrap_or(false)
        {
            q.pop_front();
        }
        if q.len() >= Self::MAX_PER_MIN {
            return false;
        }
        q.push_back(now);
        true
    }
}

fn authorized(req: &HttpRequest) -> bool {
    match std::env::var("PATENT_FORGE_SERVE_KEY") {
        Ok(key) if !key.is_empty() => req
            .headers()
            .get("x-forge-key")
            .and_then(|v| v.to_str().ok())
            .map(|v| v == key)
            .unwrap_or(false),
        _ => true,
    }
}

async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"status": "ok", "service": "patent-forge"}))
}

async fn scan(
    req: web::Json<ScanRequest>,
    http: HttpRequest,
    limiter: web::Data<RateLimiter>,
) -> impl Responder {
    if !authorized(&http) {
        return HttpResponse::Unauthorized().json(serde_json::json!({"error": "unauthorized"}));
    }
    let ip = http
        .connection_info()
        .realip_remote_addr()
        .and_then(|s| s.parse().ok())
        .unwrap_or(std::net::IpAddr::from([0, 0, 0, 0]));
    if !limiter.allow(ip) {
        return HttpResponse::TooManyRequests()
            .json(serde_json::json!({"ok": false, "error": "rate limit: 10 scans/min per IP"}));
    }
    let r = req.into_inner();
    let jurisdiction = match r.jurisdiction.as_deref() {
        Some("epo") => Jurisdiction::Epo,
        Some("inpi") => Jurisdiction::Inpi,
        Some("pct") => Jurisdiction::Pct,
        _ => Jurisdiction::Uspto,
    };
    let opts = ScanOptions {
        focus: r.focus,
        llm: r.llm,
        registration_doc: r.registration_doc,
        battery: r.battery,
        expand_corpus: r.expand_corpus,
        offline: r.offline,
        ledger_dir: r.ledger_dir.as_deref().map(PathBuf::from),
    };
    let root = PathBuf::from(&r.path);
    if !root.is_dir() {
        return HttpResponse::BadRequest()
            .json(serde_json::json!({"ok": false, "error": format!("not a directory: {}", root.display())}));
    }
    let out = r.out.as_deref().map(PathBuf::from);
    let corpus = r.corpus.as_deref().map(PathBuf::from);
    let tsa = r.tsa_url.clone();

    // run_scan is CPU/IO heavy (embeddings) — run on the blocking pool.
    let result = web::block(move || {
        run_scan(
            &root,
            out.as_deref(),
            jurisdiction,
            tsa.as_deref(),
            corpus.as_deref(),
            &opts,
        )
    })
    .await;

    match result {
        Ok(Ok(report)) => HttpResponse::Ok().json(serde_json::json!({
            "ok": true,
            "title": report.draft.title,
            "files": report.files_ingested,
            "invariants": report.invariants_extracted,
            "novelty_delta": report.prior_art.novelty_delta,
            "semantic_novelty_delta": report.prior_art.semantic_novelty_delta,
            "merkle_root": report.seal.merkle_root,
            "claims": report.draft.claims.len(),
            "clusters": report.clusters,
        })),
        Ok(Err(e)) => HttpResponse::InternalServerError()
            .json(serde_json::json!({"ok": false, "error": e.to_string()})),
        Err(e) => HttpResponse::InternalServerError()
            .json(serde_json::json!({"ok": false, "error": format!("{e}")})),
    }
}

async fn report(
    req: HttpRequest,
    dir: web::Query<std::collections::HashMap<String, String>>,
    limiter: web::Data<RateLimiter>,
) -> impl Responder {
    if !authorized(&req) {
        return HttpResponse::Unauthorized().json(serde_json::json!({"error": "unauthorized"}));
    }
    let ip = req
        .connection_info()
        .realip_remote_addr()
        .and_then(|s| s.parse().ok())
        .unwrap_or(std::net::IpAddr::from([0, 0, 0, 0]));
    if !limiter.allow(ip) {
        return HttpResponse::TooManyRequests()
            .json(serde_json::json!({"error": "rate limit: 10 requests/min per IP"}));
    }
    let dir = dir.get("dir").cloned().unwrap_or_else(|| ".".to_string());
    let base = PathBuf::from(&dir);
    if !base.is_dir() {
        return HttpResponse::BadRequest()
            .json(serde_json::json!({"error": format!("not a directory: {dir}")}));
    }
    let path = base.join("patent-report.json");
    match std::fs::read_to_string(&path) {
        Ok(body) => HttpResponse::Ok()
            .content_type("application/json")
            .body(body),
        Err(e) => HttpResponse::NotFound()
            .json(serde_json::json!({"error": format!("{}: {e}", path.display())})),
    }
}

/// Start the API server. Blocks until shutdown.
pub async fn serve(host: &str, port: u16) -> std::io::Result<()> {
    eprintln!("[patent-forge] serving on http://{host}:{port}");
    // Shared across workers — one limiter for the whole server.
    let limiter = web::Data::new(RateLimiter::default());
    HttpServer::new(move || {
        let cors = Cors::permissive();
        App::new()
            .wrap(cors)
            .app_data(limiter.clone())
            .route("/health", web::get().to(health))
            .route("/api/v1/scan", web::post().to(scan))
            .route("/api/v1/report", web::get().to(report))
    })
    .bind((host, port))?
    .run()
    .await
}
