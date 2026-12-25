//! rust-analytics-engine sidecar — Fase 1.
//!
//! Sirve la telemetría predictiva real (`prediction_execution_records.jsonl`,
//! ~315K rows) como tabla Arrow/DataFusion en RAM y expone SQL analítico.
//!
//! Endpoints:
//!   GET  /health
//!   POST /api/v1/analytics/query   {"sql": "SELECT ..."}   (header X-Sidecar-Key)
//!   GET  /api/v1/analytics/tables
//!
//! Env:
//!   ANALYTICS_PORT        (default 8093)
//!   ANALYTICS_JSONL_PATH  (default ../../.agents/state/prediction_execution_records.jsonl)
//!   SIDECAR_API_KEY       (auth del endpoint /query)

use std::env;
use std::path::PathBuf;
use std::time::Instant;

use actix_web::{web, App, HttpRequest, HttpResponse, HttpServer};
use datafusion::prelude::SessionContext;
use serde::Deserialize;
use tokio::sync::RwLock;

use rust_analytics_engine::engine::{self, EXEC_TABLE_NAME};

struct AppState {
    ctx: RwLock<SessionContext>,
    rows_loaded: usize,
    bad_lines: u64,
    load_ms: u128,
    started: Instant,
}

#[derive(Deserialize)]
struct QueryBody {
    sql: String,
    /// cap de filas devueltas (default 1000, máx 10000)
    #[serde(default = "default_limit")]
    limit: usize,
}

fn default_limit() -> usize {
    1000
}

fn authorized(req: &HttpRequest) -> bool {
    let expected = env::var("SIDECAR_API_KEY").unwrap_or_default();
    if expected.is_empty() {
        return true; // dev mode: sin key configurada no se exige
    }
    req.headers()
        .get("X-Sidecar-Key")
        .and_then(|v| v.to_str().ok())
        .map(|k| k.trim() == expected.trim())
        .unwrap_or(false)
}

async fn health(st: web::Data<AppState>) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "rust-analytics-engine",
        "tables": { EXEC_TABLE_NAME: st.rows_loaded },
        "bad_lines": st.bad_lines,
        "load_ms": st.load_ms,
        "uptime_s": st.started.elapsed().as_secs(),
    }))
}

async fn tables(st: web::Data<AppState>) -> HttpResponse {
    let _ = st;
    HttpResponse::Ok().json(serde_json::json!({
        "tables": [{
            "name": EXEC_TABLE_NAME,
            "description": "prediction_execution_records.jsonl — telemetría predictiva del swarm",
            "columns": [
                "prediction_id","domain","method_id",
                "predicted_impact","actual_impact",
                "predicted_cost","actual_cost",
                "predicted_time_hours","actual_time_hours",
                "confidence_pct","was_successful","ts"
            ]
        }]
    }))
}

