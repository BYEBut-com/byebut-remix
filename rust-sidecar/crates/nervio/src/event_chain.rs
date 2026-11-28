//! Hash-chain tamper-evident para `.nervio/events.jsonl` (Alloy G1).
//!
//! Réplica del patrón implementado en el evolution ledger
//! (`rust-autonomous-sidecar/src/subagents/evolution/mod.rs`):
//!
//! - Cada línea encadenada lleva `chain_seq`, `chain_prev` y `chain_hash`
//!   (hex BLAKE3, `crate::hashchain::HashChain`) calculados sobre el JSON
//!   del evento SIN esos campos — una sola fuente de verdad, atómica por
//!   línea.
//! - El estado en memoria es una `HashChain` por path (lazy, reconstruida
//!   desde el archivo); `verify_events()` relee el jsonl y recomputa todo.
//! - **Backward compat**: las líneas viejas sin campos chain son "legacy" —
//!   NO se encadenan y `verify_events()` cubre solo la sección chainada
//!   (que arranca con genésis propio en la primera línea nueva). `Event`
//!   ignora los campos `chain_*` al deserializar (serde descarta unknown
//!   fields), así `load_events`/replay no se rompen.
//! - **Staging+commit**: el append se hace sobre una copia de la cadena y
//!   solo se confirma en el mapa si la escritura al archivo sale — si el
//!   disco falla, la cadena en memoria no se adelanta al archivo.
//!
//! **Límite honesto** (igual que evolution): el head NO está anclado fuera
//! del archivo — un truncado de cola con reescritura del head no se detecta
//! hasta anclar/firmar el head. Lo que sí se detecta: mutación de payload,
//! reorden, borrado interno y alteración de campos chain.

use crate::hashchain::HashChain;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

const CHAIN_SEQ: &str = "chain_seq";
const CHAIN_PREV: &str = "chain_prev";
const CHAIN_HASH: &str = "chain_hash";
const CHAIN_FIELDS: [&str; 3] = [CHAIN_SEQ, CHAIN_PREV, CHAIN_HASH];

/// HashChain en memoria por archivo de events (path → cadena).
static EVENT_CHAINS: OnceLock<Mutex<HashMap<PathBuf, HashChain>>> = OnceLock::new();

fn event_chains() -> &'static Mutex<HashMap<PathBuf, HashChain>> {
    EVENT_CHAINS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

/// Payload hasheado: el JSON canónico del evento sin campos chain.
/// Misma transformación en append y en verify → bytes idénticos.
fn event_payload(entry: &Value) -> String {
    let mut body = entry.clone();
    if let Some(obj) = body.as_object_mut() {
        for k in CHAIN_FIELDS {
            obj.remove(k);
        }
    }
    serde_json::to_string(&body).unwrap_or_default()
}

fn is_chained_line(v: &Value) -> bool {
    v.as_object()
        .map(|o| CHAIN_FIELDS.iter().any(|k| o.contains_key(*k)))
        .unwrap_or(false)
}

/// Relee el archivo y devuelve las líneas chainadas con sus campos.
/// Líneas legacy (sin campos chain) se saltean; JSON inválido → Err.
fn scan_chained_events(path: &Path) -> Result<Vec<(usize, Value)>, String> {
    let body = match std::fs::read_to_string(path) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let mut out = Vec::new();
    for (idx, line) in body.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = serde_json::from_str(line).map_err(|e| {
            format!("{}:{}: JSON inválido: {e}", path.display(), idx + 1)
        })?;
        if is_chained_line(&v) {
            out.push((idx + 1, v));
        }
    }
    Ok(out)
}

/// Reconstruye la HashChain desde el archivo (solo sección chainada).
/// Tolerante: líneas corruptas/no-JSON se saltean — el head se deriva
/// solo de los payloads, los campos almacenados se validan en verify.
fn load_event_chain(path: &Path) -> HashChain {
    let mut chain = HashChain::new();
    let Ok(body) = std::fs::read_to_string(path) else {
        return chain;
    };
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if is_chained_line(&v) {
            chain.append(event_payload(&v).into_bytes());
        }
    }
    chain
}

