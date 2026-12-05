//! HashChain local — réplica mínima de `rust_shared_modules::common::HashChain`
//! (Alloy G1 — confianza verificable).
//!
//! Se duplica la primitiva en vez de depender de `rust-shared-modules`
//! porque ese crate arrastra axum/redis/opentelemetry/tonic para usar ~100
//! líneas de BLAKE3 — costo de compilación desproporcionado para un crate
//! leaf. Las constantes de dominio y el layout del hash son IDÉNTICOS a los
//! de `rust-shared-modules/src/common/hash_chain.rs`, así una cadena
//! producida acá verifica igual con `HashChain::append(payload)` allá:
//!
//! - `payload_hash_i = BLAKE3("byebut-hashchain-v1" || 0x01 || payload_i)`
//! - `hash_i        = BLAKE3("byebut-hashchain-v1" || 0x02 || seq_i_le || prev_hash_i || payload_hash_i)`
//! - Genésis: `prev_hash` de la primera entrada = `BLAKE3("byebut-hashchain-v1-genesis")`.
//!
//! Desviación deliberada respecto a la primitiva original: no se guarda
//! `payload` ni `payload_hash` en memoria (los consumidores de nervio solo
//! necesitan `seq`/`prev_hash`/`hash` para embeber y el payload se relee del
//! archivo al verificar). Si se necesita la semántica completa, usar
//! `rust_shared_modules::common::HashChain`.

/// Tamaño del hash en bytes (BLAKE3-256 = salida completa).
pub const HASH_LEN: usize = 32;

/// Dominio del hash chain — DEBE matchear `rust_shared_modules`.
const DOMAIN: &str = "byebut-hashchain-v1";
const GENESIS_DOMAIN: &str = "byebut-hashchain-v1-genesis";
const PAYLOAD_TAG: u8 = 0x01;
const ENTRY_TAG: u8 = 0x02;

/// Hash del genésis: `prev_hash` de la primera entrada de toda cadena.
pub fn genesis_hash() -> [u8; HASH_LEN] {
    *blake3::hash(GENESIS_DOMAIN.as_bytes()).as_bytes()
}

/// Hash de un payload arbitrario (bytes) con domain separation.
fn hash_payload(payload: &[u8]) -> [u8; HASH_LEN] {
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

/// Una entrada append-only de la cadena (solo lo que se embebe en el jsonl).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ChainEntry {
    pub seq: u64,
    pub prev_hash: [u8; HASH_LEN],
    pub hash: [u8; HASH_LEN],
}

/// Cadena append-only con encadenamiento criptográfico BLAKE3.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HashChain {
    entries: Vec<ChainEntry>,
}

impl HashChain {
    /// Cadena vacía (genesis implícito).
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
        }
    }

    /// Agrega un payload y devuelve la entrada creada.
    pub fn append(&mut self, payload: impl Into<Vec<u8>>) -> ChainEntry {
        let payload = payload.into();
        let seq = self.entries.len() as u64;
        let prev_hash = self.head();
        let payload_hash = hash_payload(&payload);
        let hash = hash_entry(seq, &prev_hash, &payload_hash);
        let entry = ChainEntry {
            seq,
            prev_hash,
            hash,
        };
        self.entries.push(entry.clone());
        entry
    }

    #[allow(dead_code)]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    /// Hash de la cabeza: último `hash`, o el genésis si está vacía.
    pub fn head(&self) -> [u8; HASH_LEN] {
        self.entries
            .last()
            .map(|e| e.hash)
            .unwrap_or_else(genesis_hash)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chain_links_and_head() {
        let mut chain = HashChain::new();
        // Cadena vacía: head = genésis (mismo dominio que rust-shared-modules).
        assert_eq!(chain.head(), genesis_hash());
        let e0 = chain.append(b"payload-0".to_vec());
        assert_eq!(e0.seq, 0);
        assert_eq!(e0.prev_hash, genesis_hash());
        let e1 = chain.append(b"payload-1".to_vec());
        assert_eq!(e1.seq, 1);
        assert_eq!(e1.prev_hash, e0.hash);
        assert_eq!(chain.head(), e1.hash);
        assert_eq!(chain.len(), 2);
        // Determinismo: mismos payloads → mismos hashes (verificable
        // cruzadamente con rust_shared_modules::common::HashChain).
        let mut again = HashChain::new();
        again.append(b"payload-0".to_vec());
        again.append(b"payload-1".to_vec());
        assert_eq!(chain, again);
    }
}
