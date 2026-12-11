use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{header, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use fs2::FileExt;
use rust_shared_modules::bicc::{BICCStats, TieredStorageStats, BICC};
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io;
use std::net::SocketAddr;
use std::path::{Path as FsPath, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tracing::{error, info};

const MAX_CACHE_ITEM_BYTES: usize = 64 * 1024 * 1024;
const AUTOMATIC_PREFETCH_BATCH_SIZE: usize = 32;
const MAX_AUTOMATIC_PREFETCH_INTERVAL_SECS: u64 = 86_400;

#[derive(Clone)]
struct ServerState {
    cache: Arc<BICC>,
    token: Option<Arc<str>>,
    prefetch_metrics: Arc<PrefetchMetrics>,
}

#[derive(Default)]
struct PrefetchMetrics {
    runs: AtomicU64,
    promoted_entries: AtomicU64,
    failures: AtomicU64,
}

#[derive(Deserialize)]
struct RevalidateRequest {
    tags: Vec<String>,
}

#[derive(Deserialize)]
struct PrefetchRequest {
    limit: usize,
}

#[derive(Serialize)]
struct PrefetchResponse {
    promoted_entries: usize,
}

#[derive(Serialize)]
struct ServiceStats {
    cache: BICCStats,
    storage: TieredStorageStats,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().init();

    let address: SocketAddr = std::env::var("BICC_CACHE_BIND")
        .unwrap_or_else(|_| "127.0.0.1:8088".to_owned())
        .parse()?;
    let token = std::env::var("BICC_CACHE_TOKEN")
        .ok()
        .filter(|value| !value.is_empty());
    if !address.ip().is_loopback() && token.is_none() {
        return Err("BICC_CACHE_TOKEN is required when binding outside loopback".into());
    }

    let cache_dir = std::env::var_os("BICC_CACHE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(".bicc_cache"));
    let _cache_lock = acquire_cache_directory_lock(&cache_dir)?;
    let cache = Arc::new(BICC::new(cache_dir).await?);
    let prefetch_interval = parse_automatic_prefetch_interval(
        std::env::var("BICC_PREFETCH_INTERVAL_SECS").ok().as_deref(),
    )
    .map_err(|error| io::Error::new(io::ErrorKind::InvalidInput, error))?;
    let prefetch_metrics = Arc::new(PrefetchMetrics::default());
    if let Some(interval) = prefetch_interval {
        if !cache.config().enable_predictive_lru {
            return Err("BICC_PREFETCH_INTERVAL_SECS requires predictive LRU to be enabled".into());
        }
        info!(
            interval_seconds = interval.as_secs(),
            batch_size = AUTOMATIC_PREFETCH_BATCH_SIZE,
            "BICC automatic prefetch enabled"
        );
        let _prefetch_task =
            spawn_automatic_prefetch(Arc::clone(&cache), Arc::clone(&prefetch_metrics), interval);
    }
    let state = ServerState {
        cache,
        token: token.map(Arc::<str>::from),
        prefetch_metrics,
    };

    let app = build_router(state);

    let listener = tokio::net::TcpListener::bind(address).await?;
    tracing::info!(%address, "BICC cache service listening");
    axum::serve(listener, app).await?;
    Ok(())
}

fn parse_automatic_prefetch_interval(value: Option<&str>) -> Result<Option<Duration>, String> {
    let Some(value) = value else {
        return Ok(None);
    };
    let seconds = value
        .parse::<u64>()
        .map_err(|error| format!("BICC_PREFETCH_INTERVAL_SECS must be an integer: {error}"))?;
    if seconds == 0 {
        return Ok(None);
    }
    if seconds > MAX_AUTOMATIC_PREFETCH_INTERVAL_SECS {
        return Err(format!(
            "BICC_PREFETCH_INTERVAL_SECS must be at most {MAX_AUTOMATIC_PREFETCH_INTERVAL_SECS}"
        ));
    }
    Ok(Some(Duration::from_secs(seconds)))
}

fn spawn_automatic_prefetch(
    cache: Arc<BICC>,
    metrics: Arc<PrefetchMetrics>,
    interval: Duration,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval_at(tokio::time::Instant::now() + interval, interval);
        loop {
            ticker.tick().await;
            metrics.runs.fetch_add(1, Ordering::Relaxed);
            match cache
                .prefetch_predicted(AUTOMATIC_PREFETCH_BATCH_SIZE)
                .await
            {
                Ok(promoted_entries) if promoted_entries > 0 => {
                    metrics
                        .promoted_entries
                        .fetch_add(promoted_entries as u64, Ordering::Relaxed);
                    info!(promoted_entries, "BICC automatic prefetch completed");
                }
                Ok(_) => {}
                Err(error) => {
                    metrics.failures.fetch_add(1, Ordering::Relaxed);
                    error!(error = %error, "BICC automatic prefetch failed");
                }
            }
        }
    })
}

fn build_router(state: ServerState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/v1/stats", get(stats))
        .route("/metrics", get(metrics))
        .route(
            "/v1/cache/:key",
            get(get_entry).put(put_entry).delete(delete_entry),
        )
        .route("/v1/tags/revalidate", post(revalidate_tags))
        .route("/v1/prefetch", post(prefetch))
        .layer(DefaultBodyLimit::max(MAX_CACHE_ITEM_BYTES + 1024 * 1024))
        .route_layer(middleware::from_fn_with_state(state.clone(), authorize))
        .with_state(state)
}

async fn authorize(
    State(state): State<ServerState>,
    request: axum::extract::Request,
    next: Next,
) -> Response {
    let Some(expected) = state.token.as_deref() else {
        return next.run(request).await;
    };
    let supplied = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "));
    if supplied.is_some_and(|value| constant_time_eq(value.as_bytes(), expected.as_bytes())) {
        next.run(request).await
    } else {
        StatusCode::UNAUTHORIZED.into_response()
    }
}

async fn health() -> &'static str {
    "ok"
}

