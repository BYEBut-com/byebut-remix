//! Persistencia SQLite para snapshots del Value Anchor Index (VAI 2.0).
//!
//! - DB path: `BYEBUT_VAI_DB` (default `vai.db` en cwd).
//! - Si la DB no abre, `db()` devuelve None y los handlers siguen
//!   funcionando sin historial — degrada honesto, nunca inventa.
//! - Mismo patrón que `metrology_store.rs` / `factcheck_store.rs`.

use rusqlite::{params, Connection};
use std::sync::{Mutex, OnceLock};

pub struct VaiStore {
    conn: Mutex<Connection>,
}

fn open(path: &str) -> rusqlite::Result<VaiStore> {
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS vai_snapshots (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             ts TEXT NOT NULL,
             vai_score REAL NOT NULL,
             coverage_pct REAL NOT NULL,
             inputs_json TEXT NOT NULL,
             audit_hash TEXT NOT NULL,
             anchor_hash TEXT,
             anchor_status TEXT NOT NULL DEFAULT 'pending',
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_vai_snap_ts ON vai_snapshots(ts);",
    )?;
    Ok(VaiStore {
        conn: Mutex::new(conn),
    })
}

/// Store global. None = modo degradado (DB inaccesible).
pub fn db() -> Option<&'static VaiStore> {
    static DB: OnceLock<Option<VaiStore>> = OnceLock::new();
    DB.get_or_init(|| {
        let path = std::env::var("BYEBUT_VAI_DB").unwrap_or_else(|_| "vai.db".to_string());
        match open(&path) {
            Ok(s) => Some(s),
            Err(e) => {
                tracing::warn!("[VAI] SQLite no disponible en '{}': {}", path, e);
                None
            }
        }
    })
    .as_ref()
}

/// Registra un snapshot y devuelve su id. None si el store no está disponible.
pub fn record_snapshot(
    ts: &str,
    vai_score: f64,
    coverage_pct: f64,
    inputs_json: &str,
    audit_hash: &str,
) -> Option<i64> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO vai_snapshots (ts, vai_score, coverage_pct, inputs_json, audit_hash, created_at)
         VALUES (?1,?2,?3,?4,?5,?6)",
        params![ts, vai_score, coverage_pct, inputs_json, audit_hash, ts],
    )
    .ok()?;
    Some(conn.last_insert_rowid())
}

/// Marca el resultado del anclaje L1 sobre un snapshot.
pub fn set_anchor(snapshot_id: i64, anchor_hash: Option<&str>, status: &str) {
    if let Some(s) = db() {
        let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
        let _ = conn.execute(
            "UPDATE vai_snapshots SET anchor_hash=?2, anchor_status=?3 WHERE id=?1",
            params![snapshot_id, anchor_hash, status],
        );
    }
}

/// Historial reciente para sparkline / auditoría. Más nuevo primero.
pub fn history(limit: usize) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, ts, vai_score, coverage_pct, inputs_json, audit_hash, anchor_hash, anchor_status
         FROM vai_snapshots ORDER BY id DESC LIMIT ?1",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let rows = stmt
        .query_map(params![limit as i64], |r| {
            Ok(serde_json::json!({
                "id": r.get::<_, i64>(0)?,
                "ts": r.get::<_, String>(1)?,
                "vai_score": r.get::<_, f64>(2)?,
                "coverage_pct": r.get::<_, f64>(3)?,
                "inputs": serde_json::from_str::<serde_json::Value>(&r.get::<_, String>(4)?)
                    .unwrap_or(serde_json::Value::Null),
                "audit_hash": r.get::<_, String>(5)?,
                "anchor_hash": r.get::<_, Option<String>>(6)?,
                "anchor_status": r.get::<_, String>(7)?,
            }))
        })
        .ok();
    rows.map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default()
}

/// audit_hash del snapshot más reciente — para dedupe: inputs idénticos
/// producen el mismo hash canónico y no tienen por qué duplicar fila.
pub fn latest_audit_hash() -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT audit_hash FROM vai_snapshots ORDER BY id DESC LIMIT 1",
        [],
        |r| r.get(0),
    )
    .ok()
}

/// Timestamp (RFC3339) del último snapshot anclado con éxito — para el
/// intervalo de anclaje. None si nunca se ancló.
pub fn last_anchored_ts() -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT ts FROM vai_snapshots WHERE anchor_status='anchored' ORDER BY id DESC LIMIT 1",
        [],
        |r| r.get(0),
    )
    .ok()
}
