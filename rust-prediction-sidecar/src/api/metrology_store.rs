//! Persistencia SQLite para metrología — instrumentos, eventos de
//! calibración, certificados emitidos y estado de certificados.
//!
//! - DB path: `BYEBUT_METROLOGY_DB` (default `metrology.db` en cwd).
//! - Si la DB no abre, `db()` devuelve None y los handlers responden
//!   `503 store_unavailable` — degrada honesto, nunca inventa datos.
//! - Mismo patrón que `factcheck_store.rs`.

use rusqlite::{params, Connection};
use std::sync::{Mutex, OnceLock};

pub struct MetrologyStore {
    conn: Mutex<Connection>,
}

fn open(path: &str) -> rusqlite::Result<MetrologyStore> {
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS mt_instruments (
             id TEXT PRIMARY KEY,
             ref TEXT NOT NULL UNIQUE,
             kind TEXT NOT NULL DEFAULT 'instrument',
             description TEXT,
             instrument_class TEXT,
             serial TEXT,
             range_json TEXT,
             unit TEXT,
             resolution REAL,
             location_json TEXT,
             status TEXT NOT NULL DEFAULT 'active',
             created_at TEXT NOT NULL,
             updated_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_mt_instruments_ref ON mt_instruments(ref);
         CREATE TABLE IF NOT EXISTS mt_events (
             id TEXT PRIMARY KEY,
             instrument_id TEXT NOT NULL REFERENCES mt_instruments(id),
             measured_at TEXT,
             procedure_ref TEXT,
             decision_rule TEXT NOT NULL,
             guard_band_factor REAL,
             tolerance REAL,
             environment_json TEXT,
             reference_standard_json TEXT,
             uncertainty_budget_json TEXT,
             points_json TEXT NOT NULL,
             point_results_json TEXT NOT NULL,
             verdict TEXT NOT NULL,
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_mt_events_instrument ON mt_events(instrument_id, created_at);
         CREATE TABLE IF NOT EXISTS mt_certificates (
             id TEXT PRIMARY KEY,
             certificate_id TEXT NOT NULL UNIQUE,
             instrument_id TEXT NOT NULL,
             event_id TEXT NOT NULL,
             canonical_hash TEXT NOT NULL UNIQUE,
             envelope_json TEXT NOT NULL,
             status TEXT NOT NULL DEFAULT 'issued',
             valid_from TEXT,
             valid_until TEXT,
             anchored INTEGER NOT NULL DEFAULT 0,
             anchor_response_json TEXT,
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_mt_cert_hash ON mt_certificates(canonical_hash);
         CREATE INDEX IF NOT EXISTS idx_mt_cert_instrument ON mt_certificates(instrument_id);
         CREATE TABLE IF NOT EXISTS mt_cert_status (
             canonical_hash TEXT PRIMARY KEY,
             status TEXT NOT NULL,
             reason TEXT,
             changed_at TEXT NOT NULL,
             changed_by TEXT
         );",
    )?;
    // Migración fase 3: columnas para la Verifiable Credential W3C emitida
    // por certificado (una sola emisión, persistida — idempotente).
    ensure_column(&conn, "mt_certificates", "vc_id", "vc_id TEXT");
    ensure_column(&conn, "mt_certificates", "vc_json", "vc_json TEXT");
    Ok(MetrologyStore {
        conn: Mutex::new(conn),
    })
}

/// ALTER TABLE ADD COLUMN solo si la columna no existe (migración
/// idempotente — CREATE TABLE IF NOT EXISTS no toca tablas viejas).
fn ensure_column(conn: &Connection, table: &str, column: &str, ddl: &str) {
    let exists = conn
        .prepare(&format!("PRAGMA table_info({})", table))
        .and_then(|mut stmt| {
            stmt.query_map([], |r| r.get::<_, String>(1)).map(|rows| {
                rows.filter_map(|r| r.ok()).any(|c| c == column)
            })
        })
        .unwrap_or(false);
    if !exists {
        let _ = conn.execute(
            &format!("ALTER TABLE {} ADD COLUMN {}", table, ddl),
            [],
        );
    }
}

/// Store global. None = modo degradado (DB inaccesible).
pub fn db() -> Option<&'static MetrologyStore> {
    static DB: OnceLock<Option<MetrologyStore>> = OnceLock::new();
    DB.get_or_init(|| {
        let path =
            std::env::var("BYEBUT_METROLOGY_DB").unwrap_or_else(|_| "metrology.db".to_string());
        match open(&path) {
            Ok(s) => Some(s),
            Err(e) => {
                tracing::warn!(
                    "[Metrology] SQLite no disponible en '{}': {}",
                    path,
                    e
                );
                None
            }
        }
    })
    .as_ref()
}

// ============================================================================
// INSTRUMENTS
// ============================================================================

pub fn insert_instrument(row: &serde_json::Value) -> Option<String> {
    let s = db()?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO mt_instruments
             (id, ref, kind, description, instrument_class, serial, range_json, unit,
              resolution, location_json, status, created_at, updated_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?12)",
        params![
            id,
            row.get("ref")?.as_str()?,
            row.get("kind").and_then(|v| v.as_str()).unwrap_or("instrument"),
            row.get("description").and_then(|v| v.as_str()),
            row.get("instrument_class").and_then(|v| v.as_str()),
            row.get("serial").and_then(|v| v.as_str()),
            row.get("range").map(|v| v.to_string()),
            row.get("unit").and_then(|v| v.as_str()),
            row.get("resolution").and_then(|v| v.as_f64()),
            row.get("location").map(|v| v.to_string()),
            row.get("status").and_then(|v| v.as_str()).unwrap_or("active"),
            now,
        ],
    )
    .ok()?;
    Some(id)
}