async fn stats(State(state): State<ServerState>) -> Result<Json<ServiceStats>, StatusCode> {
    let cache = state.cache.stats().await;
    let storage = state.cache.storage_stats().map_err(|error| {
        error!(error = %error, "BICC cache statistics read failed");
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    Ok(Json(ServiceStats { cache, storage }))
}

async fn metrics(State(state): State<ServerState>) -> Result<Response, StatusCode> {
    let cache = state.cache.stats().await;
    let storage = state.cache.storage_stats().map_err(|error| {
        error!(error = %error, "BICC cache metrics read failed");
        StatusCode::INTERNAL_SERVER_ERROR
    })?;
    Ok((
        [(
            header::CONTENT_TYPE,
            "text/plain; version=0.0.4; charset=utf-8",
        )],
        prometheus_metrics(&cache, &storage, &state.prefetch_metrics),
    )
        .into_response())
}

fn prometheus_metrics(
    cache: &BICCStats,
    storage: &TieredStorageStats,
    prefetch: &PrefetchMetrics,
) -> String {
    format!(
        concat!(
            "# HELP bicc_cache_hits_total Successful cache reads.\n",
            "# TYPE bicc_cache_hits_total counter\n",
            "bicc_cache_hits_total {}\n",
            "# HELP bicc_cache_misses_total Cache reads without an entry.\n",
            "# TYPE bicc_cache_misses_total counter\n",
            "bicc_cache_misses_total {}\n",
            "# HELP bicc_cache_items Current number of indexed cache entries.\n",
            "# TYPE bicc_cache_items gauge\n",
            "bicc_cache_items {}\n",
            "# HELP bicc_cache_tier_bytes Current bytes stored per local tier.\n",
            "# TYPE bicc_cache_tier_bytes gauge\n",
            "bicc_cache_tier_bytes{{tier=\"hot\"}} {}\n",
            "bicc_cache_tier_bytes{{tier=\"warm\"}} {}\n",
            "bicc_cache_tier_bytes{{tier=\"cold\"}} {}\n",
            "# HELP bicc_cache_objects Current number of stored content blobs.\n",
            "# TYPE bicc_cache_objects gauge\n",
            "bicc_cache_objects {}\n",
            "# HELP bicc_automatic_prefetch_runs_total Automatic prefetch cycles started.\n",
            "# TYPE bicc_automatic_prefetch_runs_total counter\n",
            "bicc_automatic_prefetch_runs_total {}\n",
            "# HELP bicc_automatic_prefetch_promoted_entries_total Entries promoted by automatic prefetch.\n",
            "# TYPE bicc_automatic_prefetch_promoted_entries_total counter\n",
            "bicc_automatic_prefetch_promoted_entries_total {}\n",
            "# HELP bicc_automatic_prefetch_failures_total Automatic prefetch cycles that failed.\n",
            "# TYPE bicc_automatic_prefetch_failures_total counter\n",
            "bicc_automatic_prefetch_failures_total {}\n",
        ),
        cache.cache_hits,
        cache.cache_misses,
        cache.total_items,
        storage.hot_bytes,
        storage.warm_bytes,
        storage.cold_bytes,
        storage.objects,
        prefetch.runs.load(Ordering::Relaxed),
        prefetch.promoted_entries.load(Ordering::Relaxed),
        prefetch.failures.load(Ordering::Relaxed),
    )
}

async fn get_entry(
    State(state): State<ServerState>,
    Path(key): Path<String>,
) -> Result<Response, StatusCode> {
    let key = next_cache_key(&key);
    match state.cache.get::<Vec<u8>>(&key).await {
        Ok(Some(data)) => {
            Ok(([(header::CONTENT_TYPE, "application/octet-stream")], data).into_response())
        }
        Ok(None) => Err(StatusCode::NOT_FOUND),
        Err(error) => {
            error!(error = %error, "BICC cache read failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn put_entry(
    State(state): State<ServerState>,
    Path(key): Path<String>,
    body: Bytes,
) -> Result<StatusCode, StatusCode> {
    let (tags, data) = decode_entry(&body)?;
    let key = next_cache_key(&key);
    match state.cache.put_with_tags(&key, &data, &tags).await {
        Ok(()) => Ok(StatusCode::NO_CONTENT),
        Err(error) => {
            error!(error = %error, "BICC cache write failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn delete_entry(
    State(state): State<ServerState>,
    Path(key): Path<String>,
) -> Result<StatusCode, StatusCode> {
    match state.cache.delete(&next_cache_key(&key)).await {
        Ok(_) => Ok(StatusCode::NO_CONTENT),
        Err(error) => {
            error!(error = %error, "BICC cache delete failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn revalidate_tags(
    State(state): State<ServerState>,
    Json(request): Json<RevalidateRequest>,
) -> Result<StatusCode, StatusCode> {
    match state.cache.revalidate_tags(&request.tags).await {
        Ok(_) => Ok(StatusCode::NO_CONTENT),
        Err(error) => {
            error!(error = %error, "BICC tag revalidation failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

async fn prefetch(
    State(state): State<ServerState>,
    Json(request): Json<PrefetchRequest>,
) -> Result<Json<PrefetchResponse>, StatusCode> {
    match state.cache.prefetch_predicted(request.limit).await {
        Ok(promoted_entries) => Ok(Json(PrefetchResponse { promoted_entries })),
        Err(error) => {
            error!(error = %error, "BICC predictive prefetch failed");
            Err(StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

fn next_cache_key(key: &str) -> String {
    format!("next-cache:{key}")
}

fn acquire_cache_directory_lock(cache_dir: &FsPath) -> io::Result<File> {
    fs::create_dir_all(cache_dir)?;
    let lock_file = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(cache_dir.join(".bicc-cache-server.lock"))?;
    lock_file.try_lock_exclusive()?;
    Ok(lock_file)
}

fn decode_entry(body: &[u8]) -> Result<(Vec<String>, Vec<u8>), StatusCode> {
    if body.len() < 4 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let tags_length =
        u32::from_be_bytes(body[..4].try_into().map_err(|_| StatusCode::BAD_REQUEST)?) as usize;
    if tags_length > body.len() - 4 {
        return Err(StatusCode::BAD_REQUEST);
    }
    if body.len() - 4 - tags_length > MAX_CACHE_ITEM_BYTES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    let tags: Vec<String> =
        serde_json::from_slice(&body[4..4 + tags_length]).map_err(|_| StatusCode::BAD_REQUEST)?;
    if tags.iter().any(String::is_empty) {
        return Err(StatusCode::BAD_REQUEST);
    }
    Ok((tags, body[4 + tags_length..].to_vec()))
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    left.iter()
        .zip(right)
        .fold(0_u8, |difference, (left, right)| {
            difference | (left ^ right)
        })
        == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures::future::join_all;
    use rust_shared_modules::bicc::BICCConfig;
    use std::sync::Arc;
    use tempfile::tempdir;

    #[test]
    fn automatic_prefetch_interval_is_opt_in_and_bounded() {
        assert_eq!(parse_automatic_prefetch_interval(None).unwrap(), None);
        assert_eq!(parse_automatic_prefetch_interval(Some("0")).unwrap(), None);
        assert_eq!(
            parse_automatic_prefetch_interval(Some("30")).unwrap(),
            Some(Duration::from_secs(30))
        );
        assert_eq!(
            parse_automatic_prefetch_interval(Some("86400")).unwrap(),
            Some(Duration::from_secs(86_400))
        );
        assert!(parse_automatic_prefetch_interval(Some("invalid")).is_err());
        assert!(parse_automatic_prefetch_interval(Some("86401")).is_err());
    }

    #[tokio::test]
    async fn background_prefetch_runs_and_updates_metrics() {
        let directory = tempdir().unwrap();
        let cache = Arc::new(
            BICC::with_config(BICCConfig {
                cache_dir: directory.path().to_path_buf(),
                hot_tier_size: 32,
                warm_tier_size: 32,
                cold_tier_size: 1024,
                prediction_accuracy_threshold: 0.0,
                ..Default::default()
            })
            .await
            .unwrap(),
        );
        for value in [1_u8, 2, 3] {
            cache
                .put(&format!("background-{value}"), &vec![value; 1024])
                .await
                .unwrap();
        }

        let metrics = Arc::new(PrefetchMetrics::default());
        let worker = spawn_automatic_prefetch(
            Arc::clone(&cache),
            Arc::clone(&metrics),
            Duration::from_millis(10),
        );
        let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
        let ran = loop {
            if metrics.runs.load(Ordering::Relaxed) > 0 {
                break true;
            }
            if tokio::time::Instant::now() >= deadline {
                break false;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        };
        worker.abort();
        let _ = worker.await;

        assert!(ran, "background prefetch did not run on its interval");
        assert!(metrics.failures.load(Ordering::Relaxed) == 0);
    }

    #[test]
    fn decodes_tagged_cache_body() {
        let tags = serde_json::to_vec(&vec!["route:home".to_owned()]).unwrap();
        let data = b"serialized cache item";
        let mut body = Vec::new();
        body.extend_from_slice(&(tags.len() as u32).to_be_bytes());
        body.extend_from_slice(&tags);
        body.extend_from_slice(data);

        let (decoded_tags, decoded_data) = decode_entry(&body).unwrap();
        assert_eq!(decoded_tags, ["route:home"]);
        assert_eq!(decoded_data, data);
    }

    #[test]
    fn rejects_malformed_or_oversized_cache_bodies() {
        assert_eq!(
            decode_entry(&[0, 0, 0]).unwrap_err(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            decode_entry(&[0, 0, 0, 10, b'[']).unwrap_err(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(decode_entry(&[0, 0, 0, 2, b'[', b']']).unwrap().1, b"");
    }

    #[test]
    fn authenticates_tokens_without_accepting_prefix_matches() {
        assert!(constant_time_eq(b"secret", b"secret"));
        assert!(!constant_time_eq(b"secret", b"secret2"));
        assert_eq!(next_cache_key("page"), "next-cache:page");
    }

    #[test]
    fn allows_only_one_server_lock_per_cache_directory() {
        let directory = tempdir().unwrap();
        let first_lock = acquire_cache_directory_lock(directory.path()).unwrap();

        assert!(acquire_cache_directory_lock(directory.path()).is_err());

        FileExt::unlock(&first_lock).unwrap();
        assert!(acquire_cache_directory_lock(directory.path()).is_ok());
    }

    #[test]
    fn exports_prometheus_metrics_for_cache_and_tiers() {
        let cache = BICCStats {
            cache_hits: 4,
            cache_misses: 2,
            total_items: 3,
            ..Default::default()
        };
        let storage = TieredStorageStats {
            hot_bytes: 10,
            warm_bytes: 20,
            cold_bytes: 30,
            objects: 4,
        };
        let prefetch = PrefetchMetrics::default();
        prefetch.runs.store(2, Ordering::Relaxed);
        prefetch.promoted_entries.store(3, Ordering::Relaxed);

        let metrics = prometheus_metrics(&cache, &storage, &prefetch);

        assert!(metrics.contains("bicc_cache_hits_total 4\n"));
        assert!(metrics.contains("bicc_cache_misses_total 2\n"));
        assert!(metrics.contains("bicc_cache_tier_bytes{tier=\"cold\"} 30\n"));
        assert!(metrics.contains("bicc_cache_objects 4\n"));
        assert!(metrics.contains("bicc_automatic_prefetch_runs_total 2\n"));
        assert!(metrics.contains("bicc_automatic_prefetch_promoted_entries_total 3\n"));
        assert!(metrics.contains("bicc_automatic_prefetch_failures_total 0\n"));
    }

    #[tokio::test]
    async fn serves_concurrent_cache_requests_and_recovers_entries_after_restart() {
        let directory = tempdir().unwrap();
        let token = Arc::<str>::from("integration-test-token");
        let cache = Arc::new(BICC::new(directory.path()).await.unwrap());
        let state = ServerState {
            cache,
            token: Some(Arc::clone(&token)),
            prefetch_metrics: Arc::default(),
        };
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let service = tokio::spawn(async move {
            axum::serve(listener, build_router(state)).await.unwrap();
        });
        let client = reqwest::Client::new();
        let base = format!("http://{address}");
        let unauthenticated = client.get(format!("{base}/metrics")).send().await.unwrap();
        assert_eq!(unauthenticated.status(), StatusCode::UNAUTHORIZED);

        let requests = (0..16).map(|index| {
            let client = client.clone();
            let base = base.clone();
            let token = Arc::clone(&token);
            async move {
                let key = format!("load-{index}");
                let value = format!("value-{index}");
                let mut body = vec![0, 0, 0, 2, b'[', b']'];
                body.extend_from_slice(value.as_bytes());
                let put = client
                    .put(format!("{base}/v1/cache/{key}"))
                    .bearer_auth(token.as_ref())
                    .body(body)
                    .send()
                    .await
                    .unwrap();
                assert_eq!(put.status(), StatusCode::NO_CONTENT);
                let get = client
                    .get(format!("{base}/v1/cache/{key}"))
                    .bearer_auth(token.as_ref())
                    .send()
                    .await
                    .unwrap();
                assert_eq!(get.status(), StatusCode::OK);
                assert_eq!(get.bytes().await.expect("get.bytes().await must succeed"), value);
            }
        });
        join_all(requests).await;

        let prefetch = client
            .post(format!("{base}/v1/prefetch"))
            .bearer_auth(token.as_ref())
            .json(&serde_json::json!({ "limit": 16 }))
            .send()
            .await
            .unwrap();
        assert_eq!(prefetch.status(), StatusCode::OK);
        assert!(
            prefetch.json::<serde_json::Value>().await.expect("prefetch.json::<serde_json::Value>().await must succeed")["promoted_entries"].is_number()
        );
        let metrics = client
            .get(format!("{base}/metrics"))
            .bearer_auth(token.as_ref())
            .send()
            .await
            .unwrap();
        assert_eq!(metrics.status(), StatusCode::OK);
        assert!(metrics
            .text()
            .await
            .unwrap()
            .contains("bicc_cache_hits_total"));

        service.abort();
        let _ = service.await;
        let reopened = BICC::new(directory.path()).await.expect("BICC::new(directory.path()).await must succeed");
        assert_eq!(
            reopened.get::<String>("next-cache:load-7").await.expect("reopened.get::<String>('next-cache:load-7').await must succeed"),
            Some("value-7".to_owned())
        );
    }

    #[tokio::test]
    async fn reports_storage_write_failure_and_recovers_after_storage_is_restored() {
        let directory = tempdir().unwrap();
        let token = Arc::<str>::from("integration-test-token");
        let cache = Arc::new(BICC::new(directory.path()).await.unwrap());
        let state = ServerState {
            cache,
            token: Some(Arc::clone(&token)),
            prefetch_metrics: Arc::default(),
        };
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let service = tokio::spawn(async move {
            axum::serve(listener, build_router(state)).await.unwrap();
        });
        let client = reqwest::Client::new();
        let base = format!("http://{address}");
        let hot_tier = directory.path().join("objects").join("hot");
        let unavailable_tier = directory.path().join("objects").join("hot-unavailable");
        fs::rename(&hot_tier, &unavailable_tier).unwrap();
        fs::write(&hot_tier, b"storage unavailable").unwrap();

        let failed_writes = (0..16).map(|index| {
            let client = client.clone();
            let base = base.clone();
            let token = Arc::clone(&token);
            async move {
                let mut body = vec![0, 0, 0, 2, b'[', b']'];
                body.extend_from_slice(format!("value-{index}").as_bytes());
                client
                    .put(format!("{base}/v1/cache/fault-injection-{index}"))
                    .bearer_auth(token.as_ref())
                    .body(body)
                    .send()
                    .await
                    .unwrap()
                    .status()
            }
        });
        let failed_statuses = join_all(failed_writes).await;
        assert!(failed_statuses
            .iter()
            .all(|status| *status == StatusCode::INTERNAL_SERVER_ERROR));

        fs::remove_file(&hot_tier).expect("fs::remove_file(&hot_tier) must succeed");
        fs::rename(&unavailable_tier, &hot_tier).expect("fs::rename(&unavailable_tier, &hot_tier) must succeed");
        let body = vec![0, 0, 0, 2, b'[', b']', b'v', b'a', b'l', b'u', b'e'];
        let recovered_write = client
            .put(format!("{base}/v1/cache/fault-injection"))
            .bearer_auth(token.as_ref())
            .body(body)
            .send()
            .await
            .unwrap();
        assert_eq!(recovered_write.status(), StatusCode::NO_CONTENT);
        let recovered_read = client
            .get(format!("{base}/v1/cache/fault-injection"))
            .bearer_auth(token.as_ref())
            .send()
            .await
            .unwrap();
        assert_eq!(recovered_read.status(), StatusCode::OK);
        assert_eq!(recovered_read.bytes().await.expect("recovered_read.bytes().await must succeed").as_ref(), b"value");

        service.abort();
        let _ = service.await;
    }
}
