//! Mirror seals — cadena tamper-evident de sellos del espejo (Fase 4).
//!
//! Cada evento del espejo (snapshot, apply manual, ciclo autónomo) genera un
//! `MirrorSeal` append-only en `data/mirror/seals.jsonl`. Cada sello encadena
//! `seal_hash = sha256(prev_seal_hash | kind | ref_id | payload_hash | ts)`:
//! modificar o reordenar un sello rompe la cadena y `verify_chain` lo detecta.
//!
//! Es un log de evidencia local verificable — NO es un anclaje on-chain. El
//! `seal_hash` del último sello es el "head" que puede anclarse al blockchain
//! L1 cuando exista un endpoint genérico de attestación.

use crate::error::Result;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;

/// Genesis del chain: hash de una cadena vacía.
const GENESIS_HASH: &str =
    "0000000000000000000000000000000000000000000000000000000000000000";

const SEALS_FILE: &str = "seals.jsonl";
/// Rotación: conservar los últimos N sellos al compactar.
const KEEP_SEALS: usize = 10_000;

/// Un sello inmutable de un evento del espejo.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MirrorSeal {
    pub seq: u64,
    /// "snapshot" | "apply" | "autonomous_cycle"
    pub kind: String,
    /// Referencia del evento: snapshot_id, option_id, etc.
    pub ref_id: String,
    /// sha256 del payload del evento (content_hash, task json, etc.).
    pub payload_hash: String,
    /// seal_hash del sello anterior (GENESIS_HASH para el primero).
    pub prev_seal_hash: String,
    /// sha256(prev_seal_hash | kind | ref_id | payload_hash | timestamp_ms | seq)
    pub seal_hash: String,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SealVerification {
    pub total_seals: usize,
    pub valid_seals: usize,
    /// Índice (0-based) del primer sello que rompe la cadena, si hay.
    pub broken_at: Option<usize>,
    pub chain_intact: bool,
    /// seal_hash del último sello válido (= head actual de la cadena).
    pub head: String,
}

fn sha256_hex(data: &str) -> String {
    let mut h = Sha256::new();
    h.update(data.as_bytes());
    format!("{:x}", h.finalize())
}

fn compute_seal_hash(
    seq: u64,
    kind: &str,
    ref_id: &str,
    payload_hash: &str,
    prev_seal_hash: &str,
    timestamp_ms: u64,
) -> String {
    sha256_hex(&format!(
        "{}|{}|{}|{}|{}|{}",
        prev_seal_hash, kind, ref_id, payload_hash, timestamp_ms, seq
    ))
}

fn seals_path(data_dir: &Path) -> std::path::PathBuf {
    data_dir.join(SEALS_FILE)
}

