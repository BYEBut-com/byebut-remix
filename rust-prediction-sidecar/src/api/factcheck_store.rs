//! Persistencia SQLite para FACtCHEC — API keys, planes, usage diario y
//! log de requests (billing + auditoría).
//!
//! - DB path: `BYEBUT_FACTCHECK_DB` (default `factcheck.db` en cwd).
//! - Si la DB no abre, `db()` devuelve None y el servicio sigue en modo
//!   memoria (degradado, nunca rompe el endpoint).
//! - Las keys también pueden venir de `BYEBUT_FACTCHECK_API_KEYS` (env);
//!   la API mergea env + DB en cada request (DB gana en conflicto).

use rusqlite::{params, Connection};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

pub struct FactCheckStore {
    conn: Mutex<Connection>,
}

fn open(path: &str) -> rusqlite::Result<FactCheckStore> {
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS fc_api_keys (
             key TEXT PRIMARY KEY,
             plan TEXT NOT NULL DEFAULT 'pro',
             created_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS fc_usage_daily (
             key TEXT NOT NULL,
             day INTEGER NOT NULL,
             requests INTEGER NOT NULL DEFAULT 0,
             claims INTEGER NOT NULL DEFAULT 0,
             supported INTEGER NOT NULL DEFAULT 0,
             partially_supported INTEGER NOT NULL DEFAULT 0,
             contradicted INTEGER NOT NULL DEFAULT 0,
             insufficient_evidence INTEGER NOT NULL DEFAULT 0,
             PRIMARY KEY (key, day)
         );
         CREATE TABLE IF NOT EXISTS fc_requests (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             key TEXT NOT NULL,
             claims_count INTEGER NOT NULL DEFAULT 0,
             verdicts_json TEXT NOT NULL DEFAULT '[]',
             report_json TEXT,
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_fc_requests_key ON fc_requests(key, created_at);
         CREATE TABLE IF NOT EXISTS fc_subscriptions (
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
         CREATE INDEX IF NOT EXISTS idx_fc_subs_status ON fc_subscriptions(status);
         CREATE TABLE IF NOT EXISTS fc_metrics (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             request_id TEXT NOT NULL,
             key TEXT NOT NULL,
             plan TEXT NOT NULL,
             claims_count INTEGER NOT NULL DEFAULT 0,
             latency_ms INTEGER NOT NULL DEFAULT 0,
             verdicts_json TEXT NOT NULL DEFAULT '[]',
             sources_count INTEGER NOT NULL DEFAULT 0,
             country TEXT,
             mode TEXT,
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_fc_metrics_key ON fc_metrics(key, created_at);
         CREATE INDEX IF NOT EXISTS idx_fc_metrics_created ON fc_metrics(created_at);
         CREATE TABLE IF NOT EXISTS fc_wallet_ledger (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             api_key TEXT NOT NULL,
             delta INTEGER NOT NULL,
             reason TEXT NOT NULL,
             ref TEXT,
             payment_id TEXT,
             balance_after INTEGER NOT NULL,
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_fc_wallet_key ON fc_wallet_ledger(api_key, created_at);
         -- Idempotencia: una compra/reembolso por external_reference no puede
         -- acreditarse dos veces aunque el webhook de MP reintente.
         CREATE UNIQUE INDEX IF NOT EXISTS idx_fc_wallet_ref_reason
             ON fc_wallet_ledger(ref, reason) WHERE ref IS NOT NULL;",
    )?;
    Ok(FactCheckStore {
        conn: Mutex::new(conn),
    })
}

/// Store global. None = modo memoria (DB inaccesible).
pub fn db() -> Option<&'static FactCheckStore> {
    static DB: OnceLock<Option<FactCheckStore>> = OnceLock::new();
    DB.get_or_init(|| {
        let path =
            std::env::var("BYEBUT_FACTCHECK_DB").unwrap_or_else(|_| "factcheck.db".to_string());
        match open(&path) {
            Ok(s) => Some(s),
            Err(e) => {
                tracing::warn!(
                    "[FactCheck] SQLite no disponible en '{}': {} — modo memoria",
                    path,
                    e
                );
                None
            }
        }
    })
    .as_ref()
}

fn today_epoch_day() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| (d.as_secs() / 86_400) as i64)
        .unwrap_or(0)
}

// --- API keys ---------------------------------------------------------------

/// Todas las keys persistidas: (key, plan).
pub fn all_key_plans() -> Vec<(String, String)> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare("SELECT key, plan FROM fc_api_keys") {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map(|rows| rows.flatten().collect())
        .unwrap_or_default()
}

pub fn key_plan(key: &str) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT plan FROM fc_api_keys WHERE key = ?1",
        params![key],
        |r| r.get(0),
    )
    .ok()
}

