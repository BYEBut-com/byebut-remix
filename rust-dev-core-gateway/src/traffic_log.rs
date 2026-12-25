// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - JSONL Traffic Persistence (La Aduana sensor)

//! Append-only JSONL sink for gateway observations.
//! Files live under `<workspace>/.agents/data/gateway/` and roll over
//! daily (`<prefix>-YYYY-MM-DD.jsonl`). Writes are buffered per-day in a
//! `Mutex<File>` — one open handle per kind, reopened on date change.
//!
//! Tamper-evidence: cada línea encadenada lleva `chain_prev` + `chain_hash`
//! (BLAKE3 vía rust-shared-modules). `chain_hash = H(prev_hash ||
//! payload_hash)` donde `payload_hash = H(linea sin campos de cadena)`.
//! Editar, borrar o reordenar líneas rompe la cadena — verificable con
//! [`verify_jsonl_file`]. Líneas legacy sin campos de cadena se reportan
//! como `unchained` y no rompen la verificación.

use chrono::Utc;
use serde_json::Value;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rust_shared_modules::common::hash_chain::{genesis_hash, hash_payload};

/// Estado de la cadena por archivo abierto: cabeza actual (hash de la
/// última entrada encadenada, o genésis si el archivo está vacío/legacy).
type ChainHead = [u8; 32];

pub struct JsonlSink {
    dir: PathBuf,
    prefix: String,
    current: Mutex<Option<(String, File, ChainHead)>>,
}

fn to_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

fn from_hex(s: &str) -> Option<ChainHead> {
    if s.len() != 64 {
        return None;
    }
    let mut out = [0u8; 32];
    for (i, chunk) in s.as_bytes().chunks_exact(2).enumerate() {
        let hi = (chunk[0] as char).to_digit(16)?;
        let lo = (chunk[1] as char).to_digit(16)?;
        out[i] = ((hi << 4) | lo) as u8;
    }
    Some(out)
}

/// Lee la última línea del archivo y devuelve su `chain_hash` si existe.
/// Se usa para retomar la cadena tras reopen (rotación diaria o restart).
fn resume_chain_head(path: &Path) -> ChainHead {
    let mut file = match File::open(path) {
        Ok(f) => f,
        Err(_) => return genesis_hash(),
    };
    let size = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => return genesis_hash(),
    };
    if size == 0 {
        return genesis_hash();
    }
    // Últimos 16KB alcanzan para una línea JSONL (son ~1-2KB).
    let tail = size.min(16 * 1024);
    let mut buf = vec![0u8; tail as usize];
    if file.seek(SeekFrom::Start(size - tail)).is_err() {
        return genesis_hash();
    }
    if file.read_exact(&mut buf).is_err() {
        return genesis_hash();
    }
    let text = String::from_utf8_lossy(&buf);
    let last_line = text.lines().last().unwrap_or("");
    match serde_json::from_str::<Value>(last_line) {
        Ok(v) => v
            .get("chain_hash")
            .and_then(|h| h.as_str())
            .and_then(from_hex)
            .unwrap_or_else(genesis_hash),
        Err(_) => genesis_hash(),
    }
}

impl JsonlSink {
    pub fn new(dir: PathBuf, prefix: &str) -> Self {
        Self {
            dir,
            prefix: prefix.to_string(),
            current: Mutex::new(None),
        }
    }

    /// Directorio donde viven los JSONL de este sink.
    pub fn dir(&self) -> &Path {
        &self.dir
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
            Some((d, _, _)) => d != &date,
            None => true,
        };
        if needs_reopen {
            if let Err(e) = fs::create_dir_all(&self.dir) {
                tracing::warn!("[ADUANA] no se pudo crear {}: {}", self.dir.display(), e);
                return;
            }
            let path = self.dir.join(format!("{}-{}.jsonl", self.prefix, date));
            match OpenOptions::new().create(true).append(true).open(&path) {
                Ok(f) => {
                    let head = resume_chain_head(&path);
                    *guard = Some((date.clone(), f, head));
                }
                Err(e) => {
                    tracing::warn!("[ADUANA] no se pudo abrir {}: {}", path.display(), e);
                    return;
                }
            }
        }

        if let Some((_, file, head)) = guard.as_mut() {
            // Payload = línea serializada SIN campos de cadena.
            let payload = match serde_json::to_vec(value) {
                Ok(p) => p,
                Err(_) => return,
            };
            let payload_hash = hash_payload(&payload);
            let mut entry_input = Vec::with_capacity(64);
            entry_input.extend_from_slice(head);
            entry_input.extend_from_slice(&payload_hash);
            let entry_hash = hash_payload(&entry_input);

            // Inyecta campos de cadena solo si el valor es un objeto JSON.
            let out = match value {
                Value::Object(_) => {
                    let mut v = value.clone();
                    if let Value::Object(map) = &mut v {
                        map.insert("chain_prev".to_string(), Value::String(to_hex(head)));
                        map.insert(
                            "chain_hash".to_string(),
                            Value::String(to_hex(&entry_hash)),
                        );
                    }
                    v
                }
                _ => value.clone(),
            };
            let mut line = match serde_json::to_string(&out) {
                Ok(s) => s,
                Err(_) => return,
            };
            line.push('\n');
            if let Err(e) = file.write_all(line.as_bytes()) {
                tracing::warn!("[ADUANA] write falló en {}: {}", self.prefix, e);
                // Descarta el handle para reintentar en el próximo append.
                *guard = None;
            } else {
                *head = entry_hash;
            }
        }
    }
}