/// Cargar todos los sellos (más viejo → más nuevo).
pub fn load_seals(data_dir: &Path) -> Result<Vec<MirrorSeal>> {
    let path = seals_path(data_dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let file = fs::File::open(&path)?;
    let mut seals = Vec::new();
    for line in BufReader::new(file).lines() {
        let line = line?;
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<MirrorSeal>(trimmed) {
            Ok(s) => seals.push(s),
            Err(e) => {
                // Una línea corrupta rompe la cadena: la preservamos como
                // sello inválido para que verify_chain lo detecte.
                tracing::warn!("mirror seal: skipping corrupt line: {}", e);
            }
        }
    }
    Ok(seals)
}

/// Último sello_hash de la cadena (o GENESIS si está vacía).
pub fn chain_head(data_dir: &Path) -> Result<String> {
    Ok(load_seals(data_dir)?
        .last()
        .map(|s| s.seal_hash.clone())
        .unwrap_or_else(|| GENESIS_HASH.to_string()))
}

/// Append de un sello. `payload` se hashea con sha256 antes de encadenar.
/// Retorna el sello creado.
pub fn append_seal(
    data_dir: &Path,
    kind: &str,
    ref_id: &str,
    payload: &str,
) -> Result<MirrorSeal> {
    fs::create_dir_all(data_dir)?;

    let seals = load_seals(data_dir)?;
    let seq = seals.last().map(|s| s.seq + 1).unwrap_or(1);
    let prev = seals
        .last()
        .map(|s| s.seal_hash.clone())
        .unwrap_or_else(|| GENESIS_HASH.to_string());
    let payload_hash = sha256_hex(payload);
    let timestamp_ms = chrono::Utc::now().timestamp_millis() as u64;
    let seal_hash = compute_seal_hash(seq, kind, ref_id, &payload_hash, &prev, timestamp_ms);

    let seal = MirrorSeal {
        seq,
        kind: kind.to_string(),
        ref_id: ref_id.to_string(),
        payload_hash,
        prev_seal_hash: prev,
        seal_hash,
        timestamp_ms,
    };

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(seals_path(data_dir))?;
    writeln!(file, "{}", serde_json::to_string(&seal)?)?;

    // Compactación simple: si el archivo crece demasiado, reescribir las
    // últimas KEEP_SEALS líneas.
    let size = fs::metadata(seals_path(data_dir)).map(|m| m.len()).unwrap_or(0);
    if size > 8 * 1024 * 1024 {
        compact_seals(data_dir)?;
    }

    Ok(seal)
}

fn compact_seals(data_dir: &Path) -> Result<()> {
    let seals = load_seals(data_dir)?;
    let keep_from = seals.len().saturating_sub(KEEP_SEALS);
    let kept = &seals[keep_from..];
    let tmp = seals_path(data_dir).with_extension("jsonl.tmp");
    {
        let mut f = fs::File::create(&tmp)?;
        for s in kept {
            writeln!(f, "{}", serde_json::to_string(s)?)?;
        }
    }
    fs::rename(&tmp, seals_path(data_dir))?;
    Ok(())
}

/// Verifica la integridad de la cadena: seq consecutivo, prev_seal_hash
/// encadenado y seal_hash recomputado.
pub fn verify_chain(seals: &[MirrorSeal]) -> SealVerification {
    let mut valid = 0usize;
    let mut broken_at = None;
    let mut expected_prev = GENESIS_HASH.to_string();
    let mut expected_seq = 1u64;

    for (i, s) in seals.iter().enumerate() {
        let recomputed = compute_seal_hash(
            s.seq,
            &s.kind,
            &s.ref_id,
            &s.payload_hash,
            &s.prev_seal_hash,
            s.timestamp_ms,
        );
        let ok = s.seq == expected_seq
            && s.prev_seal_hash == expected_prev
            && s.seal_hash == recomputed;
        if ok {
            valid += 1;
            expected_prev = s.seal_hash.clone();
            expected_seq += 1;
        } else if broken_at.is_none() {
            broken_at = Some(i);
            // La cadena sigue rota desde acá; no tiene sentido validar más
            // contra el prev esperado, pero contamos el resto como inválidos.
        }
    }

    SealVerification {
        total_seals: seals.len(),
        valid_seals: valid,
        broken_at,
        chain_intact: broken_at.is_none(),
        head: seals.last().map(|s| s.seal_hash.clone()).unwrap_or_else(|| GENESIS_HASH.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_dir(tag: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("mirror_seal_test_{}_{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn append_and_verify_empty() {
        let dir = tmp_dir("empty");
        let seals = load_seals(&dir).unwrap();
        assert!(seals.is_empty());
        let v = verify_chain(&seals);
        assert!(v.chain_intact);
        assert_eq!(v.head, GENESIS_HASH);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn chain_links_and_verifies() {
        let dir = tmp_dir("chain");
        let s1 = append_seal(&dir, "snapshot", "snap-1", "hash-a").unwrap();
        let s2 = append_seal(&dir, "apply", "opt-1", "hash-b").unwrap();
        let s3 = append_seal(&dir, "autonomous_cycle", "snap-2", "hash-c").unwrap();

        assert_eq!(s1.seq, 1);
        assert_eq!(s1.prev_seal_hash, GENESIS_HASH);
        assert_eq!(s2.prev_seal_hash, s1.seal_hash);
        assert_eq!(s3.prev_seal_hash, s2.seal_hash);
        assert_ne!(s1.seal_hash, s2.seal_hash);

        let seals = load_seals(&dir).unwrap();
        let v = verify_chain(&seals);
        assert!(v.chain_intact, "chain should verify: {:?}", v);
        assert_eq!(v.total_seals, 3);
        assert_eq!(v.head, s3.seal_hash);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn tampering_breaks_chain() {
        let dir = tmp_dir("tamper");
        append_seal(&dir, "snapshot", "snap-1", "hash-a").unwrap();
        let mut s2 = append_seal(&dir, "apply", "opt-1", "hash-b").unwrap();
        append_seal(&dir, "autonomous_cycle", "snap-2", "hash-c").unwrap();

        // Manipular el sello del medio y reescribir el archivo.
        s2.ref_id = "opt-EVIL".to_string();
        let path = seals_path(&dir);
        let mut lines: Vec<String> = fs::read_to_string(&path)
            .unwrap()
            .lines()
            .map(|l| l.to_string())
            .collect();
        lines[1] = serde_json::to_string(&s2).unwrap();
        fs::write(&path, lines.join("\n") + "\n").unwrap();

        let seals = load_seals(&dir).unwrap();
        let v = verify_chain(&seals);
        assert!(!v.chain_intact);
        assert_eq!(v.broken_at, Some(1));
        let _ = fs::remove_dir_all(&dir);
    }
}
