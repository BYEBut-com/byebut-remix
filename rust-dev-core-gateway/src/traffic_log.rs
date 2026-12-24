// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - JSONL Traffic Persistence (La Aduana sensor)

//! Append-only JSONL sink for gateway observations.
//! Files live under `<workspace>/.agents/data/gateway/` and roll over
//! daily (`<prefix>-YYYY-MM-DD.jsonl`). Writes are buffered per-day in a
//! `Mutex<File>` — one open handle per kind, reopened on date change.

use chrono::Utc;
use serde_json::Value;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct JsonlSink {
    dir: PathBuf,
    prefix: String,
    current: Mutex<Option<(String, File)>>,
}

impl JsonlSink {
    pub fn new(dir: PathBuf, prefix: &str) -> Self {
        Self {
            dir,
            prefix: prefix.to_string(),
            current: Mutex::new(None),
        }
    }

    /// Append one JSON value as a line. Never panics — IO errors are
    /// logged and dropped (observability must not break the proxy).
    pub fn append(&self, value: &Value) {
        let date = Utc::now().format("%Y-%m-%d").to_string();
        let mut guard = match self.current.lock() {
            Ok(g) => g,
            Err(_) => return,
        };

        let needs_reopen = match guard.as_ref() {
            Some((d, _)) => d != &date,
            None => true,
        };
        if needs_reopen {
            if let Err(e) = fs::create_dir_all(&self.dir) {
                tracing::warn!("[ADUANA] no se pudo crear {}: {}", self.dir.display(), e);
                return;
            }
            let path = self.dir.join(format!("{}-{}.jsonl", self.prefix, date));
            match OpenOptions::new().create(true).append(true).open(&path) {
                Ok(f) => *guard = Some((date.clone(), f)),
                Err(e) => {
                    tracing::warn!("[ADUANA] no se pudo abrir {}: {}", path.display(), e);
                    return;
                }
            }
        }

        if let Some((_, file)) = guard.as_mut() {
            let mut line = match serde_json::to_string(value) {
                Ok(s) => s,
                Err(_) => return,
            };
            line.push('\n');
            if let Err(e) = file.write_all(line.as_bytes()) {
                tracing::warn!("[ADUANA] write falló en {}: {}", self.prefix, e);
                // Descarta el handle para reintentar en el próximo append.
                *guard = None;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;

    #[test]
    fn appends_jsonl_lines() {
        let dir = std::env::temp_dir().join(format!("aduana-test-{}", std::process::id()));
        let sink = JsonlSink::new(dir.clone(), "traffic");
        sink.append(&json!({"a": 1}));
        sink.append(&json!({"a": 2}));

        let date = Utc::now().format("%Y-%m-%d").to_string();
        let path = dir.join(format!("traffic-{}.jsonl", date));
        let content = fs::read_to_string(&path).expect("jsonl file should exist");
        let lines: Vec<&str> = content.lines().collect();
        assert_eq!(lines.len(), 2);
        assert!(lines[0].contains("\"a\":1"));

        let _ = fs::remove_dir_all(&dir);
    }
}
