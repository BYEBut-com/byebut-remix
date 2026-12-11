//! Persistencia SQLite — API keys con planes, usage diario y log de
//! requests (billing-ready, mismo patrón que factcheck_store.rs).
//!
//! - DB path: `BYEBUT_LLM_DB` (default `llm_sidecar.db` en cwd).
//! - Si la DB no abre, todo degrada a modo memoria (nunca rompe el
//!   endpoint).
//! - Keys válidas = DB ∪ `BYEBUT_LLM_API_KEYS` env (DB gana en plan).

use rusqlite::{params, Connection};
use serde_json::json;
use std::sync::{Mutex, OnceLock};

pub struct LlmStore {
    conn: Mutex<Connection>,
}

fn open(path: &str) -> rusqlite::Result<LlmStore> {
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS llm_api_keys (
             key TEXT PRIMARY KEY,
             plan TEXT NOT NULL DEFAULT 'pro',
             created_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS llm_usage_daily (
             key TEXT NOT NULL,
             day INTEGER NOT NULL,
             requests INTEGER NOT NULL DEFAULT 0,
             prompt_tokens INTEGER NOT NULL DEFAULT 0,
             completion_tokens INTEGER NOT NULL DEFAULT 0,
             PRIMARY KEY (key, day)
         );
         CREATE TABLE IF NOT EXISTS llm_requests (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             key TEXT NOT NULL,
             model TEXT NOT NULL,
             endpoint TEXT NOT NULL,
             prompt_tokens INTEGER NOT NULL DEFAULT 0,
             completion_tokens INTEGER NOT NULL DEFAULT 0,
             latency_ms INTEGER NOT NULL DEFAULT 0,
             status TEXT NOT NULL DEFAULT 'ok',
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_llm_requests_key ON llm_requests(key, created_at);
         CREATE INDEX IF NOT EXISTS idx_llm_requests_model ON llm_requests(model, created_at);
         CREATE TABLE IF NOT EXISTS llm_subscriptions (
             id TEXT PRIMARY KEY,
             api_key TEXT NOT NULL,
             plan TEXT NOT NULL,
             status TEXT NOT NULL DEFAULT 'pending',
             mp_preference_id TEXT,
             mp_payment_id TEXT,
             payer_email TEXT,
             amount REAL,
             currency TEXT,
             created_at TEXT NOT NULL,
             paid_at TEXT
         );
         CREATE INDEX IF NOT EXISTS idx_llm_subs_status ON llm_subscriptions(status);
         CREATE TABLE IF NOT EXISTS llm_cache (
             cache_key TEXT PRIMARY KEY,
             endpoint TEXT NOT NULL,
             response_json TEXT NOT NULL,
             model TEXT NOT NULL,
             hits INTEGER NOT NULL DEFAULT 0,
             created_at TEXT NOT NULL,
             last_hit_at TEXT
         );",
    )?;
    // Columna task_type para routing aprendido (agregado por task_type
    // en /api/v1/route y llamadas fusion_*). ALTER ignorando error si la
    // columna ya existe (DBs creadas antes de esta migración).
    let _ = conn.execute("ALTER TABLE llm_requests ADD COLUMN task_type TEXT", []);
    Ok(LlmStore {
        conn: Mutex::new(conn),
    })
}

static DB: OnceLock<Option<LlmStore>> = OnceLock::new();

pub fn init(path: &str) {
    DB.get_or_init(|| match open(path) {
        Ok(s) => {
            tracing::info!("[LLM] store SQLite en {}", path);
            Some(s)
        }
        Err(e) => {
            tracing::warn!(
                "[LLM] SQLite no disponible en '{}': {} — modo memoria",
                path,
                e
            );
            None
        }
    });
}

fn db() -> Option<&'static LlmStore> {
    DB.get()?.as_ref()
}

fn today_epoch_day() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| (d.as_secs() / 86_400) as i64)
        .unwrap_or(0)
}

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

// --- Keys -------------------------------------------------------------------

/// Plan de una key: DB primero, si no existe devuelve None (el caller
/// puede consultar env).
pub fn key_plan(key: &str) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().ok()?;
    conn.query_row(
        "SELECT plan FROM llm_api_keys WHERE key = ?1",
        params![key],
        |r| r.get::<_, String>(0),
    )
    .ok()
}

