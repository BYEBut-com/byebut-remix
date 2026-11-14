//! History API — historial/versionado de generaciones del game-dev sidecar.
//!
//! Cada generación (asset, design, translate, consistency) queda registrada
//! para poder volver atrás ("la AI me pisó el código").
//!
//!   GET  /api/v1/game-dev/history?type=&limit=   → {"entries":[...], "total":N}
//!   GET  /api/v1/game-dev/history/{id}           → entrada completa
//!   POST /api/v1/game-dev/history/{id}/restore   → texto/metadata para restaurar
//!
//! Store en memoria compartido (web::Data, instanciado FUERA del factory de
//! workers en main.rs). Persistencia opcional JSONL vía env
//! BYEBUT_GAME_DEV_HISTORY_PATH (append por línea, crea dirs).
//! Cap: 500 entradas FIFO.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tracing::warn;

use super::assets::AssetStore;

pub const MAX_ENTRIES: usize = 500;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryEntry {
    pub id: String,
    #[serde(rename = "type")]
    pub entry_type: String,
    pub created_at: String,
    pub summary: String,
    pub request: serde_json::Value,
    pub response_size_bytes: u64,
    pub ok: bool,
    /// Texto completo de respuesta (design/translate/consistency — chico).
    /// Nunca se guarda asset_data (~1MB): para assets queda None.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_text: Option<String>,
    /// asset_id cuando type == "asset" (permite restore contra AssetStore).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_id: Option<String>,
}

#[derive(Default)]
pub struct HistoryStore {
    inner: Mutex<VecDeque<HistoryEntry>>,
    path: Option<PathBuf>,
}

impl HistoryStore {
    pub fn new() -> Self {
        let path = std::env::var("BYEBUT_GAME_DEV_HISTORY_PATH")
            .ok()
            .filter(|p| !p.trim().is_empty())
            .map(PathBuf::from);
        Self {
            inner: Mutex::new(VecDeque::new()),
            path,
        }
    }

    /// Registra una entrada y devuelve su id. FIFO cap MAX_ENTRIES.
    /// Si hay path configurado, appenda JSONL (una línea por entrada).
    #[allow(clippy::too_many_arguments)]
    pub fn record(
        &self,
        entry_type: &str,
        summary: &str,
        request: serde_json::Value,
        response_size_bytes: u64,
        ok: bool,
        response_text: Option<String>,
        asset_id: Option<String>,
    ) -> String {
        let entry = HistoryEntry {
            id: uuid::Uuid::new_v4().to_string(),
            entry_type: entry_type.to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
            summary: summary.to_string(),
            request,
            response_size_bytes,
            ok,
            response_text,
            asset_id,
        };

        if let Ok(mut deque) = self.inner.lock() {
            while deque.len() >= MAX_ENTRIES {
                deque.pop_front();
            }
            deque.push_back(entry.clone());
        }

        if let Some(path) = &self.path {
            append_jsonl(path, &entry);
        }

        entry.id
    }

    pub fn get(&self, id: &str) -> Option<HistoryEntry> {
        self.inner
            .lock()
            .ok()?
            .iter()
            .find(|e| e.id == id)
            .cloned()
    }

    /// Lista filtrada por `entry_type` (None = todos), más nueva primero.
    pub fn list(&self, entry_type: Option<&str>, limit: usize) -> (Vec<HistoryEntry>, usize) {
        let deque = match self.inner.lock() {
            Ok(d) => d,
            Err(_) => return (Vec::new(), 0),
        };
        let filtered: Vec<HistoryEntry> = deque
            .iter()
            .filter(|e| entry_type.map_or(true, |t| e.entry_type == t))
            .rev()
            .cloned()
            .collect();
        let total = filtered.len();
        (filtered.into_iter().take(limit).collect(), total)
    }
}

fn append_jsonl(path: &PathBuf, entry: &HistoryEntry) {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                warn!("[History] No se pudo crear dir {:?}: {}", parent, e);
                return;
            }
        }
    }
    let line = match serde_json::to_string(entry) {
        Ok(l) => l,
        Err(e) => {
            warn!("[History] Serialize error: {}", e);
            return;
        }
    };
    use std::io::Write;
    match std::fs::OpenOptions::new().create(true).append(true).open(path) {
        Ok(mut f) => {
            if let Err(e) = writeln!(f, "{}", line) {
                warn!("[History] Write error {:?}: {}", path, e);
            }
        }
        Err(e) => warn!("[History] Open error {:?}: {}", path, e),
    }
}

