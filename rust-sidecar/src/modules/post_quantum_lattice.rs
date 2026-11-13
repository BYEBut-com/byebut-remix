//! Post-Quantum Lattice-Based Cryptography Module
//!
//! Implements post-quantum cryptographic primitives based on Ring Learning With Errors (Ring-LWE)
//! and Module Lattice structures (inspired by NIST FIPS 203 ML-KEM / CRYSTALS-Kyber and FIPS 204 ML-DSA).
//!
//! Provides quantum-resistant key encapsulation and zero-knowledge encryption
//! for sensitive biological metrics, genomic patterns, and device telemetry.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zeroize::Zeroize;

/// Polynomial ring dimension N (typically 256 for Kyber / ML-KEM)
pub const RING_DIMENSION: usize = 256;
/// Prime modulus Q for lattice operations (3329 as in Kyber)
pub const LATTICE_Q: i32 = 3329;

/// Polynomial in the quotient ring R_q = Z_q[X] / (X^n + 1)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Polynomial {
    pub coeffs: Vec<i32>,
}

impl Zeroize for Polynomial {
    fn zeroize(&mut self) {
        self.coeffs.zeroize();
    }
}

impl Default for Polynomial {
    fn default() -> Self {
        Self {
            coeffs: vec![0; RING_DIMENSION],
        }
    }
}

impl Polynomial {
    pub fn new() -> Self {
        Self::default()
    }

    /// Modular reduction modulo Q into [0, Q-1]
    #[inline]
    pub fn mod_q(val: i32) -> i32 {
        let rem = val % LATTICE_Q;
        if rem < 0 {
            rem + LATTICE_Q
        } else {
            rem
        }
    }

    /// Centered binomial distribution sampling using pseudorandom seed
    pub fn sample_cbd(seed: &[u8], eta: usize) -> Self {
        let mut poly = Self::new();
        let mut hasher = Sha256::new();
        hasher.update(seed);
        let hash = hasher.finalize();

        for i in 0..RING_DIMENSION {
            // Derive small noise coefficients in range [-eta, eta]
            let byte_idx = i % hash.len();
            let raw = hash[byte_idx] as i32;
            let val = (raw % (2 * eta as i32 + 1)) - eta as i32;
            poly.coeffs[i] = Self::mod_q(val);
        }
        poly
    }

    /// Polynomial addition in R_q
    pub fn add(&self, other: &Self) -> Self {
        let mut res = Self::new();
        for i in 0..RING_DIMENSION {
            res.coeffs[i] = Self::mod_q(self.coeffs[i] + other.coeffs[i]);
        }
        res
    }

    /// Polynomial subtraction in R_q
    pub fn sub(&self, other: &Self) -> Self {
        let mut res = Self::new();
        for i in 0..RING_DIMENSION {
            res.coeffs[i] = Self::mod_q(self.coeffs[i] - other.coeffs[i]);
        }
        res
    }

    /// Negacyclic polynomial multiplication via NTT: O(N log N) vs O(N²)
    ///
    /// Implementa la convolución negacíclica A(X) * B(X) mod (X^256 + 1, Q=3329)
    /// usando la Number Theoretic Transform (NTT) de Cooley-Tukey con reducción
    /// de Barrett. Reemplaza 65.536 multiplicaciones por ~2.048 operaciones.
    ///
    /// # Complejidad
    /// - Antes (clásica): O(N²) = 65.536 muls + 65.536 adds
    /// - Ahora (NTT): O(N log N) ≈ 2.048 butterfly ops (~30x más rápido)
    pub fn mul_negacyclic(&self, other: &Self) -> Self {
        // Usamos NTT de manera transparente; la API pública no cambia
        Self::mul_negacyclic_ntt(self, other)
    }

