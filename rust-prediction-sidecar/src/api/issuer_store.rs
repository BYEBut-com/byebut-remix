//! Persistencia SQLite para el Issuer Registry — quién tiene derecho a
//! emitir qué tipo de certificado bajo qué acreditación.
//!
//! Capa de confianza del cert-lifecycle: un anchor prueba que el dato
//! no fue alterado; el registry prueba que el EMISOR estaba autorizado.
//! Genérico por `cert_kind` + `domain_pack` (no solo metrología).
//!
//! - DB path: `BYEBUT_ISSUER_DB` (default `issuers.db` en cwd).
//! - Si la DB no abre, `db()` devuelve None y los handlers responden
//!   `503 store_unavailable` — degrada honesto.
//! - Operado por ByeBut admin (interno) — no hay self-registration.
//! - Mismo patrón que `metrology_store.rs` / `factcheck_store.rs`.

use rusqlite::{params, Connection};
use std::sync::{Mutex, OnceLock};

pub struct IssuerStore {
    conn: Mutex<Connection>,
}

fn open(path: &str) -> rusqlite::Result<IssuerStore> {
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS issuers (
             id TEXT PRIMARY KEY,
             did TEXT NOT NULL UNIQUE,
             legal_name TEXT NOT NULL,
             jurisdiction TEXT NOT NULL,
             kind TEXT NOT NULL DEFAULT 'lab',
             status TEXT NOT NULL DEFAULT 'active',
             created_at TEXT NOT NULL,
             updated_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_issuers_did ON issuers(did);
         CREATE INDEX IF NOT EXISTS idx_issuers_status ON issuers(status);
         CREATE TABLE IF NOT EXISTS issuer_accreditations (
             id TEXT PRIMARY KEY,
             issuer_id TEXT NOT NULL REFERENCES issuers(id),
             body TEXT NOT NULL,
             standard TEXT NOT NULL,
             scope_json TEXT,
             cert_number TEXT,
             valid_from TEXT,
             valid_to TEXT,
             evidence_hash TEXT,
             status TEXT NOT NULL DEFAULT 'pending',
             created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_iaccr_issuer ON issuer_accreditations(issuer_id);
         CREATE TABLE IF NOT EXISTS issuer_scopes (
             issuer_id TEXT NOT NULL REFERENCES issuers(id),
             cert_kind TEXT NOT NULL,
             domain_pack TEXT NOT NULL DEFAULT '*',
             subscope TEXT,
             granted_by TEXT NOT NULL,
             status TEXT NOT NULL DEFAULT 'active',
             created_at TEXT NOT NULL,
             PRIMARY KEY (issuer_id, cert_kind, domain_pack, subscope)
         );
         CREATE TABLE IF NOT EXISTS issuer_keys (
             issuer_id TEXT NOT NULL REFERENCES issuers(id),
             kid TEXT NOT NULL,
             alg TEXT NOT NULL DEFAULT 'Ed25519',
             public_key TEXT NOT NULL,
             status TEXT NOT NULL DEFAULT 'active',
             created_at TEXT NOT NULL,
             PRIMARY KEY (issuer_id, kid)
         );
         CREATE TABLE IF NOT EXISTS issuer_events (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             issuer_id TEXT NOT NULL,
             at TEXT NOT NULL,
             type TEXT NOT NULL,
             detail TEXT
         );
         CREATE INDEX IF NOT EXISTS idx_ievents_issuer ON issuer_events(issuer_id, id);",
    )?;
    Ok(IssuerStore {
        conn: Mutex::new(conn),
    })
}

/// Store global. None = modo degradado (DB inaccesible).
pub fn db() -> Option<&'static IssuerStore> {
    static DB: OnceLock<Option<IssuerStore>> = OnceLock::new();
    DB.get_or_init(|| {
        let path =
            std::env::var("BYEBUT_ISSUER_DB").unwrap_or_else(|_| "issuers.db".to_string());
        match open(&path) {
            Ok(s) => Some(s),
            Err(e) => {
                eprintln!("[issuer_store] no se pudo abrir {}: {}", path, e);
                None
            }
        }
    })
    .as_ref()
}