async fn query(st: web::Data<AppState>, req: HttpRequest, body: web::Json<QueryBody>) -> HttpResponse {
    if !authorized(&req) {
        return HttpResponse::Unauthorized().json(serde_json::json!({"error": "invalid or missing X-Sidecar-Key"}));
    }
    let sql = body.sql.trim().to_string();
    if sql.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "campo requerido: sql"}));
    }
    // guard: solo SELECT (v1 read-only)
    let head = sql.split_whitespace().next().unwrap_or("").to_uppercase();
    if head != "SELECT" && head != "WITH" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "solo queries SELECT/WITH (read-only)"}));
    }
    let limit = body.limit.clamp(1, 10_000);

    let ctx = st.ctx.read().await;
    let t = Instant::now();
    let df = match ctx.sql(&sql).await {
        Ok(d) => d,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({"error": format!("sql: {e}")}));
        }
    };
    let batches = match df.collect().await {
        Ok(b) => b,
        Err(e) => {
            return HttpResponse::InternalServerError()
                .json(serde_json::json!({"error": format!("exec: {e}")}));
        }
    };
    let exec_ms = t.elapsed().as_secs_f64() * 1000.0;

    // cap de filas post-hoc (el engine ya ejecutó; el cap protege el payload)
    let mut total = 0usize;
    let mut kept: Vec<arrow::record_batch::RecordBatch> = Vec::new();
    for b in batches {
        if total >= limit {
            break;
        }
        let take = (limit - total).min(b.num_rows());
        if take < b.num_rows() {
            kept.push(b.slice(0, take));
        } else {
            kept.push(b);
        }
        total += take;
    }
    let truncated = total >= limit;

    let mut out = engine::batches_to_json(&kept);
    out["exec_ms"] = serde_json::json!(exec_ms);
    out["truncated"] = serde_json::json!(truncated);
    HttpResponse::Ok().json(out)
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let port: u16 = env::var("ANALYTICS_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8093);
    let jsonl = env::var("ANALYTICS_JSONL_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            PathBuf::from("../../.agents/state/prediction_execution_records.jsonl")
        });

    // El store rota por tamaño (learning_engine MAX_STORE_BYTES): el
    // activo `prediction_execution_records.jsonl` + archives
    // `prediction_execution_records.<ts>.jsonl` en el mismo dir. Sin
    // esto cada rotación achicaba la tabla a la ventana reciente.
    let mut store_files = vec![jsonl.clone()];
    if let (Some(dir), Some(stem)) = (
        jsonl.parent(),
        jsonl.file_stem().and_then(|s| s.to_str()),
    ) {
        let mut archives: Vec<PathBuf> = std::fs::read_dir(dir)
            .map(|rd| {
                rd.filter_map(|e| e.ok().map(|e| e.path()))
                    .filter(|p| {
                        p.file_name()
                            .and_then(|n| n.to_str())
                            .map(|n| {
                                n != jsonl.file_name().and_then(|f| f.to_str()).unwrap_or("")
                                    && n.starts_with(stem)
                                    && n.as_bytes().get(stem.len()) == Some(&b'.')
                                    && n.ends_with(".jsonl")
                            })
                            .unwrap_or(false)
                    })
                    .collect()
            })
            .unwrap_or_default();
        archives.sort();
        store_files.extend(archives);
    }

    println!("rust-analytics-engine :{port} — cargando {} store(s)", store_files.len());
    let t = Instant::now();
    let mut records = Vec::new();
    let mut bad = 0u64;
    for path in &store_files {
        let (r, b) = engine::load_exec_jsonl(path)
            .unwrap_or_else(|e| panic!("no se pudo leer {path:?}: {e}"));
        records.extend(r);
        bad += b;
    }
    let n = records.len();
    println!(
        "jsonl parse: {n} records ({bad} líneas malas, {} archivos) en {} ms",
        store_files.len(),
        t.elapsed().as_millis()
    );

    let t = Instant::now();
    let ctx = engine::session_with_exec(&records)
        .await
        .expect("memtable build failed");
    println!("memtable: {} ms", t.elapsed().as_millis());
    drop(records);

    let state = web::Data::new(AppState {
        ctx: RwLock::new(ctx),
        rows_loaded: n,
        bad_lines: bad,
        load_ms: t.elapsed().as_millis(),
        started: Instant::now(),
    });

    println!("listening on 0.0.0.0:{port}");
    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(("0.0.0.0", port)) {
                Ok(listener) => {
                    drop(listener);
                    break;
                }
                Err(e)
                    if e.kind() == std::io::ErrorKind::AddrInUse && bind_attempts < 45 =>
                {
                    bind_attempts += 1;
                    eprintln!("puerto ocupado (posible huérfano) — reintento {} en 2s (máx 90s)", bind_attempts);
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
                Err(e) => return Err(e.into()),
            }
        }
    }

    HttpServer::new(move || {
        App::new()
            .app_data(state.clone())
            .route("/health", web::get().to(health))
            .route("/api/v1/analytics/tables", web::get().to(tables))
            .route("/api/v1/analytics/query", web::post().to(query))
    })
    .bind(("0.0.0.0", port))?
    .run()
    .await
}
