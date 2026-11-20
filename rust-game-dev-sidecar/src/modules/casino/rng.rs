//! RNG determinista + provably-fair para juegos de casino.
//!
//! Commit-reveal: al crear un paquete de juego se genera `server_seed`
//! (32 bytes aleatorios) y se publica `server_seed_commit = blake3(server_seed)`.
//! Cada resultado consume `ChaCha20Rng` sembrado con
//! `blake3(server_seed || client_seed || nonce)` — reproducible por cualquiera
//! una vez revelado el server_seed (endpoint `/verify`).
//!
//! NUNCA usar `thread_rng()` para resultados de juego: rompería la
//! auditabilidad y haría imposible verificar outcomes.

use blake3::Hasher;
use rand::{RngCore, SeedableRng};
use rand_chacha::ChaCha20Rng;

/// Cantidad de bytes del server_seed (secreto hasta el reveal).
pub const SERVER_SEED_LEN: usize = 32;

/// Genera un server_seed nuevo desde el SO (fuente de entropía real).
/// Se llama UNA vez por paquete de juego; luego queda fijo.
pub fn generate_server_seed() -> [u8; SERVER_SEED_LEN] {
    let mut seed = [0u8; SERVER_SEED_LEN];
    rand::thread_rng().fill_bytes(&mut seed);
    seed
}

/// Commit público del server_seed — lo que ve el jugador antes de jugar.
/// `blake3(seed)` es preimage-resistant: no permite adivinar el seed.
pub fn server_seed_commit(server_seed: &[u8]) -> String {
    blake3::hash(server_seed).to_hex().to_string()
}

/// Deriva la semilla de 32 bytes para UN resultado concreto.
///
/// `nonce` debe ser monótono por paquete (0, 1, 2, ...): garantiza que dos
/// jugadas con el mismo client_seed produzcan streams distintos y que el
/// orden de los resultados sea verificable.
pub fn derive_seed(server_seed: &[u8], client_seed: &str, nonce: u64) -> [u8; 32] {
    let mut h = Hasher::new();
    h.update(server_seed);
    h.update(b"|");
    h.update(client_seed.as_bytes());
    h.update(b"|");
    h.update(&nonce.to_le_bytes());
    let hash = h.finalize();
    let mut out = [0u8; 32];
    out.copy_from_slice(hash.as_bytes());
    out
}

/// Construye el RNG de un resultado concreto.
pub fn game_rng(server_seed: &[u8], client_seed: &str, nonce: u64) -> ChaCha20Rng {
    ChaCha20Rng::from_seed(derive_seed(server_seed, client_seed, nonce))
}

/// Elige un índice por pesos (pesos relativos, no necesitan sumar nada).
/// Pesos todos <= 0 → fallback al último índice (config inválida, no panic).
pub fn weighted_index<R: RngCore>(rng: &mut R, weights: &[u32]) -> usize {
    let total: u64 = weights.iter().map(|&w| w as u64).sum();
    if total == 0 {
        return weights.len().saturating_sub(1);
    }
    let roll = rng.next_u64() % total;
    let mut acc = 0u64;
    for (i, &w) in weights.iter().enumerate() {
        acc += w as u64;
        if roll < acc {
            return i;
        }
    }
    weights.len() - 1
}

/// Float uniforme en [0, 1) — para fórmulas tipo crash.
pub fn uniform01<R: RngCore>(rng: &mut R) -> f64 {
    // 53 bits de mantisa → resolución ~1e-16, estándar para esto.
    const SCALE: f64 = 1.0 / ((1u64 << 53) as f64);
    (rng.next_u64() >> 11) as f64 * SCALE
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seeds_same_stream() {
        let a = game_rng(b"server", "client", 7);
        let b = game_rng(b"server", "client", 7);
        // Mismo seed → mismos primeros valores.
        let mut a = a;
        let mut b = b;
        assert_eq!(a.next_u64(), b.next_u64());
        assert_eq!(a.next_u64(), b.next_u64());
    }

    #[test]
    fn different_nonce_different_stream() {
        let mut a = game_rng(b"server", "client", 1);
        let mut b = game_rng(b"server", "client", 2);
        assert_ne!(a.next_u64(), b.next_u64());
    }

    #[test]
    fn commit_is_stable_blake3() {
        let seed = [42u8; 32];
        assert_eq!(
            server_seed_commit(&seed),
            blake3::hash(&seed).to_hex().to_string()
        );
        assert_eq!(server_seed_commit(&seed).len(), 64);
    }

    #[test]
    fn weighted_index_respects_zero_weights() {
        let mut rng = game_rng(b"s", "c", 0);
        let idx = weighted_index(&mut rng, &[0, 0, 5, 0]);
        assert_eq!(idx, 2);
    }

    #[test]
    fn uniform01_in_range() {
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..1000 {
            let v = uniform01(&mut rng);
            assert!((0.0..1.0).contains(&v));
        }
    }
}
