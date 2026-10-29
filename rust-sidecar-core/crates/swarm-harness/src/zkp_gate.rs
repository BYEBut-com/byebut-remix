//! Non-interactive Schnorr proof of knowledge over Ristretto255.
//!
//! This proves knowledge of an opening only. It does not prove a policy claim,
//! identity, or authorization, and it must not be used to approve agent actions.

use curve25519_dalek::{
    constants::RISTRETTO_BASEPOINT_POINT,
    ristretto::{CompressedRistretto, RistrettoPoint},
    scalar::Scalar,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256, Sha512};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};

const PROOF_VERSION: u8 = 1;
const MAX_TENANT_ID_BYTES: usize = 128;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZkpProof {
    pub proof_version: u8,
    pub proof_hash: String,
    pub commitment: String,
    pub nonce_commitment: String,
    pub response: String,
    pub tenant_id: String,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Default)]
pub struct ZkpRegistry {
    proofs: Arc<RwLock<HashMap<String, ZkpProof>>>,
}

impl ZkpRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn insert(&self, proof: ZkpProof) {
        if let Ok(mut map) = self.proofs.write() {
            map.insert(proof.proof_hash.clone(), proof);
        }
    }

    pub fn get(&self, proof_hash: &str) -> Option<ZkpProof> {
        self.proofs.read().ok()?.get(proof_hash).cloned()
    }

    pub fn list_by_tenant(&self, tenant_id: &str) -> Vec<ZkpProof> {
        self.proofs
            .read()
            .map(|map| {
                map.values()
                    .filter(|proof| proof.tenant_id == tenant_id)
                    .cloned()
                    .collect()
            })
            .unwrap_or_default()
    }
}

pub struct ZkpGate {
    registry: ZkpRegistry,
}

impl Default for ZkpGate {
    fn default() -> Self {
        Self::new()
    }
}

impl ZkpGate {
    pub fn new() -> Self {
        Self {
            registry: ZkpRegistry::new(),
        }
    }

    pub fn registry(&self) -> &ZkpRegistry {
        &self.registry
    }

    pub fn verify_proof(proof: &ZkpProof) -> bool {
        if proof.proof_version != PROOF_VERSION
            || proof.tenant_id.is_empty()
            || proof.tenant_id.len() > MAX_TENANT_ID_BYTES
        {
            return false;
        }

        let Some(commitment) = decode_point(&proof.commitment) else {
            return false;
        };
        let Some(nonce_commitment) = decode_point(&proof.nonce_commitment) else {
            return false;
        };
        let Some(response) = decode_scalar(&proof.response) else {
            return false;
        };

        let challenge =
            challenge_scalar(proof.tenant_id.as_bytes(), &commitment, &nonce_commitment);
        if RISTRETTO_BASEPOINT_POINT * response != nonce_commitment + commitment * challenge {
            return false;
        }

        proof_hash(proof).is_ok_and(|expected| expected == proof.proof_hash)
    }
}

fn hash_to_scalar(domain: &[u8], parts: &[&[u8]]) -> Scalar {
    let mut hasher = Sha512::new();
    hasher.update(domain);
    for part in parts {
        hasher.update((part.len() as u64).to_le_bytes());
        hasher.update(part);
    }
    let digest = hasher.finalize();
    let mut wide = [0u8; 64];
    wide.copy_from_slice(&digest);
    Scalar::from_bytes_mod_order_wide(&wide)
}

fn challenge_scalar(
    tenant_id: &[u8],
    commitment: &RistrettoPoint,
    nonce_commitment: &RistrettoPoint,
) -> Scalar {
    hash_to_scalar(
        b"byebut-zkp-schnorr-challenge-v1",
        &[
            tenant_id,
            &commitment.compress().to_bytes(),
            &nonce_commitment.compress().to_bytes(),
        ],
    )
}

fn decode_point(encoded: &str) -> Option<RistrettoPoint> {
    let bytes = hex::decode(encoded).ok()?;
    let bytes: [u8; 32] = bytes.try_into().ok()?;
    CompressedRistretto(bytes).decompress()
}

fn decode_scalar(encoded: &str) -> Option<Scalar> {
    let bytes = hex::decode(encoded).ok()?;
    let bytes: [u8; 32] = bytes.try_into().ok()?;
    Option::<Scalar>::from(Scalar::from_canonical_bytes(bytes))
}

