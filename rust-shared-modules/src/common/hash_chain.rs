//! Hash-chained append-only log (Alloy G1 — "Confianza verificable").
//!
//! Primitiva tamper-evident: cada entrada encadena al hash de la anterior,
//! de modo que alterar un payload, reordenar o borrar entradas rompe
//! [`HashChain::verify`].
//!
//! # Semántica
//!
//! - `payload_hash_i = BLAKE3("byebut-hashchain-v1" || 0x01 || payload_i)`
//! - `hash_i = BLAKE3("byebut-hashchain-v1" || 0x02 || seq_i_le || prev_hash_i || payload_hash_i)`
//! - Genésis: `prev_hash` de la primera entrada = `BLAKE3("byebut-hashchain-v1-genesis")`.
//!
//! Se usa **BLAKE3** (no FNV ni hash débil) para el chain: es un hash
//! criptográfico moderno, rápido y con domain separation explícita.
//!
//! # Truncación
//!
//! [`HashChain::verify`] solo valida la consistencia interna de lo presente.
//! Para detectar truncado de la cola, el consumidor debe guardar el
//! [`HashChain::head`] fuera de la cadena (p.ej. anclarlo en otro store o
//! firmarlo) y luego verificar con [`HashChain::verify_to_head`].
//!
//! # Persistencia
//!
//! [`HashChainEntry::to_jsonl_line`] / [`HashChainEntry::from_jsonl_line`]
//! permiten embeber entradas en un JSONL (evolution ledger, agent action
//! logs, nervio events) — cada línea es autocontenida y verificable.

use serde::{Deserialize, Serialize};
use std::fmt;

/// Tamaño del hash en bytes (BLAKE3-256 truncado a 32 bytes = salida completa).
pub const HASH_LEN: usize = 32;

/// Dominio del hash chain — cambia la constante ⇒ rompe compatibilidad.
pub const DOMAIN: &str = "byebut-hashchain-v1";

const GENESIS_DOMAIN: &str = "byebut-hashchain-v1-genesis";
const PAYLOAD_TAG: u8 = 0x01;
const ENTRY_TAG: u8 = 0x02;

/// Hash del genésis: `prev_hash` de la primera entrada de toda cadena.
pub fn genesis_hash() -> [u8; HASH_LEN] {
    *blake3::hash(GENESIS_DOMAIN.as_bytes()).as_bytes()
}

/// Hash de un payload arbitrario (bytes) con domain separation.
pub fn hash_payload(payload: &[u8]) -> [u8; HASH_LEN] {
    let mut hasher = blake3::Hasher::new();
    hasher.update(DOMAIN.as_bytes());
    hasher.update(&[PAYLOAD_TAG]);
    hasher.update(payload);
    *hasher.finalize().as_bytes()
}

/// Hash de una entrada: `H(DOMAIN || ENTRY_TAG || seq_le || prev_hash || payload_hash)`.
fn hash_entry(
    seq: u64,
    prev_hash: &[u8; HASH_LEN],
    payload_hash: &[u8; HASH_LEN],
) -> [u8; HASH_LEN] {
    let mut hasher = blake3::Hasher::new();
    hasher.update(DOMAIN.as_bytes());
    hasher.update(&[ENTRY_TAG]);
    hasher.update(&seq.to_le_bytes());
    hasher.update(prev_hash);
    hasher.update(payload_hash);
    *hasher.finalize().as_bytes()
}

/// Una entrada del log. `payload` se conserva para poder verificar y
/// reconstruir el contenido; `payload_hash` permite verificar integridad
/// aunque el payload se almacene aparte.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HashChainEntry {
    pub seq: u64,
    pub prev_hash: [u8; HASH_LEN],
    pub payload_hash: [u8; HASH_LEN],
    pub payload: Vec<u8>,
    pub hash: [u8; HASH_LEN],
}

/// Append-only log con encadenamiento criptográfico.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HashChain {
    entries: Vec<HashChainEntry>,
}