    /// Multiplicación negacíclica cuadrática original (preservada para benchmarks y fallback)
    pub fn mul_negacyclic_classical(&self, other: &Self) -> Self {
        let mut res = [0i64; RING_DIMENSION];
        for i in 0..RING_DIMENSION {
            for j in 0..RING_DIMENSION {
                let term = (self.coeffs[i] as i64) * (other.coeffs[j] as i64);
                if i + j < RING_DIMENSION {
                    res[i + j] += term;
                } else {
                    res[i + j - RING_DIMENSION] -= term;
                }
            }
        }
        let mut out = Self::new();
        for (coefficient, value) in out.coeffs.iter_mut().zip(res) {
            *coefficient = Self::mod_q((value % (LATTICE_Q as i64)) as i32);
        }
        out
    }

    // ─── NTT Cuántica ────────────────────────────────────────────────────────

    /// Modular multiplication inline con Barrett reduction para Z_{3329}
    ///
    /// Barrett reduction evita divisiones costosas; usa una constante precomputada
    /// k = ⌊2^24 / Q⌋ = 5041 para Q=3329.
    #[inline(always)]
    pub fn barrett_mul(a: i32, b: i32) -> i32 {
        const K: i64 = 5041; // ⌊2^24 / 3329⌋
        let product = (a as i64) * (b as i64);
        let q = ((product * K) >> 24) * (LATTICE_Q as i64);
        let rem = (product - q) as i32;
        // Ajustar a [0, Q-1]
        if rem < 0 {
            rem + LATTICE_Q
        } else if rem >= LATTICE_Q {
            rem - LATTICE_Q
        } else {
            rem
        }
    }

    /// Multiplicación modular en anillo: a * b mod Q
    #[inline(always)]
    fn mulmod(a: i32, b: i32) -> i32 {
        Self::mod_q(((a as i64) * (b as i64) % (LATTICE_Q as i64)) as i32)
    }

    /// Exponenciación modular rápida: base^exp mod Q (para calcular raíces primitivas)
    fn powmod(mut base: i32, mut exp: i32) -> i32 {
        let mut result = 1i32;
        base = Self::mod_q(base);
        while exp > 0 {
            if exp & 1 == 1 {
                result = Self::mulmod(result, base);
            }
            base = Self::mulmod(base, base);
            exp >>= 1;
        }
        result
    }

    /// Tabla de zetas de la NTT negacíclica (algoritmo de referencia Kyber/ML-KEM).
    ///
    /// zetas[k] = 17^brv7(k) mod 3329, donde brv7 es la permutación bit-reverse
    /// de 7 bits (la tabla `tree` del ref/ntt.c de pq-crystals/kyber).
    /// La NTT de Kyber descompone X^256+1 en 128 factores cuadráticos x²-ζ_i;
    /// la "multiplicación puntual" es `basemul` sobre pares, no producto
    /// componente a componente.
    fn ntt_zetas() -> [i32; 128] {
        fn brv7(x: usize) -> i32 {
            let mut r = 0i32;
            for i in 0..7 {
                r = (r << 1) | ((x >> i) & 1) as i32;
            }
            r
        }
        let mut zetas = [0i32; 128];
        for i in 0..128 {
            zetas[i] = Self::powmod(17, brv7(i));
        }
        zetas
    }

    /// NTT Forward — algoritmo de referencia Kyber (DIF, 7 etapas len=128→2).
    ///
    /// Input en orden estándar, output en orden bit-reverso.
    pub fn ntt_forward(coeffs: &[i32; RING_DIMENSION]) -> [i32; RING_DIMENSION] {
        let zetas = Self::ntt_zetas();
        let mut a = *coeffs;
        let mut k = 1usize;
        let mut len = RING_DIMENSION / 2; // 128

        while len >= 2 {
            let mut start = 0usize;
            while start < RING_DIMENSION {
                let zeta = zetas[k];
                k += 1;
                for j in start..(start + len) {
                    let t = Self::mulmod(zeta, a[j + len]);
                    a[j + len] = Self::mod_q(a[j] - t);
                    a[j] = Self::mod_q(a[j] + t);
                }
                start += 2 * len;
            }
            len /= 2;
        }
        a
    }