fn proof_hash(proof: &ZkpProof) -> Result<String, &'static str> {
    let tenant_id = proof.tenant_id.as_bytes();
    let commitment = decode_point(&proof.commitment)
        .ok_or("commitment is not a canonical Ristretto point")?
        .compress()
        .to_bytes();
    let nonce_commitment = decode_point(&proof.nonce_commitment)
        .ok_or("nonce commitment is not a canonical Ristretto point")?
        .compress()
        .to_bytes();
    let response = decode_scalar(&proof.response)
        .ok_or("response is not a canonical scalar")?
        .to_bytes();

    let mut hasher = Sha256::new();
    hasher.update(b"byebut-zkp-proof-hash-v1");
    hasher.update(proof.proof_version.to_le_bytes());
    hasher.update((tenant_id.len() as u64).to_le_bytes());
    hasher.update(tenant_id);
    hasher.update(commitment);
    hasher.update(nonce_commitment);
    hasher.update(response);
    hasher.update(proof.timestamp_ms.to_le_bytes());
    Ok(hex::encode(hasher.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_proof(tenant_id: &str, witness_bytes: &[u8], nonce_bytes: [u8; 64]) -> ZkpProof {
        let tenant_bytes = tenant_id.as_bytes();
        let witness = hash_to_scalar(b"byebut-zkp-witness-v1", &[tenant_bytes, witness_bytes]);
        let nonce = Scalar::from_bytes_mod_order_wide(&nonce_bytes);
        let commitment = RISTRETTO_BASEPOINT_POINT * witness;
        let nonce_commitment = RISTRETTO_BASEPOINT_POINT * nonce;
        let challenge = challenge_scalar(tenant_bytes, &commitment, &nonce_commitment);
        let response = nonce + challenge * witness;
        let mut proof = ZkpProof {
            proof_version: PROOF_VERSION,
            proof_hash: String::new(),
            commitment: hex::encode(commitment.compress().to_bytes()),
            nonce_commitment: hex::encode(nonce_commitment.compress().to_bytes()),
            response: hex::encode(response.to_bytes()),
            tenant_id: tenant_id.to_string(),
            timestamp_ms: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .expect("test clock is after UNIX epoch")
                .as_millis() as u64,
        };
        proof.proof_hash = proof_hash(&proof).expect("test proof hashes");
        proof
    }

    #[test]
    fn proof_verifies_without_disclosing_the_witness() {
        let witness = [0x42; 32];
        let proof = test_proof("tenant-a", &witness, [0x24; 64]);
        let serialized = serde_json::to_string(&proof).expect("proof serializes");

        assert!(ZkpGate::verify_proof(&proof));
        assert!(!serialized.contains(&hex::encode(witness)));
    }

    #[test]
    fn verifies_browser_compatible_ristretto_vector() {
        let proof = ZkpProof {
            proof_version: 1,
            proof_hash: "dbdeae3e18932391c4ada52bd7f387551ea32ed0d856125504919c30fe72384d"
                .to_string(),
            commitment: "14ee7f9422e0636df5cc3d92cda168a6349afb55bd457b9a0f83c9f84207e034"
                .to_string(),
            nonce_commitment: "d6e581f0ebd031ce7ae55b0e270292f4b693361e40f7727b47ddeb48b62abd74"
                .to_string(),
            response: "f9dcbbe8b30a23dbea46bd69b14dcb5dcb987431c407a09f07fe68a315d8eb00"
                .to_string(),
            tenant_id: "tenant-a".to_string(),
            timestamp_ms: 42,
        };

        assert!(ZkpGate::verify_proof(&proof));
    }

    #[test]
    fn proof_is_bound_to_tenant_and_rejects_tampering() {
        let proof = test_proof("tenant-a", &[0x42; 32], [0x24; 64]);

        let mut changed_tenant = proof.clone();
        changed_tenant.tenant_id = "tenant-b".to_string();
        assert!(!ZkpGate::verify_proof(&changed_tenant));

        let mut changed_response = proof;
        changed_response.response = hex::encode(Scalar::ZERO.to_bytes());
        assert!(!ZkpGate::verify_proof(&changed_response));
    }

    #[test]
    fn rejects_invalid_encoding_and_oversized_inputs() {
        let mut malformed = test_proof("tenant-a", &[0x42; 32], [0x24; 64]);
        malformed.nonce_commitment = "invalid".to_string();
        assert!(!ZkpGate::verify_proof(&malformed));

        malformed = test_proof("tenant-a", &[0x42; 32], [0x24; 64]);
        malformed.tenant_id = "x".repeat(MAX_TENANT_ID_BYTES + 1);
        assert!(!ZkpGate::verify_proof(&malformed));
    }
}