/// Resultado de verificar un archivo JSONL encadenado.
#[derive(Debug)]
pub struct ChainVerifyReport {
    /// Líneas totales leídas.
    pub total_lines: u64,
    /// Líneas con campos de cadena verificadas OK.
    pub chained_ok: u64,
    /// Líneas legacy sin campos de cadena (pre-hash-chain).
    pub unchained: u64,
}

/// Verifica la cadena de un archivo JSONL. Devuelve `Err` con la primera
/// rotura detectada (formato: `linea N: motivo`). Líneas sin campos de
/// cadena se cuentan como `unchained` y se saltean.
pub fn verify_jsonl_file(path: &Path) -> Result<ChainVerifyReport, String> {
    let content = fs::read_to_string(path).map_err(|e| format!("read: {e}"))?;
    let mut head = genesis_hash();
    let mut report = ChainVerifyReport {
        total_lines: 0,
        chained_ok: 0,
        unchained: 0,
    };

    for (idx, line) in content.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        report.total_lines += 1;
        let v: Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(e) => return Err(format!("linea {}: JSON inválido: {e}", idx + 1)),
        };
        let (Some(prev_hex), Some(hash_hex)) = (
            v.get("chain_prev").and_then(|h| h.as_str()),
            v.get("chain_hash").and_then(|h| h.as_str()),
        ) else {
            report.unchained += 1;
            continue;
        };
        let (Some(prev), Some(entry)) = (from_hex(prev_hex), from_hex(hash_hex)) else {
            return Err(format!("linea {}: campos chain_* con hex inválido", idx + 1));
        };
        if prev != head {
            return Err(format!(
                "linea {}: chain_prev no coincide con la cabeza previa (línea borrada/reordenada)",
                idx + 1
            ));
        }
        // Reconstruye el payload: la línea sin los dos campos de cadena.
        let mut payload_v = v.clone();
        if let Value::Object(map) = &mut payload_v {
            map.remove("chain_prev");
            map.remove("chain_hash");
        }
        let payload = serde_json::to_vec(&payload_v)
            .map_err(|e| format!("linea {}: reserialize: {e}", idx + 1))?;
        let payload_hash = hash_payload(&payload);
        let mut entry_input = Vec::with_capacity(64);
        entry_input.extend_from_slice(&prev);
        entry_input.extend_from_slice(&payload_hash);
        let expected = hash_payload(&entry_input);
        if expected != entry {
            return Err(format!(
                "linea {}: chain_hash no coincide (payload alterado)",
                idx + 1
            ));
        }
        head = entry;
        report.chained_ok += 1;
    }
    Ok(report)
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

    #[test]
    fn chain_links_and_verifies() {
        let dir = std::env::temp_dir().join(format!("aduana-chain-{}", std::process::id()));
        let sink = JsonlSink::new(dir.clone(), "chained");
        sink.append(&json!({"kind": "traffic", "n": 1}));
        sink.append(&json!({"kind": "traffic", "n": 2}));

        let date = Utc::now().format("%Y-%m-%d").to_string();
        let path = dir.join(format!("chained-{}.jsonl", date));
        let report = verify_jsonl_file(&path).expect("chain should verify");
        assert_eq!(report.chained_ok, 2);
        assert_eq!(report.unchained, 0);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn chain_detects_tampering() {
        let dir = std::env::temp_dir().join(format!("aduana-tamper-{}", std::process::id()));
        let sink = JsonlSink::new(dir.clone(), "tamper");
        sink.append(&json!({"kind": "traffic", "n": 1}));
        sink.append(&json!({"kind": "traffic", "n": 2}));
        sink.append(&json!({"kind": "traffic", "n": 3}));

        let date = Utc::now().format("%Y-%m-%d").to_string();
        let path = dir.join(format!("tamper-{}.jsonl", date));

        // Alterar el payload de la línea del medio sin tocar chain_hash.
        let content = fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();
        let mut v: Value = serde_json::from_str(&lines[1]).unwrap();
        v["n"] = json!(999);
        if let Value::Object(map) = &mut v {
            map.remove("chain_prev");
            map.remove("chain_hash");
        }
        // Re-inyecta los hashes originales para que solo cambie el payload.
        let orig: Value = serde_json::from_str(&lines[1]).unwrap();
        v["chain_prev"] = orig["chain_prev"].clone();
        v["chain_hash"] = orig["chain_hash"].clone();
        lines[1] = serde_json::to_string(&v).unwrap();
        fs::write(&path, lines.join("\n") + "\n").unwrap();

        let err = verify_jsonl_file(&path).expect_err("tampered chain must fail");
        assert!(err.contains("linea 2"), "unexpected error: {err}");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn chain_resumes_after_reopen() {
        let dir = std::env::temp_dir().join(format!("aduana-resume-{}", std::process::id()));
        let sink = JsonlSink::new(dir.clone(), "resume");
        sink.append(&json!({"n": 1}));
        // Simula restart: nuevo sink sobre el mismo archivo.
        let sink2 = JsonlSink::new(dir.clone(), "resume");
        sink2.append(&json!({"n": 2}));

        let date = Utc::now().format("%Y-%m-%d").to_string();
        let path = dir.join(format!("resume-{}.jsonl", date));
        let report = verify_jsonl_file(&path).expect("resumed chain should verify");
        assert_eq!(report.chained_ok, 2);

        let _ = fs::remove_dir_all(&dir);
    }
}