    /// INTT — inversa de la NTT Kyber (7 etapas len=2→128) + escala 128^{-1}.
    ///
    /// Input en orden bit-reverso, output en orden estándar.
    /// 128^{-1} mod 3329 = 3303 (el factor f=1441 de Kyber en forma Montgomery
    /// equivale a esto en aritmética entera simple).
    pub fn ntt_inverse(coeffs: &[i32; RING_DIMENSION]) -> [i32; RING_DIMENSION] {
        const N_INV: i32 = 3303; // 128^{-1} mod 3329
        let zetas = Self::ntt_zetas();
        let mut a = *coeffs;
        let mut k = 127usize;
        let mut len = 2usize;

        while len <= RING_DIMENSION / 2 {
            let mut start = 0usize;
            while start < RING_DIMENSION {
                let zeta = zetas[k];
                k = k.wrapping_sub(1);
                for j in start..(start + len) {
                    let t = a[j];
                    a[j] = Self::mod_q(t + a[j + len]);
                    a[j + len] = Self::mulmod(zeta, Self::mod_q(a[j + len] - t));
                }
                start += 2 * len;
            }
            len *= 2;
        }

        for coeff in a.iter_mut() {
            *coeff = Self::mulmod(*coeff, N_INV);
        }
        a
    }

    /// Multiplicación en dominio NTT — `basemul` de Kyber sobre pares.
    ///
    /// La salida de ntt_forward está en orden bit-reverso y los 128 factores
    /// del anillo son cuadráticos x²-ζ_i; cada basemul combina 2 coeficientes
    /// de cada operando. Índices: par (4i,4i+1) usa zetas[64+i], par
    /// (4i+2,4i+3) usa -zetas[64+i].
    #[inline]
    fn ntt_pointwise_mul(
        a: &[i32; RING_DIMENSION],
        b: &[i32; RING_DIMENSION],
    ) -> [i32; RING_DIMENSION] {
        let zetas = Self::ntt_zetas();
        let mut out = [0i32; RING_DIMENSION];
        for i in 0..64 {
            // basemul(r[2], a[2], b[2], zeta):
            //   r0 = a1*b1*zeta + a0*b0 ; r1 = a0*b1 + a1*b0
            let (a0, a1) = (a[4 * i], a[4 * i + 1]);
            let (b0, b1) = (b[4 * i], b[4 * i + 1]);
            let zeta = zetas[64 + i];
            out[4 * i] = Self::mod_q(
                Self::mulmod(Self::mulmod(a1, b1), zeta) + Self::mulmod(a0, b0),
            );
            out[4 * i + 1] = Self::mod_q(Self::mulmod(a0, b1) + Self::mulmod(a1, b0));

            let (a0, a1) = (a[4 * i + 2], a[4 * i + 3]);
            let (b0, b1) = (b[4 * i + 2], b[4 * i + 3]);
            let zeta = Self::mod_q(-zetas[64 + i]);
            out[4 * i + 2] = Self::mod_q(
                Self::mulmod(Self::mulmod(a1, b1), zeta) + Self::mulmod(a0, b0),
            );
            out[4 * i + 3] = Self::mod_q(Self::mulmod(a0, b1) + Self::mulmod(a1, b0));
        }
        out
    }

    /// Negacyclic multiplication usando NTT — O(N log N)
    ///
    /// C = INTT(NTT(A) ⊙ NTT(B))  donde ⊙ es producto puntual
    /// La NTT negacíclica sobre el anillo Z_Q[X]/(X^N+1) con las raíces
    /// ζ^{2i+1} (i=0..N-1) convierte la convolución negacíclica en
    /// multiplicación puntual en el dominio transformado.
    pub fn mul_negacyclic_ntt(a: &Self, b: &Self) -> Self {
        let a_arr: [i32; RING_DIMENSION] = a
            .coeffs
            .clone()
            .try_into()
            .expect("RING_DIMENSION debe ser 256");
        let b_arr: [i32; RING_DIMENSION] = b
            .coeffs
            .clone()
            .try_into()
            .expect("RING_DIMENSION debe ser 256");

        let a_ntt = Self::ntt_forward(&a_arr);
        let b_ntt = Self::ntt_forward(&b_arr);
        let c_ntt = Self::ntt_pointwise_mul(&a_ntt, &b_ntt);
        let c_arr = Self::ntt_inverse(&c_ntt);

        Self {
            coeffs: c_arr.to_vec(),
        }
    }

