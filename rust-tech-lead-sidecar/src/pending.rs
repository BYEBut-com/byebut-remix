//! Pending — cola de aprobaciones humanas persistente.
//!
//! Cuando un ciclo produce una propuesta `risk=high` (o cualquier riesgo
//! que el safety gate decide no auto-aplicar), la propuesta completa —
//! con `search`/`replace` literales por archivo — se persiste en
//! `.agents/data/techlead/pending/<id>.json` hasta que un humano la
//! apruebe o rechace vía API.
//!
//! Regla de diseño: la aprobación solo es válida porque el humano
//! VISUALIZÓ la propuesta real (GET /pending devuelve los edits
//! completos). Aprobar ≠ aplicar a ciegas: `approve_pending` re-valida
//! paths, re-corre dry-run de cada search contra el archivo ACTUAL
//! (pudo cambiar desde que se generó) y verifica con `cargo check`
//! antes de dar por buena la aplicación.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingEdit {
    pub rationale: String,
    pub search: String,
    pub replace: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingFile {
    /// Path relativo al repo root.
    pub path: String,
    pub edits: Vec<PendingEdit>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingProposal {
    pub id: String,
    pub created_at: String,
    pub agent: String,
    pub diagnosis: String,
    pub risk: String,
    pub cycle_id: String,
    /// pending | applied | rolled_back | rejected | stale
    pub status: String,
    pub resolved_at: Option<String>,
    pub resolve_note: Option<String>,
    pub files: Vec<PendingFile>,
}

fn dir(root: &Path) -> PathBuf {
    root.join(".agents/data/techlead/pending")
}

fn path_for(root: &Path, id: &str) -> Option<PathBuf> {
    // Sanitizar id: solo [a-zA-Z0-9_-] — evita path traversal.
    if id.is_empty()
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return None;
    }
    Some(dir(root).join(format!("{id}.json")))
}

/// Set de `search` strings de una propuesta (para dedup).
fn search_set(files: &[PendingFile]) -> Vec<String> {
    let mut s: Vec<String> = files
        .iter()
        .flat_map(|f| f.edits.iter().map(|e| e.search.clone()))
        .collect();
    s.sort();
    s
}

/// Persiste una propuesta pendiente. Devuelve el id generado.
/// Dedup: si ya hay una propuesta `pending` del mismo agente con el
/// mismo set de `search` (dos ciclos seguidos producen la misma
/// propuesta — pasa seguido con modelos deterministas), devuelve el
/// id existente en vez de encolar un duplicado.
pub fn enqueue(
    root: &Path,
    agent: &str,
    diagnosis: &str,
    risk: &str,
    cycle_id: &str,
    files: Vec<PendingFile>,
) -> String {
    let new_searches = search_set(&files);
    for existing in list(root) {
        if existing.get("status").and_then(|s| s.as_str()) != Some("pending") {
            continue;
        }
        if existing.get("agent").and_then(|a| a.as_str()) != Some(agent) {
            continue;
        }
        let existing_searches: Vec<String> = existing
            .get("files")
            .and_then(|f| f.as_array())
            .map(|arr| {
                let mut v: Vec<String> = arr
                    .iter()
                    .flat_map(|f| {
                        f.get("edits")
                            .and_then(|e| e.as_array())
                            .map(|es| {
                                es.iter()
                                    .filter_map(|e| e.get("search").and_then(|s| s.as_str()))
                                    .map(|s| s.to_string())
                                    .collect::<Vec<_>>()
                            })
                            .unwrap_or_default()
                    })
                    .collect();
                v.sort();
                v
            })
            .unwrap_or_default();
        if existing_searches == new_searches {
            return existing
                .get("id")
                .and_then(|i| i.as_str())
                .unwrap_or("")
                .to_string();
        }
    }

    let id = uuid::Uuid::new_v4().to_string();
    let p = PendingProposal {
        id: id.clone(),
        created_at: chrono::Utc::now().to_rfc3339(),
        agent: agent.to_string(),
        diagnosis: diagnosis.to_string(),
        risk: risk.to_string(),
        cycle_id: cycle_id.to_string(),
        status: "pending".to_string(),
        resolved_at: None,
        resolve_note: None,
        files,
    };
    let _ = fs::create_dir_all(dir(root));
    if let Ok(line) = serde_json::to_string_pretty(&p) {
        if let Some(path) = path_for(root, &id) {
            let _ = fs::write(path, line);
        }
    }
    id
}

/// Lista todas las propuestas (más recientes primero).
pub fn list(root: &Path) -> Vec<Value> {
    let mut out: Vec<(String, Value)> = Vec::new();
    if let Ok(entries) = fs::read_dir(dir(root)) {
        for e in entries.flatten() {
            let p = e.path();
            if p.extension().map(|x| x == "json").unwrap_or(false) {
                if let Ok(content) = fs::read_to_string(&p) {
                    if let Ok(v) = serde_json::from_str::<Value>(&content) {
                        let created = v
                            .get("created_at")
                            .and_then(|c| c.as_str())
                            .unwrap_or("")
                            .to_string();
                        out.push((created, v));
                    }
                }
            }
        }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    out.into_iter().map(|(_, v)| v).collect()
}

/// Carga una propuesta por id.
pub fn load(root: &Path, id: &str) -> Option<PendingProposal> {
    let path = path_for(root, id)?;
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

/// Actualiza status/resolution de una propuesta.
pub fn resolve(root: &Path, p: &mut PendingProposal, status: &str, note: &str) {
    p.status = status.to_string();
    p.resolved_at = Some(chrono::Utc::now().to_rfc3339());
    p.resolve_note = Some(note.to_string());
    if let Some(path) = path_for(root, &p.id) {
        if let Ok(line) = serde_json::to_string_pretty(p) {
            let _ = fs::write(path, line);
        }
    }
    audit_event(root, p, status, note);
}

/// Evento de aprobación/rechazo en audit.jsonl (trazabilidad).
fn audit_event(root: &Path, p: &PendingProposal, action: &str, note: &str) {
    let dir = root.join(".agents/data/techlead");
    let _ = fs::create_dir_all(&dir);
    let rec = json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "action": format!("pending_{action}"),
        "pending_id": p.id,
        "agent": p.agent,
        "risk": p.risk,
        "note": note,
        "files": p.files.iter().map(|f| f.path.clone()).collect::<Vec<_>>(),
    });
    if let Ok(line) = serde_json::to_string(&rec) {
        use std::io::Write;
        if let Ok(mut f) = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(dir.join("audit.jsonl"))
        {
            let _ = writeln!(f, "{line}");
        }
    }
}