fn now() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn log_event(conn: &Connection, issuer_id: &str, kind: &str, detail: &serde_json::Value) {
    let _ = conn.execute(
        "INSERT INTO issuer_events (issuer_id, at, type, detail) VALUES (?1, ?2, ?3, ?4)",
        params![issuer_id, now(), kind, detail.to_string()],
    );
}

// ============================================================================
// ISSUERS
// ============================================================================

pub fn create_issuer(
    did: &str,
    legal_name: &str,
    jurisdiction: &str,
    kind: &str,
) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let id = format!("iss_{}", uuid::Uuid::new_v4().simple());
    let t = now();
    conn.execute(
        "INSERT INTO issuers (id, did, legal_name, jurisdiction, kind, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'active', ?6, ?6)",
        params![id, did, legal_name, jurisdiction, kind, t],
    )
    .ok()?;
    log_event(
        &conn,
        &id,
        "registered",
        &serde_json::json!({"did": did, "legal_name": legal_name, "jurisdiction": jurisdiction, "kind": kind}),
    );
    Some(id)
}

fn issuer_row(r: &rusqlite::Row) -> rusqlite::Result<serde_json::Value> {
    Ok(serde_json::json!({
        "id": r.get::<_, String>(0)?,
        "did": r.get::<_, String>(1)?,
        "legal_name": r.get::<_, String>(2)?,
        "jurisdiction": r.get::<_, String>(3)?,
        "kind": r.get::<_, String>(4)?,
        "status": r.get::<_, String>(5)?,
        "created_at": r.get::<_, String>(6)?,
        "updated_at": r.get::<_, String>(7)?,
    }))
}

const ISSUER_COLS: &str =
    "id, did, legal_name, jurisdiction, kind, status, created_at, updated_at";

pub fn get_issuer(id_or_did: &str) -> Option<serde_json::Value> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        &format!(
            "SELECT {} FROM issuers WHERE id = ?1 OR did = ?1 LIMIT 1",
            ISSUER_COLS
        ),
        params![id_or_did],
        issuer_row,
    )
    .ok()
}

pub fn list_issuers(status: Option<&str>, limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let (sql, p): (String, Vec<Box<dyn rusqlite::ToSql>>) = match status {
        Some(st) => (
            format!(
                "SELECT {} FROM issuers WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2",
                ISSUER_COLS
            ),
            vec![Box::new(st.to_string()), Box::new(limit)],
        ),
        None => (
            format!(
                "SELECT {} FROM issuers ORDER BY created_at DESC LIMIT ?1",
                ISSUER_COLS
            ),
            vec![Box::new(limit)],
        ),
    };
    let mut stmt = match conn.prepare(&sql) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    let refs: Vec<&dyn rusqlite::ToSql> = p.iter().map(|b| b.as_ref()).collect();
    stmt.query_map(refs.as_slice(), issuer_row)
        .map(|rows| rows.flatten().collect())
        .unwrap_or_default()
}

/// issuer_id por DID (helper interno para verify).
pub fn issuer_id_by_did(did: &str) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT id FROM issuers WHERE did = ?1 LIMIT 1",
        params![did],
        |r| r.get(0),
    )
    .ok()
}