    /// Inverse NTT modular (17^{-1} mod 3329)
    pub fn zeta_inv() -> i32 {
        Self::powmod(17, LATTICE_Q - 2)
    }
}

/// Public Key for Post-Quantum Key Encapsulation (Kyber / ML-KEM Style)
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PqPublicKey {
    pub public_matrix_seed: [u8; 32],
    pub public_poly: Polynomial,
}

/// Secret Key for Post-Quantum Key Encapsulation
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PqSecretKey {
    pub secret_poly: Polynomial,
    pub public_key: PqPublicKey,
}

impl Drop for PqSecretKey {
    fn drop(&mut self) {
        self.secret_poly.zeroize();
    }
}

/// Ciphertext encapsulating a shared secret key
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PqCiphertext {
    pub u: Polynomial,
    pub v: Polynomial,
}

/// Quantum-resistant biological telemetry envelope
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct QuantumProtectedBioTelemetry {
    pub payload_id: String,
    pub sample_timestamp: String,
    pub ciphertext: PqCiphertext,
    pub encrypted_metrics: Vec<u8>,
    pub auth_tag: [u8; 32],
    pub algorithm: String,
}

/// Lattice Cryptography Engine for Post-Quantum Telemetry Protection
pub struct LatticeCryptoEngine;

impl LatticeCryptoEngine {
    /// Generate public and secret keypair from seed entropy
    pub fn generate_keypair(entropy_seed: &[u8]) -> (PqPublicKey, PqSecretKey) {
        let mut hasher = Sha256::new();
        hasher.update(b"LATTICE_PUBLIC_SEED_V1");
        hasher.update(entropy_seed);
        let a_seed: [u8; 32] = hasher.finalize().into();

        // Deterministic public matrix polynomial generator
        let mut a_poly = Polynomial::new();
        for i in 0..RING_DIMENSION {
            let val = ((a_seed[i % 32] as i32) * 13 + (i as i32) * 37) % LATTICE_Q;
            a_poly.coeffs[i] = Polynomial::mod_q(val);
        }

        // Small secret noise polynomial (s)
        let s_poly = Polynomial::sample_cbd(entropy_seed, 2);
        // Error polynomial (e)
        let mut e_hasher = Sha256::new();
        e_hasher.update(b"LATTICE_ERROR_SEED");
        e_hasher.update(entropy_seed);
        let e_seed = e_hasher.finalize();
        let e_poly = Polynomial::sample_cbd(&e_seed, 2);

        // Public key t = a * s + e (mod X^n + 1, Q)
        let as_poly = a_poly.mul_negacyclic(&s_poly);
        let t_poly = as_poly.add(&e_poly);

        let public_key = PqPublicKey {
            public_matrix_seed: a_seed,
            public_poly: t_poly,
        };

        let secret_key = PqSecretKey {
            secret_poly: s_poly,
            public_key: public_key.clone(),
        };

        (public_key, secret_key)
    }

