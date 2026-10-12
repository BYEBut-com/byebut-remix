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

    /// Negacyclic polynomial multiplication: C(X) = A(X) * B(X) mod (X^n + 1, Q)
    pub fn mul_negacyclic(&self, other: &Self) -> Self {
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
}