/// Relee el archivo, recomputa la cadena y exige que los campos chain de
/// cada línea coincidan con el entry recalculado. Devuelve (cadena, nº de
/// líneas chainadas verificadas).
fn verified_event_chain(path: &Path) -> Result<(HashChain, usize), String> {
    let chained = scan_chained_events(path)?;
    let mut chain = HashChain::new();
    for (line_no, v) in &chained {
        let obj = v.as_object().unwrap();
        let stored_seq = obj
            .get(CHAIN_SEQ)
            .and_then(|x| x.as_u64())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_SEQ} inválido", path.display()))?;
        let stored_prev = obj
            .get(CHAIN_PREV)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_PREV} inválido", path.display()))?;
        let stored_hash = obj
            .get(CHAIN_HASH)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_HASH} inválido", path.display()))?;
        let e = chain.append(event_payload(v).into_bytes());
        if e.seq != stored_seq
            || hex_lower(&e.prev_hash) != stored_prev
            || hex_lower(&e.hash) != stored_hash
        {
            return Err(format!(
                "{}:{line_no}: hash-chain roto — payload mutado, línea reordenada/borrada o campos chain alterados",
                path.display()
            ));
        }
    }
    Ok((chain, chained.len()))
}

/// Verifica el hash-chain de un `events.jsonl`: relee el archivo y
/// recomputa BLAKE3 sobre cada línea chainada. Detecta mutación de
/// payload, reorden, borrado interno y alteración de `chain_*`. Cubre
/// SOLO la sección chainada — las líneas legacy previas quedan fuera
/// (genésis propio). El head no está anclado externamente: truncado de
/// cola no detectable hasta firmar/anclar el head.
pub fn verify_events(path: &Path) -> Result<(), String> {
    verified_event_chain(path).map(|_| ())
}

/// Info del chain para status/metrics: verify + nº de entradas + head hex.
#[allow(dead_code)]
pub fn event_chain_status(path: &Path) -> serde_json::Value {
    match verified_event_chain(path) {
        Ok((chain, n)) => json!({
            "verify": "ok",
            "entries": n,
            "head": hex_lower(&chain.head()),
        }),
        Err(e) => json!({"verify": "error", "error": e}),
    }
}

fn write_event_line(path: &Path, entry: &Value) -> std::io::Result<()> {
    use std::io::Write;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path)?;
    let line = serde_json::to_string(entry).unwrap_or_default();
    writeln!(f, "{line}")
}