/// Inserta o actualiza (key, plan). Devuelve false si la DB no está.
pub fn upsert_key(key: &str, plan: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO fc_api_keys (key, plan, created_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET plan = excluded.plan",
        params![key, plan, chrono::Utc::now().to_rfc3339()],
    )
    .is_ok()
}

pub fn delete_key(key: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute("DELETE FROM fc_api_keys WHERE key = ?1", params![key])
        .map(|n| n > 0)
        .unwrap_or(false)
}

// --- Usage diario + log -----------------------------------------------------

/// Requests facturados hoy para una key (para límite diario por plan).
pub fn requests_today(key: &str) -> u64 {
    let Some(s) = db() else { return 0 };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT requests FROM fc_usage_daily WHERE key = ?1 AND day = ?2",
        params![key, today_epoch_day()],
        |r| r.get::<_, i64>(0),
    )
    .map(|v| v.max(0) as u64)
    .unwrap_or(0)
}

/// Upsert del uso del día + fila en el log de requests (auditoría/billing).
#[allow(clippy::too_many_arguments)]
pub fn record_request(
    key: &str,
    claims_count: u64,
    verdicts: &serde_json::Value,
    report_json: Option<&str>,
) {
    let Some(s) = db() else { return };
    let day = today_epoch_day();
    let mut supported = 0i64;
    let mut partial = 0i64;
    let mut contradicted = 0i64;
    let mut insufficient = 0i64;
    if let Some(arr) = verdicts.as_array() {
        for c in arr {
            match c.get("verdict").and_then(|v| v.as_str()) {
                Some("supported") => supported += 1,
                Some("partially_supported") => partial += 1,
                Some("contradicted") => contradicted += 1,
                _ => insufficient += 1,
            }
        }
    }
    let verdicts_str = serde_json::to_string(verdicts).unwrap_or_else(|_| "[]".to_string());
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let _ = conn.execute(
        "INSERT INTO fc_usage_daily
             (key, day, requests, claims, supported, partially_supported, contradicted, insufficient_evidence)
         VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(key, day) DO UPDATE SET
             requests = requests + 1,
             claims = claims + excluded.claims,
             supported = supported + excluded.supported,
             partially_supported = partially_supported + excluded.partially_supported,
             contradicted = contradicted + excluded.contradicted,
             insufficient_evidence = insufficient_evidence + excluded.insufficient_evidence",
        params![key, day, claims_count as i64, supported, partial, contradicted, insufficient],
    );
    let report_trunc = report_json.map(|r| {
        if r.len() > 8192 {
            format!("{}...", &r[..8192])
        } else {
            r.to_string()
        }
    });
    let _ = conn.execute(
        "INSERT INTO fc_requests (key, claims_count, verdicts_json, report_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            key,
            claims_count as i64,
            verdicts_str,
            report_trunc,
            chrono::Utc::now().to_rfc3339()
        ],
    );
}

/// Totales por key para /usage (suma de todos los días).
pub fn usage_totals() -> Vec<(String, u64, u64, u64, u64, u64, u64)> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT key,
                SUM(requests), SUM(claims), SUM(supported),
                SUM(partially_supported), SUM(contradicted), SUM(insufficient_evidence)
         FROM fc_usage_daily GROUP BY key",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, i64>(1).unwrap_or(0).max(0) as u64,
            r.get::<_, i64>(2).unwrap_or(0).max(0) as u64,
            r.get::<_, i64>(3).unwrap_or(0).max(0) as u64,
            r.get::<_, i64>(4).unwrap_or(0).max(0) as u64,
            r.get::<_, i64>(5).unwrap_or(0).max(0) as u64,
            r.get::<_, i64>(6).unwrap_or(0).max(0) as u64,
        ))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// --- Suscripciones / billing -------------------------------------------------

