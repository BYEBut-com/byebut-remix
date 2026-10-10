/// Integration of 5 new Rust apps with Actix-web
///
/// Exposes endpoints for:
/// - Cache Manager (LRU, LFU, ARC, CLOCK policies)
/// - Performance Profiler (CPU, memory, latency analysis)
/// - Metrics Dashboard (real-time aggregation + Prometheus)
/// - Task Executor (queue with priority + retries)
/// - Document Analyzer (markdown, code, PDF extraction)

use actix_web::{web, HttpResponse, Responder, middleware::Logger};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::{debug, info};

use crate::modules::{
    cache_manager::{CacheManager, EvictionPolicy, CacheStats},
    perf_profiler::PerfProfiler,
    metrics_dashboard::{MetricsDashboard, DashboardHealth},
    task_executor::{TaskExecutor, Task, TaskStatus, ExecutorStats},
    document_analyzer::DocumentAnalyzer,
};

/// Container para los 5 apps
pub struct Apps5Container {
    pub cache: Arc<Mutex<CacheManager>>,
    pub profiler: Arc<Mutex<PerfProfiler>>,
    pub metrics: Arc<Mutex<MetricsDashboard>>,
    pub executor: Arc<Mutex<TaskExecutor>>,
    pub analyzer: Arc<Mutex<DocumentAnalyzer>>,
}