/// Append de una línea a `events.jsonl` con campos chain embebidos.
/// Solo los objetos JSON pueden llevar campos chain; el resto se escribe
/// como línea legacy (sin encadenar, verify la saltea). Devuelve Err si
/// la escritura falla (a diferencia del trace de evolution, acá el caller
/// — `System::append_event` — propaga el error porque el evento debe
/// persistirse sí o sí).
pub fn append_event_entry(path: &Path, entry: &Value) -> Result<(), String> {
    // Solo los objetos JSON pueden llevar campos chain; el resto se
    // escribe como línea legacy (sin encadenar, verify la saltea).
    if !entry.is_object() {
        return write_event_line(path, entry).map_err(|e| e.to_string());
    }
    let payload = event_payload(entry);
    let mut guard = event_chains()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let chain = guard
        .entry(path.to_path_buf())
        .or_insert_with(|| load_event_chain(path));
    // Staging: append sobre una copia y solo se confirma en el mapa si la
    // escritura al archivo sale — si el disco falla, la cadena en memoria
    // no se adelanta al archivo.
    let mut staged = chain.clone();
    let ce = staged.append(payload.into_bytes());
    let mut line = entry.clone();
    if let Some(obj) = line.as_object_mut() {
        obj.insert(CHAIN_SEQ.to_string(), json!(ce.seq));
        obj.insert(CHAIN_PREV.to_string(), json!(hex_lower(&ce.prev_hash)));
        obj.insert(CHAIN_HASH.to_string(), json!(hex_lower(&ce.hash)));
    }
    match write_event_line(path, &line) {
        Ok(()) => {
            *chain = staged;
            Ok(())
        }
        Err(e) => Err(format!("write {}: {e}", path.display())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::event::{Event, EventKind};
    use std::fs;

    /// Tempdir único por test (sin dep tempfile — uuid ya es dep del crate).
    fn tempdir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "nervio-event-chain-{}-{}",
            tag,
            uuid::Uuid::new_v4()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn event_value(from: &str, kind: EventKind) -> Value {
        serde_json::to_value(Event::new(from, kind)).unwrap()
    }

    fn append_n(path: &Path, n: usize) {
        for i in 0..n {
            let ev = event_value("test", EventKind::Pulse);
            let mut obj = ev.as_object().unwrap().clone();
            obj.insert("note".into(), json!(format!("evt-{i}")));
            append_event_entry(path, &Value::Object(obj)).unwrap();
        }
    }

    #[test]
    fn appends_embed_chain_fields_and_verify_ok() {
        let dir = tempdir("ok");
        let path = dir.join("events.jsonl");
        append_n(&path, 3);

        let body = fs::read_to_string(&path).unwrap();
        let lines: Vec<&str> = body.lines().filter(|l| !l.trim().is_empty()).collect();
        assert_eq!(lines.len(), 3);
        for l in &lines {
            let v: Value = serde_json::from_str(l).unwrap();
            let o = v.as_object().unwrap();
            assert!(o.contains_key(CHAIN_SEQ));
            assert!(o.contains_key(CHAIN_PREV));
            assert!(o.contains_key(CHAIN_HASH));
            // El evento sigue siendo un Event válido (chain_* se ignoran).
            let ev: Event = serde_json::from_str(l).unwrap();
            assert_eq!(ev.from, "test");
        }
        // seq consecutivo y prev encadenado.
        let v0: Value = serde_json::from_str(lines[0]).unwrap();
        assert_eq!(v0[CHAIN_SEQ], json!(0));
        let v1: Value = serde_json::from_str(lines[1]).unwrap();
        assert_eq!(v1[CHAIN_PREV], v0[CHAIN_HASH]);

        assert!(verify_events(&path).is_ok());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_lines_get_own_genesis_and_verify() {
        let dir = tempdir("legacy");
        let path = dir.join("events.jsonl");
        // Líneas legacy preexistentes (sin campos chain).
        let legacy = serde_json::to_string(&event_value("old", EventKind::Boot)).unwrap();
        fs::write(&path, format!("{legacy}\n{legacy}\n")).unwrap();
        append_n(&path, 2);
        assert!(verify_events(&path).is_ok());
        // La primera línea chainada tiene seq 0 (genésesis propio).
        let body = fs::read_to_string(&path).unwrap();
        let chained: Vec<Value> = body
            .lines()
            .filter_map(|l| serde_json::from_str::<Value>(l).ok())
            .filter(is_chained_line)
            .collect();
        assert_eq!(chained.len(), 2);
        assert_eq!(chained[0][CHAIN_SEQ], json!(0));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn tampered_payload_breaks_verify() {
        let dir = tempdir("tamper");
        let path = dir.join("events.jsonl");
        append_n(&path, 3);
        // Mutar el payload de la línea 2 manteniendo sus campos chain.
        let body = fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = body.lines().map(|l| l.to_string()).collect();
        let mut v: Value = serde_json::from_str(&lines[1]).unwrap();
        v["note"] = json!("TAMPERED");
        lines[1] = serde_json::to_string(&v).unwrap();
        fs::write(&path, lines.join("\n") + "\n").unwrap();
        assert!(verify_events(&path).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reordered_lines_break_verify() {
        let dir = tempdir("reorder");
        let path = dir.join("events.jsonl");
        append_n(&path, 3);
        let body = fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = body.lines().map(|l| l.to_string()).collect();
        lines.swap(0, 1);
        fs::write(&path, lines.join("\n") + "\n").unwrap();
        assert!(verify_events(&path).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn altered_chain_field_breaks_verify() {
        let dir = tempdir("chainfield");
        let path = dir.join("events.jsonl");
        append_n(&path, 2);
        let body = fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = body.lines().map(|l| l.to_string()).collect();
        let mut v: Value = serde_json::from_str(&lines[0]).unwrap();
        v[CHAIN_HASH] = json!("deadbeef");
        lines[0] = serde_json::to_string(&v).unwrap();
        fs::write(&path, lines.join("\n") + "\n").unwrap();
        assert!(verify_events(&path).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn invalid_json_line_fails_verify() {
        let dir = tempdir("badjson");
        let path = dir.join("events.jsonl");
        append_n(&path, 1);
        let mut body = fs::read_to_string(&path).unwrap();
        body.push_str("{not-json\n");
        fs::write(&path, body).unwrap();
        assert!(verify_events(&path).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn empty_and_missing_file_verify() {
        let dir = tempdir("empty");
        let missing = dir.join("nope.jsonl");
        assert!(verify_events(&missing).is_ok());
        let empty = dir.join("events.jsonl");
        fs::write(&empty, "").unwrap();
        assert!(verify_events(&empty).is_ok());
        let _ = fs::remove_dir_all(&dir);
    }
}