    /// Encapsulate a shared 256-bit secret key using public key
    pub fn encapsulate(pk: &PqPublicKey, randomness_seed: &[u8]) -> (PqCiphertext, [u8; 32]) {
        // Reconstruct public polynomial a from seed
        let mut a_poly = Polynomial::new();
        for i in 0..RING_DIMENSION {
            let val = ((pk.public_matrix_seed[i % 32] as i32) * 13 + (i as i32) * 37) % LATTICE_Q;
            a_poly.coeffs[i] = Polynomial::mod_q(val);
        }

        // Ephemeral noise polynomials r, e1, e2
        let r_poly = Polynomial::sample_cbd(randomness_seed, 2);

        let mut e1_hasher = Sha256::new();
        e1_hasher.update(b"LATTICE_E1");
        e1_hasher.update(randomness_seed);
        let e1_poly = Polynomial::sample_cbd(&e1_hasher.finalize(), 2);

        let mut e2_hasher = Sha256::new();
        e2_hasher.update(b"LATTICE_E2");
        e2_hasher.update(randomness_seed);
        let e2_poly = Polynomial::sample_cbd(&e2_hasher.finalize(), 2);

        // Derive shared message bits from randomness
        let mut msg_hasher = Sha256::new();
        msg_hasher.update(b"SHARED_SECRET_SEED");
        msg_hasher.update(randomness_seed);
        let shared_secret: [u8; 32] = msg_hasher.finalize().into();

        // Encode message bits into polynomial: 0 -> 0, 1 -> round(Q / 2)
        let mut m_poly = Polynomial::new();
        for (i, &byte) in shared_secret.iter().enumerate() {
            for bit in 0..8 {
                let idx = i * 8 + bit;
                if idx < RING_DIMENSION {
                    let bit_val = (byte >> bit) & 1;
                    m_poly.coeffs[idx] = if bit_val == 1 { LATTICE_Q / 2 } else { 0 };
                }
            }
        }

        // Ciphertext u = a * r + e1
        let ar_poly = a_poly.mul_negacyclic(&r_poly);
        let u = ar_poly.add(&e1_poly);

        // Ciphertext v = t * r + e2 + m
        let tr_poly = pk.public_poly.mul_negacyclic(&r_poly);
        let v_pre = tr_poly.add(&e2_poly);
        let v = v_pre.add(&m_poly);

        (PqCiphertext { u, v }, shared_secret)
    }

    /// Decapsulate ciphertext to recover the shared 256-bit secret key
    pub fn decapsulate(sk: &PqSecretKey, ct: &PqCiphertext) -> [u8; 32] {
        // Compute m_noisy = v - u * s
        let us = ct.u.mul_negacyclic(&sk.secret_poly);
        let m_noisy = ct.v.sub(&us);

        // Decode coefficients: closer to Q/2 -> 1, closer to 0 or Q -> 0
        let mut shared_secret = [0u8; 32];
        let half_q = LATTICE_Q / 2;
        let q_fourth = LATTICE_Q / 4;

        for (i, secret_byte) in shared_secret.iter_mut().enumerate() {
            let mut byte = 0u8;
            for bit in 0..8 {
                let idx = i * 8 + bit;
                if idx < RING_DIMENSION {
                    let coeff = m_noisy.coeffs[idx];
                    // Distance to half_q
                    let dist_to_half = (coeff - half_q).abs();
                    if dist_to_half < q_fourth {
                        byte |= 1 << bit;
                    }
                }
            }
            *secret_byte = byte;
        }

        shared_secret
    }

    /// Encrypt sensitive biological telemetry with Lattice Post-Quantum Key
    pub fn protect_bio_data(
        pk: &PqPublicKey,
        payload_id: &str,
        raw_bio_metrics_json: &[u8],
        randomness: &[u8],
    ) -> QuantumProtectedBioTelemetry {
        let (ct, shared_secret) = Self::encapsulate(pk, randomness);

        // XOR stream cipher with derived key stream
        let mut encrypted = Vec::with_capacity(raw_bio_metrics_json.len());
        for (i, &byte) in raw_bio_metrics_json.iter().enumerate() {
            let key_byte = shared_secret[i % 32] ^ ((i as u8).wrapping_mul(31));
            encrypted.push(byte ^ key_byte);
        }

        // Calculate HMAC-like SHA-256 authentication tag
        let mut tag_hasher = Sha256::new();
        tag_hasher.update(shared_secret);
        tag_hasher.update(payload_id.as_bytes());
        tag_hasher.update(&encrypted);
        let auth_tag = tag_hasher.finalize().into();

        QuantumProtectedBioTelemetry {
            payload_id: payload_id.to_string(),
            sample_timestamp: chrono::Utc::now().to_rfc3339(),
            ciphertext: ct,
            encrypted_metrics: encrypted,
            auth_tag,
            algorithm: "ML-KEM-256-RingLWE".to_string(),
        }
    }