#[derive(Debug, Deserialize)]
pub struct HistoryQuery {
    #[serde(rename = "type")]
    pub entry_type: Option<String>,
    pub limit: Option<usize>,
}

pub async fn list_history(
    query: web::Query<HistoryQuery>,
    store: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    let limit = query.limit.unwrap_or(100).min(MAX_ENTRIES);
    let (entries, total) = store.list(query.entry_type.as_deref(), limit);
    HttpResponse::Ok().json(serde_json::json!({
        "entries": entries,
        "total": total,
    }))
}

pub async fn get_history_entry(
    entry_id: web::Path<String>,
    store: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    let entry_id = entry_id.into_inner();
    match store.get(&entry_id) {
        Some(entry) => HttpResponse::Ok().json(entry),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "HISTORY_ENTRY_NOT_FOUND",
            "id": entry_id,
        })),
    }
}

pub async fn restore_history_entry(
    entry_id: web::Path<String>,
    store: web::Data<Arc<HistoryStore>>,
    asset_store: web::Data<Arc<AssetStore>>,
) -> impl Responder {
    let entry_id = entry_id.into_inner();
    let entry = match store.get(&entry_id) {
        Some(e) => e,
        None => {
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "HISTORY_ENTRY_NOT_FOUND",
                "id": entry_id,
            }))
        }
    };

    if entry.entry_type == "asset" {
        // Los assets no guardan asset_data: solo metadata si sigue en AssetStore.
        match entry.asset_id.as_deref().and_then(|id| asset_store.get(id)) {
            Some(stored) => HttpResponse::Ok().json(serde_json::json!({
                "restored": true,
                "type": "asset",
                "asset_id": entry.asset_id,
                "metadata": stored.metadata,
            })),
            None => HttpResponse::Ok().json(serde_json::json!({
                "restored": false,
                "type": "asset",
                "reason": "expired",
            })),
        }
    } else {
        HttpResponse::Ok().json(serde_json::json!({
            "restored": true,
            "type": entry.entry_type,
            "response_text": entry.response_text,
        }))
    }
}

pub fn configure_history_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/history", web::get().to(list_history))
        .route("/history/{entry_id}", web::get().to(get_history_entry))
        .route(
            "/history/{entry_id}/restore",
            web::post().to(restore_history_entry),
        );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(type_: &str, summary: &str) -> (String, serde_json::Value, u64, bool, Option<String>, Option<String>) {
        (
            type_.to_string(),
            serde_json::json!({"summary": summary}),
            42,
            true,
            Some(format!("response for {}", summary)),
            None,
        )
    }

    #[test]
    fn record_and_get_roundtrip() {
        let store = HistoryStore::new();
        let (t, req, sz, ok, rt, aid) = entry("design", "GDD test");
        let id = store.record(&t, "GDD test", req, sz, ok, rt, aid);
        let got = store.get(&id).expect("entry should exist");
        assert_eq!(got.entry_type, "design");
        assert_eq!(got.summary, "GDD test");
        assert_eq!(got.response_size_bytes, 42);
        assert!(got.ok);
        assert!(got.response_text.is_some());
    }

    #[test]
    fn fifo_cap_evicts_oldest() {
        let store = HistoryStore::new();
        let mut first_id = String::new();
        for i in 0..(MAX_ENTRIES + 10) {
            let (t, req, sz, ok, rt, aid) = entry("translate", &format!("t{}", i));
            let id = store.record(&t, &format!("t{}", i), req, sz, ok, rt, aid);
            if i == 0 {
                first_id = id;
            }
        }
        let (entries, total) = store.list(None, MAX_ENTRIES);
        assert_eq!(total, MAX_ENTRIES);
        assert_eq!(entries.len(), MAX_ENTRIES);
        // La más vieja (t0) fue desalojada; la más nueva está primera.
        assert!(store.get(&first_id).is_none());
        assert_eq!(entries[0].summary, format!("t{}", MAX_ENTRIES + 9));
    }

    #[test]
    fn list_filters_by_type() {
        let store = HistoryStore::new();
        for (t, s) in [("asset", "a1"), ("design", "d1"), ("asset", "a2")] {
            let (ty, req, sz, ok, rt, aid) = entry(t, s);
            store.record(&ty, s, req, sz, ok, rt, aid);
        }
        let (assets, total_assets) = store.list(Some("asset"), 100);
        assert_eq!(total_assets, 2);
        assert_eq!(assets.len(), 2);
        let (_all, total_all) = store.list(None, 100);
        assert_eq!(total_all, 3);
    }
}