/// Crea una suscripción pendiente. Devuelve el id.
pub fn create_subscription(
    id: &str,
    api_key: &str,
    plan: &str,
    amount: f64,
    currency: &str,
    payer_email: Option<&str>,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO fc_subscriptions
             (id, api_key, plan, status, amount, currency, payer_email, created_at)
         VALUES (?1, ?2, ?3, 'pending', ?4, ?5, ?6, ?7)",
        params![
            id,
            api_key,
            plan,
            amount,
            currency,
            payer_email,
            chrono::Utc::now().to_rfc3339()
        ],
    )
    .is_ok()
}

pub fn set_subscription_preference(sub_id: &str, pref_id: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "UPDATE fc_subscriptions SET mp_preference_id = ?2 WHERE id = ?1",
        params![sub_id, pref_id],
    )
    .is_ok()
}

/// Busca suscripción por mp_preference_id o mp_payment_id (webhook MP).
pub fn find_subscription_by_mp(ref_: &str) -> Option<(String, String, String)> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT id, api_key, plan FROM fc_subscriptions
         WHERE mp_preference_id = ?1 OR mp_payment_id = ?1 LIMIT 1",
        params![ref_],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )
    .ok()
}

/// Marca pagada y devuelve (api_key, plan) para activar.
pub fn mark_subscription_paid(sub_id: &str, payment_id: &str) -> Option<(String, String)> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "UPDATE fc_subscriptions SET status='paid', mp_payment_id=?2, paid_at=?3 WHERE id=?1",
        params![sub_id, payment_id, chrono::Utc::now().to_rfc3339()],
    )
    .ok()?;
    conn.query_row(
        "SELECT api_key, plan FROM fc_subscriptions WHERE id = ?1",
        params![sub_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .ok()
}

/// Registra un checkout iniciado (evento Express). Idempotente por `id`=external_reference.
/// `api_key` queda vacío hasta que el webhook confirme el pago.
pub fn record_checkout_event(
    id: &str,
    plan: &str,
    amount: Option<f64>,
    currency: Option<&str>,
    payer_email: Option<&str>,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO fc_subscriptions
             (id, api_key, plan, status, amount, currency, payer_email, created_at)
         VALUES (?1, '', ?2, 'pending', ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO NOTHING",
        params![
            id,
            plan,
            amount.unwrap_or(0.0),
            currency.unwrap_or("USD"),
            payer_email,
            chrono::Utc::now().to_rfc3339()
        ],
    )
    .is_ok()
}

/// Marca una suscripción como pagada (webhook MP) y adjunta la key emitida.
/// UPSERT: si no existía el checkout registrado, la crea ya paga (recovery).
/// `plan` etiqueta el funnel (pro/business para suscripciones, credits para packs).
pub fn mark_paid_by_ref(
    id: &str,
    api_key: &str,
    payment_id: Option<&str>,
    plan: &str,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let now = chrono::Utc::now().to_rfc3339();
    let updated = conn
        .execute(
            "UPDATE fc_subscriptions
             SET status='paid', api_key=?2, mp_payment_id=COALESCE(?3, mp_payment_id), paid_at=?4
             WHERE id=?1",
            params![id, api_key, payment_id, now],
        )
        .unwrap_or(0);
    if updated == 0 {
        // Checkout no registrado (p.ej. webhook llegó antes que el evento): upsert mínimo.
        return conn
            .execute(
                "INSERT INTO fc_subscriptions
                     (id, api_key, plan, status, mp_payment_id, paid_at, created_at)
                 VALUES (?1, ?2, ?5, 'paid', ?3, ?4, ?4)
                 ON CONFLICT(id) DO UPDATE SET
                     status='paid', api_key=excluded.api_key,
                     mp_payment_id=COALESCE(excluded.mp_payment_id, fc_subscriptions.mp_payment_id),
                     paid_at=excluded.paid_at",
                params![id, api_key, payment_id, now, plan],
            )
            .is_ok();
    }
    true
}

/// Marca cancelación/reembolso por external_reference.
pub fn mark_status_by_ref(id: &str, status: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "UPDATE fc_subscriptions SET status=?2 WHERE id=?1",
        params![id, status],
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

/// Embudo de billing: checkouts iniciados vs pagados/cancelados + conversión.
pub fn billing_summary() -> serde_json::Value {
    let Some(s) = db() else {
        return serde_json::json!({"persisted": false});
    };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt =
        match conn.prepare("SELECT status, COUNT(*) FROM fc_subscriptions GROUP BY status") {
            Ok(st) => st,
            Err(_) => return serde_json::json!({"persisted": false}),
        };
    let mut counts: HashMap<String, i64> = HashMap::new();
    if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))) {
        for row in rows.flatten() {
            *counts.entry(row.0).or_insert(0) += row.1;
        }
    }
    let pending = counts.get("pending").copied().unwrap_or(0);
    let paid = counts.get("paid").copied().unwrap_or(0);
    let cancelled = counts.get("cancelled").copied().unwrap_or(0)
        + counts.get("refunded").copied().unwrap_or(0);
    let total = pending + paid + cancelled;
    let conversion = if total > 0 {
        (paid as f64 / total as f64 * 1000.0).round() / 10.0
    } else {
        0.0
    };
    serde_json::json!({
        "persisted": true,
        "checkouts_pending": pending,
        "paid": paid,
        "cancelled_or_refunded": cancelled,
        "total": total,
        "conversion_rate_pct": conversion,
    })
}