/// Motivo de rotura de la cadena detectado por [`HashChain::verify`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ChainBreak {
    /// `seq` no es el esperado (salto o duplicado).
    SequenceBreak {
        index: usize,
        expected: u64,
        found: u64,
    },
    /// `prev_hash` no coincide con el hash de la entrada anterior.
    PrevHashMismatch { index: usize },
    /// `payload_hash` no corresponde al payload almacenado.
    PayloadHashMismatch { index: usize },
    /// `hash` de la entrada no es el recomputado.
    HashMismatch { index: usize },
    /// La cabeza de la cadena no coincide con el head esperado (truncado).
    HeadMismatch,
}

impl fmt::Display for ChainBreak {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ChainBreak::SequenceBreak {
                index,
                expected,
                found,
            } => {
                write!(
                    f,
                    "sequence break at index {index}: expected seq {expected}, found {found}"
                )
            }
            ChainBreak::PrevHashMismatch { index } => {
                write!(f, "prev_hash mismatch at index {index}: entry was reordered, deleted or rewritten")
            }
            ChainBreak::PayloadHashMismatch { index } => {
                write!(
                    f,
                    "payload_hash mismatch at index {index}: payload was altered"
                )
            }
            ChainBreak::HashMismatch { index } => {
                write!(
                    f,
                    "entry hash mismatch at index {index}: entry fields were altered"
                )
            }
            ChainBreak::HeadMismatch => {
                write!(
                    f,
                    "chain head does not match the expected head (possible truncation)"
                )
            }
        }
    }
}

impl std::error::Error for ChainBreak {}