pub fn set_issuer_status(id: &str, status: &str, reason: Option<&str>, by: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let ok = conn
        .execute(
            "UPDATE issuers SET status = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, status, now()],
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if ok {
        log_event(
            &conn,
            id,
            "status_changed",
            &serde_json::json!({"status": status, "reason": reason, "by": by}),
        );
    }
    ok
}

// ============================================================================
// ACCREDITATIONS
// ============================================================================

pub fn add_accreditation(
    issuer_id: &str,
    body: &str,
    standard: &str,
    scope: &serde_json::Value,
    cert_number: Option<&str>,
    valid_from: Option<&str>,
    valid_to: Option<&str>,
    evidence_hash: Option<&str>,
) -> Option<String> {
    let s = db()?;
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let id = format!("iaccr_{}", uuid::Uuid::new_v4().simple());
    conn.execute(
        "INSERT INTO issuer_accreditations
         (id, issuer_id, body, standard, scope_json, cert_number, valid_from, valid_to, evidence_hash, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'pending', ?10)",
        params![
            id,
            issuer_id,
            body,
            standard,
            scope.to_string(),
            cert_number,
            valid_from,
            valid_to,
            evidence_hash,
            now()
        ],
    )
    .ok()?;
    log_event(
        &conn,
        issuer_id,
        "accreditation_added",
        &serde_json::json!({"accreditation_id": id, "body": body, "standard": standard}),
    );
    Some(id)
}

pub fn list_accreditations(issuer_id: &str) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, issuer_id, body, standard, scope_json, cert_number, valid_from, valid_to,
                evidence_hash, status, created_at
         FROM issuer_accreditations WHERE issuer_id = ?1 ORDER BY created_at DESC",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![issuer_id], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "issuer_id": r.get::<_, String>(1)?,
            "body": r.get::<_, String>(2)?,
            "standard": r.get::<_, String>(3)?,
            "scope": r.get::<_, Option<String>>(4)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
            "cert_number": r.get::<_, Option<String>>(5)?,
            "valid_from": r.get::<_, Option<String>>(6)?,
            "valid_to": r.get::<_, Option<String>>(7)?,
            "evidence_hash": r.get::<_, Option<String>>(8)?,
            "status": r.get::<_, String>(9)?,
            "created_at": r.get::<_, String>(10)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

pub fn set_accreditation_status(id: &str, status: &str, by: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let issuer_id: Option<String> = conn
        .query_row(
            "SELECT issuer_id FROM issuer_accreditations WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .ok();
    let ok = conn
        .execute(
            "UPDATE issuer_accreditations SET status = ?2 WHERE id = ?1",
            params![id, status],
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if ok {
        if let Some(iid) = issuer_id {
            log_event(
                &conn,
                &iid,
                "accreditation_status",
                &serde_json::json!({"accreditation_id": id, "status": status, "by": by}),
            );
        }
    }
    ok
}

// ============================================================================
// SCOPES (autorización efectiva de emisión)
// ============================================================================

pub fn grant_scope(
    issuer_id: &str,
    cert_kind: &str,
    domain_pack: &str,
    subscope: Option<&str>,
    granted_by: &str,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let t = now();
    let ok = conn
        .execute(
            "INSERT INTO issuer_scopes (issuer_id, cert_kind, domain_pack, subscope, granted_by, status, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'active', ?6)
             ON CONFLICT(issuer_id, cert_kind, domain_pack, subscope)
             DO UPDATE SET status = 'active', granted_by = ?5",
            params![issuer_id, cert_kind, domain_pack, subscope, granted_by, t],
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if ok {
        log_event(
            &conn,
            issuer_id,
            "scope_granted",
            &serde_json::json!({"cert_kind": cert_kind, "domain_pack": domain_pack, "subscope": subscope, "by": granted_by}),
        );
    }
    ok
}

pub fn revoke_scope(
    issuer_id: &str,
    cert_kind: &str,
    domain_pack: &str,
    subscope: Option<&str>,
    by: &str,
) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let ok = conn
        .execute(
            "UPDATE issuer_scopes SET status = 'revoked'
             WHERE issuer_id = ?1 AND cert_kind = ?2 AND domain_pack = ?3 AND subscope IS ?4",
            params![issuer_id, cert_kind, domain_pack, subscope],
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if ok {
        log_event(
            &conn,
            issuer_id,
            "scope_revoked",
            &serde_json::json!({"cert_kind": cert_kind, "domain_pack": domain_pack, "subscope": subscope, "by": by}),
        );
    }
    ok
}

/// Scopes activos de un issuer (todas o filtradas por cert_kind).
pub fn list_scopes(issuer_id: &str, cert_kind: Option<&str>) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let (sql, p): (String, Vec<Box<dyn rusqlite::ToSql>>) = match cert_kind {
        Some(ck) => (
            "SELECT cert_kind, domain_pack, subscope, granted_by, status, created_at
             FROM issuer_scopes WHERE issuer_id = ?1 AND cert_kind = ?2 AND status = 'active'"
                .to_string(),
            vec![Box::new(issuer_id.to_string()), Box::new(ck.to_string())],
        ),
        None => (
            "SELECT cert_kind, domain_pack, subscope, granted_by, status, created_at
             FROM issuer_scopes WHERE issuer_id = ?1 AND status = 'active'"
                .to_string(),
            vec![Box::new(issuer_id.to_string())],
        ),
    };
    let mut stmt = match conn.prepare(&sql) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    let refs: Vec<&dyn rusqlite::ToSql> = p.iter().map(|b| b.as_ref()).collect();
    stmt.query_map(refs.as_slice(), |r| {
        Ok(serde_json::json!({
            "cert_kind": r.get::<_, String>(0)?,
            "domain_pack": r.get::<_, String>(1)?,
            "subscope": r.get::<_, Option<String>>(2)?,
            "granted_by": r.get::<_, String>(3)?,
            "status": r.get::<_, String>(4)?,
            "created_at": r.get::<_, String>(5)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

/// ¿El issuer tiene scope activo para (cert_kind, domain_pack)?
/// `domain_pack='*'` en el scope actúa como wildcard.
pub fn has_scope(issuer_id: &str, cert_kind: &str, domain_pack: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    conn.query_row(
        "SELECT COUNT(*) FROM issuer_scopes
         WHERE issuer_id = ?1 AND cert_kind = ?2 AND status = 'active'
           AND (domain_pack = ?3 OR domain_pack = '*')",
        params![issuer_id, cert_kind, domain_pack],
        |r| r.get::<_, i64>(0),
    )
    .map(|n| n > 0)
    .unwrap_or(false)
}

// ============================================================================
// KEYS (futuro: firma propia del emisor — hoy solo registro)
// ============================================================================

pub fn add_key(issuer_id: &str, kid: &str, alg: &str, public_key: &str) -> bool {
    let Some(s) = db() else { return false };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let ok = conn
        .execute(
            "INSERT INTO issuer_keys (issuer_id, kid, alg, public_key, status, created_at)
             VALUES (?1, ?2, ?3, ?4, 'active', ?5)
             ON CONFLICT(issuer_id, kid) DO UPDATE SET alg = ?3, public_key = ?4, status = 'active'",
            params![issuer_id, kid, alg, public_key, now()],
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if ok {
        log_event(
            &conn,
            issuer_id,
            "key_added",
            &serde_json::json!({"kid": kid, "alg": alg}),
        );
    }
    ok
}

pub fn list_keys(issuer_id: &str) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT kid, alg, public_key, status, created_at FROM issuer_keys WHERE issuer_id = ?1",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![issuer_id], |r| {
        Ok(serde_json::json!({
            "kid": r.get::<_, String>(0)?,
            "alg": r.get::<_, String>(1)?,
            "public_key": r.get::<_, String>(2)?,
            "status": r.get::<_, String>(3)?,
            "created_at": r.get::<_, String>(4)?,
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// ============================================================================
// EVENTS (audit trail)
// ============================================================================

pub fn list_events(issuer_id: &str, limit: i64) -> Vec<serde_json::Value> {
    let Some(s) = db() else { return Vec::new() };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());
    let mut stmt = match conn.prepare(
        "SELECT id, issuer_id, at, type, detail FROM issuer_events
         WHERE issuer_id = ?1 ORDER BY id DESC LIMIT ?2",
    ) {
        Ok(st) => st,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(params![issuer_id, limit], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, i64>(0)?,
            "issuer_id": r.get::<_, String>(1)?,
            "at": r.get::<_, String>(2)?,
            "type": r.get::<_, String>(3)?,
            "detail": r.get::<_, Option<String>>(4)?.and_then(|j| serde_json::from_str::<serde_json::Value>(&j).ok()),
        }))
    })
    .map(|rows| rows.flatten().collect())
    .unwrap_or_default()
}

// ============================================================================
// TRUST EVALUATION (usado por verify)
// ============================================================================

/// Cuerpos de acreditación signatarios de acuerdos de reconocimiento
/// mutuo (ILAC MRA / IAF MLA / EA). Una acreditación `verified` de uno
/// de estos cuerpos eleva el tier a 3.
const MLA_SIGNATORY_BODIES: &[&str] = &[
    "ILAC", "IAF", "EA", "APAC", "A2LA", "UKAS", "DAKKS", "COFRAC", "NATA",
    "JAS-ANZ", "SADCA", "INN", "ONAC", "EMA", "SWEDAC", "DANAK", "NA", "SNAS",
];

/// Match por palabra completa: evita falsos positivos tipo "ANMAT"
/// (contiene "NA") o "EMEA" (contiene "EA").
fn contains_token(hay: &str, needle: &str) -> bool {
    hay.match_indices(needle).any(|(i, _)| {
        let before = hay[..i].chars().next_back();
        let after = hay[i + needle.len()..].chars().next();
        before.is_none_or(|c| !c.is_ascii_alphanumeric())
            && after.is_none_or(|c| !c.is_ascii_alphanumeric())
    })
}

fn body_is_mla_signatory(body: &str) -> bool {
    let b = body.trim().to_uppercase();
    if b.is_empty() {
        return false;
    }
    MLA_SIGNATORY_BODIES
        .iter()
        .any(|s| b == *s || contains_token(&b, s))
}

fn accreditation_covers_scope(scope: &serde_json::Value, domain_pack: &str) -> bool {
    // scope_json shapes aceptados:
    //   {"domain_packs": ["metrology.calibration", ...]}  ó
    //   {"domain_packs": "*"} / string "*" / array directo
    match scope {
        serde_json::Value::String(s) => s == "*" || s == domain_pack,
        serde_json::Value::Array(arr) => {
            arr.iter().any(|v| v.as_str() == Some("*") || v.as_str() == Some(domain_pack))
        }
        serde_json::Value::Object(obj) => {
            if let Some(dp) = obj.get("domain_packs") {
                match dp {
                    serde_json::Value::String(s) => s == "*" || s == domain_pack,
                    serde_json::Value::Array(arr) => arr
                        .iter()
                        .any(|v| v.as_str() == Some("*") || v.as_str() == Some(domain_pack)),
                    _ => false,
                }
            } else {
                false
            }
        }
        _ => false,
    }
}

/// Evalúa la confianza de un certificado emitido por `issuer_did`
/// para `cert_kind`/`domain_pack`. Devuelve tier + razones.
///
///   tier 3 — acreditación verified vigente de cuerpo MLA signatory
///            cubriendo el domain_pack.
///   tier 2 — acreditación verified vigente (cuerpo nacional) que cubre
///            el domain_pack.
///   tier 1 — issuer activo + scope otorgado, sin acreditación vigente.
///   tier 0 — issuer desconocido / inactivo / sin scope → NO verificable
///            como emisión autorizada.
pub fn trust_tier(
    issuer_did: &str,
    cert_kind: &str,
    domain_pack: &str,
) -> serde_json::Value {
    let Some(s) = db() else {
        return serde_json::json!({"tier": 0, "reasons": ["issuer_store_unavailable"]});
    };
    let conn = s.conn.lock().unwrap_or_else(|e| e.into_inner());

    let issuer: Option<serde_json::Value> = conn
        .query_row(
            &format!("SELECT {} FROM issuers WHERE did = ?1 LIMIT 1", ISSUER_COLS),
            params![issuer_did],
            issuer_row,
        )
        .ok();
    let Some(issuer) = issuer else {
        return serde_json::json!({
            "tier": 0,
            "reasons": ["issuer_unknown"],
            "issuer_did": issuer_did,
        });
    };
    let issuer_id = issuer["id"].as_str().unwrap_or_default().to_string();
    let status = issuer["status"].as_str().unwrap_or("unknown");
    if status != "active" {
        return serde_json::json!({
            "tier": 0,
            "reasons": [format!("issuer_{}", status)],
            "issuer": issuer,
        });
    }
    // OJO: `conn` ya está lockeado — NO llamar has_scope() acá (re-lock
    // del mismo Mutex = deadlock). Query inline.
    let has_scope = conn
        .query_row(
            "SELECT COUNT(*) FROM issuer_scopes
             WHERE issuer_id = ?1 AND cert_kind = ?2 AND status = 'active'
               AND (domain_pack = ?3 OR domain_pack = '*')",
            params![issuer_id, cert_kind, domain_pack],
            |r| r.get::<_, i64>(0),
        )
        .map(|n| n > 0)
        .unwrap_or(false);
    if !has_scope {
        return serde_json::json!({
            "tier": 0,
            "reasons": ["scope_missing"],
            "issuer": issuer,
        });
    }

    // Acreditaciones verified y vigentes que cubren el domain_pack.
    let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
    let mut accs = match conn.prepare(
        "SELECT body, scope_json, valid_to FROM issuer_accreditations
         WHERE issuer_id = ?1 AND status = 'verified'",
    ) {
        Ok(st) => st,
        Err(_) => return serde_json::json!({"tier": 1, "reasons": ["no_verified_accreditation"], "issuer": issuer}),
    };
    let rows: Vec<(String, Option<String>, Option<String>)> = accs
        .query_map(params![issuer_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, Option<String>>(1)?,
                r.get::<_, Option<String>>(2)?,
            ))
        })
        .map(|it| it.flatten().collect())
        .unwrap_or_default();

    let mut best_tier = 1;
    let mut reasons = vec!["registered_with_scope".to_string()];
    let mut matched_accred: Option<serde_json::Value> = None;
    for (body, scope_json, valid_to) in &rows {
        // Vigencia: valid_to NULL = sin vencimiento declarado; si hay
        // fecha, debe ser >= hoy (ISO date comparable lexicográficamente).
        let vigente = match valid_to {
            Some(vt) => vt >= &today || vt.len() < 10, // datetimes completos también pasan si >=
            None => true,
        };
        if !vigente {
            continue;
        }
        let scope_val: Option<serde_json::Value> =
            scope_json.as_deref().and_then(|j| serde_json::from_str(j).ok());
        let covers = scope_val
            .as_ref()
            .map(|sc| accreditation_covers_scope(sc, domain_pack))
            .unwrap_or(false);
        if !covers {
            continue;
        }
        if body_is_mla_signatory(body) {
            best_tier = 3;
            matched_accred = Some(serde_json::json!({
                "body": body, "tier_basis": "mla_signatory", "valid_to": valid_to,
            }));
            reasons = vec!["mla_signatory_accreditation".to_string()];
            break;
        }
        if best_tier < 2 {
            best_tier = 2;
            matched_accred = Some(serde_json::json!({
                "body": body, "tier_basis": "national_accreditation", "valid_to": valid_to,
            }));
            reasons = vec!["national_accreditation".to_string()];
        }
    }
    if best_tier == 1 {
        reasons = vec!["no_covering_verified_accreditation".to_string()];
    }
    serde_json::json!({
        "tier": best_tier,
        "reasons": reasons,
        "issuer": issuer,
        "matched_accreditation": matched_accred,
    })
}

/// Bootstrap: registra el issuer por defecto de ByeBut (trusted service)
/// con scope wildcard para calibration_certificate. Idempotente por DID.
pub fn ensure_byebut_issuer() -> bool {
    const DID: &str = "did:web:byebut.com";
    if issuer_id_by_did(DID).is_some() {
        return true;
    }
    let Some(id) = create_issuer(DID, "ByeBut", "UY", "authority") else {
        return false;
    };
    grant_scope(&id, "calibration_certificate", "*", None, "byebut_bootstrap");
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn scope_matching() {
        let wildcard = json!("*");
        assert!(accreditation_covers_scope(&wildcard, "metrology.calibration"));
        let packs = json!({"domain_packs": ["metrology.calibration", "food.haccp"]});
        assert!(accreditation_covers_scope(&packs, "metrology.calibration"));
        assert!(!accreditation_covers_scope(&packs, "pharma.gmp"));
        let direct = json!(["metrology.calibration"]);
        assert!(accreditation_covers_scope(&direct, "metrology.calibration"));
        assert!(!accreditation_covers_scope(&json!(null), "x"));
    }

    #[test]
    fn mla_signatory_detection() {
        assert!(body_is_mla_signatory("UKAS"));
        assert!(body_is_mla_signatory("DAkkS"));
        assert!(body_is_mla_signatory("ILAC MRA"));
        assert!(!body_is_mla_signatory("OUA"));
        assert!(!body_is_mla_signatory("Laboratorio Trucho"));
    }
}
