//! LLM response cache — memoriza respuestas Ollama por hash del request.
//!
//! Ataca la latencia real del stack local (minutos en CPU): un request
//! idéntico repetido responde en ~0ms. Solo se cachean respuestas con
//! `source: "ollama:*"` — nunca fallbacks (un Ollama caído no debe envenenar
//! el cache con templates).
//!
//! Env:
//! - BYEBUT_GAME_DEV_CACHE_TTL_SECS  (default 86400 = 24h)
//! - BYEBUT_GAME_DEV_CACHE_MAX      (default 500 entradas)
//! - BYEBUT_GAME_DEV_CACHE=off      desactiva

use serde::Serialize;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Clone)]
struct CacheEntry {
    response_json: String,
    stored_at: Instant,
}

#[derive(Default)]
pub struct LlmCache {
    map: Mutex<HashMap<u64, CacheEntry>>,
}

fn cache_enabled() -> bool {
    std::env::var("BYEBUT_GAME_DEV_CACHE").as_deref() != Ok("off")
}

fn ttl() -> Duration {
    let secs = std::env::var("BYEBUT_GAME_DEV_CACHE_TTL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(86_400);
    Duration::from_secs(secs)
}

fn max_entries() -> usize {
    std::env::var("BYEBUT_GAME_DEV_CACHE_MAX")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(500)
}

/// Hash determinista del request canónico (endpoint + payload serializado).
pub fn key_for(endpoint: &str, payload: &impl Serialize) -> u64 {
    let body = serde_json::to_string(payload).unwrap_or_default();
    let mut h = std::collections::hash_map::DefaultHasher::new();
    endpoint.hash(&mut h);
    body.hash(&mut h);
    h.finish()
}

impl LlmCache {
    pub fn new() -> Self {
        Self::default()
    }

    /// Devuelve el JSON cacheado si existe y no expiró.
    pub fn get(&self, key: u64) -> Option<String> {
        if !cache_enabled() {
            return None;
        }
        let map = self.map.lock().ok()?;
        let entry = map.get(&key)?;
        if entry.stored_at.elapsed() > ttl() {
            return None;
        }
        Some(entry.response_json.clone())
    }

    /// Guarda la respuesta. `source` debe ser "ollama:*" para cachear.
    pub fn put(&self, key: u64, response_json: String, source: &str) {
        if !cache_enabled() || !source.starts_with("ollama:") {
            return;
        }
        if let Ok(mut map) = self.map.lock() {
            if map.len() >= max_entries() {
                // Evicción simple: dropea la entrada más vieja.
                if let Some(oldest) = map
                    .iter()
                    .min_by_key(|(_, e)| e.stored_at)
                    .map(|(k, _)| *k)
                {
                    map.remove(&oldest);
                }
            }
            map.insert(
                key,
                CacheEntry {
                    response_json,
                    stored_at: Instant::now(),
                },
            );
        }
    }
}

/// Extrae el campo `source` de una respuesta serializada (para decidir cache).
pub fn extract_source(response_json: &str) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(response_json)
        .ok()?
        .get("source")?
        .as_str()
        .map(|s| s.to_string())
}
