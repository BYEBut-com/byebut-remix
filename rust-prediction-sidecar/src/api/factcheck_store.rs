//! Persistencia SQLite para FACtCHEC — API keys, planes, usage diario y
//! log de requests (billing + auditoría).
//!
//! - DB path: `BYEBUT_FACTCHECK_DB` (default `factcheck.db` en cwd).
//! - Si la DB no abre, `db()` devuelve None y el servicio sigue en modo
//!   memoria (degradado, nunca rompe el endpoint).
//! - Las keys también pueden venir de `BYEBUT_FACTCHECK_API_KEYS` (env);
//!   la API mergea env + DB en cada request (DB gana en conflicto).

use rusqlite::{params, Connection};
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
         CREATE INDEX IF NOT EXISTS idx_fc_subs_status ON fc_subscriptions(status);",
    )?;
    Ok(FactCheckStore {
        conn: Mutex::new(conn),
    })
}

/// Store global. None = modo memoria (DB inaccesible).
pub fn db() -> Option<&'static FactCheckStore> {
    static DB: OnceLock<Option<FactCheckStore>> = OnceLock::new();
    DB.get_or_init(|| {
        let path = std::env::var("BYEBUT_FACTCHECK_DB")
            .unwrap_or_else(|_| "factcheck.db".to_string());
        match open(&path) {
            Ok(s) => Some(s),
            Err(e) => {
                tracing::warn!("[FactCheck] SQLite no disponible en '{}': {} — modo memoria", path, e);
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
        if r.len() > 8192 { format!("{}...", &r[..8192]) } else { r.to_string() }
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