impl Apps5Container {
    pub fn new() -> Self {
        Self {
            cache: Arc::new(Mutex::new(CacheManager::new(100))), // 100 MB cache
            profiler: Arc::new(Mutex::new(PerfProfiler::new())),
            metrics: Arc::new(Mutex::new(MetricsDashboard::new())),
            executor: Arc::new(Mutex::new(TaskExecutor::new())),
            analyzer: Arc::new(Mutex::new(DocumentAnalyzer::new())),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// CACHE MANAGER ENDPOINTS (6)
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct CacheGetResponse {
    pub value: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CacheSetRequest {
    pub value: String,
    pub ttl_seconds: u64,
}

pub async fn cache_get(
    container: web::Data<Apps5Container>,
    key: web::Path<String>,
) -> impl Responder {
    let cache = container.cache.lock().await;
    match cache.get(key.as_str()).await {
        Ok(value) => {
            let response = CacheGetResponse {
                value: value.map(|v| String::from_utf8_lossy(&v).to_string()),
            };
            debug!("Cache GET {}: ok", key);
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            debug!("Cache GET {}: error {}", key, e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn cache_set(
    container: web::Data<Apps5Container>,
    key: web::Path<String>,
    req: web::Json<CacheSetRequest>,
) -> impl Responder {
    let cache = container.cache.lock().await;
    let value = req.value.clone().into_bytes();
    match cache.set(key.to_string(), value, req.ttl_seconds).await {
        Ok(_) => {
            info!("Cache SET {}: ttl={}s", key, req.ttl_seconds);
            HttpResponse::Created().json(serde_json::json!({
                "key": key.to_string(),
                "ttl_seconds": req.ttl_seconds,
                "status": "set"
            }))
        }
        Err(e) => {
            debug!("Cache SET {}: error {}", key, e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn cache_delete(
    container: web::Data<Apps5Container>,
    key: web::Path<String>,
) -> impl Responder {
    let cache = container.cache.lock().await;
    match cache.delete(key.as_str()).await {
        Ok(_) => {
            debug!("Cache DELETE {}: ok", key);
            HttpResponse::NoContent().finish()
        }
        Err(e) => {
            debug!("Cache DELETE {}: error {}", key, e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn cache_flush(container: web::Data<Apps5Container>) -> impl Responder {
    let cache = container.cache.lock().await;
    match cache.flush().await {
        Ok(_) => {
            info!("Cache FLUSH: all entries cleared");
            HttpResponse::Ok().json(serde_json::json!({
                "status": "flushed"
            }))
        }
        Err(e) => {
            debug!("Cache FLUSH: error {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn cache_stats(container: web::Data<Apps5Container>) -> impl Responder {
    let cache = container.cache.lock().await;
    match cache.stats().await {
        Ok(stats) => {
            debug!("Cache STATS: {} entries, {:.2}% hit rate", stats.entries, stats.hit_rate);
            HttpResponse::Ok().json(stats)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn cache_set_policy(
    container: web::Data<Apps5Container>,
    policy: web::Path<String>,
) -> impl Responder {
    let policy_str = policy.to_lowercase();
    let cache_policy = match policy_str.as_str() {
        "lru" => EvictionPolicy::LRU,
        "lfu" => EvictionPolicy::LFU,
        "arc" => EvictionPolicy::ARC,
        "clock" => EvictionPolicy::CLOCK,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "Unknown policy. Valid: lru, lfu, arc, clock"
            }))
        }
    };

    let cache = container.cache.lock().await;
    match cache.set_policy(cache_policy).await {
        Ok(_) => {
            info!("Cache policy set to: {:?}", cache_policy);
            HttpResponse::Ok().json(serde_json::json!({
                "policy": policy_str,
                "status": "set"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANCE PROFILER ENDPOINTS (6)
// ─────────────────────────────────────────────────────────────────────────────

pub async fn profiler_snapshot(container: web::Data<Apps5Container>) -> impl Responder {
    let profiler = container.profiler.lock().await;
    match profiler.snapshot().await {
        Ok(snapshot) => {
            debug!("Profiler SNAPSHOT: ts={}", snapshot.timestamp);
            HttpResponse::Ok().json(snapshot)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn profiler_baseline(container: web::Data<Apps5Container>) -> impl Responder {
    let profiler = container.profiler.lock().await;
    match profiler.set_baseline().await {
        Ok(_) => {
            info!("Profiler BASELINE set");
            HttpResponse::Ok().json(serde_json::json!({
                "status": "baseline_set"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// METRICS DASHBOARD ENDPOINTS (6)
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct MetricRecordRequest {
    pub name: String,
    pub value: f64,
}

pub async fn metrics_record(
    container: web::Data<Apps5Container>,
    req: web::Json<MetricRecordRequest>,
) -> impl Responder {
    let metrics = container.metrics.lock().await;
    match metrics.record(&req.name, req.value).await {
        Ok(_) => {
            debug!("Metrics RECORD: {} = {}", req.name, req.value);
            HttpResponse::Created().json(serde_json::json!({
                "name": &req.name,
                "value": req.value,
                "status": "recorded"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn metrics_current(container: web::Data<Apps5Container>) -> impl Responder {
    let metrics = container.metrics.lock().await;
    match metrics.current().await {
        Ok(current_metrics) => {
            debug!("Metrics CURRENT: {} metrics", current_metrics.len());
            HttpResponse::Ok().json(serde_json::json!({
                "metrics": current_metrics
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn metrics_health(container: web::Data<Apps5Container>) -> impl Responder {
    let metrics = container.metrics.lock().await;
    match metrics.health().await {
        Ok(health) => {
            debug!("Metrics HEALTH: error_rate={:.2}%", health.error_rate);
            HttpResponse::Ok().json(health)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

/// `GET /metrics/export` — Exporta métricas en formato texto Prometheus.
///
/// Content-Type: `text/plain; version=0.0.4; charset=utf-8`
/// Compatible con scrape de Prometheus sin dependencias externas.
pub async fn metrics_export(container: web::Data<Apps5Container>) -> impl Responder {
    let metrics = container.metrics.lock().await;
    let body = metrics.export_prometheus().await;
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

// ─────────────────────────────────────────────────────────────────────────────
// TASK EXECUTOR ENDPOINTS (6)
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct TaskSubmitRequest {
    pub name: String,
    pub priority: u8,
}

pub async fn task_submit(
    container: web::Data<Apps5Container>,
    req: web::Json<TaskSubmitRequest>,
) -> impl Responder {
    let executor = container.executor.lock().await;
    let task = Task::new(req.name.clone(), req.priority);
    match executor.submit(task).await {
        Ok(task_id) => {
            info!("Task SUBMIT: id={}, priority={}", task_id, req.priority);
            HttpResponse::Accepted().json(serde_json::json!({
                "task_id": task_id,
                "status": "pending"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn task_status(
    container: web::Data<Apps5Container>,
    task_id: web::Path<String>,
) -> impl Responder {
    let executor = container.executor.lock().await;
    match executor.status(task_id.as_str()).await {
        Ok(Some(task)) => {
            debug!("Task STATUS {}: {:?}", task_id, task.status);
            HttpResponse::Ok().json(task)
        }
        Ok(None) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "Task not found"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn task_queue(container: web::Data<Apps5Container>) -> impl Responder {
    let executor = container.executor.lock().await;
    match executor.queue().await {
        Ok(tasks) => {
            let pending_count = tasks.iter().filter(|t| t.status == TaskStatus::Pending).count();
            debug!("Task QUEUE: {} pending tasks", pending_count);
            HttpResponse::Ok().json(serde_json::json!({
                "tasks": tasks,
                "pending_count": pending_count
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn task_cancel(
    container: web::Data<Apps5Container>,
    task_id: web::Path<String>,
) -> impl Responder {
    let executor = container.executor.lock().await;
    match executor.cancel(task_id.as_str()).await {
        Ok(_) => {
            info!("Task CANCEL: {}", task_id);
            HttpResponse::Ok().json(serde_json::json!({
                "task_id": task_id.to_string(),
                "status": "cancelled"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn task_stats(container: web::Data<Apps5Container>) -> impl Responder {
    let executor = container.executor.lock().await;
    match executor.stats().await {
        Ok(stats) => {
            debug!("Task STATS: {} pending, {} completed", stats.pending_tasks, stats.total_completed);
            HttpResponse::Ok().json(stats)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENT ANALYZER ENDPOINTS (6)
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct DocumentAnalyzeRequest {
    pub name: String,
    pub content_type: String, // markdown, code, pdf
    pub content: String,
}

pub async fn document_analyze(
    container: web::Data<Apps5Container>,
    req: web::Json<DocumentAnalyzeRequest>,
) -> impl Responder {
    let analyzer = container.analyzer.lock().await;
    match analyzer
        .analyze(
            req.name.clone(),
            req.content_type.clone(),
            req.content.clone(),
        )
        .await
    {
        Ok(analysis) => {
            info!("Document ANALYZE: id={}, type={}", analysis.id, req.content_type);
            HttpResponse::Created().json(analysis)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn document_get(
    container: web::Data<Apps5Container>,
    doc_id: web::Path<String>,
) -> impl Responder {
    let analyzer = container.analyzer.lock().await;
    match analyzer.get(doc_id.as_str()).await {
        Ok(Some(analysis)) => {
            debug!("Document GET {}: {}", doc_id, analysis.name);
            HttpResponse::Ok().json(analysis)
        }
        Ok(None) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "Document not found"
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn document_search(
    container: web::Data<Apps5Container>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let q = query.get("q").cloned().unwrap_or_default();
    let analyzer = container.analyzer.lock().await;
    match analyzer.search(&q).await {
        Ok(results) => {
            debug!("Document SEARCH: q='{}', {} results", q, results.len());
            HttpResponse::Ok().json(serde_json::json!({
                "query": q,
                "results": results,
                "count": results.len()
            }))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn document_delete(
    container: web::Data<Apps5Container>,
    doc_id: web::Path<String>,
) -> impl Responder {
    let analyzer = container.analyzer.lock().await;
    match analyzer.delete(doc_id.as_str()).await {
        Ok(_) => {
            info!("Document DELETE: {}", doc_id);
            HttpResponse::NoContent().finish()
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

pub async fn document_stats(container: web::Data<Apps5Container>) -> impl Responder {
    let analyzer = container.analyzer.lock().await;
    match analyzer.stats().await {
        Ok(stats) => {
            debug!("Document STATS: {} analyzed", stats.total_documents_analyzed);
            HttpResponse::Ok().json(stats)
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e.to_string()
            }))
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC HEALTH ENDPOINT
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct Apps5Health {
    pub status: String,
    pub cache: CacheStats,
    pub metrics: DashboardHealth,
    pub tasks: ExecutorStats,
}

pub async fn apps_5_health(container: web::Data<Apps5Container>) -> impl Responder {
    let cache = container.cache.lock().await;
    let metrics = container.metrics.lock().await;
    let executor = container.executor.lock().await;

    match (cache.stats().await, metrics.health().await, executor.stats().await) {
        (Ok(cache_stats), Ok(metrics_health), Ok(tasks_stats)) => {
            debug!("Apps5 HEALTH: all services operational");
            HttpResponse::Ok().json(serde_json::json!({
                "status": "operational",
                "cache": cache_stats,
                "metrics": metrics_health,
                "tasks": tasks_stats,
            }))
        }
        _ => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "degraded"
            }))
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────

pub fn configure_apps_5_routes(cfg: &mut web::ServiceConfig, container: web::Data<Apps5Container>) {
    cfg
        // Cache Manager routes
        .service(
            web::scope("/cache")
                .app_data(container.clone())
                .route("/health", web::get().to(cache_stats))
                .route("/stats", web::get().to(cache_stats))
                .route("/{key}", web::get().to(cache_get))
                .route("/{key}", web::post().to(cache_set))
                .route("/{key}", web::delete().to(cache_delete))
                .route("/flush", web::delete().to(cache_flush))
                .route("/policy/{name}", web::post().to(cache_set_policy))
        )
        // Performance Profiler routes
        .service(
            web::scope("/profiler")
                .app_data(container.clone())
                .route("/snapshot", web::get().to(profiler_snapshot))
                .route("/baseline", web::post().to(profiler_baseline))
        )
        // Metrics Dashboard routes
        .service(
            web::scope("/metrics")
                .app_data(container.clone())
                .route("/health", web::get().to(metrics_health))
                .route("/current", web::get().to(metrics_current))
                .route("/record", web::post().to(metrics_record))
                .route("/export", web::get().to(metrics_export))
        )
        // Task Executor routes
        .service(
            web::scope("/tasks")
                .app_data(container.clone())
                .route("/submit", web::post().to(task_submit))
                .route("/status/{id}", web::get().to(task_status))
                .route("/queue", web::get().to(task_queue))
                .route("/cancel/{id}", web::delete().to(task_cancel))
                .route("/stats", web::get().to(task_stats))
        )
        // Document Analyzer routes
        .service(
            web::scope("/documents")
                .app_data(container.clone())
                .route("/analyze", web::post().to(document_analyze))
                .route("/search", web::get().to(document_search))
                .route("/stats", web::get().to(document_stats))
                .route("/{id}", web::get().to(document_get))
                .route("/{id}", web::delete().to(document_delete))
        )
        // Global health check
        .route("/health", web::get().to(apps_5_health).wrap(Logger::default()));
}