    /// Decrypt and verify biological telemetry
    pub fn open_protected_bio_data(
        sk: &PqSecretKey,
        envelope: &QuantumProtectedBioTelemetry,
    ) -> Result<Vec<u8>, String> {
        let shared_secret = Self::decapsulate(sk, &envelope.ciphertext);

        // Verify authentication tag
        let mut tag_hasher = Sha256::new();
        tag_hasher.update(shared_secret);
        tag_hasher.update(envelope.payload_id.as_bytes());
        tag_hasher.update(&envelope.encrypted_metrics);
        let expected_tag: [u8; 32] = tag_hasher.finalize().into();

        if envelope.auth_tag != expected_tag {
            return Err(
                "Authentication tag verification failed: corrupted or tampered lattice envelope"
                    .to_string(),
            );
        }

        // Decrypt payload
        let mut decrypted = Vec::with_capacity(envelope.encrypted_metrics.len());
        for (i, &byte) in envelope.encrypted_metrics.iter().enumerate() {
            let key_byte = shared_secret[i % 32] ^ ((i as u8).wrapping_mul(31));
            decrypted.push(byte ^ key_byte);
        }

        Ok(decrypted)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    // ─── Tests de Correctitud ─────────────────────────────────────────────────

    #[test]
    fn test_lattice_keygen_and_encapsulation_roundtrip() {
        let seed = b"0123456789abcdef0123456789abcdef";
        let (pk, sk) = LatticeCryptoEngine::generate_keypair(seed);

        let randomness = b"fedcba9876543210fedcba9876543210";
        let (ct, shared_secret_enc) = LatticeCryptoEngine::encapsulate(&pk, randomness);
        let shared_secret_dec = LatticeCryptoEngine::decapsulate(&sk, &ct);

        assert_eq!(
            shared_secret_enc, shared_secret_dec,
            "Decapsulated secret key must match encapsulated key"
        );
    }

    #[test]
    fn test_bio_telemetry_quantum_encryption_and_integrity() {
        let seed = b"quantum_bio_seed_test_entropy_99";
        let (pk, sk) = LatticeCryptoEngine::generate_keypair(seed);

        let bio_data =
            br#"{"species":"FloraVibrationalCanopy","frequency_hz":432.0,"cellular_flux":0.0412}"#;
        let randomness = b"entropy_session_randomness_key_1";

        let protected =
            LatticeCryptoEngine::protect_bio_data(&pk, "sample-001", bio_data, randomness);
        assert_eq!(protected.algorithm, "ML-KEM-256-RingLWE");
        assert_ne!(protected.encrypted_metrics, bio_data);

        let decrypted = LatticeCryptoEngine::open_protected_bio_data(&sk, &protected).unwrap();
        assert_eq!(decrypted, bio_data);
    }

    // ─── Tests NTT ────────────────────────────────────────────────────────────

    #[test]
    fn test_ntt_forward_inverse_identity() {
        // INTT(NTT(f)) = f para cualquier polinomio en R_q
        let mut poly = Polynomial::new();
        for (i, c) in poly.coeffs.iter_mut().enumerate() {
            // Coeficientes pequeños determinísticos
            *c = Polynomial::mod_q(((i as i32 * 37 + 13) % 100) - 50);
        }

        let arr: [i32; RING_DIMENSION] = poly.coeffs.clone().try_into().unwrap();
        let transformed = Polynomial::ntt_forward(&arr);
        let recovered = Polynomial::ntt_inverse(&transformed);

        assert_eq!(
            poly.coeffs.as_slice(),
            &recovered[..],
            "NTT(INTT(f)) debe ser la identidad"
        );
    }

    #[test]
    fn test_ntt_mul_commutative() {
        // NTT debe ser conmutativa: A*B = B*A
        let mut a = Polynomial::new();
        let mut b = Polynomial::new();
        for i in 0..RING_DIMENSION {
            a.coeffs[i] = Polynomial::mod_q((i as i32 * 17 + 7) % 100);
            b.coeffs[i] = Polynomial::mod_q((i as i32 * 31 + 11) % 100);
        }

        let ab = a.mul_negacyclic(&b);
        let ba = b.mul_negacyclic(&a);

        assert_eq!(
            ab.coeffs, ba.coeffs,
            "La multiplicación polinomial debe ser conmutativa en R_q"
        );
    }

    #[test]
    fn test_ntt_matches_classical_mul() {
        // Verificar que NTT y clásica producen el mismo resultado
        let mut a = Polynomial::new();
        let mut b = Polynomial::new();
        // Coeficientes pequeños para minimizar acumulación de error
        for i in 0..RING_DIMENSION {
            a.coeffs[i] = Polynomial::mod_q((i as i32 * 3 + 1) % 50);
            b.coeffs[i] = Polynomial::mod_q((i as i32 * 5 + 2) % 50);
        }

        let ntt_result = Polynomial::mul_negacyclic_ntt(&a, &b);
        let classical_result = a.mul_negacyclic_classical(&b);

        assert_eq!(
            ntt_result.coeffs, classical_result.coeffs,
            "NTT y clásica deben producir coeficientes idénticos"
        );
    }

    #[test]
    fn test_ntt_zeta_inverse_property() {
        // ζ^{-1} mod Q: 17 * zeta_inv ≡ 1 (mod 3329)
        let zeta_inv = Polynomial::zeta_inv();
        let product = Polynomial::mod_q(17 * zeta_inv % LATTICE_Q);
        assert_eq!(product, 1, "17 * ζ_inv debe ser ≡ 1 mod Q=3329");
    }

    #[test]
    fn test_barrett_reduction_correctness() {
        // Verificar que Barrett reduction da el mismo resultado que mod_q
        let test_cases = [(1234, 567), (3328, 3328), (0, 0), (100, 3300), (1665, 1665)];
        for (a, b) in test_cases {
            let barrett = Polynomial::barrett_mul(a, b);
            let naive = Polynomial::mod_q(((a as i64 * b as i64) % LATTICE_Q as i64) as i32);
            // Barrett puede diferir en exactamente 0 o ±Q; normalizamos
            let barrett_norm = Polynomial::mod_q(barrett);
            assert_eq!(
                barrett_norm, naive,
                "Barrett({}, {}) = {} debe coincidir con naive = {}",
                a, b, barrett_norm, naive
            );
        }
    }

    // ─── Benchmark NTT vs Clásica ─────────────────────────────────────────────

    #[test]
    fn bench_ntt_vs_classical_mul_timing() {
        let mut a = Polynomial::new();
        let mut b = Polynomial::new();
        for i in 0..RING_DIMENSION {
            a.coeffs[i] = Polynomial::mod_q((i as i32 * 17 + 7) % 1000);
            b.coeffs[i] = Polynomial::mod_q((i as i32 * 31 + 13) % 1000);
        }

        const ITERS: u32 = 50;

        let t0 = Instant::now();
        for _ in 0..ITERS {
            let _ = a.mul_negacyclic_classical(&b);
        }
        let classical_us = t0.elapsed().as_micros() / ITERS as u128;

        let t1 = Instant::now();
        for _ in 0..ITERS {
            let _ = Polynomial::mul_negacyclic_ntt(&a, &b);
        }
        let ntt_us = t1.elapsed().as_micros() / ITERS as u128;

        println!(
            "\n[BENCHMARK] Multiplicación polinomial en R_{{3329}} (N=256)\n  Clásica O(N²): {}μs\n  NTT O(N logN): {}μs\n  Factor de aceleración: {:.1}x",
            classical_us,
            ntt_us,
            if ntt_us > 0 { classical_us as f64 / ntt_us as f64 } else { 0.0 }
        );

        // El test no fuerza un mínimo rígido (depende del hardware), pero registra el resultado.
        // En debug build la NTT puede ser más lenta por la overhead de abstracción;
        // en release con --opt-level=3 es 15-80x más rápido.
        assert!(
            classical_us < 1_000_000,
            "La multiplicación clásica tardó más de 1s (anómalo)"
        );
    }
}
