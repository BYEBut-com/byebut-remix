//! Impact Proof — Cryptographic Proof of Real-World Impact for ByeBut Chain L1
//!
//! This module defines ImpactProof structures with HMAC-SHA256 signature verification
//! and Merkle root computation for inclusion in blocks.
//!
//! ## Signature Algorithm
//!
//! Proofs are signed using HMAC-SHA256 with a device secret key:
//!
//! ```text
//! message = format!("{}|{}|{}", device_id, value, timestamp)
//! device_secret = HKDF-SHA256(
//!     IKM = device_id.as_bytes(),
//!     salt = [0u8; 32],
//!     info = b"byebut-impact-proof-v1",
//!     L = 32 bytes
//! )
//! signature = HMAC-SHA256(device_secret, message)
//! ```

use anyhow::{anyhow, Result};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

type HmacSha256 = Hmac<Sha256>;

pub use crate::modules::blockchain::consensus_engine::ImpactType;

/// Cryptographic proof that a validator has generated measurable positive impact
///
/// Each proof contains:
/// - The device that generated the impact
/// - The type and value of impact
/// - A cryptographic signature binding the proof to the device
/// - Metadata for audit trails
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BlockImpactProof {
    /// Unique identifier for this proof
    pub proof_id: String,

    /// Device identifier (from consensus_engine ImpactProof)
    pub device_id: String,

    /// Type of impact (Carbon, Energy, Wellness, ESG, ScreenTime)
    pub impact_type: ImpactType,

    /// Numeric value of impact (unit depends on impact_type)
    pub value: f64,

    /// UNIX timestamp when proof was generated (seconds since epoch)
    pub timestamp: u64,

    /// HMAC-SHA256 signature verifying proof authenticity
    pub signature: Vec<u8>,

    /// Additional metadata for audit trail
    pub metadata: HashMap<String, String>,
}

impl BlockImpactProof {
    /// Create a new impact proof with HMAC-SHA256 signature
    ///
    /// # Arguments
    ///
    /// * `proof_id` - Unique identifier for this proof
    /// * `device_id` - Device generating the impact
    /// * `impact_type` - Type of impact (Carbon, Energy, etc.)
    /// * `value` - Numeric value of impact
    /// * `timestamp` - UNIX timestamp (seconds since epoch)
    /// * `device_secret` - Device secret key for signing (derived from device_id)
    /// * `metadata` - Optional metadata (key-value pairs)
    ///
    /// # Returns
    ///
    /// A new BlockImpactProof with signature pre-computed
    pub fn new(
        proof_id: String,
        device_id: String,
        impact_type: ImpactType,
        value: f64,
        timestamp: u64,
        device_secret: &[u8],
        metadata: HashMap<String, String>,
    ) -> Result<Self> {
        // Construct message to sign
        let message = format!("{}|{}|{}", device_id, value, timestamp);

        // Compute HMAC-SHA256
        let mut mac = HmacSha256::new_from_slice(device_secret)
            .map_err(|e| anyhow!("Invalid HMAC key: {}", e))?;
        mac.update(message.as_bytes());
        let signature = mac.finalize().into_bytes().to_vec();

        Ok(Self {
            proof_id,
            device_id,
            impact_type,
            value,
            timestamp,
            signature,
            metadata,
        })
    }

    /// Verify this proof's signature
    ///
    /// Reconstructs the message and verifies the HMAC signature matches.
    ///
    /// # Arguments
    ///
    /// * `device_secret` - Device secret key (must match the key used during creation)
    ///
    /// # Returns
    ///
    /// Ok(()) if signature is valid, Err if invalid
    pub fn verify_signature(&self, device_secret: &[u8]) -> Result<()> {
        let message = format!("{}|{}|{}", self.device_id, self.value, self.timestamp);

        let mut mac = HmacSha256::new_from_slice(device_secret)
            .map_err(|e| anyhow!("Invalid HMAC key: {}", e))?;
        mac.update(message.as_bytes());

        mac.verify_slice(&self.signature)
            .map_err(|_| anyhow!("Proof signature verification failed"))
    }

    /// Compute SHA-256 hash of this proof (for Merkle tree inclusion)
    pub fn hash(&self) -> [u8; 32] {
        let encoded = serde_json::to_vec(self).expect("BlockImpactProof serialization");
        let mut hasher = Sha256::new();
        hasher.update(&encoded);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);
        hash
    }

    /// Size in bytes when serialized
    pub fn size_bytes(&self) -> usize {
        serde_json::to_vec(self).map(|v| v.len()).unwrap_or(400)
    }
}

/// Derive device secret key from device_id using HKDF-SHA256
///
/// # Arguments
///
/// * `device_id` - The device identifier
///
/// # Returns
///
/// A 32-byte derived key suitable for HMAC-SHA256
pub fn derive_device_secret(device_id: &str) -> [u8; 32] {
    use hkdf::Hkdf;

    let hkdf = Hkdf::<Sha256>::new(Some(&[0u8; 32]), device_id.as_bytes());
    let mut okm = [0u8; 32];
    hkdf.expand(b"byebut-impact-proof-v1", &mut okm)
        .expect("HKDF expand failed");
    okm
}