pub fn get_instrument(id: &str) -> Option<serde_json::Value> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT id, ref, kind, description, instrument_class, serial, range_json, unit,
                resolution, location_json, status, created_at, updated_at
         FROM mt_instruments WHERE id = ?1 OR ref = ?1 LIMIT 1",
        params![id],
        |r| {
            Ok(serde_json::json!({
                "id": r.get::<_, String>(0)?,
                "ref": r.get::<_, String>(1)?,
                "kind": r.get::<_, String>(2)?,
                "description": r.get::<_, Option<String>>(3)?,
                "instrument_class": r.get::<_, Option<String>>(4)?,
                "serial": r.get::<_, Option<String>>(5)?,
                "range": r.get::<_, Option<String>>(6)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
                "unit": r.get::<_, Option<String>>(7)?,
                "resolution": r.get::<_, Option<f64>>(8)?,
                "location": r.get::<_, Option<String>>(9)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
                "status": r.get::<_, String>(10)?,
                "created_at": r.get::<_, String>(11)?,
                "updated_at": r.get::<_, String>(12)?,
            }))
        },
    )
    .ok()
}

pub fn list_instruments(limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, ref, kind, description, instrument_class, serial, unit, status, created_at
         FROM mt_instruments ORDER BY created_at DESC LIMIT ?1",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![limit], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "ref": r.get::<_, String>(1)?,
            "kind": r.get::<_, String>(2)?,
            "description": r.get::<_, Option<String>>(3)?,
            "instrument_class": r.get::<_, Option<String>>(4)?,
            "serial": r.get::<_, Option<String>>(5)?,
            "unit": r.get::<_, Option<String>>(6)?,
            "status": r.get::<_, String>(7)?,
            "created_at": r.get::<_, String>(8)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// ============================================================================
// EVENTS
// ============================================================================

#[allow(clippy::too_many_arguments)]
pub fn insert_event(
    instrument_id: &str,
    measured_at: Option<&str>,
    procedure_ref: Option<&str>,
    decision_rule: &str,
    guard_band_factor: Option<f64>,
    tolerance: Option<f64>,
    environment: Option<&serde_json::Value>,
    reference_standard: Option<&serde_json::Value>,
    uncertainty_budget: Option<&serde_json::Value>,
    points: &serde_json::Value,
    point_results: &serde_json::Value,
    verdict: &str,
) -> Option<String> {
    let s = db()?;
    let id = format!("evt_{}", uuid::Uuid::new_v4().simple());
    let now = chrono::Utc::now().to_rfc3339();
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO mt_events
             (id, instrument_id, measured_at, procedure_ref, decision_rule, guard_band_factor,
              tolerance, environment_json, reference_standard_json, uncertainty_budget_json,
              points_json, point_results_json, verdict, created_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
        params![
            id,
            instrument_id,
            measured_at,
            procedure_ref,
            decision_rule,
            guard_band_factor,
            tolerance,
            environment.map(|v| v.to_string()),
            reference_standard.map(|v| v.to_string()),
            uncertainty_budget.map(|v| v.to_string()),
            points.to_string(),
            point_results.to_string(),
            verdict,
            now,
        ],
    )
    .ok()?;
    Some(id)
}

pub fn get_event(id: &str) -> Option<serde_json::Value> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT id, instrument_id, measured_at, procedure_ref, decision_rule, guard_band_factor,
                tolerance, environment_json, reference_standard_json, uncertainty_budget_json,
                points_json, point_results_json, verdict, created_at
         FROM mt_events WHERE id = ?1 LIMIT 1",
        params![id],
        |r| {
            let parse = |j: rusqlite::types::Value| -> Option<serde_json::Value> {
                match j {
                    rusqlite::types::Value::Text(t) => serde_json::from_str::<serde_json::Value>(&t).ok(),
                    _ => None,
                }
            };
            Ok(serde_json::json!({
                "id": r.get::<_, String>(0)?,
                "instrument_id": r.get::<_, String>(1)?,
                "measured_at": r.get::<_, Option<String>>(2)?,
                "procedure_ref": r.get::<_, Option<String>>(3)?,
                "decision_rule": r.get::<_, String>(4)?,
                "guard_band_factor": r.get::<_, Option<f64>>(5)?,
                "tolerance": r.get::<_, Option<f64>>(6)?,
                "environment": parse(r.get(7)?),
                "reference_standard": parse(r.get(8)?),
                "uncertainty_budget": parse(r.get(9)?),
                "points": parse(r.get(10)?),
                "point_results": parse(r.get(11)?),
                "verdict": r.get::<_, String>(12)?,
                "created_at": r.get::<_, String>(13)?,
            }))
        },
    )
    .ok()
}

