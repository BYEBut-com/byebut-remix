//! CryptoAgility — Módulo de agilidad criptográfica para ByeBut
//!
//! Permite cambiar el algoritmo de hashing vía env var `BYEBUT_HASH_ALGORITHM`
//! sin recompilar. Soporta SHA-256 (default) y BLAKE3.
//!
//! # Uso rápido
//! ```rust
//! use crate::modules::crypto_agility::hash_data;
//! let digest = hash_data(b"hello world");
//! ```

use sha2::{Digest, Sha256};

// ---------------------------------------------------------------------------
// Enum de algoritmos disponibles
// ---------------------------------------------------------------------------

/// Algoritmos de hashing soportados.
///
/// `Poseidon` está reservado para integración futura con ZK-SNARKs:
/// ```text
/// // Poseidon,  // TODO: ZK-SNARK / zkVM integration (poseidon-rs crate)
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HashAlgorithm {
    Sha256,
    Blake3,
    // Poseidon,  // TODO: futuro — ZK-SNARK / zkVM (crate: poseidon-rs)
}

impl HashAlgorithm {
    /// Parsea una string case-insensitive ("sha256", "blake3").
    /// Devuelve `None` si el valor no es reconocido.
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "sha256" | "sha-256" => Some(Self::Sha256),
            "blake3" => Some(Self::Blake3),
            _ => None,
        }
    }
}

// ---------------------------------------------------------------------------
// Trait CryptoHasher
// ---------------------------------------------------------------------------

/// Interfaz común para cualquier implementación de hashing.
pub trait CryptoHasher: Send + Sync {
    /// Hashea `data` y devuelve el digest como `Vec<u8>`.
    fn hash(&self, data: &[u8]) -> Vec<u8>;

    /// Nombre legible del algoritmo (útil para logs / métricas).
    fn algorithm_name(&self) -> &'static str;
}

// ---------------------------------------------------------------------------
// Implementación SHA-256
// ---------------------------------------------------------------------------

pub struct Sha256Hasher;

impl CryptoHasher for Sha256Hasher {
    fn hash(&self, data: &[u8]) -> Vec<u8> {
        let mut hasher = Sha256::new();
        hasher.update(data);
        hasher.finalize().to_vec()
    }

    fn algorithm_name(&self) -> &'static str {
        "sha256"
    }
}

// ---------------------------------------------------------------------------
// Implementación BLAKE3
// ---------------------------------------------------------------------------

pub struct Blake3Hasher;

impl CryptoHasher for Blake3Hasher {
    fn hash(&self, data: &[u8]) -> Vec<u8> {
        blake3::hash(data).as_bytes().to_vec()
    }

    fn algorithm_name(&self) -> &'static str {
        "blake3"
    }
}

// ---------------------------------------------------------------------------
// API de alto nivel
// ---------------------------------------------------------------------------

/// Devuelve un hasher concreto según `BYEBUT_HASH_ALGORITHM`.
/// Default cuando la variable no está seteada o tiene un valor inválido: SHA-256.
pub fn get_hasher() -> Box<dyn CryptoHasher> {
    let algo = std::env::var("BYEBUT_HASH_ALGORITHM")
        .ok()
        .and_then(|v| HashAlgorithm::from_str(&v))
        .unwrap_or(HashAlgorithm::Sha256);

    match algo {
        HashAlgorithm::Sha256 => Box::new(Sha256Hasher),
        HashAlgorithm::Blake3 => Box::new(Blake3Hasher),
    }
}

/// Shortcut: hashea `data` con el algoritmo configurado en el env.
pub fn hash_data(data: &[u8]) -> Vec<u8> {
    get_hasher().hash(data)
}

/// Shortcut: hashea `data` y devuelve un array fijo de 32 bytes (estándar L1).
pub fn hash_32(data: &[u8]) -> [u8; 32] {
    let vec = hash_data(data);
    let mut out = [0u8; 32];
    out.copy_from_slice(&vec[..32]);
    out
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &[u8] = b"byebut-anti-burns-pilar1";

    #[test]
    fn sha256_and_blake3_produce_different_output() {
        let sha = Sha256Hasher.hash(SAMPLE);
        let b3 = Blake3Hasher.hash(SAMPLE);
        assert_ne!(sha, b3, "SHA-256 y BLAKE3 deben producir digests distintos");
        // SHA-256 siempre produce 32 bytes
        assert_eq!(sha.len(), 32);
        // BLAKE3 por defecto también produce 32 bytes
        assert_eq!(b3.len(), 32);
    }

    #[test]
    fn sha256_is_deterministic() {
        let a = Sha256Hasher.hash(SAMPLE);
        let b = Sha256Hasher.hash(SAMPLE);
        assert_eq!(a, b);
    }

    #[test]
    fn blake3_is_deterministic() {
        let a = Blake3Hasher.hash(SAMPLE);
        let b = Blake3Hasher.hash(SAMPLE);
        assert_eq!(a, b);
    }

    #[test]
    fn default_hasher_is_sha256_when_no_env() {
        // Asegurarse de que la var no esté seteada en este scope
        std::env::remove_var("BYEBUT_HASH_ALGORITHM");
        let hasher = get_hasher();
        assert_eq!(hasher.algorithm_name(), "sha256");
        // El output debe coincidir con SHA-256 directo
        let expected = Sha256Hasher.hash(SAMPLE);
        assert_eq!(hasher.hash(SAMPLE), expected);
    }

    #[test]
    fn env_var_selects_blake3() {
        std::env::set_var("BYEBUT_HASH_ALGORITHM", "blake3");
        let hasher = get_hasher();
        assert_eq!(hasher.algorithm_name(), "blake3");
        let expected = Blake3Hasher.hash(SAMPLE);
        assert_eq!(hasher.hash(SAMPLE), expected);
        std::env::remove_var("BYEBUT_HASH_ALGORITHM");
    }

    #[test]
    fn env_var_selects_sha256_explicitly() {
        std::env::set_var("BYEBUT_HASH_ALGORITHM", "sha256");
        let hasher = get_hasher();
        assert_eq!(hasher.algorithm_name(), "sha256");
        std::env::remove_var("BYEBUT_HASH_ALGORITHM");
    }

    #[test]
    fn invalid_env_var_falls_back_to_sha256() {
        std::env::set_var("BYEBUT_HASH_ALGORITHM", "poseidon_not_yet");
        let hasher = get_hasher();
        assert_eq!(
            hasher.algorithm_name(),
            "sha256",
            "Valor inválido debe caer en sha256 como default"
        );
        std::env::remove_var("BYEBUT_HASH_ALGORITHM");
    }

    #[test]
    fn hash_data_shortcut_matches_get_hasher() {
        std::env::remove_var("BYEBUT_HASH_ALGORITHM");
        let via_shortcut = hash_data(SAMPLE);
        let via_hasher = get_hasher().hash(SAMPLE);
        assert_eq!(via_shortcut, via_hasher);
    }

    #[test]
    fn algorithm_name_is_correct() {
        assert_eq!(Sha256Hasher.algorithm_name(), "sha256");
        assert_eq!(Blake3Hasher.algorithm_name(), "blake3");
    }
}