/// Todas las keys persistidas (key, plan).
pub fn all_key_plans() -> Vec<(String, String)> {
    let Some(s) = db() else { return Vec::new() };
    let Ok(conn) = s.conn.lock() else {
        return Vec::new();
    };
    let mut stmt = match conn.prepare("SELECT key, plan FROM llm_api_keys") {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map(|rows| rows.flatten().collect())
        .unwrap_or_default()
}

pub fn upsert_key(key: &str, plan: &str) -> bool {
    let Some(s) = db() else { return false };
    let Ok(conn) = s.conn.lock() else {
        return false;
    };
    conn.execute(
        "INSERT INTO llm_api_keys (key, plan, created_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET plan = excluded.plan",
        params![key, plan, now_rfc3339()],
    )
    .is_ok()
}

pub fn delete_key(key: &str) -> bool {
    let Some(s) = db() else { return false };
    let Ok(conn) = s.conn.lock() else {
        return false;
    };
    conn.execute("DELETE FROM llm_api_keys WHERE key = ?1", params![key])
        .map(|n| n > 0)
        .unwrap_or(false)
}

// --- Usage ------------------------------------------------------------------

#[derive(Debug, Default, Clone, serde::Serialize)]
pub struct Usage {
    pub requests: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
}

pub fn usage_today(key: &str) -> Usage {
    let Some(s) = db() else {
        return Usage::default();
    };
    let Ok(conn) = s.conn.lock() else {
        return Usage::default();
    };
    conn.query_row(
        "SELECT requests, prompt_tokens, completion_tokens FROM llm_usage_daily
         WHERE key = ?1 AND day = ?2",
        params![key, today_epoch_day()],
        |r| {
            Ok(Usage {
                requests: r.get(0)?,
                prompt_tokens: r.get(1)?,
                completion_tokens: r.get(2)?,
            })
        },
    )
    .unwrap_or_default()
}

pub fn bump_usage(key: &str, prompt_tokens: i64, completion_tokens: i64) {
    let Some(s) = db() else { return };
    let Ok(conn) = s.conn.lock() else { return };
    let _ = conn.execute(
        "INSERT INTO llm_usage_daily (key, day, requests, prompt_tokens, completion_tokens)
         VALUES (?1, ?2, 1, ?3, ?4)
         ON CONFLICT(key, day) DO UPDATE SET
             requests = requests + 1,
             prompt_tokens = prompt_tokens + excluded.prompt_tokens,
             completion_tokens = completion_tokens + excluded.completion_tokens",
        params![key, today_epoch_day(), prompt_tokens, completion_tokens],
    );
}

pub fn log_request(
    key: &str,
    model: &str,
    endpoint: &str,
    prompt_tokens: i64,
    completion_tokens: i64,
    latency_ms: i64,
    status: &str,
) {
    log_request_typed(
        key,
        model,
        endpoint,
        prompt_tokens,
        completion_tokens,
        latency_ms,
        status,
        None,
    );
}

/// Variante con `task_type` — alimenta el routing aprendido
/// (`model_stats`). Usada por /api/v1/route y las llamadas fusion_*.
pub fn log_request_typed(
    key: &str,
    model: &str,
    endpoint: &str,
    prompt_tokens: i64,
    completion_tokens: i64,
    latency_ms: i64,
    status: &str,
    task_type: Option<&str>,
) {
    let Some(s) = db() else { return };
    let Ok(conn) = s.conn.lock() else { return };
    let _ = conn.execute(
        "INSERT INTO llm_requests (key, model, endpoint, prompt_tokens,
            completion_tokens, latency_ms, status, task_type, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            key,
            model,
            endpoint,
            prompt_tokens,
            completion_tokens,
            latency_ms,
            status,
            task_type,
            now_rfc3339()
        ],
    );
}

/// Stats por modelo para un task_type — insumo del routing aprendido.
/// Devuelve (model, samples, ok_rate, avg_latency_ms, avg_tokens).
/// Solo cuenta endpoints de inferencia real (excluye decisiones "route").
pub fn model_stats(task_type: &str) -> Vec<(String, i64, f64, f64, f64)> {
    let Some(s) = db() else { return Vec::new() };
    let Ok(conn) = s.conn.lock() else {
        return Vec::new();
    };
    let mut stmt = match conn.prepare(
        "SELECT model, COUNT(*) as n,
                COALESCE(AVG(CASE WHEN status IN ('ok','cache_hit') THEN 1.0 ELSE 0.0 END), 0.0) as ok_rate,
                COALESCE(AVG(CASE WHEN status = 'ok' THEN latency_ms END), 0.0) as avg_lat,
                COALESCE(AVG(CASE WHEN status = 'ok' THEN prompt_tokens + completion_tokens END), 0.0) as avg_tok
         FROM llm_requests
         WHERE task_type = ?1 AND endpoint != 'route'
         GROUP BY model",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![task_type], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, f64>(2)?,
            r.get::<_, f64>(3)?,
            r.get::<_, f64>(4)?,
        ))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// Salud global por modelo (últimos 7 días, todos los task_types).