pub fn list_events(instrument_id: &str, limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, measured_at, procedure_ref, decision_rule, verdict, created_at
         FROM mt_events WHERE instrument_id = ?1 ORDER BY created_at DESC LIMIT ?2",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![instrument_id, limit], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "measured_at": r.get::<_, Option<String>>(1)?,
            "procedure_ref": r.get::<_, Option<String>>(2)?,
            "decision_rule": r.get::<_, String>(3)?,
            "verdict": r.get::<_, String>(4)?,
            "created_at": r.get::<_, String>(5)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// ============================================================================
// CERTIFICATES
// ============================================================================

#[allow(clippy::too_many_arguments)]
pub fn insert_certificate(
    certificate_id: &str,
    instrument_id: &str,
    event_id: &str,
    canonical_hash: &str,
    envelope_json: &str,
    valid_from: Option<&str>,
    valid_until: Option<&str>,
) -> Option<String> {
    let s = db()?;
    let id = format!("cert_{}", uuid::Uuid::new_v4().simple());
    let now = chrono::Utc::now().to_rfc3339();
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO mt_certificates
             (id, certificate_id, instrument_id, event_id, canonical_hash, envelope_json,
              status, valid_from, valid_until, created_at)
         VALUES (?1,?2,?3,?4,?5,?6,'issued',?7,?8,?9)",
        params![
            id,
            certificate_id,
            instrument_id,
            event_id,
            canonical_hash,
            envelope_json,
            valid_from,
            valid_until,
            now,
        ],
    )
    .ok()?;
    Some(id)
}