/// Suscripciones por key (para /usage extendido o debugging).
pub fn subscriptions_for_key(key: &str) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, plan, status, amount, currency, created_at, paid_at
         FROM fc_subscriptions WHERE api_key = ?1 ORDER BY created_at DESC LIMIT 20",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![key], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0).unwrap_or_default(),
            "plan": r.get::<_, String>(1).unwrap_or_default(),
            "status": r.get::<_, String>(2).unwrap_or_default(),
            "amount": r.get::<_, f64>(3).unwrap_or(0.0),
            "currency": r.get::<_, String>(4).unwrap_or_default(),
            "created_at": r.get::<_, String>(5).unwrap_or_default(),
            "paid_at": r.get::<_, Option<String>>(6).unwrap_or(None),
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// Requests recientes de una key (auditoría). Limite `n`.
pub fn recent_requests(key: &str, n: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT claims_count, verdicts_json, created_at FROM fc_requests
         WHERE key = ?1 ORDER BY id DESC LIMIT ?2",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![key, n], |r| {
        Ok(serde_json::json!({
            "claims_count": r.get::<_, i64>(0).unwrap_or(0),
            "verdicts": serde_json::from_str::<serde_json::Value>(&r.get::<_, String>(1).unwrap_or_default()).unwrap_or(serde_json::json!([])),
            "created_at": r.get::<_, String>(2).unwrap_or_default(),
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// --- Métricas de producto (latencia, activación, distribución) ----------------

/// Registra una métrica de request para análisis de producto/billing.
#[allow(clippy::too_many_arguments)]
pub fn record_metric(
    request_id: &str,
    key: &str,
    plan: &str,
    claims_count: u64,
    latency_ms: u64,
    verdicts: &serde_json::Value,
    sources_count: usize,
    country: Option<&str>,
    mode: &str,
) {
    let Some(s) = db() else { return };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let verdicts_str = serde_json::to_string(verdicts).unwrap_or_else(|_| "[]".to_string());
    let _ = conn.execute(
        "INSERT INTO fc_metrics
             (request_id, key, plan, claims_count, latency_ms, verdicts_json, sources_count, country, mode, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            request_id,
            key,
            plan,
            claims_count as i64,
            latency_ms as i64,
            verdicts_str,
            sources_count as i64,
            country,
            mode,
            chrono::Utc::now().to_rfc3339()
        ],
    );
}

/// Totales globales de métricas.
pub fn metrics_totals() -> serde_json::Value {
    let Some(s) = db() else {
        return serde_json::json!({"persisted": false});
    };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let (requests, claims, sources, avg_latency): (i64, i64, i64, f64) = conn
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(claims_count),0), COALESCE(SUM(sources_count),0),
                    COALESCE(AVG(latency_ms),0)
             FROM fc_metrics",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap_or((0, 0, 0, 0.0));
    serde_json::json!({
        "persisted": true,
        "requests": requests,
        "claims": claims,
        "sources": sources,
        "avg_latency_ms": (avg_latency * 10.0).round() / 10.0,
    })
}

/// Latencias ordenadas para calcular percentiles en Rust.
pub fn latency_values() -> Vec<u64> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare("SELECT latency_ms FROM fc_metrics ORDER BY latency_ms") {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| r.get::<_, i64>(0))
        .map(|rows| rows.flatten().map(|v| v.max(0) as u64).collect())
        .unwrap_or_default()
}

fn percentile(sorted: &[u64], p: f64) -> u64 {
    if sorted.is_empty() {
        return 0;
    }
    let idx = ((sorted.len() as f64 - 1.0) * p).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

/// Métricas por key/plan: requests, claims, latencia media, primer/último request.
pub fn metrics_by_key() -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT key, plan,
                COUNT(*) as requests,
                COALESCE(SUM(claims_count),0) as claims,
                COALESCE(AVG(latency_ms),0) as avg_latency,
                MIN(created_at) as first_seen,
                MAX(created_at) as last_seen
         FROM fc_metrics
         GROUP BY key, plan
         ORDER BY requests DESC",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map([], |r| {
        Ok(serde_json::json!({
            "key": r.get::<_, String>(0).unwrap_or_default(),
            "plan": r.get::<_, String>(1).unwrap_or_default(),
            "requests": r.get::<_, i64>(2).unwrap_or(0),
            "claims": r.get::<_, i64>(3).unwrap_or(0),
            "avg_latency_ms": (r.get::<_, f64>(4).unwrap_or(0.0) * 10.0).round() / 10.0,
            "first_seen": r.get::<_, String>(5).unwrap_or_default(),
            "last_seen": r.get::<_, String>(6).unwrap_or_default(),
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// Distribución de veredictos + confianza sobre fc_metrics.verdicts_json.
/// NO es "precisión" (no hay ground truth): es cobertura/veredicto observado.
/// `insufficient_evidence_pct` = claims que no se pudieron corroborar.
pub fn verdict_stats() -> serde_json::Value {
    let Some(s) = db() else {
        return serde_json::json!({"persisted": false});
    };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare("SELECT verdicts_json FROM fc_metrics") {
        Ok(st) => st,
        Err(_) => return serde_json::json!({"persisted": false}),
    };
    let mut supported = 0i64;
    let mut partial = 0i64;
    let mut contradicted = 0i64;
    let mut insufficient = 0i64;
    let mut conf_sum = 0.0f64;
    let mut conf_n = 0i64;
    if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
        for row in rows.flatten() {
            if let Ok(arr) = serde_json::from_str::<serde_json::Value>(&row) {
                if let Some(list) = arr.as_array() {
                    for c in list {
                        match c.get("verdict").and_then(|v| v.as_str()) {
                            Some("supported") => supported += 1,
                            Some("partially_supported") => partial += 1,
                            Some("contradicted") => contradicted += 1,
                            _ => insufficient += 1,
                        }
                        if let Some(cf) = c.get("confidence").and_then(|v| v.as_f64()) {
                            conf_sum += cf;
                            conf_n += 1;
                        }
                    }
                }
            }
        }
    }
    let total = supported + partial + contradicted + insufficient;
    let insufficient_pct = if total > 0 {
        (insufficient as f64 / total as f64 * 1000.0).round() / 10.0
    } else {
        0.0
    };
    serde_json::json!({
        "persisted": true,
        "claims_total": total,
        "verdict_distribution": {
            "supported": supported,
            "partially_supported": partial,
            "contradicted": contradicted,
            "insufficient_evidence": insufficient,
        },
        "avg_confidence": if conf_n > 0 { (conf_sum / conf_n as f64 * 1000.0).round() / 1000.0 } else { 0.0 },
        "insufficient_evidence_pct": insufficient_pct,
        "note": "Distribución observada, no ground-truth precision. insufficient_evidence_pct = claims sin corroboración suficiente.",
    })
}

/// Resumen completo para /api/v1/factcheck/metrics.
pub fn metrics_summary() -> serde_json::Value {
    let latencies = latency_values();
    let by_key = metrics_by_key();
    let totals = metrics_totals();

    let activated_keys = by_key
        .iter()
        .filter(|k| k.get("requests").and_then(|v| v.as_i64()).unwrap_or(0) > 0)
        .count();

    serde_json::json!({
        "status": "ok",
        "totals": totals,
        "latency_percentiles_ms": {
            "p50": percentile(&latencies, 0.50),
            "p95": percentile(&latencies, 0.95),
            "p99": percentile(&latencies, 0.99),
        },
        "activated_keys": activated_keys,
        "by_key": by_key,
        "billing": billing_summary(),
        "quality": verdict_stats(),
        "credits": credits_summary(),
    })
}

// --- Wallet de créditos (modelo pay-per-use) ---------------------------------
//
// Ledger append-only: el saldo es SUM(delta) y cada movimiento queda
// auditado con ref (external_reference MP o request_id) + payment_id.
// `balance_after` se calcula dentro del mismo lock del Mutex — consistente.
// Idempotencia: índice único (ref, reason) — un webhook MP reintentado no
// duplica la acreditación/débito.
//
// Política de consumo (decisión P1): TODO claim verificado cuesta
// `credits_per_claim` créditos sin importar el veredicto — el cómputo se
// gastó igual (insufficient_evidence es un veredicto, no un error).
// Los créditos NO vencen (P5) — el ledger es la fuente de verdad.

/// Saldo actual de una key (SUM de deltas; puede ser negativo tras refund).
pub fn wallet_balance(api_key: &str) -> i64 {
    let Some(s) = db() else { return 0 };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT COALESCE(SUM(delta),0) FROM fc_wallet_ledger WHERE api_key = ?1",
        params![api_key],
        |r| r.get::<_, i64>(0),
    )
    .unwrap_or(0)
}

/// Inserta un movimiento en el ledger. Devuelve false si la DB no está o
/// el (ref, reason) ya existía (idempotente — INSERT OR IGNORE).
#[allow(clippy::too_many_arguments)]
fn ledger_insert(
    api_key: &str,
    delta: i64,
    reason: &str,
    reference: Option<&str>,
    payment_id: Option<&str>,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let balance: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(delta),0) FROM fc_wallet_ledger WHERE api_key = ?1",
            params![api_key],
            |r| r.get(0),
        )
        .unwrap_or(0);
    conn.execute(
        "INSERT OR IGNORE INTO fc_wallet_ledger
             (api_key, delta, reason, ref, payment_id, balance_after, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            api_key,
            delta,
            reason,
            reference,
            payment_id,
            balance + delta,
            chrono::Utc::now().to_rfc3339()
        ],
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

/// Consume créditos de forma atómica: verifica saldo >= amount y debita.
/// Devuelve el balance resultante, o None si saldo insuficiente / sin DB.
/// `reference` = request_id (idempotencia por request).
pub fn consume_credits(api_key: &str, amount: i64, reference: &str) -> Option<i64> {
    if amount <= 0 {
        return Some(wallet_balance(api_key));
    }
    let Some(s) = db() else { return None };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let balance: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(delta),0) FROM fc_wallet_ledger WHERE api_key = ?1",
            params![api_key],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if balance < amount {
        return None;
    }
    let inserted = conn
        .execute(
            "INSERT OR IGNORE INTO fc_wallet_ledger
                 (api_key, delta, reason, ref, balance_after, created_at)
             VALUES (?1, ?2, 'consume', ?3, ?4, ?5)",
            params![
                api_key,
                -amount,
                reference,
                balance - amount,
                chrono::Utc::now().to_rfc3339()
            ],
        )
        .unwrap_or(0);
    // INSERT OR IGNORE → 0 si el (ref,'consume') ya existía: idempotente,
    // devolvemos el balance actual sin volver a debitar.
    if inserted == 0 {
        return Some(balance);
    }
    Some(balance - amount)
}

/// Reembolso de consumo (verify_claims devolvió menos claims de los
/// reservados, o falló). reason='refund_consume', ref=<request_id>:consume
/// para no colisionar con el índice único.
pub fn refund_consume(api_key: &str, amount: i64, request_id: &str) -> bool {
    if amount <= 0 {
        return true;
    }
    let reference = format!("{}:consume", request_id);
    if ledger_insert(api_key, amount, "refund_consume", Some(&reference), None) {
        return true;
    }
    // Duplicate (ref,'refund_consume') = ya reembolsado → idempotente ok.
    // Solo es error si la DB no existe o el ref no está.
    db().is_some() && conn_query_exists(&reference, "refund_consume")
}

/// ¿Existe ya un movimiento con este (ref, reason)?
fn conn_query_exists(reference: &str, reason: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT COUNT(*) FROM fc_wallet_ledger WHERE ref = ?1 AND reason = ?2",
        params![reference, reason],
        |r| r.get::<_, i64>(0),
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

/// Acredita créditos por compra MP. Idempotente por (ref,'purchase').
/// Devuelve false si ya existía o la DB no está.
pub fn topup_credits(
    api_key: &str,
    credits: i64,
    reference: &str,
    payment_id: Option<&str>,
) -> bool {
    if credits <= 0 {
        return false;
    }
    ledger_insert(api_key, credits, "purchase", Some(reference), payment_id)
}

/// Débito por contracargo/reembolso MP: busca la compra original por ref
/// y debita exactamente lo acreditado (idempotente por (ref,'refund_debit')).
/// El saldo puede quedar negativo — eso bloquea el uso hasta recargar.
pub fn refund_purchase(reference: &str, payment_id: Option<&str>) -> Option<(String, i64)> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let row: Option<(String, i64)> = conn
        .query_row(
            "SELECT api_key, delta FROM fc_wallet_ledger
             WHERE ref = ?1 AND reason = 'purchase' LIMIT 1",
            params![reference],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    let (api_key, credits) = row?;
    drop(conn);
    if ledger_insert(
        &api_key,
        -credits,
        "refund_debit",
        Some(reference),
        payment_id,
    ) {
        Some((api_key, credits))
    } else {
        // Ya existía el débito (webhook reintentado) — igual es "procesado".
        Some((api_key, credits))
    }
}

/// Ajuste manual (admin grant / corrección). ref libre para auditoría.
pub fn adjust_credits(api_key: &str, delta: i64, reference: &str, reason: &str) -> bool {
    ledger_insert(api_key, delta, reason, Some(reference), None)
}

/// Movimientos recientes de una key (auditoría).
pub fn wallet_ledger(api_key: &str, limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT delta, reason, ref, payment_id, balance_after, created_at
         FROM fc_wallet_ledger WHERE api_key = ?1
         ORDER BY id DESC LIMIT ?2",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![api_key, limit], |r| {
        Ok(serde_json::json!({
            "delta": r.get::<_, i64>(0).unwrap_or(0),
            "reason": r.get::<_, String>(1).unwrap_or_default(),
            "ref": r.get::<_, Option<String>>(2).unwrap_or(None),
            "payment_id": r.get::<_, Option<String>>(3).unwrap_or(None),
            "balance_after": r.get::<_, i64>(4).unwrap_or(0),
            "created_at": r.get::<_, String>(5).unwrap_or_default(),
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// Resumen global de créditos para /metrics (unit economics P7):
/// vendidos, consumidos, outstanding (suma de balances positivos —
/// pasivo prepago), keys con balance bajo y keys con balance negativo
/// (chargebacks pendientes de resolución).
pub fn credits_summary() -> serde_json::Value {
    let Some(s) = db() else {
        return serde_json::json!({"persisted": false});
    };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let sold: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(delta),0) FROM fc_wallet_ledger WHERE reason='purchase'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let consumed: i64 = conn
        .query_row(
            "SELECT COALESCE(-SUM(delta),0) FROM fc_wallet_ledger WHERE reason='consume'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let refunded: i64 = conn
        .query_row(
            "SELECT COALESCE(-SUM(delta),0) FROM fc_wallet_ledger WHERE reason='refund_debit'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let granted: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(delta),0) FROM fc_wallet_ledger
             WHERE reason IN ('grant','adjust','refund_consume')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    // Balances por key para outstanding + low_balance + negativos.
    let mut stmt = match conn
        .prepare("SELECT api_key, SUM(delta) as bal FROM fc_wallet_ledger GROUP BY api_key")
    {
        Ok(st) => st,
        Err(_) => return serde_json::json!({"persisted": false}),
    };
    let mut outstanding = 0i64;
    let mut low_balance_keys = 0i64;
    let mut negative_keys = 0i64;
    let low_threshold = std::env::var("BYEBUT_FACTCHECK_CREDITS_LOW_BALANCE")
        .ok()
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(10);
    if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))) {
        for row in rows.flatten() {
            if row.1 > 0 {
                outstanding += row.1;
            }
            if row.1 < 0 {
                negative_keys += 1;
            } else if row.1 > 0 && row.1 <= low_threshold {
                low_balance_keys += 1;
            }
        }
    }
    serde_json::json!({
        "persisted": true,
        "credits_sold": sold,
        "credits_consumed": consumed,
        "credits_refunded_debit": refunded,
        "credits_granted_adjusted": granted,
        "outstanding_credits_liability": outstanding,
        "low_balance_keys": low_balance_keys,
        "negative_balance_keys": negative_keys,
        "low_balance_threshold": low_threshold,
        "policy": "credits never expire; every verified claim costs credits_per_claim regardless of verdict",
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Key única por test → aislamiento sin cleanup (ledger append-only).
    fn key(tag: &str) -> String {
        format!("fc_test_{}_{}", tag, uuid::Uuid::new_v4().simple())
    }

    #[test]
    fn wallet_grant_and_balance() {
        let k = key("grant");
        assert_eq!(wallet_balance(&k), 0);
        assert!(adjust_credits(&k, 100, &format!("{}:g", k), "grant"));
        assert_eq!(wallet_balance(&k), 100);
    }

    #[test]
    fn wallet_consume_requires_balance() {
        let k = key("consume");
        // Sin saldo → None.
        assert!(consume_credits(&k, 10, &format!("{}:c1", k)).is_none());
        adjust_credits(&k, 25, &format!("{}:g", k), "grant");
        let bal = consume_credits(&k, 10, &format!("{}:c1", k)).unwrap();
        assert_eq!(bal, 15);
        // Idempotente: mismo ref no debita dos veces.
        let bal2 = consume_credits(&k, 10, &format!("{}:c1", k));
        assert_eq!(bal2, Some(15));
        assert_eq!(wallet_balance(&k), 15);
    }

    #[test]
    fn wallet_refund_consume_returns_credits() {
        let k = key("refund");
        adjust_credits(&k, 30, &format!("{}:g", k), "grant");
        let req = format!("{}:req", k);
        consume_credits(&k, 12, &req);
        assert_eq!(wallet_balance(&k), 18);
        assert!(refund_consume(&k, 5, &req));
        assert_eq!(wallet_balance(&k), 23);
        // Idempotente por ref.
        assert!(refund_consume(&k, 5, &req));
        assert_eq!(wallet_balance(&k), 23);
    }

    #[test]
    fn wallet_topup_and_refund_purchase() {
        let k = key("topup");
        let reference = format!("fccred_starter_{}", k);
        assert!(topup_credits(&k, 500, &reference, Some("pay_1")));
        assert_eq!(wallet_balance(&k), 500);
        // Webhook duplicado → no acredita dos veces.
        assert!(!topup_credits(&k, 500, &reference, Some("pay_1")));
        assert_eq!(wallet_balance(&k), 500);
        // Consumo parcial → refund deja saldo negativo.
        consume_credits(&k, 480, &format!("{}:c", k));
        assert_eq!(wallet_balance(&k), 20);
        let res = refund_purchase(&reference, Some("pay_1"));
        assert!(res.is_some());
        assert_eq!(wallet_balance(&k), -480);
        // Reintento del refund → no debita dos veces.
        refund_purchase(&reference, Some("pay_1"));
        assert_eq!(wallet_balance(&k), -480);
    }

    #[test]
    fn wallet_negative_balance_blocks_consume() {
        let k = key("neg");
        adjust_credits(&k, -50, &format!("{}:adj", k), "adjust");
        assert_eq!(wallet_balance(&k), -50);
        assert!(consume_credits(&k, 1, &format!("{}:c", k)).is_none());
    }

    #[test]
    fn wallet_ledger_and_summary() {
        let k = key("ledger");
        adjust_credits(&k, 40, &format!("{}:g", k), "grant");
        consume_credits(&k, 10, &format!("{}:c", k));
        let entries = wallet_ledger(&k, 10);
        assert!(entries.len() >= 2);
        let summary = credits_summary();
        assert_eq!(summary["persisted"], true);
        assert!(summary["credits_sold"].as_i64().unwrap() >= 0);
    }
}