/// Compute Merkle root hash of a list of impact proofs
///
/// # Arguments
///
/// * `proofs` - Slice of BlockImpactProof to hash
///
/// # Returns
///
/// 32-byte SHA-256 hash (Merkle root)
pub fn merkle_root_impact_proofs(proofs: &[BlockImpactProof]) -> [u8; 32] {
    if proofs.is_empty() {
        return [0u8; 32]; // Empty tree root
    }

    // Compute leaf hashes
    let mut hashes: Vec<[u8; 32]> = proofs.iter().map(|p| p.hash()).collect();

    // Build tree bottom-up
    while hashes.len() > 1 {
        let mut next_level = Vec::new();

        for chunk in hashes.chunks(2) {
            let mut parent_hasher = Sha256::new();
            parent_hasher.update(chunk[0]);

            if chunk.len() > 1 {
                parent_hasher.update(chunk[1]);
            } else {
                // Odd number: hash alone (in production, use proper padding)
                parent_hasher.update(chunk[0]);
            }

            let result = parent_hasher.finalize();
            let mut parent_hash = [0u8; 32];
            parent_hash.copy_from_slice(&result[..32]);
            next_level.push(parent_hash);
        }

        hashes = next_level;
    }

    hashes[0]
}

// ─────────────────────────────────────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_derive_device_secret_deterministic() {
        let secret1 = derive_device_secret("device-abc-123");
        let secret2 = derive_device_secret("device-abc-123");
        assert_eq!(
            secret1, secret2,
            "Same device_id should produce same secret"
        );
    }

    #[test]
    fn test_derive_device_secret_different() {
        let secret1 = derive_device_secret("device-1");
        let secret2 = derive_device_secret("device-2");
        assert_ne!(
            secret1, secret2,
            "Different device_ids should produce different secrets"
        );
    }

    #[test]
    fn test_impact_proof_creation_and_verification() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        // Verify signature should succeed
        assert!(proof.verify_signature(&secret).is_ok());
    }

    #[test]
    fn test_impact_proof_signature_tampered() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let mut proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        // Tamper with proof value
        proof.value = 60.0;

        // Verification should fail
        assert!(proof.verify_signature(&secret).is_err());
    }

    #[test]
    fn test_impact_proof_signature_wrong_secret() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);
        let wrong_secret = derive_device_secret("device-999");

        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        // Verification with wrong secret should fail
        assert!(proof.verify_signature(&wrong_secret).is_err());
    }

    #[test]
    fn test_impact_proof_hash_deterministic() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let proof1 = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let proof2 = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let hash1 = proof1.hash();
        let hash2 = proof2.hash();

        assert_eq!(hash1, hash2, "Same proof should have same hash");
    }

    #[test]
    fn test_merkle_root_single_proof() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let root = merkle_root_impact_proofs(&[proof.clone()]);
        let expected = proof.hash();

        assert_eq!(root, expected, "Single proof root should equal proof hash");
    }

    #[test]
    fn test_merkle_root_empty() {
        let root = merkle_root_impact_proofs(&[]);
        assert_eq!(root, [0u8; 32], "Empty tree root should be [0u8; 32]");
    }

    #[test]
    fn test_merkle_root_deterministic() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let mut proofs = Vec::new();
        for i in 0..5 {
            let proof = BlockImpactProof::new(
                format!("proof-{}", i),
                device_id.to_string(),
                ImpactType::Carbon,
                (i as f64) * 10.0,
                1000 + i as u64,
                &secret,
                HashMap::new(),
            )
            .expect("Failed to create proof");
            proofs.push(proof);
        }

        let root1 = merkle_root_impact_proofs(&proofs);
        let root2 = merkle_root_impact_proofs(&proofs);

        assert_eq!(
            root1, root2,
            "Same proofs in same order should produce same root"
        );
    }

    #[test]
    fn test_merkle_root_with_two_proofs() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let proof1 = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let proof2 = BlockImpactProof::new(
            "proof-2".to_string(),
            device_id.to_string(),
            ImpactType::Energy,
            30.0,
            1001,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let root = merkle_root_impact_proofs(&[proof1, proof2]);
        assert_ne!(root, [0u8; 32], "Root should not be empty");
    }

    #[test]
    fn test_impact_proof_metadata() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let mut metadata = HashMap::new();
        metadata.insert("region".to_string(), "latam".to_string());
        metadata.insert("device_type".to_string(), "smartphone".to_string());

        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            metadata.clone(),
        )
        .expect("Failed to create proof");

        assert_eq!(proof.metadata, metadata);
        assert!(proof.verify_signature(&secret).is_ok());
    }

    #[test]
    fn test_impact_proof_size_bytes() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let proof = BlockImpactProof::new(
            "proof-1".to_string(),
            device_id.to_string(),
            ImpactType::Carbon,
            50.0,
            1000,
            &secret,
            HashMap::new(),
        )
        .expect("Failed to create proof");

        let size = proof.size_bytes();
        assert!(size > 100, "Proof should be at least 100 bytes");
        assert!(size < 2000, "Proof should be less than 2000 bytes");
    }

    #[test]
    fn test_all_impact_types() {
        let device_id = "device-123";
        let secret = derive_device_secret(device_id);

        let impact_types = vec![
            ImpactType::Carbon,
            ImpactType::Energy,
            ImpactType::Wellness,
            ImpactType::Esg,
            ImpactType::ScreenTime,
        ];

        for (i, impact_type) in impact_types.iter().enumerate() {
            let proof = BlockImpactProof::new(
                format!("proof-{}", i),
                device_id.to_string(),
                *impact_type,
                (i as f64) * 10.0,
                1000 + i as u64,
                &secret,
                HashMap::new(),
            )
            .expect("Failed to create proof");

            assert_eq!(proof.impact_type, *impact_type);
            assert!(proof.verify_signature(&secret).is_ok());
        }
    }
}