pub fn get_certificate(id_or_hash: &str) -> Option<serde_json::Value> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT id, certificate_id, instrument_id, event_id, canonical_hash, envelope_json,
                status, valid_from, valid_until, anchored, anchor_response_json, created_at,
                vc_id, vc_json
         FROM mt_certificates
         WHERE id = ?1 OR certificate_id = ?1 OR canonical_hash = ?1
            OR json_extract(anchor_response_json, '$.attestation.hash') = ?1 LIMIT 1",
        params![id_or_hash],
        |r| {
            let envelope: Option<String> = r.get(5)?;
            let status_row: Option<serde_json::Value> = conn
                .query_row(
                    "SELECT status, reason, changed_at, changed_by FROM mt_cert_status WHERE canonical_hash = ?1",
                    params![r.get::<_, String>(4)?],
                    |s| {
                        Ok(serde_json::json!({
                            "status": s.get::<_, String>(0)?,
                            "reason": s.get::<_, Option<String>>(1)?,
                            "changed_at": s.get::<_, String>(2)?,
                            "changed_by": s.get::<_, Option<String>>(3)?,
                        }))
                    },
                )
                .ok();
            Ok(serde_json::json!({
                "id": r.get::<_, String>(0)?,
                "certificate_id": r.get::<_, String>(1)?,
                "instrument_id": r.get::<_, String>(2)?,
                "event_id": r.get::<_, String>(3)?,
                "canonical_hash": r.get::<_, String>(4)?,
                "envelope": envelope.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
                "status": status_row.as_ref().and_then(|s| s.get("status")).and_then(|v| v.as_str()).unwrap_or("issued"),
                "status_detail": status_row,
                "valid_from": r.get::<_, Option<String>>(7)?,
                "valid_until": r.get::<_, Option<String>>(8)?,
                "anchored": r.get::<_, i64>(9)? != 0,
                "anchor_response": r.get::<_, Option<String>>(10)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
                "created_at": r.get::<_, String>(11)?,
                "vc_id": r.get::<_, Option<String>>(12)?,
                "vc": r.get::<_, Option<String>>(13)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
            }))
        },
    )
    .ok()
}

pub fn list_certificates(instrument_id: Option<&str>, limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let (sql, params_vec): (&str, Vec<Box<dyn rusqlite::ToSql>>) = match instrument_id {
        Some(iid) => (
            "SELECT id, certificate_id, instrument_id, canonical_hash, status, valid_until, anchored, created_at
             FROM mt_certificates WHERE instrument_id = ?1 ORDER BY created_at DESC LIMIT ?2",
            vec![Box::new(iid.to_string()), Box::new(limit)],
        ),
        None => (
            "SELECT id, certificate_id, instrument_id, canonical_hash, status, valid_until, anchored, created_at
             FROM mt_certificates ORDER BY created_at DESC LIMIT ?1",
            vec![Box::new(limit)],
        ),
    };
    let mut stmt = match conn.prepare(sql) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    let refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    stmt.query_map(refs.as_slice(), |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "certificate_id": r.get::<_, String>(1)?,
            "instrument_id": r.get::<_, String>(2)?,
            "canonical_hash": r.get::<_, String>(3)?,
            "status": r.get::<_, String>(4)?,
            "valid_until": r.get::<_, Option<String>>(5)?,
            "anchored": r.get::<_, i64>(6)? != 0,
            "created_at": r.get::<_, String>(7)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

pub fn mark_certificate_anchored(canonical_hash: &str, anchor_response: &serde_json::Value) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "UPDATE mt_certificates SET anchored = 1, anchor_response_json = ?2 WHERE canonical_hash = ?1",
        params![canonical_hash, anchor_response.to_string()],
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

/// Persiste la Verifiable Credential W3C emitida para un certificado
/// (idempotente: la primera emisión queda guardada y se re-serve).
pub fn set_certificate_vc(canonical_hash: &str, vc_id: &str, vc_json: &serde_json::Value) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "UPDATE mt_certificates SET vc_id = ?2, vc_json = ?3 WHERE canonical_hash = ?1",
        params![canonical_hash, vc_id, vc_json.to_string()],
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

// ============================================================================
// CERT STATUS (revocación / supersesión)
// ============================================================================

pub fn set_cert_status(
    canonical_hash: &str,
    status: &str,
    reason: Option<&str>,
    changed_by: Option<&str>,
) -> bool {
    let Some(s) = db() else { return false };
    let now = chrono::Utc::now().to_rfc3339();
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.execute(
        "INSERT INTO mt_cert_status (canonical_hash, status, reason, changed_at, changed_by)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(canonical_hash) DO UPDATE SET
             status = excluded.status,
             reason = excluded.reason,
             changed_at = excluded.changed_at,
             changed_by = excluded.changed_by",
        params![canonical_hash, status, reason, now, changed_by],
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}