impl HashChain {
    /// Cadena vacía (genesis implícito).
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
        }
    }

    /// Agrega un payload y devuelve la entrada creada.
    pub fn append(&mut self, payload: impl Into<Vec<u8>>) -> HashChainEntry {
        let payload = payload.into();
        let seq = self.entries.len() as u64;
        let prev_hash = self.head();
        let payload_hash = hash_payload(&payload);
        let hash = hash_entry(seq, &prev_hash, &payload_hash);
        let entry = HashChainEntry {
            seq,
            prev_hash,
            payload_hash,
            payload,
            hash,
        };
        self.entries.push(entry.clone());
        entry
    }

    /// Todas las entradas (inmutable).
    pub fn entries(&self) -> &[HashChainEntry] {
        &self.entries
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Hash de la cabeza de la cadena: último `hash`, o el genésis si está vacía.
    /// Anclar este valor fuera de la cadena permite detectar truncado.
    pub fn head(&self) -> [u8; HASH_LEN] {
        self.entries
            .last()
            .map(|e| e.hash)
            .unwrap_or_else(genesis_hash)
    }

    /// Verifica la consistencia interna de toda la cadena presente.
    /// Una cadena vacía es trivialmente válida (head = genesis).
    pub fn verify(&self) -> Result<(), ChainBreak> {
        let mut expected_prev = genesis_hash();
        for (i, e) in self.entries.iter().enumerate() {
            let expected_seq = i as u64;
            if e.seq != expected_seq {
                return Err(ChainBreak::SequenceBreak {
                    index: i,
                    expected: expected_seq,
                    found: e.seq,
                });
            }
            if e.prev_hash != expected_prev {
                return Err(ChainBreak::PrevHashMismatch { index: i });
            }
            if hash_payload(&e.payload) != e.payload_hash {
                return Err(ChainBreak::PayloadHashMismatch { index: i });
            }
            if hash_entry(e.seq, &e.prev_hash, &e.payload_hash) != e.hash {
                return Err(ChainBreak::HashMismatch { index: i });
            }
            expected_prev = e.hash;
        }
        Ok(())
    }

    /// Verifica la cadena y además que su cabeza coincide con `expected_head`
    /// (detecta truncado de cola si el head fue anclado externamente).
    pub fn verify_to_head(&self, expected_head: &[u8; HASH_LEN]) -> Result<(), ChainBreak> {
        self.verify()?;
        if self.head() != *expected_head {
            return Err(ChainBreak::HeadMismatch);
        }
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// Persistencia JSONL (una línea autocontenida por entrada)
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize)]
struct EntryJson {
    seq: u64,
    prev_hash: String,
    payload_hash: String,
    payload: String,
    hash: String,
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

fn from_hex(s: &str) -> Option<Vec<u8>> {
    if !s.len().is_multiple_of(2) {
        return None;
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    let b = s.as_bytes();
    for pair in b.chunks(2) {
        let hi = (pair[0] as char).to_digit(16)?;
        let lo = (pair[1] as char).to_digit(16)?;
        out.push(((hi << 4) | lo) as u8);
    }
    Some(out)
}

fn fixed_hash(hex: &str) -> Option<[u8; HASH_LEN]> {
    let v = from_hex(hex)?;
    if v.len() != HASH_LEN {
        return None;
    }
    let mut arr = [0u8; HASH_LEN];
    arr.copy_from_slice(&v);
    Some(arr)
}

impl HashChainEntry {
    /// Serializa la entrada como una línea JSONL autocontenida.
    pub fn to_jsonl_line(&self) -> Result<String, serde_json::Error> {
        let j = EntryJson {
            seq: self.seq,
            prev_hash: to_hex(&self.prev_hash),
            payload_hash: to_hex(&self.payload_hash),
            payload: to_hex(&self.payload),
            hash: to_hex(&self.hash),
        };
        serde_json::to_string(&j)
    }

    /// Parsea una línea JSONL producida por [`Self::to_jsonl_line`].
    pub fn from_jsonl_line(line: &str) -> Result<Self, String> {
        let j: EntryJson = serde_json::from_str(line).map_err(|e| e.to_string())?;
        let prev_hash = fixed_hash(&j.prev_hash).ok_or("invalid prev_hash hex")?;
        let payload_hash = fixed_hash(&j.payload_hash).ok_or("invalid payload_hash hex")?;
        let hash = fixed_hash(&j.hash).ok_or("invalid hash hex")?;
        let payload = from_hex(&j.payload).ok_or("invalid payload hex")?;
        Ok(HashChainEntry {
            seq: j.seq,
            prev_hash,
            payload_hash,
            payload,
            hash,
        })
    }
}

/// Reconstruye una [`HashChain`] desde un iterador de líneas JSONL
/// (p.ej. `BufRead::lines`). Verifica la cadena al final.
pub fn chain_from_jsonl_lines<'a, I>(lines: I) -> Result<HashChain, String>
where
    I: IntoIterator<Item = &'a str>,
{
    let mut chain = HashChain::new();
    for line in lines {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let entry = HashChainEntry::from_jsonl_line(line)?;
        // Validación incremental: no se puede usar append() porque la
        // entrada ya viene con sus hashes; se chequea a mano.
        let expected_seq = chain.len() as u64;
        if entry.seq != expected_seq {
            return Err(format!(
                "sequence break: expected {expected_seq}, found {}",
                entry.seq
            ));
        }
        let expected_prev = chain.head();
        if entry.prev_hash != expected_prev {
            return Err(format!("prev_hash mismatch at index {}", chain.len()));
        }
        if hash_payload(&entry.payload) != entry.payload_hash {
            return Err(format!("payload_hash mismatch at index {}", chain.len()));
        }
        if hash_entry(entry.seq, &entry.prev_hash, &entry.payload_hash) != entry.hash {
            return Err(format!("entry hash mismatch at index {}", chain.len()));
        }
        chain.entries.push(entry);
    }
    Ok(chain)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_chain_verifies() {
        let mut chain = HashChain::new();
        for i in 0..10 {
            chain.append(format!("event-{i}").into_bytes());
        }
        assert_eq!(chain.len(), 10);
        assert!(chain.verify().is_ok());
        // Primera entrada encadena al genésis.
        assert_eq!(chain.entries()[0].prev_hash, genesis_hash());
        // seq consecutivo y prev_hash encadenado.
        for w in chain.entries().windows(2) {
            assert_eq!(w[1].prev_hash, w[0].hash);
            assert_eq!(w[1].seq, w[0].seq + 1);
        }
    }

    #[test]
    fn empty_chain_is_valid_with_genesis_head() {
        let chain = HashChain::new();
        assert!(chain.verify().is_ok());
        assert_eq!(chain.head(), genesis_hash());
    }

    #[test]
    fn mutated_payload_breaks_verify_at_position() {
        let mut chain = HashChain::new();
        chain.append(b"a".to_vec());
        chain.append(b"b".to_vec());
        chain.append(b"c".to_vec());
        chain.entries[1].payload = b"TAMPERED".to_vec();
        match chain.verify() {
            Err(ChainBreak::PayloadHashMismatch { index: 1 }) => {}
            other => panic!("expected PayloadHashMismatch at 1, got {other:?}"),
        }
    }

    #[test]
    fn reordered_entries_break_verify() {
        let mut chain = HashChain::new();
        chain.append(b"a".to_vec());
        chain.append(b"b".to_vec());
        chain.entries.swap(0, 1);
        assert!(chain.verify().is_err());
    }

    #[test]
    fn deleted_entry_breaks_verify() {
        let mut chain = HashChain::new();
        chain.append(b"a".to_vec());
        chain.append(b"b".to_vec());
        chain.entries.remove(0);
        // seq de la entrada restante ya no es 0 → SequenceBreak.
        assert!(matches!(
            chain.verify(),
            Err(ChainBreak::SequenceBreak { .. })
        ));
    }

    #[test]
    fn altered_hash_field_is_detected() {
        let mut chain = HashChain::new();
        chain.append(b"a".to_vec());
        chain.entries[0].hash[0] ^= 0xFF;
        assert!(matches!(
            chain.verify(),
            Err(ChainBreak::HashMismatch { index: 0 })
        ));
    }

    #[test]
    fn truncation_detected_via_head() {
        let mut chain = HashChain::new();
        for i in 0..5 {
            chain.append(format!("e{i}").into_bytes());
        }
        let head = chain.head();
        // Truncar la cola: verify() solo cubre lo presente → pasa,
        // pero verify_to_head con el head anclado falla.
        chain.entries.truncate(3);
        assert!(chain.verify().is_ok());
        assert!(chain.verify_to_head(&head).is_err());
        // Y la cadena completa verifica contra su propio head.
        let mut full = HashChain::new();
        for i in 0..5 {
            full.append(format!("e{i}").into_bytes());
        }
        assert!(full.verify_to_head(&head).is_ok());
    }

    #[test]
    fn jsonl_roundtrip_and_rebuild() {
        let mut chain = HashChain::new();
        chain.append(b"{\"k\":1}".to_vec());
        chain.append(b"{\"k\":2}".to_vec());
        let lines: Vec<String> = chain
            .entries()
            .iter()
            .map(|e| e.to_jsonl_line().unwrap())
            .collect();
        assert!(lines.iter().all(|l| !l.contains('\n')));

        let line_refs: Vec<&str> = lines.iter().map(String::as_str).collect();
        let rebuilt = chain_from_jsonl_lines(line_refs).unwrap();
        assert_eq!(rebuilt, chain);
        assert!(rebuilt.verify().is_ok());
    }

    #[test]
    fn jsonl_tampered_line_rejected_on_rebuild() {
        let mut chain = HashChain::new();
        chain.append(b"a".to_vec());
        chain.append(b"b".to_vec());
        let lines: Vec<String> = chain
            .entries()
            .iter()
            .map(|e| e.to_jsonl_line().unwrap())
            .collect();
        // Reescribir el payload de la línea 0 manteniendo su hash viejo.
        let mut j: serde_json::Value = serde_json::from_str(&lines[0]).unwrap();
        j["payload"] = serde_json::Value::String(to_hex(b"evil"));
        let bad = vec![j.to_string(), lines[1].clone()];
        let refs: Vec<&str> = bad.iter().map(String::as_str).collect();
        assert!(chain_from_jsonl_lines(refs).is_err());
    }

    #[test]
    fn thousand_appends_performance() {
        let mut chain = HashChain::new();
        let start = std::time::Instant::now();
        for i in 0..1000u64 {
            chain.append(i.to_le_bytes().to_vec());
        }
        let elapsed = start.elapsed();
        assert!(chain.verify().is_ok());
        // BLAKE3 es ~GB/s; 1000 appends con payloads chicos debe ser < 1s
        // con margen amplio para CI lento.
        assert!(elapsed.as_secs() < 5, "1000 appends took {elapsed:?}");
        eprintln!("1000 appends + payloads: {elapsed:?}");
    }
}