/// La usa el fallback cross-provider para ordenar/excluir brazos muertos
/// (p.ej. provider con 402/saldo en cero, modelo deprecado).
/// Devuelve (model, n, ok_rate, avg_lat_ms_ok).
pub fn model_health() -> Vec<(String, i64, f64, f64)> {
    let Some(s) = db() else { return Vec::new() };
    let Ok(conn) = s.conn.lock() else {
        return Vec::new();
    };
    let mut stmt = match conn.prepare(
        "SELECT model, COUNT(*) as n,
                COALESCE(AVG(CASE WHEN status IN ('ok','cache_hit') THEN 1.0 ELSE 0.0 END), 0.0) as ok_rate,
                COALESCE(AVG(CASE WHEN status = 'ok' THEN latency_ms END), 0.0) as avg_lat
         FROM llm_requests
         WHERE created_at >= datetime('now', '-7 days') AND endpoint != 'route'
         GROUP BY model",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, f64>(2)?,
            r.get::<_, f64>(3)?,
        ))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// Uso agregado por key en los últimos `days` días.
pub fn usage_range(key: &str, days: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let Ok(conn) = s.conn.lock() else {
        return Vec::new();
    };
    let since = today_epoch_day() - days.max(1) + 1;
    let mut stmt = match conn.prepare(
        "SELECT day, requests, prompt_tokens, completion_tokens
         FROM llm_usage_daily WHERE key = ?1 AND day >= ?2 ORDER BY day",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![key, since], |r| {
        Ok(serde_json::json!({
            "day": r.get::<_, i64>(0)?,
            "requests": r.get::<_, i64>(1)?,
            "prompt_tokens": r.get::<_, i64>(2)?,
            "completion_tokens": r.get::<_, i64>(3)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// --- Suscripciones (billing MP) ------------------------------------------------

pub fn create_subscription(
    id: &str,
    api_key: &str,
    plan: &str,
    amount: f64,
    currency: &str,
    email: Option<&str>,
) -> bool {
    let Some(s) = db() else { return false };
    let Ok(conn) = s.conn.lock() else {
        return false;
    };
    conn.execute(
        "INSERT INTO llm_subscriptions (id, api_key, plan, status, payer_email, amount, currency, created_at)
         VALUES (?1, ?2, ?3, 'pending', ?4, ?5, ?6, ?7)",
        params![id, api_key, plan, email, amount, currency, now_rfc3339()],
    )
    .is_ok()
}

pub fn set_subscription_preference(sub_id: &str, pref_id: &str) -> bool {
    let Some(s) = db() else { return false };
    let Ok(conn) = s.conn.lock() else {
        return false;
    };
    conn.execute(
        "UPDATE llm_subscriptions SET mp_preference_id = ?2 WHERE id = ?1",
        params![sub_id, pref_id],
    )
    .is_ok()
}

/// Busca suscripción por external_reference (sub_id) o mp_payment_id.
pub fn find_subscription(sub_ref: &str) -> Option<(String, String, String)> {
    let s = db()?;
    let conn = s.conn.lock().ok()?;
    conn.query_row(
        "SELECT id, api_key, plan FROM llm_subscriptions
         WHERE id = ?1 OR mp_payment_id = ?1 OR mp_preference_id = ?1",
        params![sub_ref],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )
    .ok()
}

/// Marca pagada y devuelve (api_key, plan) para activar la key.
pub fn mark_subscription_paid(sub_id: &str, payment_id: &str) -> Option<(String, String)> {
    let s = db()?;
    let conn = s.conn.lock().ok()?;
    conn.execute(
        "UPDATE llm_subscriptions SET status='paid', mp_payment_id=?2, paid_at=?3 WHERE id=?1",
        params![sub_id, payment_id, now_rfc3339()],
    )
    .ok()?;
    conn.query_row(
        "SELECT api_key, plan FROM llm_subscriptions WHERE id = ?1",
        params![sub_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .ok()
}

// --- Planes -----------------------------------------------------------------

/// Límite de requests/día por plan. `internal`/`business` = sin límite.
pub fn plan_daily_limit(plan: &str) -> Option<i64> {
    match plan {
        "free" => Some(200),
        "pro" => Some(10_000),
        "business" | "enterprise" | "internal" => None,
        _ => Some(1_000), // plan desconocido → default pro-lite
    }
}

// --- Cache de respuestas (semantic/exact) ------------------------------------

/// Busca una respuesta cacheada. Devuelve el JSON de respuesta guardado.
pub fn cache_get(cache_key: &str) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().ok()?;
    let row: Option<String> = conn
        .query_row(
            "UPDATE llm_cache SET hits = hits + 1, last_hit_at = ?2 WHERE cache_key = ?1 RETURNING response_json",
            params![cache_key, now_rfc3339()],
            |r| r.get(0),
        )
        .ok();
    row
}

/// Guarda una respuesta en cache (upsert).
pub fn cache_put(cache_key: &str, endpoint: &str, model: &str, response_json: &str) {
    let Some(s) = db() else { return };
    let Ok(conn) = s.conn.lock() else { return };
    let _ = conn.execute(
        "INSERT INTO llm_cache (cache_key, endpoint, response_json, model, hits, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5)
         ON CONFLICT(cache_key) DO UPDATE SET
             response_json = excluded.response_json,
             model = excluded.model,
             endpoint = excluded.endpoint",
        params![cache_key, endpoint, response_json, model, now_rfc3339()],
    );
}

/// Estadísticas del cache para /api/v1/cache/stats u overview.
pub fn cache_stats() -> serde_json::Value {
    let Some(s) = db() else {
        return json!({"enabled": false});
    };
    let Ok(conn) = s.conn.lock() else {
        return json!({"enabled": false});
    };
    let (entries, hits): (i64, i64) = conn
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(hits),0) FROM llm_cache",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0));
    json!({"enabled": true, "entries": entries, "total_hits": hits})
}

/// Resumen agregado de requests (sin PII ni API keys) para /api/v1/overview.
pub fn recent_summary() -> serde_json::Value {
    let Some(s) = db() else {
        return json!({"db": false});
    };
    let Ok(conn) = s.conn.lock() else {
        return json!({"db": false});
    };
    let (total_requests, ok_requests, cache_hits, avg_latency_ms): (i64, i64, i64, f64) = conn
        .query_row(
            "SELECT COUNT(*),
                    COALESCE(SUM(CASE WHEN status IN ('ok','cache_hit','stream') THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status = 'cache_hit' THEN 1 ELSE 0 END), 0),
                    COALESCE(AVG(CASE WHEN status = 'ok' THEN latency_ms END), 0.0)
             FROM llm_requests
             WHERE endpoint != 'route'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap_or((0, 0, 0, 0.0));

    let mut by_endpoint = Vec::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT endpoint,
                COUNT(*) as n,
                COALESCE(SUM(CASE WHEN status NOT IN ('ok','cache_hit','stream') THEN 1 ELSE 0 END), 0) as errs,
                COALESCE(AVG(CASE WHEN status = 'ok' THEN latency_ms END), 0.0) as avg_ms
         FROM llm_requests
         WHERE endpoint != 'route'
         GROUP BY endpoint
         ORDER BY n DESC
         LIMIT 12",
    ) {
        if let Ok(rows) = stmt.query_map([], |r| {
            Ok(json!({
                "endpoint": r.get::<_, String>(0)?,
                "requests": r.get::<_, i64>(1)?,
                "errors": r.get::<_, i64>(2)?,
                "avg_latency_ms": (r.get::<_, f64>(3)? * 10.0).round() / 10.0,
            }))
        }) {
            by_endpoint = rows.flatten().collect();
        }
    }

    let route_decisions: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM llm_requests WHERE endpoint = 'route'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    json!({
        "db": true,
        "total_requests": total_requests,
        "ok_requests": ok_requests,
        "cache_hits": cache_hits,
        "avg_latency_ms": (avg_latency_ms * 10.0).round() / 10.0,
        "route_decisions": route_decisions,
        "by_endpoint": by_endpoint,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_stats_sql_keeps_all_error_rows_with_coalesce() {
        let conn = Connection::open_in_memory().expect("in-memory sqlite");
        conn.execute_batch(
            "CREATE TABLE llm_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT NOT NULL, model TEXT NOT NULL, endpoint TEXT NOT NULL,
                prompt_tokens INTEGER DEFAULT 0, completion_tokens INTEGER DEFAULT 0,
                latency_ms INTEGER DEFAULT 0, status TEXT NOT NULL, task_type TEXT, created_at TEXT NOT NULL
            );
            INSERT INTO llm_requests (key,model,endpoint,latency_ms,status,task_type,created_at)
            VALUES ('k','broken-model','chat',250,'remote_error','audit','2026-12-04T00:00:00Z');",
        )
        .unwrap();
        let row: (String, i64, f64, f64, f64) = conn
            .query_row(
                "SELECT model, COUNT(*),
                        COALESCE(AVG(CASE WHEN status IN ('ok','cache_hit') THEN 1.0 ELSE 0.0 END), 0.0),
                        COALESCE(AVG(CASE WHEN status = 'ok' THEN latency_ms END), 0.0),
                        COALESCE(AVG(CASE WHEN status = 'ok' THEN prompt_tokens + completion_tokens END), 0.0)
                 FROM llm_requests WHERE task_type='audit' AND endpoint!='route' GROUP BY model",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .expect("error-only row must not be dropped by NULL AVG");
        assert_eq!(row.0, "broken-model");
        assert_eq!(row.1, 1);
        assert_eq!(row.2, 0.0);
        assert_eq!(row.3, 0.0);
    }
}
